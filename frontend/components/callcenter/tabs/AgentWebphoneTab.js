import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import LiveTranslatorPanel from "../../phone/LiveTranslatorPanel";
import CallQualityIcon from "../../common/CallQualityIcon";
import {
  Phone,
  PhoneOff,
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  AlertTriangle,
  Mic,
  MicOff,
  Pause,
  Play,
  UserPlus,
  UserCheck,
  X,
  ArrowRight,
  ArrowLeftRight,
  Radio,
  GitMerge,
  PhoneForwarded,
  Users,
  Languages,
  Delete,
  Clock,
  Tag,
  Check,
  Search,
  Save,
  ExternalLink,
  Building2,
  Calendar,
  Database,
  Sparkles,
  ShieldCheck,
  ShieldAlert,
  Volume2,
  Loader2,
  Crown,
  Hash,
  FileText,
  Fingerprint,
  RefreshCw,
  Hand,
  Send,
  PictureInPicture2,
  Headphones
} from "lucide-react";
import { useTheme } from "../../../utils/theme";
import { findContactByPhone, maskPhoneLast4 } from "../../../utils/contactUtils";
import { webphoneManager } from "../../../utils/webphoneManager";
import { getNoiseModeLabel } from "../../../utils/noiseSuppressionEngine";
import { captureVoiceprintFromStream } from "../../../utils/voiceBiometricsEngine";

const DEFAULT_DISPOSITIONS = [
  "Satış Yapıldı",
  "Bilgi Verildi",
  "Tekrar Aranacak",
  "Teknik Destek",
  "İptal / Şikayet"
];

export default function AgentWebphoneTab({
  backendHost,
  currentUser,
  activeCallId,
  pendingDial,
  setPendingDial,
  isWebphoneScreenActive = true,
  callPanelPerms = {}
}) {
  const { bg, hover, text, border, lightBg, borderLight } = useTheme();
  const [wpState, setWpState] = useState(() => webphoneManager.getState());
  const myExt = String(currentUser?.extension || "").trim();
  const activeCallIdRef = useRef(activeCallId);
  activeCallIdRef.current = activeCallId;

  const canSaveContact = callPanelPerms.canSaveContact !== false;
  const canTransfer = callPanelPerms.canTransfer !== false;
  const canConference = callPanelPerms.canConference !== false;
  const canRejectCall = callPanelPerms.canRejectCall !== false;
  const canCtiScreenPop = callPanelPerms.canCtiScreenPop !== false;
  const canLiveTranslate = Boolean(callPanelPerms.canLiveTranslate);
  const canVoiceInterpret = Boolean(callPanelPerms.canVoiceInterpret);
  const canPauseRecording = Boolean(callPanelPerms.canPauseRecording);
  const canCallFlip = callPanelPerms.canCallFlip !== false;
  const canAiNoteAssistant = callPanelPerms.canAiNoteAssistant !== false;
  const canNoiseSuppression = callPanelPerms.canNoiseSuppression !== false;
  const canVoiceDictation = callPanelPerms.canVoiceDictation !== false;
  const canVoiceBiometricsRead = callPanelPerms.canVoiceBiometricsRead !== false;
  const canVoiceBiometricsWrite = callPanelPerms.canVoiceBiometricsWrite !== false;
  const hasAnyTranslatorPerm = canLiveTranslate || canVoiceInterpret;
  const maskPhoneNumbers = Boolean(callPanelPerms.maskPhoneNumbers);
  const userCtiConfig = webphoneManager.resolveUserCtiConfig();

  // In-Call Transfer, Conference & Live Translator Popovers/Panels
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferTarget, setTransferTarget] = useState("");
  const [conferenceOpen, setConferenceOpen] = useState(false);
  const [conferenceTarget, setConferenceTarget] = useState("");
  const [isTranslatorOpen, setIsTranslatorOpen] = useState(false);
  const [newCallInput, setNewCallInput] = useState("");
  const [isNewCallOpen, setIsNewCallOpen] = useState(false);
  const [isKeypadOpen, setIsKeypadOpen] = useState(false);
  const [dtmfInput, setDtmfInput] = useState("");
  const [voiceBiometricsEnabled, setVoiceBiometricsEnabled] = useState(false);
  const [isBiometricOpen, setIsBiometricOpen] = useState(false);
  const [bioContactStatus, setBioContactStatus] = useState(null); // { contact_found, has_voiceprint, has_acoustic_vector, contact_name, deepfake_threshold }
  const [bioVerifyResult, setBioVerifyResult] = useState(null); // { status, match_confidence, deepfake_risk, reason, matched_name }
  const [bioCaptureMode, setBioCaptureMode] = useState(null); // null | "enroll" | "verify"
  const [bioProgress, setBioProgress] = useState({ pct: 0, speechMs: 0, targetSpeechMs: 3000, isSpeaking: false, level: 0 });
  const [bioFeedback, setBioFeedback] = useState(null); // { ok: boolean, text: string }
  const bioAbortRef = useRef(null);
  const [isRecordingPaused, setIsRecordingPaused] = useState(false);
  const [recordingPauseBusy, setRecordingPauseBusy] = useState(false);
  // Yeastar-style Call Flip states (in-call ring all other devices + idle direct pull banner)
  const [callFlipBusy, setCallFlipBusy] = useState(false);
  const [callFlipNotice, setCallFlipNotice] = useState(null); // { ok: boolean, text: string } | null
  const [otherDeviceCall, setOtherDeviceCall] = useState(null);
  const callFlipTimerRef = useRef(null);

  // Contacts, Directory & Recent Calls State
  const [contacts, setContacts] = useState([]);
  const [directory, setDirectory] = useState([]);
  const [recentCalls, setRecentCalls] = useState([]);
  const [quickSearch, setQuickSearch] = useState("");
  const [isAddContactOpen, setIsAddContactOpen] = useState(false);
  const [newContact, setNewContact] = useState({ firstName: "", lastName: "", email: "" });
  const [savingContact, setSavingContact] = useState(false);
  const [contactError, setContactError] = useState("");

  // Quick Disposition & In-Call / Post-Call ACW Note State
  const [dispositionCodes, setDispositionCodes] = useState(DEFAULT_DISPOSITIONS);
  const [defaultAcwSeconds, setDefaultAcwSeconds] = useState(0);
  const [selectedDisposition, setSelectedDisposition] = useState("");
  const [dispositionRequiredWarn, setDispositionRequiredWarn] = useState(false);
  const [callNote, setCallNote] = useState("");
  const [noteSaved, setNoteSaved] = useState(false);
  // ACW Inline Scheduled Callback ("Tekrar Aranacak" -> Geri Arama Planla)
  const [acwCallbackOpen, setAcwCallbackOpen] = useState(false);
  const [acwCallbackAt, setAcwCallbackAt] = useState("");
  const [acwCallbackAssign, setAcwCallbackAssign] = useState("self"); // "self" | "team"
  const [acwCallbackPriority, setAcwCallbackPriority] = useState("normal"); // "normal" | "high" | "urgent"
  const [acwCallbackBusy, setAcwCallbackBusy] = useState(false);
  const [acwCallbackSavedMsg, setAcwCallbackSavedMsg] = useState("");
  // Active-call Supervisor Raise Hand (Silent SOS)
  const [helpPopoverOpen, setHelpPopoverOpen] = useState(false);
  const [helpReason, setHelpReason] = useState("Müşteri Gergin / İtiraz");
  const [helpNote, setHelpNote] = useState("");
  const [helpBusy, setHelpBusy] = useState(false);
  const [activeHelpRequest, setActiveHelpRequest] = useState(null); // { id, reason } | null
  const [callScriptExpanded, setCallScriptExpanded] = useState(true);
  const [crmIframeWide, setCrmIframeWide] = useState(false);
  const [crmIframeReloadKey, setCrmIframeReloadKey] = useState(0);
  const [isDictatingNote, setIsDictatingNote] = useState(false);
  const [aiNoteLoading, setAiNoteLoading] = useState(false);
  const [aiNoteManualLoading, setAiNoteManualLoading] = useState(false);
  const [aiNoteSuggestion, setAiNoteSuggestion] = useState(null);
  const [aiNoteError, setAiNoteError] = useState("");
  const [acwWrapUp, setAcwWrapUp] = useState({
    active: false,
    remaining: 0,
    callId: null,
    remoteNumber: "",
    displayName: "",
    queueName: "",
    duration: 0,
    isInternal: false
  });

  const inputRef = useRef(null);
  const noteInputRef = useRef(null);
  const backspaceHoldTimeoutRef = useRef(null);
  const backspaceHoldIntervalRef = useRef(null);
  const noteDictationRecRef = useRef(null);
  const callTranscriptTurnsRef = useRef([]);
  const lastActiveCallSnapshotRef = useRef(null);
  const prevCallStatusRef = useRef("Idle");
  const autoAiTriggeredForCallRef = useRef(null);

  useEffect(() => {
    const unsub = webphoneManager.subscribe((state) => {
      setWpState({ ...state });
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (backendHost || currentUser) {
      webphoneManager.init({ backendHost, currentUser });
    }
  }, [backendHost, currentUser]);

  useEffect(() => {
    webphoneManager.setWebphoneScreenActive(Boolean(isWebphoneScreenActive));
    return () => {
      webphoneManager.setWebphoneScreenActive(false);
    };
  }, [isWebphoneScreenActive]);

  // Fetch system contacts, directory & recent calls
  const fetchContactsAndDirectory = async () => {
    try {
      const protocol = window.location.protocol;
      const [contactsRes, dirRes, callsRes, queuesRes] = await Promise.all([
        fetch(`${protocol}//${backendHost}/api/contacts`),
        fetch(`${protocol}//${backendHost}/api/agent/directory`),
        fetch(`${protocol}//${backendHost}/api/calls?extension=${encodeURIComponent(myExt)}&limit=25`),
        fetch(`${protocol}//${backendHost}/api/settings/queues`)
      ]);
      if (contactsRes.ok) {
        const cData = await contactsRes.json();
        setContacts(Array.isArray(cData) ? cData : []);
      }
      if (dirRes.ok) {
        const dData = await dirRes.json();
        setDirectory(Array.isArray(dData) ? dData : []);
      }
      if (callsRes.ok) {
        const clData = await callsRes.json();
        if (Array.isArray(clData)) {
          const personalCalls = clData.filter((c) => {
            const hs = String(c.hangup_source || "");
            const isQueue = Boolean(c.is_queue_call || hs.startsWith("queue:"));
            if (isQueue && c.caller_number !== myExt) {
              return hs.includes(`:answered:${myExt}`);
            }
            return true;
          });
          setRecentCalls(personalCalls.slice(0, 8));
        }
      }
      if (queuesRes.ok) {
        const qData = await queuesRes.json();
        const list = Array.isArray(qData) ? qData : qData?.queues || [];
        const codes = new Set();
        let resolvedAcw = 0;
        let hasPos = false;
        let allExplicitZero = list.length > 0;
        list.forEach((q) => {
          const qAcw = Number(q.acw_time);
          if (Number.isFinite(qAcw) && qAcw > 0) {
            allExplicitZero = false;
            if (!hasPos || qAcw > resolvedAcw) {
              resolvedAcw = qAcw;
              hasPos = true;
            }
          } else if (q.acw_time !== 0 && q.acw_time !== "0") {
            allExplicitZero = false;
          }
          if (Array.isArray(q.disposition_codes)) {
            q.disposition_codes.forEach((c) => {
              if (c && String(c).trim()) codes.add(String(c).trim());
            });
          }
        });
        if (allExplicitZero && !hasPos) {
          resolvedAcw = 0;
        }
        setDefaultAcwSeconds(resolvedAcw);
        if (codes.size > 0) setDispositionCodes(Array.from(codes));
      }
    } catch (err) {
      console.error("Rehber verileri alınamadı:", err);
    }
  };

  useEffect(() => {
    fetchContactsAndDirectory();
    const handleContactsUpdated = () => fetchContactsAndDirectory();
    window.addEventListener("CONTACTS_UPDATED", handleContactsUpdated);
    return () => {
      window.removeEventListener("CONTACTS_UPDATED", handleContactsUpdated);
    };
  }, [backendHost]);

  useEffect(() => {
    if (!isWebphoneScreenActive) return;
    const pollDir = async () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      try {
        const protocol = window.location.protocol;
        const dirRes = await fetch(`${protocol}//${backendHost}/api/agent/directory?t=${Date.now()}`);
        if (dirRes.ok) {
          const dirData = await dirRes.json();
          const nextArr = Array.isArray(dirData) ? dirData : [];
          setDirectory((prev) => {
            const nextJson = JSON.stringify(nextArr);
            return JSON.stringify(prev) === nextJson ? prev : nextArr;
          });
        }
      } catch (e) {}
    };
    pollDir();
    const dirTimer = setInterval(pollDir, 5000);
    return () => clearInterval(dirTimer);
  }, [backendHost, isWebphoneScreenActive]);

  const {
    dialNumber,
    remoteNumber,
    remoteDisplayName,
    queueName,
    isQueueCall = false,
    rawQueueName = "",
    queueAcwTime = null,
    callStatus,
    registered: isRegistered,
    callDuration,
    isMuted,
    isOnHold,
    callNotification,
    lines = [],
    activeLineId,
    isConferenceActive,
    attendedTransferPending,
    noiseSuppressionMode = "ai"
  } = wpState;

  const activeLine = lines.find((l) => l.id === activeLineId) || lines[0] || null;

  const cycleNoiseMode = () => {
    webphoneManager.cycleNoiseSuppressionMode();
  };

  // Real-time Microphone (Hardware) & Speaker (Incoming Customer RTP) smooth level bars
  const [audioLevels, setAudioLevels] = useState({ micLevel: 0, speakerLevel: 0 });

  useEffect(() => {
    if (!isWebphoneScreenActive || (callStatus !== "InCall" && callStatus !== "Calling")) {
      setAudioLevels((prev) =>
        prev.micLevel === 0 && prev.speakerLevel === 0 ? prev : { micLevel: 0, speakerLevel: 0 }
      );
      return;
    }
    const meterTimer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      const next = webphoneManager.sampleActiveCallAudioLevels();
      setAudioLevels((prev) => {
        if (prev.micLevel === next.micLevel && prev.speakerLevel === next.speakerLevel) {
          return prev;
        }
        return next;
      });
    }, 50);
    return () => clearInterval(meterTimer);
  }, [isWebphoneScreenActive, callStatus, activeLineId, isConferenceActive, noiseSuppressionMode]);

  // Capture live conversation turns during call for AI Note Assistant
  useEffect(() => {
    const onLiveTurn = (e) => {
      const spk = e?.detail?.speaker || "customer";
      const txt = String(e?.detail?.text || "").trim();
      if (!txt) return;
      const arr = callTranscriptTurnsRef.current || [];
      if (arr.length === 0 || arr[arr.length - 1]?.text !== txt) {
        callTranscriptTurnsRef.current = [...arr.slice(-39), { speaker: spk, text: txt }];
      }
    };
    const onAcwSync = (e) => {
      const isAct = Boolean(e?.detail?.active);
      const rem = Number(e?.detail?.remaining || 0);
      const hasSmartHold = Boolean(e?.detail?.smartHold);
      const smartModeVal = String(e?.detail?.smartMode || "");
      const smartMaxRem =
        e?.detail?.smartMaxRemaining !== undefined ? Number(e.detail.smartMaxRemaining) : null;
      const reqDispVal =
        e?.detail?.requireDisposition !== undefined ? Boolean(e.detail.requireDisposition) : undefined;
      const awaitingDispVal = Boolean(e?.detail?.awaitingDisposition);
      const overtimeVal = Number(e?.detail?.overtimeSec || 0);
      if (awaitingDispVal) {
        setDispositionRequiredWarn(true);
      }
      if (isAct && (rem > 0 || awaitingDispVal)) {
        if (e?.detail?.isQueueCall === false) return;
        setAcwWrapUp((prev) => {
          if (prev.active) {
            return {
              ...prev,
              remaining: rem,
              smartHold: hasSmartHold,
              smartMode: smartModeVal,
              smartMaxRemaining: smartMaxRem !== null ? smartMaxRem : prev.smartMaxRemaining,
              requireDisposition: reqDispVal !== undefined ? reqDispVal : prev.requireDisposition,
              awaitingDisposition: awaitingDispVal,
              overtimeSec: overtimeVal
            };
          }
          const snap = lastActiveCallSnapshotRef.current || {};
          const eventQueueName = String(e?.detail?.queueName || "").trim();
          const hasQueueContext = Boolean(
            e?.detail?.isQueueCall || eventQueueName || snap.isQueueCall || snap.queueName || snap.rawQueueName
          );
          if (!hasQueueContext) return prev;
          return {
            active: true,
            remaining: rem,
            smartHold: hasSmartHold,
            smartMode: smartModeVal,
            smartMaxRemaining: smartMaxRem,
            requireDisposition: Boolean(reqDispVal || snap.queueRequireDisposition || prev.requireDisposition),
            awaitingDisposition: awaitingDispVal,
            overtimeSec: overtimeVal,
            callId: prev.callId || snap.callId || activeCallIdRef.current || null,
            remoteNumber: prev.remoteNumber || snap.remoteNumber || "",
            displayName: prev.displayName || snap.displayName || "",
            queueName: prev.queueName || snap.queueName || eventQueueName || "",
            duration: prev.duration || snap.duration || 0,
            isInternal: Boolean(prev.isInternal || snap.isInternal)
          };
        });
      } else if (!isAct && e?.detail?.explicitEnd) {
        setAcwWrapUp((prev) => (prev.active ? { ...prev, active: false, remaining: 0, smartHold: false, smartMode: "", awaitingDisposition: false, overtimeSec: 0 } : prev));
      }
    };
    const onDispSync = (e) => {
      if (e?.detail?.code) {
        setSelectedDisposition(e.detail.code);
      }
    };
    window.addEventListener("LIVE_TRANSLATION_TURN", onLiveTurn);
    window.addEventListener("AGENT_ACW_STATE", onAcwSync);
    window.addEventListener("CALL_DISPOSITION_SELECTED", onDispSync);
    return () => {
      window.removeEventListener("LIVE_TRANSLATION_TURN", onLiveTurn);
      window.removeEventListener("AGENT_ACW_STATE", onAcwSync);
      window.removeEventListener("CALL_DISPOSITION_SELECTED", onDispSync);
    };
  }, []);

  const emitSmartAcwActivity = (mode, active = true, extra = {}) => {
    if (typeof window === "undefined") return;
    window.dispatchEvent(
      new CustomEvent("AGENT_ACW_ACTIVITY", {
        detail: { mode, active, ...extra }
      })
    );
  };

  const handleNoteTextChange = (nextVal) => {
    setCallNote(nextVal);
    emitSmartAcwActivity("typing", true, { hasUnsavedNote: Boolean(String(nextVal || "").trim()) });
  };

  // Local fallback ACW countdown timer (pauses automatically while Smart ACW holds for note typing / dictation)
  useEffect(() => {
    if (!acwWrapUp.active || callStatus !== "Idle") return;
    const timer = setInterval(() => {
      setAcwWrapUp((prev) => {
        if (!prev.active) {
          clearInterval(timer);
          return prev;
        }
        if (prev.smartHold) {
          return prev;
        }
        if (prev.remaining <= 1) {
          if (prev.requireDisposition || prev.awaitingDisposition) {
            return { ...prev, remaining: 0, awaitingDisposition: true, overtimeSec: Number(prev.overtimeSec || 0) + 1 };
          }
          clearInterval(timer);
          if (typeof window !== "undefined") {
            setTimeout(() => {
              window.dispatchEvent(new CustomEvent("FINISH_AGENT_ACW"));
            }, 0);
          }
          return { ...prev, active: false, remaining: 0 };
        }
        return { ...prev, remaining: prev.remaining - 1 };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [acwWrapUp.active, callStatus]);

  // Notify Smart ACW whenever dictation or AI note assistant state changes
  useEffect(() => {
    emitSmartAcwActivity("dictating", Boolean(isDictatingNote), {
      hasUnsavedNote: Boolean(String(callNote || "").trim() || isDictatingNote)
    });
  }, [isDictatingNote]);

  useEffect(() => {
    // Only engage Smart ACW Hold when the user MANUALLY clicks "AI Not Çıkar" (never on automatic background AI note generation)
    emitSmartAcwActivity("ai_note", Boolean(aiNoteManualLoading));
  }, [aiNoteManualLoading]);

  const stopNoteDictation = () => {
    if (noteDictationRecRef.current) {
      try {
        noteDictationRecRef.current.onresult = null;
        noteDictationRecRef.current.onerror = null;
        noteDictationRecRef.current.onend = null;
        noteDictationRecRef.current.stop();
      } catch (e) {}
      noteDictationRecRef.current = null;
    }
    setIsDictatingNote(false);
  };

  const toggleNoteDictation = () => {
    if (isDictatingNote) {
      stopNoteDictation();
      return;
    }
    if (typeof window === "undefined") return;
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setCallNotification({
        type: "error",
        message: "Tarayıcınız sesli dikte (Web Speech API) özelliğini desteklemiyor."
      });
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = "tr-TR";
      rec.continuous = true;
      rec.interimResults = false;
      rec.onresult = (event) => {
        let added = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) {
            added += (event.results[i][0]?.transcript || "") + " ";
          }
        }
        const clean = added.trim();
        if (clean) {
          setCallNote((prev) => {
            const p = String(prev || "").trim();
            return p ? `${p} ${clean}` : clean;
          });
          emitSmartAcwActivity("dictating", true, { hasUnsavedNote: true });
        }
      };
      rec.onerror = () => {
        setIsDictatingNote(false);
        noteDictationRecRef.current = null;
      };
      rec.onend = () => {
        setIsDictatingNote(false);
        noteDictationRecRef.current = null;
      };
      noteDictationRecRef.current = rec;
      rec.start();
      setIsDictatingNote(true);
      noteInputRef.current?.focus();
    } catch (e) {
      setIsDictatingNote(false);
    }
  };

  useEffect(() => {
    return () => stopNoteDictation();
  }, []);

  const handleGenerateAiNote = async (overrideCallId = null, opts = {}) => {
    if (!canAiNoteAssistant || aiNoteLoading) return;
    const targetCallId = overrideCallId || activeCallId || acwWrapUp.callId || lastActiveCallSnapshotRef.current?.callId;
    const snap = lastActiveCallSnapshotRef.current || {};
    setAiNoteLoading(true);
    if (!opts?.auto) {
      setAiNoteManualLoading(true);
    }
    setAiNoteError("");
    try {
      const protocol = window.location.protocol;
      const uid =
        (typeof window !== "undefined" &&
          (sessionStorage.getItem("current_user_id") || localStorage.getItem("current_user_id"))) ||
        currentUser?.id ||
        myExt;
      const tId =
        (typeof window !== "undefined" &&
          (localStorage.getItem("active_tenant_id") || sessionStorage.getItem("active_tenant_id"))) ||
        "";
      const headers = {
        "Content-Type": "application/json",
        "X-User-ID": String(uid)
      };
      if (tId) headers["X-Tenant-ID"] = tId;

      const res = await fetch(`${protocol}//${backendHost}/api/calls/generate-ai-note`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          call_id: targetCallId || "",
          extension: myExt,
          caller_number: remoteNumber || acwWrapUp.remoteNumber || snap.remoteNumber || "",
          caller_name: snap.displayName || acwWrapUp.displayName || "",
          transcript_turns: callTranscriptTurnsRef.current || [],
          disposition_codes: dispositionCodes
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (!opts.auto) {
          setAiNoteError(data?.detail || "AI not önerisi alınamadı.");
        }
        return;
      }
      if (data.status === "empty") {
        if (!opts.auto) {
          setAiNoteError(data.message || "Henüz konuşma metni algılanmadı.");
        }
        return;
      }
      if (data.suggested_note || data.suggested_disposition) {
        const suggestionObj = {
          note: data.suggested_note || "",
          disposition: data.suggested_disposition || "",
          keyPoints: Array.isArray(data.key_points) ? data.key_points : [],
          provider: data.provider_used || "ai",
          model: data.model_used || ""
        };
        setAiNoteSuggestion(suggestionObj);
        if (data.suggested_note) {
          setCallNote((prev) => (String(prev || "").trim() ? prev : data.suggested_note));
        }
        if (data.suggested_disposition && !selectedDisposition) {
          setSelectedDisposition(data.suggested_disposition);
        }
      }
    } catch (err) {
      if (!opts.auto) {
        setAiNoteError("AI Not Asistanı bağlantı hatası.");
      }
    } finally {
      setAiNoteLoading(false);
      setAiNoteManualLoading(false);
    }
  };

  useEffect(() => {
    if (callStatus !== "InCall") {
      setIsRecordingPaused(false);
      setRecordingPauseBusy(false);
    }

    // When a NEW call begins (Ringing or Calling or new InCall), clear previous post-call ACW wrap-up
    if (
      (callStatus === "Calling" || callStatus === "Ringing" || callStatus === "InCall") &&
      prevCallStatusRef.current === "Idle"
    ) {
      setAcwWrapUp({
        active: false,
        remaining: 0,
        callId: null,
        remoteNumber: "",
        displayName: "",
        queueName: "",
        duration: 0,
        isInternal: false
      });
      setSelectedDisposition("");
      setDispositionRequiredWarn(false);
      setAcwCallbackOpen(false);
      setAcwCallbackAt("");
      setAcwCallbackAssign("self");
      setAcwCallbackPriority("normal");
      setAcwCallbackSavedMsg("");
      setCallNote("");
      setNoteSaved(false);
      setAiNoteSuggestion(null);
      setAiNoteError("");
      callTranscriptTurnsRef.current = [];
    }

    // Transition from InCall -> Idle: Enter Post-Call ACW Note & Disposition Wrap-Up Mode ONLY for Queue calls
    if (prevCallStatusRef.current === "InCall" && callStatus === "Idle" && lines.length === 0) {
      setTransferOpen(false);
      setConferenceOpen(false);
      setIsNewCallOpen(false);
      setTransferTarget("");
      setConferenceTarget("");
      setNewCallInput("");
      fetchContactsAndDirectory();

      const snap = lastActiveCallSnapshotRef.current || {};
      const wasQueueCall = Boolean(snap.isQueueCall || snap.queueName || snap.rawQueueName);
      const hasSpecificAcw =
        snap.queueAcwTime !== null &&
        snap.queueAcwTime !== undefined &&
        Number.isFinite(Number(snap.queueAcwTime));
      const wrapSecs = Math.max(0, hasSpecificAcw ? Number(snap.queueAcwTime) : defaultAcwSeconds);

      if (wasQueueCall && wrapSecs > 0) {
        const endedCallId = snap.callId || activeCallId || null;
        setAcwWrapUp({
          active: true,
          remaining: wrapSecs,
          requireDisposition: Boolean(snap.queueRequireDisposition || wpState?.queueRequireDisposition),
          callId: endedCallId,
          remoteNumber: snap.remoteNumber || "",
          displayName: snap.displayName || "",
          queueName: snap.queueName || snap.rawQueueName || "",
          duration: snap.duration || 0,
          isInternal: Boolean(snap.isInternal)
        });

        if (
          canAiNoteAssistant &&
          endedCallId !== autoAiTriggeredForCallRef.current &&
          ((callTranscriptTurnsRef.current && callTranscriptTurnsRef.current.length > 0) || endedCallId)
        ) {
          autoAiTriggeredForCallRef.current = endedCallId || `call_${Date.now()}`;
          setTimeout(() => {
            handleGenerateAiNote(endedCallId, { auto: true });
          }, 350);
        }
      } else {
        setAcwWrapUp({
          active: false,
          remaining: 0,
          callId: null,
          remoteNumber: "",
          displayName: "",
          queueName: "",
          duration: 0,
          isInternal: false
        });
      }
    } else if (callStatus === "Idle" && lines.length === 0 && !acwWrapUp.active) {
      setTransferOpen(false);
      setConferenceOpen(false);
      setIsNewCallOpen(false);
      setTransferTarget("");
      setConferenceTarget("");
      setNewCallInput("");
    }

    prevCallStatusRef.current = callStatus;
  }, [callStatus, lines.length, defaultAcwSeconds, canAiNoteAssistant, activeCallId]);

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

  const toggleRecordingPause = async () => {
    if (!canPauseRecording || callStatus !== "InCall" || recordingPauseBusy) return;
    setRecordingPauseBusy(true);
    try {
      const protocol = window.location.protocol;
      const uid =
        (typeof window !== "undefined" &&
          (sessionStorage.getItem("current_user_id") || localStorage.getItem("current_user_id"))) ||
        currentUser?.id ||
        myExt;
      const res = await fetch(`${protocol}//${backendHost}/api/calls/recording/pause`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-User-ID": String(uid)
        },
        body: JSON.stringify({
          extension: myExt,
          call_id: activeCallId || undefined,
          paused: !isRecordingPaused
        })
      });
      const data = await res.json().catch(() => ({}));
      const affectedChannels = Array.isArray(data.channels) ? data.channels : [];
      if (res.ok && data.status !== "error" && affectedChannels.length > 0) {
        const nextState = typeof data.paused === "boolean" ? data.paused : !isRecordingPaused;
        setIsRecordingPaused(nextState);
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("WEBPHONE_KVKK_STATE_SYNC", { detail: { paused: nextState } }));
        }
        setCallNotification({
          type: "info",
          message: nextState
            ? "Ses kaydı geçici olarak maskeleniyor (KVKK / Kart Bilgisi)"
            : "Ses kaydı tekrar devam ediyor"
        });
      } else {
        setCallNotification({
          type: "error",
          message: data?.detail || data?.message || "Aktif ses kaydı kanalı bulunamadı; ses kaydı durumu değiştirilemedi."
        });
      }
    } catch (err) {
      setCallNotification({
        type: "error",
        message: "Ses kaydı kontrol bağlantı hatası"
      });
    } finally {
      setRecordingPauseBusy(false);
    }
  };

  const setDialNumber = (val) => {
    if (typeof val === "function") {
      const next = val(webphoneManager.getState().dialNumber);
      webphoneManager.setDialNumber(next);
    } else {
      webphoneManager.setDialNumber(val);
    }
  };

  // Chrome Click-to-Dial (?dial=0532...) support: populate dialpad & clear query param
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const params = new URLSearchParams(window.location.search);
      const incomingDial = (params.get("dial") || "").trim();
      if (incomingDial) {
        webphoneManager.setDialNumber(incomingDial);
        params.delete("dial");
        const nextSearch = params.toString();
        const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}`;
        window.history.replaceState(null, "", nextUrl);
      }
    } catch (_) {}
  }, []);

  const setCallNotification = (notif) => {
    webphoneManager.setCallNotification(notif);
  };

  const formatDuration = (secs) => {
    const m = Math.floor((secs || 0) / 60).toString().padStart(2, "0");
    const s = ((secs || 0) % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  const handleDial = (num) => {
    const digit = String(num);
    if (callStatus === "InCall") {
      webphoneManager.sendDtmf(digit);
      return;
    }
    webphoneManager.setDialNumber((webphoneManager.getState().dialNumber || "") + digit);
  };

  const handleBackspace = () => {
    const curr = String(webphoneManager.getState().dialNumber || "");
    if (curr.length > 0) {
      webphoneManager.setDialNumber(curr.slice(0, -1));
    }
  };

  const stopBackspaceHold = () => {
    if (backspaceHoldTimeoutRef.current) {
      clearTimeout(backspaceHoldTimeoutRef.current);
      backspaceHoldTimeoutRef.current = null;
    }
    if (backspaceHoldIntervalRef.current) {
      clearInterval(backspaceHoldIntervalRef.current);
      backspaceHoldIntervalRef.current = null;
    }
  };

  const startBackspaceHold = (e) => {
    if (e && e.button !== undefined && e.button !== 0) return;
    stopBackspaceHold();
    handleBackspace();
    backspaceHoldTimeoutRef.current = setTimeout(() => {
      backspaceHoldIntervalRef.current = setInterval(() => {
        const curr = String(webphoneManager.getState().dialNumber || "");
        if (!curr) {
          stopBackspaceHold();
          return;
        }
        webphoneManager.setDialNumber(curr.slice(0, -1));
      }, 65);
    }, 320);
  };

  useEffect(() => {
    return () => stopBackspaceHold();
  }, []);

  const handleAnswerCall = (lineId = null) => {
    webphoneManager.answerCall(lineId);
  };

  const handleCall = (targetNum = dialNumber) => {
    const clean = String(targetNum || "").trim();
    if (!clean) return;
    const match = findContactByPhone(clean, contacts, directory);
    webphoneManager.makeCall(clean, { displayName: match?.displayName || "" });
  };

  const handleHangup = (lineId = null) => {
    webphoneManager.hangupCall(lineId);
    if (lines.length <= 1) {
      webphoneManager.setDialNumber("");
    }
  };

  const toggleMute = () => {
    webphoneManager.toggleMute();
  };

  const toggleHold = () => {
    webphoneManager.toggleHold();
  };

  // Clear call flip status banner, DTMF & biometrics popovers whenever call ends or transitions back to Idle
  useEffect(() => {
    if (callStatus !== "InCall") {
      setCallFlipBusy(false);
      setCallFlipNotice(null);
      setIsKeypadOpen(false);
      setDtmfInput("");
      setIsBiometricOpen(false);
      setBioVerifyResult(null);
      setBioFeedback(null);
      setBioCaptureMode(null);
      setBioContactStatus(null);
      setHelpPopoverOpen(false);
      if (activeHelpRequest?.id) {
        const reqIdToClose = activeHelpRequest.id;
        setActiveHelpRequest(null);
        try {
          const proto = window.location.protocol;
          const tenantId =
            (typeof window !== "undefined" && (localStorage.getItem("active_tenant_id") || localStorage.getItem("selected_tenant_id"))) ||
            currentUser?.tenant_id ||
            "tenant-default";
          fetch(`${proto}//${backendHost}/api/workspace/help-request/${encodeURIComponent(reqIdToClose)}/resolve`, {
            method: "POST",
            credentials: "include",
            headers: { "X-Tenant-ID": String(tenantId), "X-User-ID": String(currentUser?.id || myExt || "") }
          }).catch(() => {});
        } catch (e) {}
      }
      if (bioAbortRef.current) {
        try {
          bioAbortRef.current.abort();
        } catch (e) {}
        bioAbortRef.current = null;
      }
      if (callFlipTimerRef.current) {
        clearTimeout(callFlipTimerRef.current);
        callFlipTimerRef.current = null;
      }
    }
  }, [callStatus]);

  // Load PBX Voice Biometrics enabled state once (and refresh when tab becomes visible)
  useEffect(() => {
    if (!canVoiceBiometricsRead || !backendHost) return;
    let cancelled = false;
    const fetchBioCfg = async () => {
      try {
        const proto = window.location.protocol;
        const tenantId =
          (typeof window !== "undefined" && (localStorage.getItem("active_tenant_id") || localStorage.getItem("selected_tenant_id"))) ||
          currentUser?.tenant_id ||
          "tenant-default";
        const res = await fetch(`${proto}//${backendHost}/api/settings/voice-biometrics`, {
          credentials: "include",
          headers: { "X-Tenant-ID": String(tenantId) }
        });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!cancelled) {
          setVoiceBiometricsEnabled(Boolean(data?.enabled));
        }
      } catch (e) {}
    };
    fetchBioCfg();
    return () => {
      cancelled = true;
    };
  }, [backendHost, canVoiceBiometricsRead, isWebphoneScreenActive, currentUser?.tenant_id]);

  // Fetch caller's enrolled voiceprint status once when call enters InCall (or after saving contact)
  const refreshCallerVoiceprintStatus = async (targetPhone = remoteNumber) => {
    const cleanPhone = String(targetPhone || "").trim();
    if (!cleanPhone || !voiceBiometricsEnabled || !canVoiceBiometricsRead) return null;
    try {
      const proto = window.location.protocol;
      const tenantId =
        (typeof window !== "undefined" && (localStorage.getItem("active_tenant_id") || localStorage.getItem("selected_tenant_id"))) ||
        currentUser?.tenant_id ||
        "tenant-default";
      const res = await fetch(
        `${proto}//${backendHost}/api/contacts/${encodeURIComponent(cleanPhone)}/voiceprint/status`,
        {
          credentials: "include",
          headers: { "X-Tenant-ID": String(tenantId) }
        }
      );
      if (!res.ok) return null;
      const data = await res.json();
      setBioContactStatus(data);
      return data;
    } catch (e) {
      return null;
    }
  };

  useEffect(() => {
    if (callStatus === "InCall" && remoteNumber && voiceBiometricsEnabled && canVoiceBiometricsRead) {
      refreshCallerVoiceprintStatus(remoteNumber);
    }
  }, [callStatus, remoteNumber, voiceBiometricsEnabled, canVoiceBiometricsRead, contacts.length]);

  useEffect(() => {
    return () => {
      if (bioAbortRef.current) {
        try {
          bioAbortRef.current.abort();
        } catch (e) {}
      }
    };
  }, []);

  const handleCancelBiometricCapture = () => {
    if (bioAbortRef.current) {
      try {
        bioAbortRef.current.abort();
      } catch (e) {}
      bioAbortRef.current = null;
    }
    setBioCaptureMode(null);
  };

  const handleCaptureVoiceprint = async (mode = "enroll") => {
    if (callStatus !== "InCall" || bioCaptureMode) return;
    const cleanPhone = String(remoteNumber || "").trim();
    if (!cleanPhone) {
      setBioFeedback({ ok: false, text: "Aktif çağrı numarası belirlenemedi." });
      return;
    }
    const remoteStream = webphoneManager.getActiveRemoteStream();
    if (!remoteStream) {
      setBioFeedback({ ok: false, text: "Aktif müşteri ses akışı henüz hazır değil." });
      return;
    }

    const controller = new AbortController();
    bioAbortRef.current = controller;
    const targetMs = mode === "enroll" ? 4000 : 3500;
    setBioCaptureMode(mode);
    setBioFeedback(null);
    setBioVerifyResult(null);
    setBioProgress({ pct: 0, speechMs: 0, targetSpeechMs: targetMs, isSpeaking: false, level: 0 });

    try {
      const captured = await captureVoiceprintFromStream(remoteStream, {
        targetSpeechMs: targetMs,
        maxWaitMs: 18000,
        signal: controller.signal,
        onProgress: (p) => setBioProgress(p)
      });

      const proto = window.location.protocol;
      const tenantId =
        (typeof window !== "undefined" && (localStorage.getItem("active_tenant_id") || localStorage.getItem("selected_tenant_id"))) ||
        currentUser?.tenant_id ||
        "tenant-default";

      if (mode === "enroll") {
        const res = await fetch(
          `${proto}//${backendHost}/api/contacts/${encodeURIComponent(cleanPhone)}/voiceprint/register`,
          {
            method: "POST",
            credentials: "include",
            headers: {
              "Content-Type": "application/json",
              "X-Tenant-ID": String(tenantId)
            },
            body: JSON.stringify({
              audio_wav_b64: captured.audioWavBase64,
              speech_ms: captured.speechMs
            })
          }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setBioFeedback({ ok: false, text: data?.detail || "Ses izi kaydedilemedi." });
        } else {
          setBioFeedback({
            ok: true,
            text: data?.message || "Müşterinin biyometrik ses izi güvenli şekilde kaydedildi."
          });
          await refreshCallerVoiceprintStatus(cleanPhone);
        }
      } else {
        const res = await fetch(`${proto}//${backendHost}/api/calls/active/biometrics/verify`, {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            "X-Tenant-ID": String(tenantId)
          },
          body: JSON.stringify({
            call_id: String(activeCallId || wpState?.activeSipCallId || activeLine?.sipCallId || ""),
            caller_number: cleanPhone,
            audio_wav_b64: captured.audioWavBase64,
            spoof_score: captured.spoofScore
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setBioFeedback({ ok: false, text: data?.detail || "Ses doğrulaması yapılamadı." });
        } else {
          setBioVerifyResult(data);
        }
      }
    } catch (err) {
      if (err?.message && !String(err.message).includes("iptal")) {
        setBioFeedback({ ok: false, text: err.message });
      }
    } finally {
      bioAbortRef.current = null;
      setBioCaptureMode(null);
    }
  };

  // Poll lightweight active-call status on OTHER devices while THIS client is Idle
  useEffect(() => {
    if (!canCallFlip || callStatus !== "Idle" || !isWebphoneScreenActive) {
      setOtherDeviceCall(null);
      return;
    }
    let cancelled = false;
    const pollOtherDevice = async () => {
      try {
        const proto = window.location.protocol;
        const userId = currentUser?.id || myExt;
        const extParam = myExt ? `?extension=${encodeURIComponent(String(myExt))}` : "";
        const res = await fetch(`${proto}//${backendHost}/api/calls/my-active-flip-status${extParam}`, {
          credentials: "include",
          headers: { "X-User-ID": String(userId) }
        });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!cancelled) {
          if (data && data.has_active_call && data.allowed !== false) {
            setOtherDeviceCall(data);
          } else {
            setOtherDeviceCall(null);
          }
        }
      } catch (e) {}
    };
    pollOtherDevice();
    const timer = setInterval(pollOtherDevice, 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [canCallFlip, callStatus, isWebphoneScreenActive, backendHost, currentUser?.id, myExt]);

  const handleTriggerCallFlip = async () => {
    if (!canCallFlip || callStatus !== "InCall" || callFlipBusy) return;
    setCallFlipBusy(true);
    setCallFlipNotice(null);
    const res = await webphoneManager.triggerCallFlip(activeCallId || "");
    setCallFlipBusy(false);
    setCallFlipNotice({
      ok: Boolean(res?.ok),
      text: res?.message || (res?.ok ? "Diğer cihazlarınız çalıyor..." : "Cihaz değiştirme başlatılamadı.")
    });
    if (callFlipTimerRef.current) clearTimeout(callFlipTimerRef.current);
    callFlipTimerRef.current = setTimeout(() => {
      setCallFlipNotice(null);
    }, res?.ok ? 25000 : 5000);
  };

  const handlePullCallToThisDevice = async () => {
    if (!canCallFlip || callStatus !== "Idle") return;
    await webphoneManager.pullCallFlip();
  };

  const formatLocalDateTimeInput = (dt) => {
    const pad = (n) => String(n).padStart(2, "0");
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  };

  const applyCallbackPreset = (presetKey) => {
    const now = new Date();
    const target = new Date(now.getTime());
    if (presetKey === "30m") target.setMinutes(target.getMinutes() + 30);
    else if (presetKey === "1h") target.setHours(target.getHours() + 1);
    else if (presetKey === "3h") target.setHours(target.getHours() + 3);
    else if (presetKey === "tom10") {
      target.setDate(target.getDate() + 1);
      target.setHours(10, 0, 0, 0);
    } else if (presetKey === "tom14") {
      target.setDate(target.getDate() + 1);
      target.setHours(14, 0, 0, 0);
    }
    setAcwCallbackAt(formatLocalDateTimeInput(target));
    emitSmartAcwActivity("typing", true, { hasUnsavedNote: true });
  };

  const handleScheduleAcwCallback = async () => {
    const snap = lastActiveCallSnapshotRef.current || {};
    const phone = String(acwWrapUp.remoteNumber || remoteNumber || snap.remoteNumber || "").trim();
    const name = String(acwWrapUp.displayName || resolvedDisplayName || snap.displayName || "").trim();
    if (!phone || !acwCallbackAt) return false;
    setAcwCallbackBusy(true);
    setAcwCallbackSavedMsg("");
    try {
      const proto = window.location.protocol;
      const tenantId =
        (typeof window !== "undefined" && (localStorage.getItem("active_tenant_id") || localStorage.getItem("selected_tenant_id"))) ||
        currentUser?.tenant_id ||
        "tenant-default";
      const scheduledIso = new Date(acwCallbackAt).toISOString();
      const res = await fetch(`${proto}//${backendHost}/api/workspace/callbacks`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Tenant-ID": String(tenantId),
          "X-User-ID": String(currentUser?.id || myExt || ""),
          "X-User-Extension": String(myExt || "")
        },
        body: JSON.stringify({
          customer_phone: phone,
          customer_name: name,
          scheduled_at: scheduledIso,
          assigned_user_id: acwCallbackAssign === "team" ? "__team__" : String(currentUser?.id || ""),
          assigned_user_name:
            acwCallbackAssign === "team"
              ? "Kuyruk / Ekip Havuzu"
              : String(currentUser?.full_name || currentUser?.username || myExt || "Temsilci"),
          assigned_extension: acwCallbackAssign === "team" ? "" : String(myExt || ""),
          priority: acwCallbackPriority,
          note: String(callNote || "").trim() || `ACW geri arama planı (${selectedDisposition || "Tekrar Aranacak"})`
        })
      });
      if (res.ok) {
        setAcwCallbackSavedMsg(
          acwCallbackAssign === "team"
            ? "Geri arama kuyruk/ekip havuzuna planlandı."
            : "Geri arama sizin adınıza planlandı; vakti gelince hatırlatma açılacak."
        );
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("REFRESH_NOTIFICATIONS"));
        }
        return true;
      }
      return false;
    } catch (e) {
      return false;
    } finally {
      setAcwCallbackBusy(false);
    }
  };

  const handleSendHelpRequest = async (reasonOverride = null) => {
    if (callStatus !== "InCall" || helpBusy) return;
    const chosenReason = String(reasonOverride || helpReason || "Canlı Süpervizör Desteği").trim();
    setHelpBusy(true);
    try {
      const proto = window.location.protocol;
      const tenantId =
        (typeof window !== "undefined" && (localStorage.getItem("active_tenant_id") || localStorage.getItem("selected_tenant_id"))) ||
        currentUser?.tenant_id ||
        "tenant-default";
      const res = await fetch(`${proto}//${backendHost}/api/workspace/help-request`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Tenant-ID": String(tenantId),
          "X-User-ID": String(currentUser?.id || myExt || ""),
          "X-User-Extension": String(myExt || "")
        },
        body: JSON.stringify({
          call_id: String(activeCallId || wpState?.activeSipCallId || activeLine?.sipCallId || "active"),
          agent_ext: String(myExt || ""),
          agent_name: String(currentUser?.full_name || currentUser?.username || myExt || "Temsilci"),
          caller_number: String(remoteNumber || ""),
          caller_name: String(resolvedDisplayName || ""),
          queue_name: String(queueName || rawQueueName || ""),
          reason: chosenReason,
          note: String(helpNote || "").trim()
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.help_request?.id) {
        setActiveHelpRequest({ id: data.help_request.id, reason: chosenReason });
        setHelpPopoverOpen(false);
        setHelpNote("");
      }
    } catch (e) {
    } finally {
      setHelpBusy(false);
    }
  };

  const handleCancelHelpRequest = async () => {
    if (!activeHelpRequest?.id) return;
    const idToCancel = activeHelpRequest.id;
    setActiveHelpRequest(null);
    setHelpPopoverOpen(false);
    try {
      const proto = window.location.protocol;
      const tenantId =
        (typeof window !== "undefined" && (localStorage.getItem("active_tenant_id") || localStorage.getItem("selected_tenant_id"))) ||
        currentUser?.tenant_id ||
        "tenant-default";
      await fetch(`${proto}//${backendHost}/api/workspace/help-request/${encodeURIComponent(idToCancel)}/resolve`, {
        method: "POST",
        credentials: "include",
        headers: { "X-Tenant-ID": String(tenantId), "X-User-ID": String(currentUser?.id || myExt || "") }
      });
    } catch (e) {}
  };

  const handleFinishAcwWrapUp = (forceBypassDisposition = false) => {
    if (!forceBypassDisposition && acwWrapUp.active && acwWrapUp.requireDisposition && !selectedDisposition) {
      setDispositionRequiredWarn(true);
      return;
    }
    setDispositionRequiredWarn(false);
    stopNoteDictation();
    emitSmartAcwActivity("saved", false, { hasUnsavedNote: false });
    setAcwWrapUp((prev) => ({ ...prev, active: false, remaining: 0, smartHold: false, smartMode: "" }));
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("FINISH_AGENT_ACW"));
    }
  };

  const handleSaveCallDispositionAndNote = async (codeOverride = null, opts = {}) => {
    const topicToSave = codeOverride !== null ? codeOverride : selectedDisposition;
    if (codeOverride !== null) {
      setSelectedDisposition(codeOverride);
      setDispositionRequiredWarn(false);
      // Auto-open quick callback planner when agent selects a callback-style disposition
      if (/tekrar|geri\s*ara|callback|randevu/i.test(String(codeOverride))) {
        setAcwCallbackOpen(true);
        if (!acwCallbackAt) {
          applyCallbackPreset("1h");
        }
      }
    }
    if (opts?.finishAcw && acwWrapUp.active && acwWrapUp.requireDisposition && !topicToSave) {
      setDispositionRequiredWarn(true);
      return;
    }
    // If agent filled a scheduled callback date inside ACW and hasn't saved it yet, save it automatically alongside the note
    if (opts?.finishAcw && acwCallbackOpen && acwCallbackAt && !acwCallbackSavedMsg) {
      await handleScheduleAcwCallback();
    }
    const snap = lastActiveCallSnapshotRef.current || {};
    const targetCallId =
      activeCallId || acwWrapUp.callId || snap.callId || "active-call";
    const effRemote = remoteNumber || acwWrapUp.remoteNumber || snap.remoteNumber || "";

    if (typeof window !== "undefined" && topicToSave) {
      window.dispatchEvent(
        new CustomEvent("CALL_DISPOSITION_SELECTED", { detail: { code: topicToSave, callId: targetCallId } })
      );
    }

    try {
      const protocol = window.location.protocol;
      const res = await fetch(`${protocol}//${backendHost}/api/calls/${encodeURIComponent(targetCallId)}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topicToSave || "",
          notes: callNote || "",
          remote_number: effRemote,
          extension: myExt
        })
      });
      const resData = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCallNotification({
          type: "error",
          message: resData?.detail || `Görüşme notu kaydedilemedi (HTTP ${res.status}).`
        });
        return;
      }
      setNoteSaved(true);
      emitSmartAcwActivity("saved", false, { hasUnsavedNote: false });
      setTimeout(() => setNoteSaved(false), 2500);
      fetchContactsAndDirectory();
      if (opts?.finishAcw) {
        handleFinishAcwWrapUp(true);
      }
    } catch (e) {
      console.error("Not kaydedilemedi:", e);
      setCallNotification({
        type: "error",
        message: "Görüşme notu kaydedilirken bağlantı hatası oluştu."
      });
    }
  };

  const handleSaveContact = async () => {
    if (!newContact.firstName.trim() || !newContact.lastName.trim()) {
      setContactError("Lütfen Ad ve Soyad alanlarını doldurun.");
      return;
    }
    setSavingContact(true);
    setContactError("");
    const phoneToSave = (remoteNumber || dialNumber || "").trim();
    try {
      const protocol = window.location.protocol;
      const res = await fetch(`${protocol}//${backendHost}/api/contacts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          first_name: newContact.firstName.trim(),
          last_name: newContact.lastName.trim(),
          phone_number: phoneToSave,
          email: newContact.email.trim() || null
        })
      });
      if (res.ok) {
        await fetchContactsAndDirectory();
        window.dispatchEvent(new CustomEvent("CONTACTS_UPDATED"));
        setIsAddContactOpen(false);
      } else {
        const errData = await res.json();
        setContactError(errData.detail || "Kayıt eklenirken bir hata oluştu.");
      }
    } catch (err) {
      console.error("Contact save error:", err);
      setContactError("Bağlantı hatası oluştu.");
    } finally {
      setSavingContact(false);
    }
  };

  // Support dialing from Rehber / Hızlı Arama even while already in a call (automatically opens 2nd line)
  useEffect(() => {
    if (pendingDial) {
      const numToDial = String(pendingDial);
      webphoneManager.setDialNumber(numToDial);
      if (isRegistered) {
        setPendingDial(null);
        const match = findContactByPhone(numToDial, contacts, directory);
        setTimeout(() => webphoneManager.makeCall(numToDial, { displayName: match?.displayName || "" }), 80);
      }
    }
  }, [pendingDial, isRegistered]);

  const activePhoneNum = callStatus !== "Idle" ? (remoteNumber || dialNumber) : dialNumber;
  const matchedContact = findContactByPhone(activePhoneNum, contacts, directory);
  const resolvedDisplayName =
    matchedContact?.displayName || (remoteDisplayName && remoteDisplayName !== activePhoneNum ? remoteDisplayName : "");
  const resolvedIsInternal = Boolean(
    matchedContact?.isInternal || (activePhoneNum && String(activePhoneNum).length <= 5 && resolvedDisplayName)
  );
  const displayPhoneNum =
    callStatus !== "Idle" && maskPhoneNumbers ? maskPhoneLast4(activePhoneNum, true) : activePhoneNum;

  useEffect(() => {
    if (callStatus === "InCall" || callStatus === "Calling" || callStatus === "Ringing") {
      lastActiveCallSnapshotRef.current = {
        callId: activeCallId || lastActiveCallSnapshotRef.current?.callId || null,
        remoteNumber: activePhoneNum || "",
        displayName: resolvedDisplayName || "",
        queueName: queueName || "",
        isQueueCall: Boolean(isQueueCall || queueName || rawQueueName),
        rawQueueName: rawQueueName || queueName || "",
        queueAcwTime: queueAcwTime ?? null,
        queueRequireDisposition: Boolean(wpState?.queueRequireDisposition),
        duration: callDuration || 0,
        isInternal: resolvedIsInternal
      };
    }
  }, [callStatus, activeCallId, activePhoneNum, resolvedDisplayName, queueName, isQueueCall, rawQueueName, queueAcwTime, wpState?.queueRequireDisposition, callDuration, resolvedIsInternal]);

  const inCallLinesCount = lines.filter((l) => l.callStatus === "InCall").length;
  const hasMultipleLines = lines.length >= 2;

  const resolveLineLabel = (line) => {
    const m = findContactByPhone(line.remoteNumber, contacts, directory);
    const name = m?.displayName || line.remoteDisplayName || "";
    const num = maskPhoneNumbers ? maskPhoneLast4(line.remoteNumber, true) : line.remoteNumber;
    const qName = line.queueName || "";
    return { name, num, qName };
  };

  // Filtered directory + contacts for idle quick-dial panel
  const combinedQuickDirectory = [
    ...directory
      .filter((d) => d.type === "user" && d.extension !== String(currentUser?.extension))
      .map((d) => ({
        id: `dir-${d.extension}`,
        name: d.full_name || d.name || `Dahili ${d.extension}`,
        number: String(d.extension),
        isInternal: true,
        isOnline: Boolean(d.is_registered),
        callState: d.call_state || (d.is_registered ? "online" : "offline")
      })),
    ...contacts.slice(0, 15).map((c) => ({
      id: `cnt-${c.id}`,
      name: `${c.first_name || ""} ${c.last_name || ""}`.trim() || c.phone_number,
      number: String(c.phone_number || ""),
      isInternal: false,
      isOnline: false,
      callState: null
    }))
  ].filter((item) => {
    if (!quickSearch.trim()) return true;
    const q = quickSearch.toLowerCase();
    return item.name.toLowerCase().includes(q) || item.number.toLowerCase().includes(q);
  });

  const isIncomingFocusMode =
    callStatus === "Ringing" && !lines.some((l) => l.callStatus === "InCall");
  const hideLeftDialpad = callStatus !== "Idle";

  useEffect(() => {
    if (callStatus === "Idle") {
      setIsKeypadOpen(false);
      setDtmfInput("");
    }
  }, [callStatus]);

  return (
    <div className="w-full h-full p-4 lg:p-6 overflow-hidden flex flex-col relative">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-full">
        {/* Left Column: Sleek Dialpad (kept mounted with CSS hidden while hideLeftDialpad so mobile WebView :first-child/:nth-child(2) & in-call keypad work reliably) */}
        <div
          data-aida-dialpad-col="1"
          className={
            hideLeftDialpad
              ? "hidden"
              : "lg:col-span-4 xl:col-span-4 flex flex-col gap-4 h-full overflow-y-auto hide-scrollbar"
          }
        >
          <div
            className={`p-5 bg-white dark:bg-slate-900 border ${borderLight} rounded-3xl shadow-sm flex flex-col items-center justify-between flex-1`}
          >
            {wpState.duplicateTabBlocked && (
              <div className="w-full mb-3 p-3 rounded-2xl border border-amber-300/80 dark:border-amber-700/60 bg-amber-50/90 dark:bg-amber-950/35 text-xs flex flex-col gap-2">
                <div className="flex items-start gap-2 text-amber-800 dark:text-amber-200 font-bold">
                  <ShieldAlert size={15} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  <span>
                    Web Telefon başka bir tarayıcı sekmesinde zaten aktif ({wpState.openTabsCount || 2} sekme açık). Sekme çakışmasını önlemek için bu sekme beklemede.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => webphoneManager.takeOverFromOtherTab()}
                  className={`w-full py-1.5 px-3 rounded-xl text-[11px] font-extrabold text-white transition cursor-pointer ${bg} ${hover}`}
                >
                  Web Telefonu Bu Sekmeye Al
                </button>
              </div>
            )}

            {wpState.remoteRefreshNotice && (
              <div className={`w-full mb-3 p-3 rounded-2xl border text-xs font-bold flex items-center gap-2 ${lightBg} ${text} ${borderLight}`}>
                <RefreshCw size={14} className="animate-spin shrink-0" />
                <span>{wpState.remoteRefreshNotice}</span>
              </div>
            )}

            {callNotification && (
              <div
                className={`w-full mb-3 p-3 rounded-2xl border text-xs font-semibold flex items-start justify-between gap-2 animate-in fade-in duration-200 ${
                  (typeof callNotification === "string" || callNotification.type === "info")
                    ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300"
                    : "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60 text-rose-600 dark:text-rose-400"
                }`}
              >
                <span>{typeof callNotification === "string" ? callNotification : callNotification.message}</span>
                <button
                  type="button"
                  onClick={() => setCallNotification(null)}
                  className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            )}

            {/* Digital Number Screen with Backspace */}
            <div className="w-full">
              <div className="flex items-center justify-between gap-2 mb-2 px-1">
                <button
                  type="button"
                  onClick={() => webphoneManager.openDiagnosticsModal()}
                  title="Web Telefon Sistem Kontrolü & Sorun Giderme Ekranını Aç"
                  className="inline-flex items-center gap-1.5 min-w-0 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white transition cursor-pointer"
                >
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${
                      callStatus !== "Idle"
                        ? "bg-emerald-500 animate-pulse"
                        : isRegistered && (!wpState.healthReport || wpState.healthReport.criticalCount === 0)
                        ? "bg-emerald-500"
                        : "bg-rose-500 animate-ping"
                    }`}
                  />
                  <span className="truncate whitespace-nowrap">
                    {isConferenceActive
                      ? `Konferans (${lines.length} Hat)`
                      : callStatus === "InCall"
                      ? "Görüşme Aktif"
                      : callStatus === "Calling"
                      ? "Aranıyor..."
                      : callStatus === "Ringing"
                      ? "Gelen Çağrı..."
                      : isRegistered
                      ? `Web Telefon Hazır (${currentUser?.extension || "1000"})`
                      : "Bağlantı / Sistem Kontrolü"}
                  </span>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      typeof window !== "undefined" &&
                      window.dispatchEvent(new CustomEvent("OPEN_WEBPHONE_PIP", { detail: { toggle: true } }))
                    }
                    aria-label="Yüzer Pencere (Her Zaman Üstte)"
                    title="Yüzer Pencere (PiP): Başka sekme veya uygulamaya (Excel, CRM vb.) geçerken Web Telefonu ekranın üstünde sabit tut"
                    className="h-7 w-7 rounded-lg border bg-slate-50 border-slate-200/80 text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-400 dark:hover:text-white flex items-center justify-center shrink-0 transition-all cursor-pointer"
                  >
                    <PictureInPicture2 size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => webphoneManager.setAutoAnswerConfig(!wpState.autoAnswerEnabled)}
                    aria-label={
                      wpState.autoAnswerEnabled
                        ? `Otomatik Cevaplama Açık (${wpState.autoAnswerDelaySec ?? 1} sn)`
                        : "Otomatik Cevaplama Kapalı"
                    }
                    title={
                      wpState.autoAnswerEnabled
                        ? `Otomatik Cevaplama AÇIK (${wpState.autoAnswerDelaySec ?? 1} sn) — Kapatmak için tıklayın`
                        : "Otomatik Cevaplama KAPALI — Gelen çağrıları kulaklıkta otomatik açmak için tıklayın"
                    }
                    className={`h-7 w-7 rounded-lg border flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                      wpState.autoAnswerEnabled
                        ? `${bg} text-white border-transparent shadow-sm`
                        : "bg-slate-50 border-slate-200/80 text-slate-400 hover:text-slate-600 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-500"
                    }`}
                  >
                    <PhoneCall size={13} />
                  </button>
                  {canNoiseSuppression && (
                    <button
                      type="button"
                      onClick={cycleNoiseMode}
                      aria-label={`Gürültü Engelleme: ${getNoiseModeLabel(noiseSuppressionMode)}`}
                      title={`Gürültü Engelleme: ${getNoiseModeLabel(noiseSuppressionMode)} (Değiştirmek için tıklayın)`}
                      className={`h-7 w-7 rounded-lg border flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                        noiseSuppressionMode === "ai_ultra" || noiseSuppressionMode === "ai"
                          ? `${lightBg} ${text} ${borderLight}`
                          : noiseSuppressionMode === "standard"
                          ? "bg-slate-100 border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300"
                          : "bg-slate-50 border-slate-200/70 text-slate-400 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-500"
                      }`}
                    >
                      <Sparkles size={13} />
                    </button>
                  )}
                  {wpState.hidSupported && (
                    <button
                      type="button"
                      disabled={wpState.hidConnecting}
                      onClick={() => {
                        if (wpState.hidConnected) {
                          webphoneManager.disconnectHidHeadset();
                        } else {
                          webphoneManager.connectHidHeadset();
                        }
                      }}
                      aria-label={
                        wpState.hidConnected
                          ? `USB Kulaklık Bağlı: ${wpState.hidDeviceName}`
                          : "USB Kulaklık (HID) Bağla"
                      }
                      title={
                        wpState.hidConnected
                          ? `USB Kulaklık Bağlı: ${wpState.hidDeviceName} (Fiziksel Aç/Kapa & Mute Tuşları Aktif — Bağlantıyı kesmek için tıklayın)`
                          : "USB Kulaklık Fiziksel Tuş Desteği (Jabra, Poly, EPOS, Yealink, Logitech) — Bağlamak için tıklayın"
                      }
                      className={`h-7 w-7 rounded-lg border flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                        wpState.hidConnected
                          ? `${bg} text-white border-transparent shadow-sm`
                          : "bg-slate-50 border-slate-200/80 text-slate-400 hover:text-slate-600 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-500"
                      }`}
                    >
                      <Headphones size={13} />
                    </button>
                  )}
                  {dialNumber && (
                    <button
                      type="button"
                      onClick={() => setDialNumber("")}
                      className="text-[10px] font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                    >
                      Temizle
                    </button>
                  )}
                </div>
              </div>

              <div className="relative flex items-center bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl px-3.5 py-2.5">
                <input
                  ref={inputRef}
                  type="text"
                  value={dialNumber}
                  onChange={(e) => setDialNumber(e.target.value.replace(/[^0-9*#+]/g, ""))}
                  onKeyDown={(e) => e.key === "Enter" && dialNumber && handleCall(dialNumber)}
                  placeholder={callStatus !== "Idle" ? "2. Hat İçin Numara..." : "Numara veya Dahili..."}
                  className="w-full text-center text-base xl:text-lg font-mono font-extrabold tracking-wider text-slate-800 dark:text-white bg-transparent border-none outline-none focus:ring-0 placeholder:text-slate-400 dark:placeholder:text-slate-600 placeholder:font-sans placeholder:text-xs xl:placeholder:text-sm placeholder:font-semibold"
                  autoFocus
                />
                {dialNumber && (
                  <button
                    type="button"
                    onMouseDown={startBackspaceHold}
                    onMouseUp={stopBackspaceHold}
                    onMouseLeave={stopBackspaceHold}
                    onTouchStart={(e) => {
                      e.preventDefault();
                      startBackspaceHold();
                    }}
                    onTouchEnd={stopBackspaceHold}
                    onTouchCancel={stopBackspaceHold}
                    onClick={(e) => {
                      if (e.detail === 0) handleBackspace();
                    }}
                    title="Sil (Basılı tutarak hızlı silin)"
                    className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700/60 transition-colors shrink-0 select-none"
                  >
                    <Delete size={18} />
                  </button>
                )}
              </div>

              {matchedContact && dialNumber && (
                <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-1.5 flex items-center justify-center gap-1">
                  <UserCheck size={13} />
                  {matchedContact.displayName}
                </p>
              )}
            </div>

            {/* Keypad Grid */}
            <div className="grid grid-cols-3 gap-3.5 w-full my-4 px-2">
              {[
                { digit: "1", sub: "" },
                { digit: "2", sub: "ABC" },
                { digit: "3", sub: "DEF" },
                { digit: "4", sub: "GHI" },
                { digit: "5", sub: "JKL" },
                { digit: "6", sub: "MNO" },
                { digit: "7", sub: "PQRS" },
                { digit: "8", sub: "TUV" },
                { digit: "9", sub: "WXYZ" },
                { digit: "*", sub: "" },
                { digit: "0", sub: "+" },
                { digit: "#", sub: "" }
              ].map(({ digit, sub }) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => {
                    handleDial(digit);
                    inputRef.current?.focus();
                  }}
                  className={`h-14 rounded-2xl bg-slate-50/90 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700 flex flex-col items-center justify-center transition-all duration-150 active:scale-95 border ${borderLight}`}
                >
                  <span className="text-lg font-extrabold text-slate-800 dark:text-slate-100 leading-none">
                    {digit}
                  </span>
                  {sub && (
                    <span className="text-[8px] font-bold tracking-widest text-slate-400 dark:text-slate-500 mt-0.5">
                      {sub}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {/* Primary Call Button */}
            <div className="w-full pt-1">
              <button
                type="button"
                onClick={() => (callStatus === "Ringing" ? handleAnswerCall() : handleCall(dialNumber))}
                disabled={!dialNumber && callStatus !== "Ringing"}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 disabled:opacity-45 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-md shadow-emerald-500/20 transition-all active:scale-98"
              >
                <Phone size={18} className="fill-current" />
                <span>
                  {callStatus === "Ringing"
                    ? "Gelen Çağrıyı Yanıtla"
                    : callStatus !== "Idle"
                    ? "Yeni Hat Ara"
                    : "Çağrı Başlat"}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Active Call Workspace OR Idle Quick-Access Workspace */}
        <div
          className={
            isIncomingFocusMode
              ? "lg:col-span-12 xl:col-span-12 max-w-3xl w-full mx-auto h-full flex flex-col gap-4 overflow-hidden"
              : hideLeftDialpad
              ? "lg:col-span-12 xl:col-span-12 h-full flex flex-col gap-4 overflow-hidden"
              : "lg:col-span-8 xl:col-span-8 h-full flex flex-col gap-4 overflow-hidden"
          }
        >
          {hideLeftDialpad && callNotification && (
            <div
              className={`w-full p-3 rounded-2xl border text-xs font-semibold flex items-start justify-between gap-2 shrink-0 animate-in fade-in duration-200 ${
                (typeof callNotification === "string" || callNotification.type === "info")
                  ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300"
                  : "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60 text-rose-600 dark:text-rose-400"
              }`}
            >
              <span>{typeof callNotification === "string" ? callNotification : callNotification.message}</span>
              <button
                type="button"
                onClick={() => setCallNotification(null)}
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
          )}
          {/* Active Call On Another Device Banner — 1-Click Direct Pull */}
          {canCallFlip && callStatus === "Idle" && otherDeviceCall?.has_active_call && (
            <div
              className={`shrink-0 p-3.5 rounded-2xl border ${borderLight} ${lightBg} shadow-sm flex flex-wrap items-center justify-between gap-3`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className={`h-9 w-9 rounded-xl ${bg} text-white flex items-center justify-center shrink-0`}>
                  <ArrowLeftRight size={17} className="animate-pulse" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-[10px] font-black uppercase tracking-wide ${text}`}>
                      Başka Cihazınızda Aktif Görüşme Var
                    </span>
                    {otherDeviceCall.device_label && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/80 dark:bg-slate-900/70 text-slate-700 dark:text-slate-200 border border-slate-200/70 dark:border-slate-700">
                        {otherDeviceCall.device_label}
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate mt-0.5">
                    {otherDeviceCall.peer_name
                      ? `${otherDeviceCall.peer_name} (${maskPhoneLast4(otherDeviceCall.peer_number || "", maskPhoneNumbers)})`
                      : maskPhoneLast4(otherDeviceCall.peer_number || "Aktif Çağrı", maskPhoneNumbers)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handlePullCallToThisDevice}
                className={`px-3.5 py-2 rounded-xl ${bg} ${hover} text-white font-extrabold text-xs flex items-center gap-1.5 shrink-0 shadow-sm transition-all active:scale-95`}
                title={`Görüşmeyi kesintisiz bu cihaza al (${otherDeviceCall.call_flip_code || "*11"})`}
              >
                <ArrowLeftRight size={14} />
                Bu Cihaza Al
              </button>
            </div>
          )}

          {/* Group Ringing Visual Alert Banner */}
          {Array.isArray(wpState.groupRingingCalls) && wpState.groupRingingCalls.some((rc) => rc && rc.visual_alert !== false) && (
            <div className="shrink-0 space-y-2">
              {wpState.groupRingingCalls.filter((rc) => rc && rc.visual_alert !== false).map((rc) => {
                const rcCallerMasked = maskPhoneLast4(rc.caller_number || "Bilinmeyen", maskPhoneNumbers);
                const rcCallerDisplay = rc.caller_name
                  ? `${rc.caller_name} (${rcCallerMasked})`
                  : rcCallerMasked || "Bilinmeyen Numara";
                return (
                  <div
                    key={`${rc.ringing_extension}_${rc.caller_number}`}
                    className="p-4 rounded-2xl border-2 border-amber-400 dark:border-amber-500/80 bg-amber-50/90 dark:bg-amber-950/40 shadow-md flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="h-10 w-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                        <PhoneIncoming size={18} className="animate-bounce" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-500 text-white">
                            Grubunda Çağrı Var
                          </span>
                          {rc.group_name && (
                            <span className="text-xs font-bold text-amber-800 dark:text-amber-300">
                              • {rc.group_name}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-4 text-xs">
                          <span className="text-slate-700 dark:text-slate-200">
                            <strong>Çalan Dahili:</strong> {rc.ringing_extension}
                          </span>
                          <span className="font-mono font-bold text-amber-700 dark:text-amber-300">
                            {rcCallerDisplay}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => webphoneManager.pickupGroupCall(rc)}
                      className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-extrabold text-xs flex items-center gap-1.5 shrink-0"
                    >
                      <Phone size={14} />
                      Çağrıyı Çek ({rc.ringing_extension})
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {callStatus === "Idle" ? (
            /* IDLE STATE WORKSPACE: Post-Call ACW Wrap-Up Card (only during ACW) OR Recent Calls & Quick Directory (only in pure Idle/standby mode) */
            <div className={`flex flex-col gap-4 h-full ${acwWrapUp.active ? "overflow-y-auto" : "overflow-hidden"}`}>
              {acwWrapUp.active ? (
                <div
                  className={`flex-1 min-h-0 p-5 bg-white dark:bg-slate-900 border-2 ${border} rounded-3xl shadow-md flex flex-col gap-4 animate-in fade-in slide-in-from-top-2 duration-200`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className={`w-11 h-11 rounded-2xl ${lightBg} ${text} flex items-center justify-center shrink-0`}>
                        <Clock size={22} className="animate-pulse" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${acwWrapUp.awaitingDisposition ? "bg-rose-600 text-white" : `${bg} text-white`}`}>
                            <span className="h-1.5 w-1.5 rounded-full bg-white animate-ping" />
                            {acwWrapUp.awaitingDisposition
                              ? `Süre Doldu • Sonuç Kodu Bekleniyor (+${formatDuration(acwWrapUp.overtimeSec || 0)})`
                              : `Çağrı Sonrası İşlem (ACW) • ${formatDuration(acwWrapUp.remaining)}`}
                          </span>
                          {acwWrapUp.smartHold && (
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                                acwWrapUp.smartMode === "dictating"
                                  ? "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800"
                                  : `${lightBg} ${text} ${borderLight}`
                              }`}
                              title="Not yazma / dikte bitene kadar yeni kuyruk çağrısı bağlanmaz"
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full animate-pulse ${
                                  acwWrapUp.smartMode === "dictating" ? "bg-rose-500" : bg
                                }`}
                              />
                              {acwWrapUp.smartMode === "dictating"
                                ? "Dikte Aktif • Çağrı Bekletiliyor"
                                : acwWrapUp.smartMode === "ai_note"
                                ? "AI Not Hazırlanıyor • Çağrı Bekletiliyor"
                                : "Not Yazılıyor • Çağrı Bekletiliyor"}
                              {typeof acwWrapUp.smartMaxRemaining === "number" && (
                                <span className="font-mono opacity-80">
                                  ({formatDuration(acwWrapUp.smartMaxRemaining)})
                                </span>
                              )}
                            </span>
                          )}
                          {acwWrapUp.queueName && (
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${lightBg} ${text} ${borderLight}`}>
                              Kuyruk: {acwWrapUp.queueName}
                            </span>
                          )}
                          <span className="text-[10px] font-bold text-slate-400">
                            Görüşme Süresi: {formatDuration(acwWrapUp.duration)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5 mt-1 flex-wrap">
                          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                            {acwWrapUp.displayName || (maskPhoneNumbers ? maskPhoneLast4(acwWrapUp.remoteNumber, true) : acwWrapUp.remoteNumber) || "Son Görüşme"}
                          </h3>
                          {acwWrapUp.displayName && acwWrapUp.remoteNumber && (
                            <span className="text-xs font-mono font-semibold text-slate-400">
                              {maskPhoneNumbers ? maskPhoneLast4(acwWrapUp.remoteNumber, true) : acwWrapUp.remoteNumber}
                            </span>
                          )}
                          {!maskPhoneNumbers && acwWrapUp.remoteNumber && (
                            <button
                              type="button"
                              onClick={() =>
                                window.dispatchEvent(
                                  new CustomEvent("OPEN_CUSTOMER_360", {
                                    detail: {
                                      phone: acwWrapUp.remoteNumber,
                                      name: acwWrapUp.displayName || ""
                                    }
                                  })
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-[10px] font-extrabold transition-all cursor-pointer"
                            >
                              <Sparkles size={11} />
                              360° Kart
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleFinishAcwWrapUp(false)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white text-xs font-bold flex items-center gap-1 transition-all"
                      title="Not yazmadan ACW süresini bitir ve Müsait duruma geç"
                    >
                      <X size={14} />
                      ACW Kapat
                    </button>
                  </div>

                  {/* Shared Disposition, AI Note Assistant & Dictation Note Bar in Post-Call ACW Mode */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex-1 min-h-0 flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-extrabold text-slate-400 uppercase flex items-center gap-1 mr-1">
                          <Tag size={11} />
                          Sonuç Kodu:
                          {acwWrapUp.requireDisposition && (
                            <span className="ml-1 px-1.5 py-0.2 rounded-md bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 text-[9px] font-black">
                              Zorunlu
                            </span>
                          )}
                        </span>
                        {dispositionCodes.map((code) => (
                          <button
                            key={code}
                            type="button"
                            onClick={() => {
                              emitSmartAcwActivity("typing", true, { hasUnsavedNote: true });
                              handleSaveCallDispositionAndNote(code);
                            }}
                            className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                              selectedDisposition === code
                                ? `${bg} text-white ${border}`
                                : dispositionRequiredWarn
                                ? "bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700 animate-pulse"
                                : "bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300"
                            }`}
                          >
                            {code}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            const next = !acwCallbackOpen;
                            setAcwCallbackOpen(next);
                            if (next) {
                              emitSmartAcwActivity("typing", true, { hasUnsavedNote: true });
                              if (!acwCallbackAt) applyCallbackPreset("1h");
                            }
                          }}
                          className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border flex items-center gap-1 transition-all cursor-pointer ${
                            acwCallbackOpen || acwCallbackSavedMsg
                              ? `${lightBg} ${text} ${borderLight}`
                              : "bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300"
                          }`}
                          title="Müşteri için tarih/saat seçerek planlı geri arama oluştur"
                        >
                          <Calendar size={12} />
                          <span>{acwCallbackSavedMsg ? "Geri Arama Planlandı ✓" : "Geri Arama Planla"}</span>
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        {canAiNoteAssistant && (
                          <button
                            type="button"
                            onClick={() => handleGenerateAiNote(acwWrapUp.callId)}
                            disabled={aiNoteLoading}
                            className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold border flex items-center gap-1.5 transition-all cursor-pointer ${lightBg} ${text} ${borderLight} disabled:opacity-50`}
                            title="Görüşme konuşmalarından yapay zeka ile otomatik not ve sonuç kodu çıkar"
                          >
                            {aiNoteLoading ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                            <span>{aiNoteLoading ? "AI Not Çıkarıyor..." : "AI Not Çıkar"}</span>
                          </button>
                        )}
                        {noteSaved && (
                          <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                            <Check size={13} />
                            Kaydedildi
                          </span>
                        )}
                      </div>
                    </div>

                    {dispositionRequiredWarn && !selectedDisposition && (
                      <div className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-[11px] font-bold text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
                        <span>Bu kuyrukta sonuç kodu zorunludur. Lütfen ACW&apos;den çıkmadan önce yukarıdan bir sonuç kodu seçin.</span>
                        <button type="button" onClick={() => setDispositionRequiredWarn(false)} className="opacity-70 hover:opacity-100">
                          <X size={12} />
                        </button>
                      </div>
                    )}

                    {/* Inline Quick Scheduled Callback Card inside ACW */}
                    {acwCallbackOpen && (
                      <div className={`p-3 rounded-2xl border ${borderLight} ${lightBg} space-y-2.5 animate-in fade-in duration-150`}>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <Calendar size={14} className={text} />
                            <span className={`text-[11px] font-extrabold uppercase tracking-wide ${text}`}>
                              Planlı Geri Arama Oluştur
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setAcwCallbackOpen(false)}
                            className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                          >
                            <X size={13} />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {[
                            { k: "30m", lbl: "+30 dk" },
                            { k: "1h", lbl: "+1 Saat" },
                            { k: "3h", lbl: "+3 Saat" },
                            { k: "tom10", lbl: "Yarın 10:00" },
                            { k: "tom14", lbl: "Yarın 14:00" }
                          ].map((p) => (
                            <button
                              key={p.k}
                              type="button"
                              onClick={() => applyCallbackPreset(p.k)}
                              className="px-2 py-1 rounded-lg bg-white/90 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200 hover:opacity-85 cursor-pointer"
                            >
                              {p.lbl}
                            </button>
                          ))}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="datetime-local"
                            value={acwCallbackAt}
                            onChange={(e) => {
                              setAcwCallbackAt(e.target.value);
                              emitSmartAcwActivity("typing", true, { hasUnsavedNote: true });
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-800 dark:text-white focus:outline-none"
                          />
                          <select
                            value={acwCallbackAssign}
                            onChange={(e) => setAcwCallbackAssign(e.target.value)}
                            className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-800 dark:text-white focus:outline-none"
                          >
                            <option value="self">Bana Ata ({currentUser?.full_name || myExt || "Ben"})</option>
                            <option value="team">Kuyruğa / Ekip Havuzuna Ata</option>
                          </select>
                          <div className="flex items-center gap-1.5">
                            <select
                              value={acwCallbackPriority}
                              onChange={(e) => setAcwCallbackPriority(e.target.value)}
                              className="flex-1 px-2 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-800 dark:text-white focus:outline-none"
                            >
                              <option value="normal">Normal</option>
                              <option value="high">Yüksek</option>
                              <option value="urgent">Acil</option>
                            </select>
                            <button
                              type="button"
                              disabled={!acwCallbackAt || acwCallbackBusy}
                              onClick={handleScheduleAcwCallback}
                              className={`px-3 py-1.5 rounded-xl ${bg} ${hover} text-white text-[11px] font-extrabold shrink-0 disabled:opacity-50 cursor-pointer`}
                            >
                              {acwCallbackBusy ? "..." : "Planla"}
                            </button>
                          </div>
                        </div>

                        {acwCallbackSavedMsg && (
                          <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                            <Check size={13} />
                            <span>{acwCallbackSavedMsg}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {aiNoteError && (
                      <div className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-[11px] font-semibold text-amber-700 dark:text-amber-300 flex items-center justify-between gap-2">
                        <span>{aiNoteError}</span>
                        <button type="button" onClick={() => setAiNoteError("")} className="opacity-70 hover:opacity-100">
                          <X size={12} />
                        </button>
                      </div>
                    )}

                    {aiNoteSuggestion?.note && (
                      <div className={`p-2.5 rounded-xl border ${borderLight} ${lightBg} flex flex-wrap items-center justify-between gap-2`}>
                        <div className="flex items-start gap-2 min-w-0 flex-1">
                          <Sparkles size={14} className={`${text} shrink-0 mt-0.5`} />
                          <div className="text-xs text-slate-700 dark:text-slate-200 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                              <span className={`text-[10px] font-extrabold uppercase ${text}`}>AI Not Önerisi</span>
                              {aiNoteSuggestion.provider && (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-white/80 dark:bg-slate-900/80 text-slate-500 border border-slate-200/70 dark:border-slate-700">
                                  {aiNoteSuggestion.provider.toUpperCase()} {aiNoteSuggestion.model ? `• ${aiNoteSuggestion.model}` : ""}
                                </span>
                              )}
                            </div>
                            <p className="font-medium leading-snug">{aiNoteSuggestion.note}</p>
                          </div>
                        </div>
                        {callNote !== aiNoteSuggestion.note && (
                          <button
                            type="button"
                            onClick={() => {
                              setCallNote(aiNoteSuggestion.note);
                              if (aiNoteSuggestion.disposition) {
                                setSelectedDisposition(aiNoteSuggestion.disposition);
                              }
                            }}
                            className={`px-2.5 py-1 rounded-lg ${bg} ${hover} text-white text-[10px] font-extrabold shrink-0`}
                          >
                            Not Alanına Uygula
                          </button>
                        )}
                      </div>
                    )}

                    <div className="flex-1 min-h-0 flex flex-col gap-2.5">
                      <textarea
                        ref={noteInputRef}
                        value={callNote}
                        onClick={() => emitSmartAcwActivity("typing", true, { hasUnsavedNote: Boolean(String(callNote || "").trim()) })}
                        onChange={(e) => handleNoteTextChange(e.target.value)}
                        onKeyDown={(e) => {
                          if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                            e.preventDefault();
                            handleSaveCallDispositionAndNote(null, { finishAcw: true });
                          }
                        }}
                        placeholder="Çağrı sonrası görüşme notunu yazın veya mikrofonla dikte edin..."
                        className="w-full flex-1 min-h-[140px] p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 text-xs font-medium text-slate-800 dark:text-white leading-relaxed resize-none focus:outline-none focus:ring-2 focus:ring-slate-300 dark:focus:ring-slate-600"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
                        <div className="flex items-center gap-2">
                          {canVoiceDictation && (
                            <button
                              type="button"
                              onClick={toggleNoteDictation}
                              title={isDictatingNote ? "Sesli Dikteyi Durdur" : "Sesle Not Yaz (Dikte - Türkçe)"}
                              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                                isDictatingNote
                                  ? "bg-rose-600 text-white animate-pulse shadow-xs"
                                  : "bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700"
                              }`}
                            >
                              {isDictatingNote ? <MicOff size={14} /> : <Mic size={14} />}
                              <span>{isDictatingNote ? "Dikteyi Durdur" : "Sesle Dikte Et"}</span>
                            </button>
                          )}
                          <span className="text-[10px] font-medium text-slate-400 hidden sm:inline">
                            Ctrl+Enter ile kaydedip müsait olabilirsiniz
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleSaveCallDispositionAndNote()}
                            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 transition-all cursor-pointer"
                          >
                            <Save size={13} />
                            Kaydet
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveCallDispositionAndNote(null, { finishAcw: true })}
                            className={`px-4 py-2 rounded-xl ${bg} ${hover} text-white text-xs font-extrabold flex items-center gap-1.5 shrink-0 shadow-xs transition-all cursor-pointer`}
                            title="Notu kaydet ve ACW süresini tamamlayıp Müsait duruma geç"
                          >
                            <Check size={14} />
                            Kaydet &amp; Müsait Ol
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 flex-1 overflow-hidden">
                {/* Recent Calls Card */}
              <div
                className={`p-4 2xl:p-5 bg-white dark:bg-slate-900 border ${borderLight} rounded-3xl shadow-sm flex flex-col overflow-hidden min-w-0`}
              >
                <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <div className={`p-2 rounded-xl ${lightBg} ${text}`}>
                      <Clock size={16} />
                    </div>
                    <div>
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-white">
                        Son Görüşmeler
                      </h3>
                      <p className="text-[10px] text-slate-400">Tek tıkla numarayı tekrar arayın</p>
                    </div>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                  {recentCalls.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center py-10 text-slate-400 text-xs">
                      Henüz kayıtlı görüşme geçmişi bulunmuyor.
                    </div>
                  ) : (
                    recentCalls.map((c) => {
                      const isOutbound = c.caller_number === myExt && c.callee_number && c.callee_number !== myExt;
                      const rawNum = isOutbound
                        ? (c.redial_number || c.callee_number)
                        : (c.caller_number || c.redial_number || c.callee_number || "");
                      const m = findContactByPhone(rawNum, contacts, directory);
                      const shownNum = maskPhoneNumbers ? maskPhoneLast4(rawNum, true) : rawNum;
                      const stLower = String(c.status || "").toLowerCase();
                      const isMissed =
                        stLower === "missed" ||
                        stLower === "no_answer" ||
                        stLower === "busy" ||
                        stLower === "cancelled" ||
                        stLower === "failed" ||
                        stLower === "blocked" ||
                        stLower === "rejected_limit";
                      const isDirectMissed = !isOutbound && isMissed && !c.is_queue_call;
                      const outboundFailedLabel =
                        isOutbound && isMissed
                          ? stLower === "busy"
                            ? "Meşgul"
                            : stLower === "cancelled"
                            ? "İptal"
                            : stLower === "failed" || stLower === "blocked" || stLower === "rejected_limit"
                            ? "Başarısız"
                            : "Yanıtsız"
                          : "";
                      const talkSecs = !isMissed
                        ? Math.max(0, Number(c.talk_duration ?? c.duration_talk ?? 0) || 0)
                        : 0;
                      const talkLabel =
                        talkSecs >= 60
                          ? `${Math.floor(talkSecs / 60)} dk ${talkSecs % 60} sn`
                          : talkSecs > 0
                          ? `${talkSecs} sn`
                          : "";
                      const rawTime = String(c.start_time || "");
                      const utcTimeStr = rawTime
                        ? /[Zz]|[+-]\d{2}:?\d{2}$/.test(rawTime)
                          ? rawTime
                          : `${rawTime}Z`
                        : "";
                      return (
                        <div
                          key={c.id}
                          className={`p-2.5 2xl:p-3 rounded-2xl border flex items-center justify-between gap-2 transition-all min-w-0 ${
                            isDirectMissed
                              ? "bg-rose-50/70 dark:bg-rose-950/25 border-rose-200/90 dark:border-rose-800/60 hover:border-rose-300 dark:hover:border-rose-700"
                              : "bg-slate-50/80 dark:bg-slate-800/50 border-slate-200/60 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 flex-1 min-w-0 overflow-hidden">
                            <div
                              className={`relative h-8 w-8 2xl:h-9 2xl:w-9 rounded-xl flex items-center justify-center shrink-0 ${
                                isMissed
                                  ? "bg-rose-100 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400"
                                  : `${lightBg} ${text}`
                              }`}
                            >
                              {isMissed ? (
                                <PhoneMissed size={15} />
                              ) : isOutbound ? (
                                <PhoneOutgoing size={15} />
                              ) : (
                                <PhoneIncoming size={15} />
                              )}
                              {isDirectMissed && (
                                <span
                                  className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-900 animate-pulse"
                                  title="Doğrudan Cevapsız Çağrı"
                                />
                              )}
                            </div>
                            <div className="flex-1 min-w-0 overflow-hidden">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <p
                                  className={`text-xs font-extrabold truncate min-w-0 ${
                                    isDirectMissed
                                      ? "text-rose-700 dark:text-rose-300"
                                      : "text-slate-800 dark:text-white"
                                  }`}
                                >
                                  {m?.displayName || (!isOutbound && c.caller_name) || shownNum || "Bilinmeyen"}
                                </p>
                                {isDirectMissed && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase bg-rose-100 text-rose-600 dark:bg-rose-900/50 dark:text-rose-300 border border-rose-200 dark:border-rose-800 shrink-0 whitespace-nowrap">
                                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                                    Cevapsız
                                  </span>
                                )}
                                {outboundFailedLabel && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70 shrink-0 whitespace-nowrap">
                                    {outboundFailedLabel}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-slate-400 font-mono min-w-0 overflow-hidden">
                                <span className="truncate">{shownNum}</span>
                                {talkLabel && (
                                  <span
                                    title={`Konuşma süresi: ${talkLabel}`}
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-md text-[9px] font-sans font-bold bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0 whitespace-nowrap"
                                  >
                                    <Clock size={9} />
                                    {talkLabel}
                                  </span>
                                )}
                                {utcTimeStr && (
                                  <span className="shrink-0 whitespace-nowrap">
                                    •{" "}
                                    {new Date(utcTimeStr).toLocaleTimeString("tr-TR", {
                                      timeZone: "Europe/Istanbul",
                                      hour: "2-digit",
                                      minute: "2-digit"
                                    })}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {rawNum && (
                            <button
                              type="button"
                              onClick={() => {
                                setDialNumber(rawNum);
                                handleCall(rawNum);
                              }}
                              className={`h-8 px-2.5 2xl:px-3 rounded-xl ${bg} ${hover} text-white text-[11px] font-bold flex items-center gap-1.5 shrink-0 transition-all cursor-pointer`}
                              title="Hemen Ara"
                            >
                              <Phone size={12} className="fill-current" />
                              <span className="hidden 2xl:inline">Ara</span>
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Quick Internal Directory & Contacts Card */}
              <div
                className={`p-4 2xl:p-5 bg-white dark:bg-slate-900 border ${borderLight} rounded-3xl shadow-sm flex flex-col overflow-hidden min-w-0`}
              >
                <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <div className={`p-2 rounded-xl ${lightBg} ${text}`}>
                      <Users size={16} />
                    </div>
                    <div>
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-white">
                        Hızlı Rehber &amp; Dahililer
                      </h3>
                      <p className="text-[10px] text-slate-400">Dahili aboneler ve kayıtlı kişiler</p>
                    </div>
                  </div>
                </div>

                <div className="relative mb-3">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={quickSearch}
                    onChange={(e) => setQuickSearch(e.target.value)}
                    placeholder="İsim veya numara ara..."
                    className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none"
                  />
                </div>

                <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                  {combinedQuickDirectory.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center py-10 text-slate-400 text-xs">
                      Eşleşen kişi veya dahili bulunamadı.
                    </div>
                  ) : (
                    combinedQuickDirectory.map((item) => (
                      <div
                        key={item.id}
                        className="p-2.5 rounded-2xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800 flex items-center justify-between gap-2 hover:border-slate-300 dark:hover:border-slate-700 transition-all min-w-0"
                      >
                        <div className="flex items-center gap-2.5 flex-1 min-w-0 overflow-hidden">
                          <div className="relative h-8 w-8 rounded-xl bg-slate-200/80 dark:bg-slate-700 flex items-center justify-center text-xs font-extrabold text-slate-700 dark:text-slate-200 shrink-0">
                            {item.name.charAt(0).toUpperCase()}
                            {item.isInternal && (
                              <span
                                className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white dark:border-slate-900 ${
                                  item.callState === "ringing"
                                    ? "bg-amber-500 animate-pulse"
                                    : item.callState === "busy"
                                    ? "bg-rose-500"
                                    : item.callState === "online" || item.isOnline
                                    ? "bg-emerald-500"
                                    : "bg-slate-400"
                                }`}
                              />
                            )}
                          </div>
                          <div className="flex-1 min-w-0 overflow-hidden">
                            <p className="text-xs font-bold text-slate-800 dark:text-white truncate">{item.name}</p>
                            <div className="flex items-center gap-1.5 mt-0.5 min-w-0 overflow-hidden">
                              <span className="text-[10px] font-mono text-slate-400 truncate">
                                {item.isInternal ? `Dahili ${item.number}` : item.number}
                              </span>
                              {item.isInternal && (
                                <span
                                  className={`px-1.5 py-0.2 rounded-full text-[9px] font-bold border shrink-0 whitespace-nowrap ${
                                    item.callState === "ringing"
                                      ? "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400 border-amber-200 dark:border-amber-500/20"
                                      : item.callState === "busy"
                                      ? "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400 border-rose-200 dark:border-rose-500/20"
                                      : item.callState === "online" || item.isOnline
                                      ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20"
                                      : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                                  }`}
                                >
                                  {item.callState === "ringing"
                                    ? "Çalıyor"
                                    : item.callState === "busy"
                                    ? "Meşgul"
                                    : item.callState === "online" || item.isOnline
                                    ? "Müsait"
                                    : "Çevrimdışı"}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setDialNumber(item.number);
                            handleCall(item.number);
                          }}
                          title="Hemen Ara"
                          className={`h-8 px-2.5 2xl:px-3 rounded-xl ${bg} ${hover} text-white text-[11px] font-bold flex items-center gap-1.5 shrink-0 transition-all cursor-pointer`}
                        >
                          <Phone size={12} className="fill-current" />
                          <span className="hidden 2xl:inline">Ara</span>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
              </div>
              )}
            </div>
          ) : (
            /* ACTIVE CALL WORKSPACE */
            <div className="flex flex-col h-full gap-3.5 overflow-y-auto">
              {/* Show Multi-Line Bar ONLY when 2+ lines exist or "+ Yeni Hat" is toggled */}
              {(hasMultipleLines || isNewCallOpen) && (
                <div
                  className={`p-3.5 bg-white dark:bg-slate-900 border ${borderLight} rounded-2xl shadow-sm flex flex-col gap-3 shrink-0`}
                >
                  {hasMultipleLines && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Aktif Hatlar ({lines.length})
                        </span>
                        {isConferenceActive && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                            <Radio size={12} className="animate-pulse" />
                            Konferans Birleştirildi
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => webphoneManager.swapLines()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                        >
                          <ArrowLeftRight size={14} />
                          Hat Değiştir
                        </button>

                        {canTransfer && (
                          <button
                            type="button"
                            onClick={() => webphoneManager.completeAttendedTransfer()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-violet-600 hover:bg-violet-500 text-white"
                          >
                            <PhoneForwarded size={14} />
                            Transferi Tamamla
                          </button>
                        )}

                        {inCallLinesCount >= 2 && canConference && (
                          <button
                            type="button"
                            onClick={() =>
                              isConferenceActive ? webphoneManager.stopConference() : webphoneManager.startConference()
                            }
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white ${
                              isConferenceActive ? "bg-amber-600" : "bg-emerald-600"
                            }`}
                          >
                            <GitMerge size={14} />
                            {isConferenceActive ? "Konferansı Ayır" : "Konferansta Birleştir"}
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {isNewCallOpen && (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newCallInput}
                        onChange={(e) => setNewCallInput(e.target.value.replace(/[^0-9*#+]/g, ""))}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && newCallInput.trim()) {
                            handleCall(newCallInput.trim());
                            setNewCallInput("");
                            setIsNewCallOpen(false);
                          }
                        }}
                        placeholder="2. hat için dahili veya telefon numarası girin..."
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono font-bold text-slate-800 dark:text-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newCallInput.trim()) return;
                          handleCall(newCallInput.trim());
                          setNewCallInput("");
                          setIsNewCallOpen(false);
                        }}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5"
                      >
                        <Phone size={13} />
                        Ara
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsNewCallOpen(false)}
                        className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  )}

                  {hasMultipleLines && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {lines.map((line) => {
                        const isSelected = line.id === activeLineId;
                        const isWaitingRing = line.callStatus === "Ringing";
                        const { name, num, qName } = resolveLineLabel(line);
                        return (
                          <div
                            key={line.id}
                            onClick={() => webphoneManager.switchLine(line.id)}
                            className={`cursor-pointer p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                              isWaitingRing
                                ? "border-amber-400 bg-amber-50/70 dark:border-amber-500/70 dark:bg-amber-950/30 shadow-sm"
                                : isSelected
                                ? "border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/20"
                                : "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
                            }`}
                          >
                            <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                              <span className="text-[10px] font-extrabold text-slate-500">
                                Hat {line.lineNumber}
                              </span>
                              {isWaitingRing && (
                                <span className="px-1.5 py-0.5 rounded-md text-[9px] font-extrabold bg-amber-500 text-white animate-pulse">
                                  2. Çağrı
                                </span>
                              )}
                              {qName && (
                                <span className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold ${lightBg} ${text} border ${borderLight}`}>
                                  {qName}
                                </span>
                              )}
                              <span className="font-bold text-xs text-slate-800 dark:text-white truncate">
                                {name ? `${name} (${num})` : num}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {isWaitingRing && (
                                <button
                                  type="button"
                                  title="Aktif görüşmeyi beklet ve 2. çağrıyı cevapla"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    webphoneManager.answerCall(line.id);
                                  }}
                                  className="h-7 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-extrabold flex items-center gap-1 shadow-sm"
                                >
                                  <Phone size={12} />
                                  <span>Cevapla</span>
                                </button>
                              )}
                              {(!isWaitingRing || canRejectCall) && (
                                <button
                                  type="button"
                                  title={isWaitingRing ? "2. Çağrıyı Reddet" : "Hattı Kapat"}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleHangup(line.id);
                                  }}
                                  className="h-7 w-7 rounded-lg bg-rose-50 hover:bg-rose-500 text-rose-600 hover:text-white flex items-center justify-center"
                                >
                                  <PhoneOff size={13} />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Main Active Call Card */}
              {callStatus === "Ringing" ? (
                /* CENTERED HERO RINGING CARD: Clean centered caller identity + Answer/Reject buttons without empty void */
                <div className="flex-1 min-h-[380px] p-8 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-sm flex flex-col items-center justify-center text-center gap-5 animate-in fade-in duration-200">
                  {/* Pulsing Ringing Icon */}
                  <div className="relative flex items-center justify-center">
                    <span className="absolute inset-0 rounded-3xl bg-amber-400/25 animate-ping" />
                    <div className="relative w-20 h-20 rounded-3xl bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400 flex items-center justify-center shadow-sm">
                      <Phone size={34} className="animate-bounce" />
                    </div>
                  </div>

                  {/* Status & Context Badges */}
                  <div className="flex items-center justify-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
                      <span className="h-1.5 w-1.5 rounded-full bg-current animate-ping" />
                      Gelen Çağrı...
                    </span>
                    {queueName && (
                      <span
                        className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-extrabold border ${lightBg} ${text} ${borderLight}`}
                      >
                        Kuyruk: {queueName}
                      </span>
                    )}
                    {(matchedContact?.is_vip || String(remoteDisplayName || "").toUpperCase().includes("[VIP]")) && (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-500/25 dark:text-amber-300 dark:border-amber-500/50 shadow-sm">
                        <Crown size={12} />
                        <span>VIP Müşteri</span>
                      </span>
                    )}
                    {(activeLine?.isCallFlipRing ||
                      String(remoteDisplayName || "").toLowerCase().startsWith("cihaz degistir:")) && (
                      <span
                        className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-extrabold border ${lightBg} ${text} ${borderLight} animate-pulse`}
                      >
                        <ArrowLeftRight size={12} />
                        Cihaz Değiştir
                      </span>
                    )}
                    {resolvedDisplayName && (
                      <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        {resolvedIsInternal ? "Dahili Abone" : "Kayıtlı Kişi"}
                      </span>
                    )}
                  </div>

                  {/* Caller Identity */}
                  <div className="flex flex-col items-center gap-1.5">
                    <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                      {resolvedDisplayName || displayPhoneNum}
                    </h2>
                    {resolvedDisplayName && (
                      <p className="text-base font-mono font-semibold text-slate-400">
                        {displayPhoneNum}
                      </p>
                    )}

                    {/* Quick Action Pills */}
                    <div className="flex items-center justify-center gap-2 mt-2 flex-wrap">
                      {!resolvedDisplayName && canSaveContact && (
                        <button
                          type="button"
                          onClick={() => {
                            setNewContact({ firstName: "", lastName: "", email: "" });
                            setContactError("");
                            setIsAddContactOpen(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition-all cursor-pointer"
                        >
                          <UserPlus size={13} />
                          Rehbere Ekle
                        </button>
                      )}
                      {!maskPhoneNumbers && remoteNumber && (
                        <button
                          type="button"
                          onClick={() =>
                            window.dispatchEvent(
                              new CustomEvent("OPEN_CUSTOMER_360", {
                                detail: { phone: remoteNumber, name: resolvedDisplayName || "" },
                              })
                            )
                          }
                          title="Müşteri 360° Tüm Kanal Geçmişini Aç (Alt+C)"
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border ${lightBg} ${text} ${borderLight} text-xs font-extrabold transition-all cursor-pointer`}
                        >
                          <span>360° Kart</span>
                        </button>
                      )}
                      {canCtiScreenPop && userCtiConfig?.enabled !== false && userCtiConfig?.screen_pop_url && (
                        <button
                          type="button"
                          onClick={() => webphoneManager.triggerCtiScreenPop(null, "manual", true)}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl ${bg} ${hover} text-white text-xs font-bold shadow-sm transition-all cursor-pointer`}
                          title={userCtiConfig.open_mode === "iframe" ? "Müşteri CRM ekranını gömülü panelde aç" : "Müşteri CRM ekranını yeni sekmede aç"}
                        >
                          <ExternalLink size={13} />
                          {userCtiConfig.crm_name
                            ? `${userCtiConfig.crm_name} Aç (${userCtiConfig.open_mode === "iframe" ? "Gömülü" : "2. Sekme"})`
                            : `Müşteri CRM Aç (${userCtiConfig.open_mode === "iframe" ? "Gömülü" : "2. Sekme"})`}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Same-Day Repeat Caller Alert on Ringing */}
                  {Number(wpState.todayRepeatCount || 0) >= Number(wpState.repeatCallerThreshold || 2) && (
                    <div className="w-full max-w-xl mx-auto px-4 py-2.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/70 flex items-center justify-center gap-2 text-xs font-extrabold text-amber-800 dark:text-amber-200 animate-pulse">
                      <AlertTriangle size={16} className="text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>Tekrar Arayan Müşteri! Bu numara bugün {wpState.todayRepeatCount}. kez arıyor.</span>
                    </div>
                  )}

                  {/* Queue Call Script Preview on Ringing */}
                  {wpState.queueCallScriptEnabled && String(wpState.queueCallScriptText || "").trim() && (
                    <div className={`w-full max-w-xl mx-auto p-3.5 rounded-2xl border ${borderLight} ${lightBg} text-left space-y-1.5`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className={`inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider ${text}`}>
                          <FileText size={12} />
                          Konuşma Metni {wpState.rawQueueName ? `• ${wpState.rawQueueName}` : ""}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed max-h-28 overflow-y-auto">
                        {(() => {
                          const nowD = new Date();
                          const custLabel = resolvedDisplayName || "Değerli Müşterimiz";
                          const phoneLabel = maskPhoneNumbers ? maskPhoneLast4(remoteNumber || "", true) : (remoteNumber || "");
                          const qLabel = wpState.rawQueueName || queueName || "";
                          const agLabel = currentUser?.full_name || currentUser?.name || currentUser?.extension || "Temsilci";
                          return String(wpState.queueCallScriptText || "")
                            .replace(/\{musteri_adi\}/gi, custLabel)
                            .replace(/\{telefon\}/gi, phoneLabel)
                            .replace(/\{kuyruk\}/gi, qLabel)
                            .replace(/\{temsilci\}/gi, agLabel)
                            .replace(/\{tarih\}/gi, nowD.toLocaleDateString("tr-TR"))
                            .replace(/\{saat\}/gi, nowD.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }));
                        })()}
                      </p>
                    </div>
                  )}

                  {/* Centered Answer & Reject Buttons */}
                  <div className="flex items-center justify-center gap-4 pt-3 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleAnswerCall()}
                      className="h-12 min-w-[164px] px-8 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-600 active:scale-[0.98] text-white font-extrabold text-sm flex items-center justify-center gap-2.5 shadow-lg shadow-emerald-500/25 transition-all cursor-pointer"
                    >
                      <Phone size={18} className="fill-current" />
                      Yanıtla
                    </button>
                    {canRejectCall && (
                      <button
                        type="button"
                        onClick={() => handleHangup()}
                        className="h-12 min-w-[164px] px-8 py-3 rounded-2xl bg-rose-600 hover:bg-rose-500 active:scale-[0.98] text-white font-extrabold text-sm flex items-center justify-center gap-2.5 shadow-lg shadow-rose-500/25 transition-all cursor-pointer"
                      >
                        <PhoneOff size={18} />
                        Reddet
                      </button>
                    )}
                  </div>
                </div>
              ) : (
              <div
                className="p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-sm flex flex-col gap-4 flex-1 min-h-0"
              >
                {/* Header Row: Caller Identity + Live Duration & Primary Hangup */}
                <div className="flex flex-wrap items-center justify-between gap-4 shrink-0">
                  {/* Caller Info */}
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                        callStatus === "InCall"
                          ? "bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400"
                          : "bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400"
                      }`}
                    >
                      <Phone
                        size={24}
                        className={callStatus === "Calling" ? "animate-bounce" : ""}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                            callStatus === "InCall"
                              ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400"
                              : "bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400"
                          }`}
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-current animate-ping" />
                          {callStatus === "InCall"
                            ? isOnHold
                              ? "Beklemede"
                              : "Görüşme Aktif"
                            : "Aranıyor..."}
                        </span>
                        {queueName && (
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${lightBg} ${text} ${borderLight}`}
                          >
                            Kuyruk: {queueName}
                          </span>
                        )}
                        {(matchedContact?.is_vip || String(remoteDisplayName || "").toUpperCase().includes("[VIP]")) && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-500/25 dark:text-amber-300 dark:border-amber-500/50 shadow-sm">
                            <Crown size={11} />
                            <span>VIP Müşteri</span>
                          </span>
                        )}
                        {callStatus === "InCall" && callFlipNotice && (
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                              callFlipNotice.ok
                                ? `${lightBg} ${text} ${borderLight} animate-pulse`
                                : "bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800"
                            }`}
                          >
                            <ArrowLeftRight size={11} />
                            {callFlipNotice.text}
                          </span>
                        )}
                        {callStatus === "InCall" && isRecordingPaused && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-700 border border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40 animate-pulse">
                            <ShieldAlert size={12} />
                            KVKK: Ses Kaydı Maskeleniyor
                          </span>
                        )}
                        {resolvedDisplayName && (
                          <span className="text-[10px] font-bold text-slate-400">
                            {resolvedIsInternal ? "Dahili Abone" : "Kayıtlı Kişi"}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5 mt-1 flex-wrap">
                        <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                          {resolvedDisplayName || displayPhoneNum}
                        </h2>
                        {resolvedDisplayName && (
                          <span className="text-sm font-mono font-semibold text-slate-400">
                            {displayPhoneNum}
                          </span>
                        )}
                        {!resolvedDisplayName && canSaveContact && (
                          <button
                            type="button"
                            onClick={() => {
                              setNewContact({ firstName: "", lastName: "", email: "" });
                              setContactError("");
                              setIsAddContactOpen(true);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold transition-all cursor-pointer"
                          >
                            <UserPlus size={13} />
                            Rehbere Ekle
                          </button>
                        )}
                        {!maskPhoneNumbers && remoteNumber && (
                          <button
                            type="button"
                            onClick={() =>
                              window.dispatchEvent(
                                new CustomEvent("OPEN_CUSTOMER_360", {
                                  detail: { phone: remoteNumber, name: resolvedDisplayName || "" },
                                })
                              )
                            }
                            title="Müşteri 360° Tüm Kanal Geçmişini Aç (Alt+C)"
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border ${lightBg} ${text} ${borderLight} text-[11px] font-extrabold transition-all cursor-pointer`}
                          >
                            <span>360° Kart</span>
                          </button>
                        )}
                        {canCtiScreenPop && userCtiConfig?.enabled !== false && userCtiConfig?.screen_pop_url && (
                          <button
                            type="button"
                            onClick={() => webphoneManager.triggerCtiScreenPop(null, "manual", true)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg ${bg} ${hover} text-white text-[11px] font-bold shadow-sm transition-all cursor-pointer`}
                            title={userCtiConfig.open_mode === "iframe" ? "Müşteri CRM ekranını gömülü panelde aç" : "Müşteri CRM ekranını yeni sekmede aç"}
                          >
                            <ExternalLink size={13} />
                            {userCtiConfig.crm_name
                              ? `${userCtiConfig.crm_name} Aç (${userCtiConfig.open_mode === "iframe" ? "Gömülü" : "2. Sekme"})`
                              : `Müşteri CRM Aç (${userCtiConfig.open_mode === "iframe" ? "Gömülü" : "2. Sekme"})`}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right Side: Prominent Live Call Timer + Primary Hangup Button */}
                  <div className="flex items-center gap-2.5 shrink-0">
                    {callStatus === "InCall" && (() => {
                      const mcdOn = Boolean(wpState.queueMaxCallDurationEnabled) && Number(wpState.queueMaxCallDurationSec || 0) > 0;
                      const mcdRem = mcdOn ? Math.max(0, Number(wpState.queueMaxCallDurationSec) - Number(callDuration || 0)) : null;
                      const mcdWarn = mcdOn && Number(wpState.queueMaxCallDurationWarnSec ?? 60) > 0 && mcdRem <= Number(wpState.queueMaxCallDurationWarnSec ?? 60);
                      return (
                        <>
                          <CallQualityIcon quality={wpState.callQuality} variant="surface" />
                          <div className={`h-11 px-4 rounded-2xl border flex items-center gap-2 ${
                            mcdWarn
                              ? "bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-700 animate-pulse"
                              : "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200/80 dark:border-emerald-800/60"
                          }`}>
                            <span className={`h-2 w-2 rounded-full animate-pulse ${mcdWarn ? "bg-rose-600" : "bg-emerald-500"}`} />
                            <span className={`font-mono text-base font-black tabular-nums ${mcdWarn ? "text-rose-700 dark:text-rose-300" : "text-emerald-700 dark:text-emerald-300"}`}>
                              {formatDuration(callDuration)}
                            </span>
                            {mcdOn && (
                              <span className={`text-[10px] font-bold font-mono ${mcdWarn ? "text-rose-600 dark:text-rose-300" : "text-emerald-600/80 dark:text-emerald-400/80"}`}>
                                / {formatDuration(Number(wpState.queueMaxCallDurationSec))}
                              </span>
                            )}
                          </div>
                        </>
                      );
                    })()}
                    <button
                      type="button"
                      onClick={() => handleHangup()}
                      title="Çağrıyı Sonlandır"
                      className="h-11 px-5 rounded-2xl bg-rose-600 hover:bg-rose-500 active:scale-[0.98] text-white font-extrabold text-xs flex items-center gap-2 shadow-md shadow-rose-500/20 transition-all cursor-pointer"
                    >
                      <PhoneOff size={16} />
                      <span>Sonlandır</span>
                    </button>
                  </div>
                </div>

                {/* Max Call Duration Warning Banner */}
                {callStatus === "InCall" && Boolean(wpState.queueMaxCallDurationEnabled) && Number(wpState.queueMaxCallDurationSec || 0) > 0 && (() => {
                  const mcdRem = Math.max(0, Number(wpState.queueMaxCallDurationSec) - Number(callDuration || 0));
                  const warnThr = Number(wpState.queueMaxCallDurationWarnSec ?? 60);
                  if (warnThr <= 0 || mcdRem > warnThr) return null;
                  return (
                    <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-700 px-4 py-2.5 flex items-center justify-between gap-3 shrink-0 animate-pulse">
                      <div className="flex items-center gap-2 text-xs font-extrabold text-rose-800 dark:text-rose-200">
                        <AlertTriangle size={16} className="text-rose-600 dark:text-rose-400 shrink-0" />
                        <span>
                          {mcdRem > 0
                            ? `Maksimum görüşme süresinin dolmasına ${mcdRem} saniye kaldı! Çağrı otomatik olarak sonlanacaktır.`
                            : "Maksimum görüşme süresi doldu! Çağrı sonlandırılıyor..."}
                        </span>
                      </div>
                      <span className="font-mono text-sm font-black text-rose-700 dark:text-rose-300 shrink-0">{mcdRem} sn</span>
                    </div>
                  );
                })()}

                {/* Same-Day Repeat Caller Alert Banner */}
                {Number(wpState.todayRepeatCount || 0) >= Number(wpState.repeatCallerThreshold || 2) && (
                  <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/70 px-4 py-2 flex items-center gap-2 text-xs font-extrabold text-amber-800 dark:text-amber-200 shrink-0">
                    <AlertTriangle size={15} className="text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>Tekrar Arayan Müşteri: Bu numara bugün {wpState.todayRepeatCount}. kez arıyor.</span>
                  </div>
                )}

                {/* Per-Queue Dynamic Call Script Card (Temsilci Konuşma Metni) */}
                {wpState.queueCallScriptEnabled && String(wpState.queueCallScriptText || "").trim() && (
                  <div className={`rounded-2xl border ${borderLight} ${lightBg} px-4 py-3 shrink-0 transition-all`}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className={`p-1.5 rounded-lg ${bg} text-white`}>
                          <FileText size={13} />
                        </div>
                        <span className={`text-[11px] font-extrabold uppercase tracking-wider ${text}`}>
                          Temsilci Konuşma Metni {wpState.rawQueueName ? `• ${wpState.rawQueueName}` : ""}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCallScriptExpanded((prev) => !prev)}
                        className="text-[10px] font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white px-2 py-0.5 rounded-lg border border-slate-200/80 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 transition cursor-pointer"
                      >
                        {callScriptExpanded ? "Gizle" : "Göster"}
                      </button>
                    </div>
                    {callScriptExpanded && (
                      <div className="mt-2.5 pt-2.5 border-t border-slate-200/60 dark:border-slate-800/60 text-xs font-medium text-slate-800 dark:text-slate-100 whitespace-pre-line leading-relaxed max-h-36 overflow-y-auto pr-1">
                        {(() => {
                          const nowD = new Date();
                          const custLabel = resolvedDisplayName || "Değerli Müşterimiz";
                          const phoneLabel = maskPhoneNumbers ? maskPhoneLast4(remoteNumber || "", true) : (remoteNumber || "");
                          const qLabel = wpState.rawQueueName || queueName || "";
                          const agLabel = currentUser?.full_name || currentUser?.name || currentUser?.extension || "Temsilci";
                          return String(wpState.queueCallScriptText || "")
                            .replace(/\{musteri_adi\}/gi, custLabel)
                            .replace(/\{telefon\}/gi, phoneLabel)
                            .replace(/\{kuyruk\}/gi, qLabel)
                            .replace(/\{temsilci\}/gi, agLabel)
                            .replace(/\{tarih\}/gi, nowD.toLocaleDateString("tr-TR"))
                            .replace(/\{saat\}/gi, nowD.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }));
                        })()}
                      </div>
                    )}
                  </div>
                )}

                {/* Ergonomic Labeled Call Control Strip */}
                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 relative shrink-0">
                  <button
                    type="button"
                    onClick={toggleMute}
                    title={isMuted ? "Sesi Aç" : "Sessize Al"}
                    className={`h-14 min-w-[76px] px-3 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                      isMuted
                        ? "bg-rose-100 border-rose-300 text-rose-600 dark:bg-rose-500/20 dark:border-rose-500/50 dark:text-rose-400"
                        : "bg-slate-50 border-slate-200/90 text-slate-600 hover:bg-slate-100 dark:bg-slate-800/80 dark:border-slate-700 dark:text-slate-200"
                    }`}
                  >
                    {isMuted ? <MicOff size={17} /> : <Mic size={17} />}
                    <span className="text-[10px] font-bold leading-none">{isMuted ? "Ses Kapalı" : "Sessiz"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleHold}
                    title={isOnHold ? "Devam Et" : "Beklemeye Al"}
                    className={`h-14 min-w-[76px] px-3 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                      isOnHold
                        ? "bg-amber-100 border-amber-300 text-amber-600 dark:bg-amber-500/20 dark:border-amber-500/50 dark:text-amber-400"
                        : "bg-slate-50 border-slate-200/90 text-slate-600 hover:bg-slate-100 dark:bg-slate-800/80 dark:border-slate-700 dark:text-slate-200"
                    }`}
                  >
                    {isOnHold ? <Play size={17} /> : <Pause size={17} />}
                    <span className="text-[10px] font-bold leading-none">{isOnHold ? "Devam Et" : "Beklet"}</span>
                  </button>

                  {canNoiseSuppression && (
                    <button
                      type="button"
                      onClick={cycleNoiseMode}
                      title={`Gürültü Engelleme: ${getNoiseModeLabel(noiseSuppressionMode)} (Çağrıda Canlı Değiştir)`}
                      className={`h-14 min-w-[76px] px-3 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                        noiseSuppressionMode === "ai_ultra" || noiseSuppressionMode === "ai"
                          ? `${lightBg} ${text} ${borderLight}`
                          : noiseSuppressionMode === "standard"
                          ? "bg-slate-100 border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200"
                          : "bg-slate-50 border-slate-200/90 text-slate-400 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-500"
                      }`}
                    >
                      <Sparkles size={17} />
                      <span className="text-[10px] font-bold leading-none">
                        {noiseSuppressionMode === "off" ? "Filtre Yok" : "AI Gürültü"}
                      </span>
                    </button>
                  )}

                  {callStatus === "InCall" && canPauseRecording && (
                    <button
                      type="button"
                      onClick={toggleRecordingPause}
                      disabled={recordingPauseBusy}
                      title={
                        isRecordingPaused
                          ? "Ses Kaydına Devam Et (Maskelemeyi Bitir)"
                          : "KVKK & Kredi Kartı Bilgisi İçin Ses Kaydını Duraklat"
                      }
                      className={`h-14 min-w-[76px] px-3 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-all disabled:opacity-50 cursor-pointer ${
                        isRecordingPaused
                          ? "bg-amber-100 border-amber-300 text-amber-700 dark:bg-amber-500/20 dark:border-amber-500/50 dark:text-amber-300 animate-pulse"
                          : "bg-slate-50 border-slate-200/90 text-slate-600 hover:bg-slate-100 dark:bg-slate-800/80 dark:border-slate-700 dark:text-slate-200"
                      }`}
                    >
                      {isRecordingPaused ? <ShieldAlert size={17} /> : <ShieldCheck size={17} />}
                      <span className="text-[10px] font-bold leading-none">
                        {isRecordingPaused ? "Kayıt Durdu" : "KVKK"}
                      </span>
                    </button>
                  )}

                  {/* Yeastar-style Call Flip Button */}
                  {callStatus === "InCall" && canCallFlip && (
                    <button
                      type="button"
                      onClick={handleTriggerCallFlip}
                      disabled={callFlipBusy}
                      title={`Cihaz Değiştir (${wpState.webrtcConfig?.callFlipCode || "*11"}): Diğer tüm cihazlarınızı çaldırır; hangisinden açarsanız görüşme oraya geçer`}
                      className={`h-14 min-w-[82px] px-3 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-all disabled:opacity-50 cursor-pointer ${
                        callFlipNotice?.ok
                          ? `${bg} text-white border-transparent shadow-sm animate-pulse`
                          : `${lightBg} ${text} ${borderLight} hover:opacity-90`
                      }`}
                    >
                      {callFlipBusy ? <Loader2 size={17} className="animate-spin" /> : <ArrowLeftRight size={17} />}
                      <span className="text-[10px] font-bold leading-none">Cihaz Değiş</span>
                    </button>
                  )}

                  {/* Transfer Button */}
                  {callStatus === "InCall" && canTransfer && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          setTransferOpen((p) => !p);
                          setConferenceOpen(false);
                          setIsKeypadOpen(false);
                          setIsBiometricOpen(false);
                        }}
                        title="Çağrı Transferi"
                        className={`h-14 min-w-[76px] px-3 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                          transferOpen
                            ? `${lightBg} ${text} ${borderLight}`
                            : "bg-slate-50 border-slate-200/90 text-slate-600 hover:bg-slate-100 dark:bg-slate-800/80 dark:border-slate-700 dark:text-slate-200"
                        }`}
                      >
                        <ArrowRight size={17} />
                        <span className="text-[10px] font-bold leading-none">Transfer</span>
                      </button>
                      {transferOpen && (
                        <div className="absolute right-0 top-16 w-72 p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl z-30 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 uppercase">
                              Çağrı Transferi
                            </span>
                            <button
                              type="button"
                              onClick={() => setTransferOpen(false)}
                              className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                            >
                              <X size={16} />
                            </button>
                          </div>
                          <input
                            type="text"
                            placeholder="Hedef Dahili veya No (Örn: 1001)"
                            value={transferTarget}
                            onChange={(e) => setTransferTarget(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono font-bold text-slate-800 dark:text-white focus:outline-none"
                          />
                          <div className="grid grid-cols-1 gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                if (!transferTarget.trim()) return;
                                const m = findContactByPhone(transferTarget.trim(), contacts, directory);
                                webphoneManager.blindTransfer(transferTarget.trim(), m?.displayName || "");
                                setTransferOpen(false);
                                setTransferTarget("");
                              }}
                              className={`w-full py-2 px-3 rounded-xl ${bg} ${hover} text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer`}
                            >
                              <ArrowRight size={14} />
                              Kontrolsüz Transfer
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (!transferTarget.trim()) return;
                                const m = findContactByPhone(transferTarget.trim(), contacts, directory);
                                webphoneManager.startAttendedTransfer(
                                  transferTarget.trim(),
                                  m?.displayName || ""
                                );
                                setTransferOpen(false);
                                setTransferTarget("");
                              }}
                              className={`w-full py-2 px-3 rounded-xl ${lightBg} ${text} border ${borderLight} hover:opacity-90 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer`}
                            >
                              <PhoneForwarded size={14} />
                              Kontrollü Transfer
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Conference Button */}
                  {callStatus === "InCall" && canConference && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          setConferenceOpen((p) => !p);
                          setTransferOpen(false);
                          setIsKeypadOpen(false);
                          setIsBiometricOpen(false);
                        }}
                        title="Konferans Görüşmesi"
                        className={`h-14 min-w-[76px] px-3 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                          conferenceOpen || isConferenceActive
                            ? `${lightBg} ${text} ${borderLight}`
                            : "bg-slate-50 border-slate-200/90 text-slate-600 hover:bg-slate-100 dark:bg-slate-800/80 dark:border-slate-700 dark:text-slate-200"
                        }`}
                      >
                        <Radio size={17} />
                        <span className="text-[10px] font-bold leading-none">Konferans</span>
                      </button>
                      {conferenceOpen && (
                        <div className="absolute right-0 top-16 w-72 p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl z-30 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 uppercase">
                              Konferans Yönetimi
                            </span>
                            <button
                              type="button"
                              onClick={() => setConferenceOpen(false)}
                              className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                            >
                              <X size={16} />
                            </button>
                          </div>
                          <input
                            type="text"
                            placeholder="Katılımcı Dahili veya No (Örn: 1002)"
                            value={conferenceTarget}
                            onChange={(e) => setConferenceTarget(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono font-bold text-slate-800 dark:text-white focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!conferenceTarget.trim()) return;
                              const m = findContactByPhone(conferenceTarget.trim(), contacts, directory);
                              webphoneManager.addParticipantToConference(
                                conferenceTarget.trim(),
                                m?.displayName || ""
                              );
                              setConferenceOpen(false);
                              setConferenceTarget("");
                            }}
                            className={`w-full py-2 px-3 rounded-xl ${bg} ${hover} text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer`}
                          >
                            <UserPlus size={14} />
                            Ara &amp; Konferansa Ekle
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Compact Floating DTMF Keypad Button */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setIsKeypadOpen((p) => !p);
                        setTransferOpen(false);
                        setConferenceOpen(false);
                        setIsBiometricOpen(false);
                      }}
                      title="Tuş Takımı (DTMF / IVR Tuşlama)"
                      className={`h-14 min-w-[76px] px-3 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                        isKeypadOpen
                          ? `${lightBg} ${text} ${borderLight}`
                          : "bg-slate-50 border-slate-200/90 text-slate-600 hover:bg-slate-100 dark:bg-slate-800/80 dark:border-slate-700 dark:text-slate-200"
                      }`}
                    >
                      <Hash size={17} />
                      <span className="text-[10px] font-bold leading-none">Tuşlar</span>
                    </button>
                    {isKeypadOpen && (
                      <div className="absolute left-0 sm:left-auto sm:right-0 top-16 w-60 p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl z-30 space-y-2.5 animate-in fade-in zoom-in-95 duration-150">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-extrabold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                            Tuş Takımı (DTMF)
                          </span>
                          <button
                            type="button"
                            onClick={() => setIsKeypadOpen(false)}
                            className="h-7 w-7 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <X size={14} />
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 min-h-[34px]">
                          <span className="font-mono text-sm font-extrabold tracking-widest text-slate-800 dark:text-white truncate">
                            {dtmfInput || <span className="text-[11px] font-sans font-medium text-slate-400 tracking-normal">IVR / DTMF tuşlayın...</span>}
                          </span>
                          {dtmfInput && (
                            <button
                              type="button"
                              onClick={() => setDtmfInput("")}
                              title="Temizle"
                              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-0.5 shrink-0"
                            >
                              <Delete size={14} />
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-3 gap-1.5">
                          {[
                            { digit: "1", sub: "" },
                            { digit: "2", sub: "ABC" },
                            { digit: "3", sub: "DEF" },
                            { digit: "4", sub: "GHI" },
                            { digit: "5", sub: "JKL" },
                            { digit: "6", sub: "MNO" },
                            { digit: "7", sub: "PQRS" },
                            { digit: "8", sub: "TUV" },
                            { digit: "9", sub: "WXYZ" },
                            { digit: "*", sub: "" },
                            { digit: "0", sub: "+" },
                            { digit: "#", sub: "" }
                          ].map(({ digit, sub }) => (
                            <button
                              key={digit}
                              type="button"
                              onClick={() => {
                                handleDial(digit);
                                setDtmfInput((prev) => (prev + digit).slice(-24));
                              }}
                              className={`h-10 rounded-xl bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700 active:scale-95 border ${borderLight} flex flex-col items-center justify-center transition-all cursor-pointer`}
                            >
                              <span className="text-sm font-extrabold text-slate-800 dark:text-slate-100 leading-none">
                                {digit}
                              </span>
                              {sub && (
                                <span className="text-[7px] font-bold tracking-widest text-slate-400 dark:text-slate-500 mt-0.5 leading-none">
                                  {sub}
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Add 2nd Line Button */}
                  <button
                    type="button"
                    onClick={() => setIsNewCallOpen((p) => !p)}
                    title="Yeni Çağrı / 2. Hat Ekle"
                    className={`h-14 min-w-[76px] px-3 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                      isNewCallOpen
                        ? `${lightBg} ${text} ${borderLight}`
                        : "bg-slate-50 border-slate-200/90 text-slate-600 hover:bg-slate-100 dark:bg-slate-800/80 dark:border-slate-700 dark:text-slate-200"
                    }`}
                  >
                    <PhoneCall size={17} />
                    <span className="text-[10px] font-bold leading-none">2. Hat</span>
                  </button>

                  {/* Live Translator Maximized Popup Toggle Button */}
                  {hasAnyTranslatorPerm && (() => {
                    const cachedCnt =
                      typeof window !== "undefined" && activeCallId && Array.isArray(window.__aidaLiveTranslatorCache?.[activeCallId])
                        ? window.__aidaLiveTranslatorCache[activeCallId].length
                        : 0;
                    const isPausedWithHistory = !isTranslatorOpen && cachedCnt > 0;
                    return (
                      <button
                        type="button"
                        onClick={() => setIsTranslatorOpen((p) => !p)}
                        title={
                          isTranslatorOpen
                            ? "Canlı Çeviri Penceresini Kapat (geçmiş korunur, dinleme duraklatılır)"
                            : isPausedWithHistory
                              ? `Çeviri duraklatıldı — ${cachedCnt} mesaj korunuyor, devam etmek için tıklayın`
                              : "Canlı Konuşma & Çeviri Penceresini Aç"
                        }
                        className={`relative h-14 min-w-[76px] px-3 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                          isTranslatorOpen
                            ? `${bg} text-white border-transparent shadow-sm`
                            : isPausedWithHistory
                              ? `${lightBg} ${borderLight} ${text}`
                              : "bg-slate-50 border-slate-200/90 text-slate-600 hover:bg-slate-100 dark:bg-slate-800/80 dark:border-slate-700 dark:text-slate-200"
                        }`}
                      >
                        <Languages size={17} />
                        <span className="text-[10px] font-bold leading-none">
                          {isPausedWithHistory ? `Çeviri (${cachedCnt})` : "Çeviri"}
                        </span>
                      </button>
                    );
                  })()}

                  {/* Quick 1-Click Floating Always-on-Top PiP Window during Call */}
                  <button
                    type="button"
                    onClick={() =>
                      typeof window !== "undefined" &&
                      window.dispatchEvent(
                        new CustomEvent("OPEN_WEBPHONE_PIP", { detail: { openTranslator: isTranslatorOpen } })
                      )
                    }
                    title="Yüzer Pencere (PiP): Başka sekme veya uygulamaya geçmeden tek tıkla ekran üstünde sabitle"
                    className="h-14 min-w-[70px] px-2.5 rounded-2xl border bg-slate-50 border-slate-200/90 text-slate-600 hover:bg-slate-100 dark:bg-slate-800/80 dark:border-slate-700 dark:text-slate-200 flex flex-col items-center justify-center gap-1 transition-all cursor-pointer"
                  >
                    <PictureInPicture2 size={16} />
                    <span className="text-[10px] font-bold leading-none">Yüzer</span>
                  </button>

                  {/* Supervisor Raise Hand / Silent SOS Button */}
                  {callStatus === "InCall" && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          setHelpPopoverOpen((p) => !p);
                          setTransferOpen(false);
                          setConferenceOpen(false);
                          setIsKeypadOpen(false);
                          setIsBiometricOpen(false);
                        }}
                        title="Süpervizörden Sessiz Yardım İste (Dinle / Sufle / Katıl)"
                        className={`h-14 min-w-[76px] px-3 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                          activeHelpRequest
                            ? "bg-rose-50 border-rose-300 text-rose-700 dark:bg-rose-950/50 dark:border-rose-700 dark:text-rose-300 animate-pulse"
                            : helpPopoverOpen
                            ? `${lightBg} ${text} ${borderLight}`
                            : "bg-slate-50 border-slate-200/90 text-slate-600 hover:bg-slate-100 dark:bg-slate-800/80 dark:border-slate-700 dark:text-slate-200"
                        }`}
                      >
                        <Hand size={17} />
                        <span className="text-[10px] font-bold leading-none">
                          {activeHelpRequest ? "Yardım Bekl." : "Yardım İste"}
                        </span>
                      </button>

                      {helpPopoverOpen && (
                        <div className="absolute right-0 top-16 w-80 p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl z-30 space-y-3 animate-in fade-in zoom-in-95 duration-150">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <div className="w-7 h-7 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                                <Hand size={15} />
                              </div>
                              <div>
                                <div className="text-[11px] font-extrabold text-slate-800 dark:text-white uppercase tracking-wide leading-tight">
                                  Süpervizör Yardım İste
                                </div>
                                <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                                  Müşteriye belli etmeden sessiz bildirim
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setHelpPopoverOpen(false)}
                              className="h-7 w-7 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <X size={14} />
                            </button>
                          </div>

                          {activeHelpRequest ? (
                            <div className="space-y-2.5">
                              <div className="p-3 rounded-xl bg-rose-50/80 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs space-y-1">
                                <div className="font-extrabold text-rose-700 dark:text-rose-300">
                                  Süpervizöre bildirim iletildi
                                </div>
                                <div className="text-[11px] text-slate-600 dark:text-slate-300">
                                  Sebep: <span className="font-bold">{activeHelpRequest.reason}</span>
                                </div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                  Süpervizör tek tıkla kulağınıza fısıldayabilir (Sufle) veya görüşmeye katılabilir.
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={handleCancelHelpRequest}
                                className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold cursor-pointer"
                              >
                                Yardım Talebini İptal Et
                              </button>
                            </div>
                          ) : (
                            <div className="space-y-2.5">
                              <div className="flex flex-wrap gap-1.5">
                                {[
                                  "Müşteri Gergin / İtiraz",
                                  "Teknik / Bilgi Desteği",
                                  "Yetki / Yönetici Onayı"
                                ].map((rsn) => (
                                  <button
                                    key={rsn}
                                    type="button"
                                    onClick={() => setHelpReason(rsn)}
                                    className={`px-2.5 py-1 rounded-xl text-[10px] font-bold border transition-all cursor-pointer ${
                                      helpReason === rsn
                                        ? `${bg} text-white ${border}`
                                        : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                                    }`}
                                  >
                                    {rsn}
                                  </button>
                                ))}
                              </div>
                              <input
                                type="text"
                                value={helpNote}
                                onChange={(e) => setHelpNote(e.target.value)}
                                placeholder="Kısa not (opsiyonel, örn. iade onayı)..."
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-white focus:outline-none"
                              />
                              <button
                                type="button"
                                disabled={helpBusy}
                                onClick={() => handleSendHelpRequest()}
                                className="w-full py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer shadow-sm"
                              >
                                <Send size={13} />
                                {helpBusy ? "İletiliyor..." : "Süpervizöre Sessiz Bildir"}
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Voice Biometrics Enrollment & Live Acoustic Verification */}
                  {callStatus === "InCall" && voiceBiometricsEnabled && canVoiceBiometricsRead && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          const next = !isBiometricOpen;
                          setIsBiometricOpen(next);
                          setTransferOpen(false);
                          setConferenceOpen(false);
                          setIsKeypadOpen(false);
                          if (next) refreshCallerVoiceprintStatus(remoteNumber);
                        }}
                        title="Biyometrik Ses İzi Kayıt & Canlı Doğrulama"
                        className={`h-14 min-w-[76px] px-3 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                          bioVerifyResult?.status === "deepfake_alarm"
                            ? "bg-rose-50 border-rose-300 text-rose-700 dark:bg-rose-950/50 dark:border-rose-700 dark:text-rose-300 animate-pulse"
                            : bioVerifyResult?.status === "verified"
                            ? "bg-emerald-50 border-emerald-300 text-emerald-700 dark:bg-emerald-950/40 dark:border-emerald-700 dark:text-emerald-300"
                            : bioVerifyResult?.status === "low_confidence"
                            ? "bg-amber-50 border-amber-300 text-amber-700 dark:bg-amber-950/40 dark:border-amber-700 dark:text-amber-300"
                            : isBiometricOpen || bioCaptureMode
                            ? `${lightBg} ${text} ${borderLight}`
                            : "bg-slate-50 border-slate-200/90 text-slate-600 hover:bg-slate-100 dark:bg-slate-800/80 dark:border-slate-700 dark:text-slate-200"
                        }`}
                      >
                        {bioCaptureMode ? (
                          <Loader2 size={17} className="animate-spin" />
                        ) : bioVerifyResult?.status === "deepfake_alarm" ? (
                          <ShieldAlert size={17} />
                        ) : bioVerifyResult?.status === "verified" ? (
                          <ShieldCheck size={17} />
                        ) : (
                          <Fingerprint size={17} />
                        )}
                        <span className="text-[10px] font-bold leading-none">
                          {bioCaptureMode
                            ? `%${bioProgress.pct}`
                            : bioVerifyResult?.status === "verified"
                            ? "Doğrulandı"
                            : bioVerifyResult?.status === "deepfake_alarm"
                            ? "Risk!"
                            : bioVerifyResult?.status === "low_confidence"
                            ? "Düşük Eşl."
                            : "Ses İzi"}
                        </span>
                      </button>

                      {isBiometricOpen && (
                        <div className="absolute right-0 top-16 w-80 p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl z-30 space-y-3 animate-in fade-in zoom-in-95 duration-150">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <div className={`w-7 h-7 rounded-xl ${lightBg} ${text} flex items-center justify-center`}>
                                <Fingerprint size={15} />
                              </div>
                              <div>
                                <div className="text-[11px] font-extrabold text-slate-800 dark:text-white uppercase tracking-wide leading-tight">
                                  Biyometrik Ses İzi
                                </div>
                                <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate max-w-[180px]">
                                  {resolvedDisplayName || displayPhoneNum || "Müşteri"}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setIsBiometricOpen(false)}
                              className="h-7 w-7 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <X size={14} />
                            </button>
                          </div>

                          {/* Current Enrollment Status Pill */}
                          <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Durum</span>
                            {bioContactStatus?.has_acoustic_vector ? (
                              <span className="text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300 bg-emerald-100/80 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full flex items-center gap-1">
                                <ShieldCheck size={11} /> Biyometrik Ses İzi Kayıtlı
                              </span>
                            ) : bioContactStatus?.has_voiceprint ? (
                              <span className="text-[10px] font-extrabold text-amber-700 dark:text-amber-300 bg-amber-100/80 dark:bg-amber-950/60 px-2 py-0.5 rounded-full">
                                Eski Sürüm (Yenileme Gerekli)
                              </span>
                            ) : bioContactStatus?.contact_found === false ? (
                              <span className="text-[10px] font-extrabold text-slate-600 dark:text-slate-300 bg-slate-200/80 dark:bg-slate-700 px-2 py-0.5 rounded-full">
                                Rehberde Kayıtlı Değil
                              </span>
                            ) : (
                              <span className="text-[10px] font-extrabold text-slate-600 dark:text-slate-300 bg-slate-200/80 dark:bg-slate-700 px-2 py-0.5 rounded-full">
                                Kayıtlı Ses İzi Yok
                              </span>
                            )}
                          </div>

                          {/* Live Capture Progress */}
                          {bioCaptureMode && (
                            <div className={`p-3 rounded-xl border ${borderLight} ${lightBg} space-y-2`}>
                              <div className="flex items-center justify-between text-[11px] font-bold">
                                <span className={text}>
                                  {bioCaptureMode === "enroll"
                                    ? "Müşteri sesi kaydediliyor..."
                                    : "Müşteri sesi doğrulanıyor..."}
                                </span>
                                <span className="font-mono text-slate-700 dark:text-slate-200">
                                  {(bioProgress.speechMs / 1000).toFixed(1)} / {(bioProgress.targetSpeechMs / 1000).toFixed(1)} sn
                                </span>
                              </div>
                              <div className="w-full h-2 rounded-full bg-white/80 dark:bg-slate-800 overflow-hidden">
                                <div
                                  className={`h-full ${bg} transition-all duration-150`}
                                  style={{ width: `${bioProgress.pct}%` }}
                                />
                              </div>
                              <div className="flex items-center justify-between text-[10px] text-slate-600 dark:text-slate-300">
                                <span className="flex items-center gap-1.5 font-semibold">
                                  <span
                                    className={`w-2 h-2 rounded-full ${
                                      bioProgress.isSpeaking ? "bg-emerald-500 animate-pulse" : "bg-slate-400"
                                    }`}
                                  />
                                  {bioProgress.isSpeaking
                                    ? "Müşteri konuşması algılanıyor"
                                    : "Müşterinin konuşması bekleniyor..."}
                                </span>
                                <button
                                  type="button"
                                  onClick={handleCancelBiometricCapture}
                                  className="text-rose-600 dark:text-rose-400 font-bold hover:underline cursor-pointer"
                                >
                                  Vazgeç
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Live Verification Result Card */}
                          {bioVerifyResult && !bioCaptureMode && (
                            <div
                              className={`p-3 rounded-xl border space-y-2 ${
                                bioVerifyResult.status === "verified"
                                  ? "bg-emerald-50/80 border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-800/60"
                                  : bioVerifyResult.status === "deepfake_alarm" || bioVerifyResult.status === "mismatch"
                                  ? "bg-rose-50/80 border-rose-200 dark:bg-rose-950/30 dark:border-rose-800/60"
                                  : "bg-amber-50/80 border-amber-200 dark:bg-amber-950/30 dark:border-amber-800/60"
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span
                                  className={`text-xs font-extrabold flex items-center gap-1.5 ${
                                    bioVerifyResult.status === "verified"
                                      ? "text-emerald-700 dark:text-emerald-300"
                                      : bioVerifyResult.status === "deepfake_alarm" || bioVerifyResult.status === "mismatch"
                                      ? "text-rose-700 dark:text-rose-300"
                                      : "text-amber-700 dark:text-amber-300"
                                  }`}
                                >
                                  {bioVerifyResult.status === "verified" ? (
                                    <ShieldCheck size={14} />
                                  ) : (
                                    <ShieldAlert size={14} />
                                  )}
                                  {bioVerifyResult.status === "verified"
                                    ? "Kimlik Doğrulandı"
                                    : bioVerifyResult.status === "deepfake_alarm"
                                    ? "Deepfake / Sentetik Risk!"
                                    : bioVerifyResult.status === "mismatch"
                                    ? "Farklı Konuşmacı — Eşleşmedi!"
                                    : bioVerifyResult.status === "reenroll_required"
                                    ? "Eski Ses İzi — Yenileyin"
                                    : "Sınırda Ses Eşleşmesi"}
                                </span>
                                {bioVerifyResult.status !== "reenroll_required" && (
                                  <span className="font-mono text-xs font-black text-slate-800 dark:text-white">
                                    %{bioVerifyResult.match_confidence ?? 0}
                                  </span>
                                )}
                              </div>
                              {bioVerifyResult.status !== "reenroll_required" && (
                                <div className="flex items-center justify-between text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                                  <span>Ses Benzerliği: %{bioVerifyResult.match_confidence ?? 0}</span>
                                  <span>Sentetik Risk: %{bioVerifyResult.deepfake_risk ?? 0}</span>
                                </div>
                              )}
                              {bioVerifyResult.reason && (
                                <p className="text-[10px] text-slate-600 dark:text-slate-300 leading-snug">
                                  {bioVerifyResult.reason}
                                </p>
                              )}
                            </div>
                          )}

                          {/* Feedback Message */}
                          {bioFeedback && (
                            <div
                              className={`px-3 py-2 rounded-xl text-[11px] font-bold border ${
                                bioFeedback.ok
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60"
                                  : "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60"
                              }`}
                            >
                              {bioFeedback.text}
                            </div>
                          )}

                          {/* Action Buttons */}
                          {!bioCaptureMode && (
                            <div className="space-y-2">
                              {bioContactStatus?.contact_found === false ? (
                                <div className="space-y-2">
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                                    Ses izi kaydedebilmek için müşterinin önce rehberde kayıtlı olması gerekir.
                                  </p>
                                  {canSaveContact && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setIsBiometricOpen(false);
                                        setIsAddContactOpen(true);
                                      }}
                                      className={`w-full py-2 px-3 rounded-xl ${bg} ${hover} text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer`}
                                    >
                                      <UserPlus size={14} />
                                      Önce Rehbere Ekle
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <>
                                  {bioContactStatus?.has_acoustic_vector && (
                                    <button
                                      type="button"
                                      onClick={() => handleCaptureVoiceprint("verify")}
                                      className={`w-full py-2 px-3 rounded-xl ${bg} ${hover} text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer`}
                                    >
                                      <ShieldCheck size={14} />
                                      Canlı Ses Doğrula (3.5 sn)
                                    </button>
                                  )}

                                  {canVoiceBiometricsWrite && (
                                    <button
                                      type="button"
                                      onClick={() => handleCaptureVoiceprint("enroll")}
                                      className={`w-full py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                                        bioContactStatus?.has_acoustic_vector
                                          ? `${lightBg} ${text} border ${borderLight} hover:opacity-90`
                                          : `${bg} ${hover} text-white`
                                      }`}
                                    >
                                      {bioContactStatus?.has_voiceprint ? (
                                        <>
                                          <RefreshCw size={13} />
                                          Ses İzini Yenile (4 sn)
                                        </>
                                      ) : (
                                        <>
                                          <Fingerprint size={14} />
                                          Müşteri Ses İzini Kaydet (4 sn)
                                        </>
                                      )}
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Live Hardware Microphone & Incoming Customer RTP Speaker Smooth Level Bars */}
                {(callStatus === "InCall" || callStatus === "Calling") && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 px-3.5 py-2.5 rounded-2xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
                    {/* Microphone Bar (Direct Hardware Input) */}
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`h-5 w-5 rounded-lg flex items-center justify-center transition-colors ${
                              audioLevels.micLevel > 2
                                ? "bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400"
                                : "bg-slate-200/70 text-slate-500 dark:bg-slate-700/70 dark:text-slate-400"
                            }`}
                          >
                            <Mic size={12} />
                          </span>
                          <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                            Mikrofon
                          </span>
                          <span className="text-[10px] font-semibold text-slate-400">
                            (Donanım)
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {isMuted && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400">
                              WebPhone Sessizde
                            </span>
                          )}
                          <span
                            className={`text-[10px] font-mono font-extrabold ${
                              audioLevels.micLevel > 2
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-slate-400"
                            }`}
                          >
                            {audioLevels.micLevel}%
                          </span>
                        </div>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-700/60 overflow-hidden p-0.5">
                        <div
                          className="h-full rounded-full transition-all duration-75 ease-out bg-gradient-to-r from-emerald-400 via-emerald-500 to-amber-400"
                          style={{
                            width: `${
                              audioLevels.micLevel > 0 ? Math.max(4, audioLevels.micLevel) : 0
                            }%`
                          }}
                        />
                      </div>
                    </div>

                    {/* Speaker Bar (Incoming Customer RTP Stream - Independent of OS/Headset Volume) */}
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`h-5 w-5 rounded-lg flex items-center justify-center transition-colors ${
                              audioLevels.speakerLevel > 2
                                ? "bg-sky-100 text-sky-600 dark:bg-sky-500/20 dark:text-sky-400"
                                : "bg-slate-200/70 text-slate-500 dark:bg-slate-700/70 dark:text-slate-400"
                            }`}
                          >
                            <Volume2 size={12} />
                          </span>
                          <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                            Hoparlör
                          </span>
                          <span className="text-[10px] font-semibold text-slate-400">
                            (Müşteri Sesi)
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {isOnHold && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400">
                              Beklemede
                            </span>
                          )}
                          <span
                            className={`text-[10px] font-mono font-extrabold ${
                              audioLevels.speakerLevel > 2
                                ? "text-sky-600 dark:text-sky-400"
                                : "text-slate-400"
                            }`}
                          >
                            {audioLevels.speakerLevel}%
                          </span>
                        </div>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-700/60 overflow-hidden p-0.5">
                        <div
                          className="h-full rounded-full transition-all duration-75 ease-out bg-gradient-to-r from-sky-400 via-emerald-500 to-amber-400"
                          style={{
                            width: `${
                              audioLevels.speakerLevel > 0 ? Math.max(4, audioLevels.speakerLevel) : 0
                            }%`
                          }}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Integrated Quick Disposition & Full-Height Call Note Workspace */}
                {callStatus === "InCall" ? (
                  <div className="pt-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-3 flex-1 min-h-0 animate-in fade-in duration-200">
                    <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-extrabold text-slate-400 uppercase flex items-center gap-1 mr-1">
                          <Tag size={11} />
                          Sonuç Kodu:
                        </span>
                        {dispositionCodes.map((code) => (
                          <button
                            key={code}
                            type="button"
                            onClick={() => {
                              emitSmartAcwActivity("typing", true, { hasUnsavedNote: true });
                              handleSaveCallDispositionAndNote(code);
                            }}
                            className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                              selectedDisposition === code
                                ? `${bg} text-white ${border}`
                                : "bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300"
                            }`}
                          >
                            {code}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {canAiNoteAssistant && (
                          <button
                            type="button"
                            onClick={() => handleGenerateAiNote(activeCallId)}
                            disabled={aiNoteLoading}
                            className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold border flex items-center gap-1.5 transition-all cursor-pointer ${lightBg} ${text} ${borderLight} disabled:opacity-50`}
                            title="Görüşme konuşmalarından yapay zeka ile otomatik not ve sonuç kodu çıkar"
                          >
                            {aiNoteLoading ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                            <span>{aiNoteLoading ? "AI Not Çıkarıyor..." : "AI Not Çıkar"}</span>
                          </button>
                        )}
                        {noteSaved && (
                          <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                            <Check size={13} />
                            Kaydedildi
                          </span>
                        )}
                      </div>
                    </div>

                    {dispositionRequiredWarn && !selectedDisposition && (
                      <div className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-[11px] font-bold text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
                        <span>Bu kuyrukta sonuç kodu zorunludur. Lütfen ACW&apos;den çıkmadan önce yukarıdan bir sonuç kodu seçin.</span>
                        <button type="button" onClick={() => setDispositionRequiredWarn(false)} className="opacity-70 hover:opacity-100">
                          <X size={12} />
                        </button>
                      </div>
                    )}

                    {/* Inline Quick Scheduled Callback Card inside ACW */}
                    {acwCallbackOpen && (
                      <div className={`p-3 rounded-2xl border ${borderLight} ${lightBg} space-y-2.5 animate-in fade-in duration-150`}>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <Calendar size={14} className={text} />
                            <span className={`text-[11px] font-extrabold uppercase tracking-wide ${text}`}>
                              Planlı Geri Arama Oluştur
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setAcwCallbackOpen(false)}
                            className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                          >
                            <X size={13} />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {[
                            { k: "30m", lbl: "+30 dk" },
                            { k: "1h", lbl: "+1 Saat" },
                            { k: "3h", lbl: "+3 Saat" },
                            { k: "tom10", lbl: "Yarın 10:00" },
                            { k: "tom14", lbl: "Yarın 14:00" }
                          ].map((p) => (
                            <button
                              key={p.k}
                              type="button"
                              onClick={() => applyCallbackPreset(p.k)}
                              className="px-2 py-1 rounded-lg bg-white/90 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200 hover:opacity-85 cursor-pointer"
                            >
                              {p.lbl}
                            </button>
                          ))}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="datetime-local"
                            value={acwCallbackAt}
                            onChange={(e) => {
                              setAcwCallbackAt(e.target.value);
                              emitSmartAcwActivity("typing", true, { hasUnsavedNote: true });
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-800 dark:text-white focus:outline-none"
                          />
                          <select
                            value={acwCallbackAssign}
                            onChange={(e) => setAcwCallbackAssign(e.target.value)}
                            className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-800 dark:text-white focus:outline-none"
                          >
                            <option value="self">Bana Ata ({currentUser?.full_name || myExt || "Ben"})</option>
                            <option value="team">Kuyruğa / Ekip Havuzuna Ata</option>
                          </select>
                          <div className="flex items-center gap-1.5">
                            <select
                              value={acwCallbackPriority}
                              onChange={(e) => setAcwCallbackPriority(e.target.value)}
                              className="flex-1 px-2 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-800 dark:text-white focus:outline-none"
                            >
                              <option value="normal">Normal</option>
                              <option value="high">Yüksek</option>
                              <option value="urgent">Acil</option>
                            </select>
                            <button
                              type="button"
                              disabled={!acwCallbackAt || acwCallbackBusy}
                              onClick={handleScheduleAcwCallback}
                              className={`px-3 py-1.5 rounded-xl ${bg} ${hover} text-white text-[11px] font-extrabold shrink-0 disabled:opacity-50 cursor-pointer`}
                            >
                              {acwCallbackBusy ? "..." : "Planla"}
                            </button>
                          </div>
                        </div>

                        {acwCallbackSavedMsg && (
                          <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                            <Check size={13} />
                            <span>{acwCallbackSavedMsg}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {aiNoteError && (
                      <div className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-[11px] font-semibold text-amber-700 dark:text-amber-300 flex items-center justify-between gap-2 shrink-0">
                        <span>{aiNoteError}</span>
                        <button type="button" onClick={() => setAiNoteError("")} className="opacity-70 hover:opacity-100">
                          <X size={12} />
                        </button>
                      </div>
                    )}

                    {aiNoteSuggestion?.note && (
                      <div className={`p-2.5 rounded-xl border ${borderLight} ${lightBg} flex flex-wrap items-center justify-between gap-2 shrink-0`}>
                        <div className="flex items-start gap-2 min-w-0 flex-1">
                          <Sparkles size={14} className={`${text} shrink-0 mt-0.5`} />
                          <div className="text-xs text-slate-700 dark:text-slate-200 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                              <span className={`text-[10px] font-extrabold uppercase ${text}`}>AI Not Önerisi</span>
                              {aiNoteSuggestion.provider && (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-white/80 dark:bg-slate-900/80 text-slate-500 border border-slate-200/70 dark:border-slate-700">
                                  {aiNoteSuggestion.provider.toUpperCase()} {aiNoteSuggestion.model ? `• ${aiNoteSuggestion.model}` : ""}
                                </span>
                              )}
                            </div>
                            <p className="font-medium leading-snug">{aiNoteSuggestion.note}</p>
                          </div>
                        </div>
                        {callNote !== aiNoteSuggestion.note && (
                          <button
                            type="button"
                            onClick={() => {
                              setCallNote(aiNoteSuggestion.note);
                              if (aiNoteSuggestion.disposition) {
                                setSelectedDisposition(aiNoteSuggestion.disposition);
                              }
                            }}
                            className={`px-2.5 py-1 rounded-lg ${bg} ${hover} text-white text-[10px] font-extrabold shrink-0 cursor-pointer`}
                          >
                            Not Alanına Uygula
                          </button>
                        )}
                      </div>
                    )}

                    {/* Spacious Multi-Line Call Note Area (Fills Remaining Card Height Cleanly) */}
                    <div className="flex flex-col gap-2.5 flex-1 min-h-0">
                      <textarea
                        ref={noteInputRef}
                        value={callNote}
                        onChange={(e) => handleNoteTextChange(e.target.value)}
                        onKeyDown={(e) => {
                          if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                            e.preventDefault();
                            handleSaveCallDispositionAndNote();
                          }
                        }}
                        placeholder="Görüşme notlarınızı buraya yazın veya mikrofon ile sesli dikte edin..."
                        className={`w-full p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 text-xs font-medium text-slate-800 dark:text-white leading-relaxed resize-none focus:outline-none focus:ring-2 focus:ring-slate-300 dark:focus:ring-slate-600 ${
                          "flex-1 min-h-[140px]"
                        }`}
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
                        <div className="flex items-center gap-2">
                          {canVoiceDictation && (
                            <button
                              type="button"
                              onClick={toggleNoteDictation}
                              title={isDictatingNote ? "Sesli Dikteyi Durdur" : "Sesle Not Yaz (Dikte - Türkçe)"}
                              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                                isDictatingNote
                                  ? "bg-rose-600 text-white animate-pulse shadow-xs"
                                  : "bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700"
                              }`}
                            >
                              {isDictatingNote ? <MicOff size={14} /> : <Mic size={14} />}
                              <span>{isDictatingNote ? "Dikteyi Durdur" : "Sesle Dikte Et"}</span>
                            </button>
                          )}
                          <span className="text-[10px] font-medium text-slate-400 hidden sm:inline">
                            Ctrl+Enter ile hızlı kaydet
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSaveCallDispositionAndNote()}
                          className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 transition-all cursor-pointer"
                        >
                          <Save size={13} />
                          Notu Kaydet
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* Outgoing Dialing Status Area (Calling) */
                  <div className="flex-1 min-h-[140px] rounded-2xl bg-slate-50/70 dark:bg-slate-800/30 border border-dashed border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center text-center gap-2 p-6">
                    <div className="h-10 w-10 rounded-2xl bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                      <PhoneOutgoing size={18} className="animate-pulse" />
                    </div>
                    <p className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                      Karşı taraf çalıyor...
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Çağrı yanıtlandığında sonuç kodu ve görüşme notu alanı otomatik açılacaktır.
                    </p>
                  </div>
                )}
              </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Maximized Floating Live Translator Popup with Quick Call Controls & KVKK Recording Toggle */}
      {typeof document !== "undefined" && hasAnyTranslatorPerm && createPortal(
        <div
          className={
            isTranslatorOpen
              ? "fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-[9990] flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-200"
              : "hidden"
          }
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setIsTranslatorOpen(false);
            }
          }}
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-[96vw] max-w-6xl h-[92vh] max-h-[940px] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Compact Top Call-Control & KVKK Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-50/90 dark:bg-slate-950/70 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                <div className={`p-1.5 rounded-xl ${lightBg} ${text} shrink-0`}>
                  <Languages size={16} aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                      {resolvedDisplayName || displayPhoneNum || "Canlı Çeviri"}
                    </span>
                    {resolvedDisplayName && displayPhoneNum && (
                      <span className="text-xs font-mono font-semibold text-slate-400">
                        {displayPhoneNum}
                      </span>
                    )}
                    {callStatus === "InCall" && (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 font-mono text-xs font-black tabular-nums">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        {formatDuration(callDuration)}
                      </span>
                    )}
                    {callStatus === "InCall" && isRecordingPaused && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-700 border border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40 animate-pulse">
                        <ShieldAlert size={11} />
                        KVKK: Ses Kaydı Durdu
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {callStatus === "InCall" && (
                  <>
                    <button
                      type="button"
                      onClick={toggleMute}
                      title={isMuted ? "Mikrofonu Aç" : "Sessize Al"}
                      className={`h-8 px-2.5 rounded-xl border text-[11px] font-extrabold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                        isMuted
                          ? "bg-rose-100 border-rose-300 text-rose-600 dark:bg-rose-500/20 dark:border-rose-500/50 dark:text-rose-400"
                          : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                      }`}
                    >
                      {isMuted ? <MicOff size={13} /> : <Mic size={13} />}
                      <span>{isMuted ? "Ses Kapalı" : "Sessiz"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={toggleHold}
                      title={isOnHold ? "Çağrıya Devam Et" : "Beklemeye Al"}
                      className={`h-8 px-2.5 rounded-xl border text-[11px] font-extrabold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                        isOnHold
                          ? "bg-amber-100 border-amber-300 text-amber-700 dark:bg-amber-500/20 dark:border-amber-500/50 dark:text-amber-300"
                          : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                      }`}
                    >
                      {isOnHold ? <Play size={13} /> : <Pause size={13} />}
                      <span>{isOnHold ? "Devam Et" : "Beklet"}</span>
                    </button>

                    {canPauseRecording && (
                      <button
                        type="button"
                        onClick={toggleRecordingPause}
                        disabled={recordingPauseBusy}
                        title={
                          isRecordingPaused
                            ? "Ses Kaydına Devam Et (KVKK Maskelemeyi Bitir)"
                            : "KVKK & Kredi Kartı Bilgisi İçin Ses Kaydını Duraklat"
                        }
                        className={`h-8 px-2.5 rounded-xl border text-[11px] font-extrabold inline-flex items-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer ${
                          isRecordingPaused
                            ? "bg-amber-100 border-amber-300 text-amber-700 dark:bg-amber-500/20 dark:border-amber-500/50 dark:text-amber-300 animate-pulse"
                            : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                        }`}
                      >
                        {isRecordingPaused ? <ShieldAlert size={13} /> : <ShieldCheck size={13} />}
                        <span>{isRecordingPaused ? "Kayıt Durdu" : "KVKK"}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleHangup()}
                      title="Çağrıyı Sonlandır"
                      className="h-8 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                    >
                      <PhoneOff size={13} />
                      <span>Kapat</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setIsTranslatorOpen(false);
                    if (typeof window !== "undefined") {
                      window.dispatchEvent(
                        new CustomEvent("OPEN_WEBPHONE_PIP", { detail: { openTranslator: true } })
                      );
                    }
                  }}
                  title="Yüzer Pencereye (PiP) Al — diğer sekmelerde ve uygulamalarda her zaman üstte görünür"
                  className="h-8 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                >
                  <PictureInPicture2 size={13} />
                  <span className="hidden md:inline">Yüzer Pencere</span>
                </button>

                <span className="hidden xl:inline text-[10px] text-slate-400 dark:text-slate-500 pl-1">
                  Kapatınca geçmiş korunur, dinleme duraklatılır
                </span>

                <button
                  type="button"
                  onClick={() => setIsTranslatorOpen(false)}
                  aria-label="Çeviri penceresini kapat"
                  title="Çeviri Penceresini Kapat (Çağrı devam eder, konuşma geçmişi korunur, canlı dinleme duraklatılır)"
                  className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer ml-1"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Full-Height Translator Content Area */}
            <div className="flex-1 min-h-0 flex flex-col p-3.5 sm:p-4 overflow-hidden">
              <LiveTranslatorPanel
                backendHost={backendHost}
                callId={activeCallId}
                callStatus={callStatus}
                canLiveTranslate={canLiveTranslate}
                canVoiceInterpret={canVoiceInterpret}
                isActiveInstance={Boolean(isWebphoneScreenActive)}
                isPanelOpen={Boolean(hasAnyTranslatorPerm && isTranslatorOpen)}
                fullHeight={true}
                hideCloseButton={true}
                onClose={() => setIsTranslatorOpen(false)}
              />
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* In-Call Add Contact Modal */}
      {isAddContactOpen && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-md shadow-2xl space-y-4 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5 text-slate-800 dark:text-white font-bold">
                <div className="p-2 bg-rose-100 dark:bg-rose-950/40 text-rose-600 rounded-xl">
                  <UserPlus size={18} />
                </div>
                <span>Rehbere Kişi Ekle</span>
              </div>
              <button
                onClick={() => setIsAddContactOpen(false)}
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {contactError && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs rounded-xl font-medium">
                {contactError}
              </div>
            )}

            <div className="space-y-3 text-left">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1">
                  Telefon Numarası
                </label>
                <input
                  type="text"
                  value={displayPhoneNum || dialNumber}
                  disabled
                  className="w-full px-3.5 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-sm font-mono font-bold border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1">Ad *</label>
                  <input
                    type="text"
                    value={newContact.firstName}
                    onChange={(e) => setNewContact({ ...newContact, firstName: e.target.value })}
                    placeholder="Örn: Ahmet"
                    className="w-full px-3.5 py-2 bg-white dark:bg-slate-800 text-slate-800 dark:text-white rounded-xl text-sm border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-rose-500"
                    autoFocus
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1">Soyad *</label>
                  <input
                    type="text"
                    value={newContact.lastName}
                    onChange={(e) => setNewContact({ ...newContact, lastName: e.target.value })}
                    placeholder="Örn: Yılmaz"
                    className="w-full px-3.5 py-2 bg-white dark:bg-slate-800 text-slate-800 dark:text-white rounded-xl text-sm border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1">
                  E-posta (İsteğe Bağlı)
                </label>
                <input
                  type="email"
                  value={newContact.email}
                  onChange={(e) => setNewContact({ ...newContact, email: e.target.value })}
                  placeholder="ahmet@ornek.com"
                  className="w-full px-3.5 py-2 bg-white dark:bg-slate-800 text-slate-800 dark:text-white rounded-xl text-sm border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsAddContactOpen(false)}
                className="px-4 py-2 text-xs font-bold bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-xl transition-all cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                onClick={handleSaveContact}
                disabled={savingContact}
                className={`px-4 py-2 text-xs font-bold text-white ${bg} ${hover} active:scale-95 rounded-xl shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer`}
              >
                {savingContact ? "Kaydediliyor..." : "Kaydet"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Embedded CTI CRM Iframe Docked Side Panel (Non-Blocking) */}
      {wpState.embeddedCrmIframe?.open && wpState.embeddedCrmIframe?.url && (
        <div
          className={`fixed top-16 right-4 bottom-4 z-40 flex flex-col bg-white dark:bg-slate-900 border ${borderLight} rounded-3xl shadow-2xl overflow-hidden transition-all duration-200 ${
            crmIframeWide ? "w-[min(92vw,960px)]" : "w-[min(90vw,540px)]"
          }`}
        >
          <div className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/80 dark:bg-slate-950/60 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`p-1.5 rounded-xl ${bg} text-white shrink-0`}>
                <Database size={14} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    {wpState.embeddedCrmIframe.crmName || "Müşteri CRM"}
                  </span>
                  {wpState.embeddedCrmIframe.caller && (
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${lightBg} ${text} border ${borderLight}`}>
                      {maskPhoneNumbers ? maskPhoneLast4(wpState.embeddedCrmIframe.caller, true) : wpState.embeddedCrmIframe.caller}
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-slate-400 truncate">{wpState.embeddedCrmIframe.url}</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setCrmIframeReloadKey((k) => k + 1)}
                title="CRM Sayfasını Yenile"
                className="h-7 w-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 hover:text-slate-800 dark:hover:text-white flex items-center justify-center transition cursor-pointer"
              >
                <RefreshCw size={12} />
              </button>
              <button
                type="button"
                onClick={() => setCrmIframeWide((w) => !w)}
                title={crmIframeWide ? "Paneli Daralt" : "Paneli Genişlet"}
                className="px-2 h-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
              >
                {crmIframeWide ? "Daralt" : "Genişlet"}
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetUrl = wpState.embeddedCrmIframe?.url;
                  if (targetUrl && typeof window !== "undefined") {
                    if (window.aidaDesktop && typeof window.aidaDesktop.openExternalUrl === "function") {
                      window.aidaDesktop.openExternalUrl(targetUrl);
                    } else {
                      window.open(targetUrl, "_blank", "noopener,noreferrer");
                    }
                  }
                }}
                title="Site iframe içinde açılmıyorsa yeni sekmede aç"
                className={`px-2.5 h-7 rounded-lg ${bg} ${hover} text-white text-[10px] font-extrabold flex items-center gap-1 transition cursor-pointer`}
              >
                <ExternalLink size={11} />
                <span>Yeni Sekme</span>
              </button>
              <button
                type="button"
                onClick={() => webphoneManager.closeEmbeddedCrmIframe()}
                title="Gömülü CRM Panelini Kapat"
                className="h-7 w-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 hover:text-rose-600 flex items-center justify-center transition cursor-pointer"
              >
                <X size={13} />
              </button>
            </div>
          </div>
          <iframe
            key={`${wpState.embeddedCrmIframe.openedAt}_${crmIframeReloadKey}`}
            src={wpState.embeddedCrmIframe.url}
            title={wpState.embeddedCrmIframe.crmName || "Gömülü CRM"}
            className="w-full flex-1 border-0 bg-white"
            sandbox="allow-same-origin allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox"
          />
          <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-950/70 border-t border-slate-100 dark:border-slate-800 text-[10px] text-slate-400 flex items-center justify-between">
            <span>Bazı bulut CRM&apos;ler güvenlik başlığı nedeniyle iframe engelleyebilir; bu durumda &ldquo;Yeni Sekme&rdquo; butonunu kullanabilirsiniz.</span>
          </div>
        </div>
      )}
    </div>
  );
}
