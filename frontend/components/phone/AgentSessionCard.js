import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { LogIn, LogOut, Coffee, ShieldAlert, UserCheck, Play, ChevronDown, ChevronUp, User, Clock, CheckCircle2, Tag, AlertTriangle, X, Send, Loader2, BellRing } from "lucide-react";
import { webphoneManager } from "../../utils/webphoneManager";
import { useTheme } from "../../utils/theme";
import { tenantFetch } from "../../utils/apiHost";

const DEFAULT_DISPOSITIONS = [
  "Satış Yapıldı",
  "Bilgi Verildi",
  "Tekrar Aranacak",
  "Teknik Destek",
  "İptal / Şikayet"
];

export default function AgentSessionCard({ backendHost = "localhost:8000", currentUser, activeCallId = null, compact = false, headerBar = false, isVisible = true }) {
  const { bg, hover, text, border, lightBg, borderLight } = useTheme();
  const [agentState, setAgentState] = useState({
    is_logged_in: false,
    status: "offline",
    current_break: null,
    user_id: null
  });

  const [breaks, setBreaks] = useState([]);
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [queues, setQueues] = useState([]);
  const [queuesLoaded, setQueuesLoaded] = useState(false);

  const [showDropdown, setShowDropdown] = useState(false);
  const [loading, setLoading] = useState(false);
  const [liveBreakSeconds, setLiveBreakSeconds] = useState(0);
  const [breakError, setBreakError] = useState("");
  const [breakBlockInfo, setBreakBlockInfo] = useState(null); // { breakItem, reason_type, queue_name, detail }
  const [approvalNote, setApprovalNote] = useState("");
  const [approvalSubmitting, setApprovalSubmitting] = useState(false);
  const [pendingBreakReq, setPendingBreakReq] = useState(null);
  const [approvalFeedback, setApprovalFeedback] = useState(null); // { type: 'approved'|'rejected'|'info', text }
  const lastResolvedReqIdRef = useRef(null);

  // ACW & Disposition states
  const [acwRemaining, setAcwRemaining] = useState(0);
  const [smartAcwHold, setSmartAcwHold] = useState({ active: false, mode: "", maxRemaining: 90 });
  const smartNoteActivityRef = useRef({
    lastTypingAt: 0,
    isDictating: false,
    isAiNoteLoading: false,
    hasUnsavedNote: false
  });
  const smartAcwConfigRef = useRef({ enabled: true, inactivitySec: 12, maxSec: 90 });
  const smartAcwExtendedSecRef = useRef(0);
  const smartAcwBackendModeRef = useRef("");
  const [selectedDisposition, setSelectedDisposition] = useState("");
  const [dispositionSaved, setDispositionSaved] = useState(false);
  const [acwAwaitingDisposition, setAcwAwaitingDisposition] = useState(false);
  const [lastEndedCallId, setLastEndedCallId] = useState(null);
  const prevCallStatusRef = useRef("Idle");
  const lastInCallQueueRef = useRef({ isQueueCall: false, queueName: "", queueAcwTime: null });
  const acwActiveRef = useRef(false);
  const preAcwStateRef = useRef(null);
  const requireDispositionRef = useRef(false);
  const dispositionSavedRef = useRef(false);
  const acwOvertimeSecRef = useRef(0);

  const effectiveUserId = currentUser?.id || agentState?.user_id;
  const API_BASE = `${window.location.protocol}//${backendHost}`;

  useEffect(() => {
    fetchAgentStatus();
    fetchUsersAndRolesAndBreaks();
    const onStatusUpdated = () => {
      fetchAgentStatus();
      fetchLatestQueuesAndBreaks();
    };
    window.addEventListener("AGENT_STATUS_UPDATED", onStatusUpdated);
    let interval = null;
    let slowInterval = null;
    if (isVisible) {
      interval = setInterval(() => {
        if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
        fetchAgentStatus();
      }, 8000);
      slowInterval = setInterval(() => {
        if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
        fetchLatestQueuesAndBreaks();
      }, 60000);
    }
    return () => {
      if (interval) clearInterval(interval);
      if (slowInterval) clearInterval(slowInterval);
      window.removeEventListener("AGENT_STATUS_UPDATED", onStatusUpdated);
    };
  }, [currentUser?.id, currentUser?.extension, isVisible]);

  useEffect(() => {
    if (activeCallId) {
      setLastEndedCallId(activeCallId);
    }
  }, [activeCallId]);

  // Resolve agent's queue ACW duration and Disposition Codes
  const getAgentQueueConfig = (overrideQueues = null) => {
    const ext = String(currentUser?.extension || agentState?.extension || "").trim();
    const uid = String(currentUser?.id || agentState?.user_id || "").trim();
    const matchedUserRecord = (Array.isArray(users) ? users : []).find(
      (u) => (ext && String(u?.extension || "").trim() === ext) || (uid && String(u?.id || "").trim() === uid)
    );
    const resolvedUid = String(matchedUserRecord?.id || uid || "").trim();
    const resolvedExt = String(matchedUserRecord?.extension || ext || "").trim();
    const sourceQueues = Array.isArray(overrideQueues) ? overrideQueues : queues;
    const safeQueues = Array.isArray(sourceQueues) ? sourceQueues : [];
    const myQueues = safeQueues.filter((q) => {
      if (!q || q.is_active === false) return false;
      let members = q.queueMembers || q.members || [];
      if (typeof members === "string") {
        try {
          members = JSON.parse(members);
        } catch (e) {
          members = [];
        }
      }
      if (!Array.isArray(members)) return false;
      return members.some((m) => {
        if (m && typeof m === "object") {
          if (m.is_ai) return false;
          const mExt = String(m.extension || "").trim();
          const mUid = String(m.user_id || "").trim();
          const mId = String(m.id || "").trim();
          return (
            (resolvedExt && (mExt === resolvedExt || mUid === resolvedExt || mId === resolvedExt)) ||
            (resolvedUid && (mUid === resolvedUid || mExt === resolvedUid || mId === resolvedUid)) ||
            (uid && (mUid === uid || mExt === uid || mId === uid))
          );
        }
        const mStr = String(m || "").trim();
        return (resolvedExt && mStr === resolvedExt) || (resolvedUid && mStr === resolvedUid) || (uid && mStr === uid);
      });
    });

    const targetQueues = myQueues.length > 0 ? myQueues : safeQueues;
    let acwTime = 20;
    let hasPositiveAcw = false;
    let allExplicitZero = targetQueues.length > 0;
    let smartAcwEnabled = true;
    let smartAcwInactivitySec = 12;
    let smartAcwMaxSec = 90;
    let hasAnySmartEnabled = false;
    let hasExplicitSmartConfig = false;
    let requireDisposition = false;
    const dispSet = new Set();

    targetQueues.forEach((q) => {
      if (Boolean(q.require_disposition)) {
        requireDisposition = true;
      }
      const qAcw = Number(q.acw_time);
      if (Number.isFinite(qAcw) && qAcw > 0) {
        allExplicitZero = false;
        if (!hasPositiveAcw || qAcw > acwTime) {
          acwTime = qAcw;
          hasPositiveAcw = true;
        }
      } else if (q.acw_time !== 0 && q.acw_time !== "0") {
        allExplicitZero = false;
      }
      if (q.smart_acw_enabled !== undefined && q.smart_acw_enabled !== null) {
        hasExplicitSmartConfig = true;
        if (q.smart_acw_enabled !== false) hasAnySmartEnabled = true;
      }
      const qInact = Number(q.smart_acw_inactivity_sec);
      if (Number.isFinite(qInact) && qInact >= 5) {
        smartAcwInactivitySec = Math.max(smartAcwInactivitySec, Math.min(60, qInact));
      }
      const qMax = Number(q.smart_acw_max_sec);
      if (Number.isFinite(qMax) && qMax >= 15) {
        smartAcwMaxSec = Math.max(smartAcwMaxSec, Math.min(300, qMax));
      }
      if (Array.isArray(q.disposition_codes)) {
        q.disposition_codes.forEach((c) => {
          if (c && String(c).trim()) dispSet.add(String(c).trim());
        });
      }
    });

    if (hasExplicitSmartConfig) {
      smartAcwEnabled = hasAnySmartEnabled;
    }
    if (allExplicitZero && !hasPositiveAcw) {
      acwTime = 0;
    }

    return {
      myQueues,
      isQueueMember: myQueues.length > 0,
      acwTime,
      smartAcwEnabled,
      smartAcwInactivitySec,
      smartAcwMaxSec,
      requireDisposition,
      dispositionCodes: dispSet.size > 0 ? Array.from(dispSet) : DEFAULT_DISPOSITIONS
    };
  };

  // Detect WebPhone call end (InCall -> Idle) to automatically enter ACW ONLY for Queue calls
  useEffect(() => {
    const unsub = webphoneManager.subscribe((wpState) => {
      const currStatus = wpState?.callStatus || "Idle";
      if (currStatus === "InCall" || currStatus === "Ringing") {
        const isQ = Boolean(wpState?.isQueueCall || wpState?.queueName);
        if (isQ || currStatus === "InCall") {
          lastInCallQueueRef.current = {
            isQueueCall: isQ,
            queueName: String(wpState?.rawQueueName || wpState?.queueName || "").trim(),
            queueAcwTime:
              wpState?.queueAcwTime !== undefined && wpState?.queueAcwTime !== null
                ? Number(wpState.queueAcwTime)
                : null,
            smartAcwEnabled: wpState?.queueSmartAcwEnabled !== false,
            smartAcwInactivitySec:
              Number(wpState?.queueSmartAcwInactivitySec) >= 5 ? Number(wpState.queueSmartAcwInactivitySec) : null,
            smartAcwMaxSec:
              Number(wpState?.queueSmartAcwMaxSec) >= 15 ? Number(wpState.queueSmartAcwMaxSec) : null,
            requireDisposition: Boolean(wpState?.queueRequireDisposition)
          };
        }
      } else if (currStatus === "Calling") {
        lastInCallQueueRef.current = { isQueueCall: false, queueName: "", queueAcwTime: null };
      }

      if (prevCallStatusRef.current === "InCall" && currStatus === "Idle") {
        const endedQueueMeta = lastInCallQueueRef.current || { isQueueCall: false, queueName: "", queueAcwTime: null };
        lastInCallQueueRef.current = { isQueueCall: false, queueName: "", queueAcwTime: null };

        // ACW only activates when:
        // 1) the agent is ALREADY logged into the queue (never auto-login a logged-out agent!), AND
        // 2) the finished call genuinely came from a Queue (never on direct/internal calls)
        if (endedQueueMeta.isQueueCall && Boolean(agentState?.is_logged_in)) {
          const {
            acwTime,
            smartAcwEnabled: qSmartEnabled,
            smartAcwInactivitySec: qSmartInact,
            smartAcwMaxSec: qSmartMax,
            requireDisposition: qReqDisp
          } = getAgentQueueConfig();
          const effReqDisp = Boolean(endedQueueMeta.requireDisposition || qReqDisp);
          const effSmartEnabled =
            endedQueueMeta.smartAcwEnabled !== undefined ? Boolean(endedQueueMeta.smartAcwEnabled) : qSmartEnabled;
          const effSmartInact = endedQueueMeta.smartAcwInactivitySec || qSmartInact || 12;
          const effSmartMax = endedQueueMeta.smartAcwMaxSec || qSmartMax || 90;
          smartAcwConfigRef.current = {
            enabled: effSmartEnabled,
            inactivitySec: effSmartInact,
            maxSec: effSmartMax
          };

          const hasSpecificAcw =
            endedQueueMeta.queueAcwTime !== null &&
            endedQueueMeta.queueAcwTime !== undefined &&
            Number.isFinite(Number(endedQueueMeta.queueAcwTime));
          let effectiveAcw = Math.max(0, hasSpecificAcw ? Number(endedQueueMeta.queueAcwTime) : acwTime);

          // Smart ACW trigger: even if queue acw_time is 0, protect agent if actively dictating or typing an unsaved note
          const act = smartNoteActivityRef.current;
          const hasLiveNoteWork =
            act.isDictating ||
            act.isAiNoteLoading ||
            (act.hasUnsavedNote && Date.now() - act.lastTypingAt <= effSmartInact * 1000);
          if (effectiveAcw <= 0 && effSmartEnabled && hasLiveNoteWork) {
            effectiveAcw = effSmartInact;
          }
          // Mandatory disposition enforcement: even when queue acw_time is 0, enter ACW so agent cannot skip disposition
          if (effectiveAcw <= 0 && effReqDisp) {
            effectiveAcw = 10;
          }

          if (effectiveAcw > 0) {
            acwActiveRef.current = true;
            requireDispositionRef.current = effReqDisp;
            dispositionSavedRef.current = false;
            acwOvertimeSecRef.current = 0;
            setAcwAwaitingDisposition(false);
            smartAcwExtendedSecRef.current = 0;
            smartAcwBackendModeRef.current = "";
            setSmartAcwHold({ active: false, mode: "", maxRemaining: effSmartMax });
            preAcwStateRef.current = {
              is_logged_in: Boolean(agentState?.is_logged_in),
              status: agentState?.status || "online",
              current_break: agentState?.current_break || null
            };
            setAcwRemaining(effectiveAcw);
            setSelectedDisposition("");
            setDispositionSaved(false);
            setAgentState((prev) => ({
              ...prev,
              is_logged_in: true,
              status: "acw",
              current_break: null,
              user_id: currentUser?.id || prev?.user_id,
              extension: currentUser?.extension || prev?.extension
            }));
            if (typeof window !== "undefined") {
              window.dispatchEvent(
                new CustomEvent("AGENT_ACW_STATE", {
                  detail: {
                    active: true,
                    remaining: effectiveAcw,
                    isQueueCall: true,
                    queueName: endedQueueMeta.queueName || "",
                    smartHold: false,
                    smartMode: "",
                    smartMaxRemaining: effSmartMax,
                    requireDisposition: effReqDisp
                  }
                })
              );
            }
            updateStateOnBackend(
              {
                is_logged_in: true,
                status: "acw",
                current_break: null,
                user_id: currentUser?.id || agentState?.user_id,
                extension: currentUser?.extension || agentState?.extension
              },
              { silent: true }
            );
          }
        }
      }
      prevCallStatusRef.current = currStatus;
    });
    return () => unsub();
  }, [currentUser, queues, agentState?.user_id, agentState?.extension, agentState?.is_logged_in, agentState?.status]);

  // ACW countdown timer with Smart ACW (Note Typing / Voice Dictation / AI Note Protection)
  useEffect(() => {
    if (agentState?.status !== "acw" || !acwActiveRef.current) {
      setSmartAcwHold({ active: false, mode: "", maxRemaining: 90 });
      return;
    }
    const timer = setInterval(() => {
      const cfg = smartAcwConfigRef.current || { enabled: true, inactivitySec: 12, maxSec: 90 };
      const act = smartNoteActivityRef.current;
      const nowMs = Date.now();
      const typingRecent = act.lastTypingAt > 0 && nowMs - act.lastTypingAt <= cfg.inactivitySec * 1000;
      const activeMode = act.isDictating
        ? "dictating"
        : act.isAiNoteLoading
        ? "ai_note"
        : typingRecent
        ? "typing"
        : "";
      const withinCap = smartAcwExtendedSecRef.current < cfg.maxSec;
      const shouldSmartHold = Boolean(cfg.enabled && activeMode && withinCap);

      // Sync supervisor-visible ACW substate once per mode transition
      const desiredBackendMode = shouldSmartHold ? (activeMode === "dictating" ? "dictating" : "writing_note") : "";
      if (desiredBackendMode !== smartAcwBackendModeRef.current) {
        smartAcwBackendModeRef.current = desiredBackendMode;
        const subBreakObj = desiredBackendMode
          ? {
              reason: desiredBackendMode,
              label: desiredBackendMode === "dictating" ? "Dikte Ediyor" : "Not Yazıyor"
            }
          : null;
        updateStateOnBackend(
          {
            is_logged_in: true,
            status: "acw",
            current_break: subBreakObj,
            user_id: currentUser?.id || agentState?.user_id,
            extension: currentUser?.extension || agentState?.extension
          },
          { silent: true }
        );
      }

      setAcwRemaining((prev) => {
        if (shouldSmartHold) {
          const heldVal = prev <= 5 ? Math.max(prev, 5) : prev - 1;
          if (prev <= 5) {
            smartAcwExtendedSecRef.current = Math.min(cfg.maxSec, smartAcwExtendedSecRef.current + 1);
          }
          const maxRem = Math.max(0, cfg.maxSec - smartAcwExtendedSecRef.current);
          setSmartAcwHold({ active: true, mode: activeMode, maxRemaining: maxRem });
          if (typeof window !== "undefined") {
            window.dispatchEvent(
              new CustomEvent("AGENT_ACW_STATE", {
                detail: {
                  active: true,
                  remaining: heldVal,
                  smartHold: true,
                  smartMode: activeMode,
                  smartMaxRemaining: maxRem
                }
              })
            );
          }
          return heldVal;
        }

        const maxRem = Math.max(0, cfg.maxSec - smartAcwExtendedSecRef.current);
        setSmartAcwHold({ active: false, mode: "", maxRemaining: maxRem });
        if (prev <= 1) {
          // Mandatory Disposition Guard: NEVER auto-exit ACW on timeout until disposition is saved
          if (requireDispositionRef.current && !dispositionSavedRef.current) {
            acwOvertimeSecRef.current += 1;
            setAcwAwaitingDisposition(true);
            if (smartAcwBackendModeRef.current !== "awaiting_disposition") {
              smartAcwBackendModeRef.current = "awaiting_disposition";
              updateStateOnBackend(
                {
                  is_logged_in: true,
                  status: "acw",
                  current_break: {
                    reason: "awaiting_disposition",
                    label: "Sonuç Kodu Bekleniyor"
                  },
                  user_id: currentUser?.id || agentState?.user_id,
                  extension: currentUser?.extension || agentState?.extension
                },
                { silent: true }
              );
            }
            if (typeof window !== "undefined") {
              window.dispatchEvent(
                new CustomEvent("AGENT_ACW_STATE", {
                  detail: {
                    active: true,
                    remaining: 0,
                    smartHold: false,
                    smartMode: "",
                    smartMaxRemaining: maxRem,
                    requireDisposition: true,
                    awaitingDisposition: true,
                    overtimeSec: acwOvertimeSecRef.current
                  }
                })
              );
            }
            return 0;
          }
          clearInterval(timer);
          setAcwAwaitingDisposition(false);
          setTimeout(() => {
            finishAcwSession();
          }, 0);
          return 0;
        }
        const nextVal = prev - 1;
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("AGENT_ACW_STATE", {
              detail: {
                active: true,
                remaining: nextVal,
                smartHold: false,
                smartMode: "",
                smartMaxRemaining: maxRem,
                requireDisposition: requireDispositionRef.current,
                awaitingDisposition: false,
                overtimeSec: 0
              }
            })
          );
        }
        return nextVal;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [agentState?.status]);

  useEffect(() => {
    const onFinishAcw = (e) => {
      if (acwActiveRef.current || agentState?.status === "acw") {
        if (requireDispositionRef.current && !dispositionSavedRef.current && !e?.detail?.force) {
          setAcwAwaitingDisposition(true);
          return;
        }
        requireDispositionRef.current = false;
        acwOvertimeSecRef.current = 0;
        setAcwAwaitingDisposition(false);
        finishAcwSession();
      }
    };
    const onDispSelected = (e) => {
      if (e?.detail?.code) {
        setSelectedDisposition(e.detail.code);
        setDispositionSaved(true);
        dispositionSavedRef.current = true;
        setAcwAwaitingDisposition(false);
        // If ACW timer had already expired waiting for mandatory disposition, give a 3s grace window to finish cleanly
        if (acwActiveRef.current && acwOvertimeSecRef.current > 0) {
          acwOvertimeSecRef.current = 0;
          setAcwRemaining((prev) => (prev <= 0 ? 3 : prev));
        }
      }
    };
    const onNoteActivity = (e) => {
      const d = e?.detail || {};
      const act = smartNoteActivityRef.current;
      if (d.mode === "typing") {
        act.lastTypingAt = Date.now();
        if (d.hasUnsavedNote !== undefined) act.hasUnsavedNote = Boolean(d.hasUnsavedNote);
      } else if (d.mode === "dictating") {
        act.isDictating = Boolean(d.active);
        if (d.active) act.lastTypingAt = Date.now();
        if (d.hasUnsavedNote !== undefined) act.hasUnsavedNote = Boolean(d.hasUnsavedNote);
      } else if (d.mode === "ai_note") {
        act.isAiNoteLoading = Boolean(d.active);
        if (d.active) act.lastTypingAt = Date.now();
      } else if (d.mode === "saved" || d.mode === "reset") {
        act.lastTypingAt = 0;
        act.isDictating = false;
        act.isAiNoteLoading = false;
        act.hasUnsavedNote = false;
      }
    };
    window.addEventListener("FINISH_AGENT_ACW", onFinishAcw);
    window.addEventListener("CALL_DISPOSITION_SELECTED", onDispSelected);
    window.addEventListener("AGENT_ACW_ACTIVITY", onNoteActivity);
    return () => {
      window.removeEventListener("FINISH_AGENT_ACW", onFinishAcw);
      window.removeEventListener("CALL_DISPOSITION_SELECTED", onDispSelected);
      window.removeEventListener("AGENT_ACW_ACTIVITY", onNoteActivity);
    };
  }, [agentState?.status, effectiveUserId, currentUser?.extension]);

  // 1-second live timer when logged in (online, break, or acw) — paused when card is hidden
  useEffect(() => {
    if (!agentState?.is_logged_in || !["break", "online", "acw"].includes(agentState?.status)) {
      setLiveBreakSeconds(0);
      return;
    }
    if (!isVisible) {
      return;
    }
    const calcElapsed = () => {
      const startIso =
        agentState?.status === "break"
          ? agentState?.break_start_utc || agentState?.current_break?.start_time_utc || agentState?.status_since_utc
          : agentState?.status_since_utc;
      if (startIso) {
        const ms = Date.now() - new Date(startIso).getTime();
        if (!isNaN(ms) && ms >= 0) {
          return Math.floor(ms / 1000);
        }
      }
      return typeof agentState?.elapsed_seconds === "number" ? agentState.elapsed_seconds : 0;
    };
    setLiveBreakSeconds(calcElapsed());
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      setLiveBreakSeconds((prev) => {
        const fromIso = calcElapsed();
        return fromIso > 0 ? fromIso : prev + 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [agentState, isVisible]);

  const formatTimer = (sec) => {
    const s = Math.max(0, Number(sec) || 0);
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    if (hrs > 0) {
      return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
    }
    return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  };

  const fetchAgentStatus = () => {
    if (acwActiveRef.current) {
      return;
    }
    const params = new URLSearchParams();
    if (currentUser?.id) params.set("user_id", String(currentUser.id));
    if (currentUser?.extension) params.set("extension", String(currentUser.extension));
    const qs = params.toString() ? `?${params.toString()}` : "";
    fetch(`${API_BASE}/api/agent/status${qs}`)
      .then((res) => res.json())
      .then((data) => {
        if (data && !acwActiveRef.current) {
          const nextSt = data.agent_state || data.state || data;
          setAgentState((prev) => {
            if (
              prev &&
              Boolean(prev.is_logged_in) === Boolean(nextSt.is_logged_in) &&
              prev.status === nextSt.status &&
              (prev.current_break?.id || prev.current_break?.name || null) ===
                (nextSt.current_break?.id || nextSt.current_break?.name || null) &&
              prev.status_since_utc === nextSt.status_since_utc &&
              prev.break_start_utc === nextSt.break_start_utc
            ) {
              return prev;
            }
            return nextSt;
          });
        }
      })
      .catch((err) => console.error("Temsilci durumu alınamadı:", err));
  };

  const fetchLatestQueuesAndBreaks = async () => {
    try {
      const ts = Date.now();
      const [resBreaks, resQueues] = await Promise.all([
        tenantFetch(`${API_BASE}/api/settings/breaks?_t=${ts}`, { cache: "no-store" }),
        tenantFetch(`${API_BASE}/api/settings/queues?_t=${ts}`, { cache: "no-store" })
      ]);
      if (resBreaks.ok) {
        const dataBreaks = await resBreaks.json();
        setBreaks(Array.isArray(dataBreaks) ? dataBreaks : (dataBreaks?.breaks || []));
      }
      if (resQueues.ok) {
        const dataQueues = await resQueues.json();
        const qList = Array.isArray(dataQueues) ? dataQueues : (dataQueues?.queues || []);
        setQueues(qList);
        setQueuesLoaded(true);
        return qList;
      }
    } catch (err) {
      // silent background refresh
    }
    return null;
  };

  const fetchUsersAndRolesAndBreaks = async () => {
    try {
      const ts = Date.now();
      const [resUsers, resRoles, resBreaks, resQueues] = await Promise.all([
        tenantFetch(`${API_BASE}/api/settings/users?_t=${ts}`, { cache: "no-store" }),
        tenantFetch(`${API_BASE}/api/settings/roles?_t=${ts}`, { cache: "no-store" }),
        tenantFetch(`${API_BASE}/api/settings/breaks?_t=${ts}`, { cache: "no-store" }),
        tenantFetch(`${API_BASE}/api/settings/queues?_t=${ts}`, { cache: "no-store" })
      ]);
      if (resUsers.ok) {
        const dataUsers = await resUsers.json();
        setUsers(Array.isArray(dataUsers) ? dataUsers : (dataUsers?.users || []));
      }
      if (resRoles.ok) {
        const dataRoles = await resRoles.json();
        setRoles(Array.isArray(dataRoles) ? dataRoles : (dataRoles?.roles || []));
      }
      if (resBreaks.ok) {
        const dataBreaks = await resBreaks.json();
        setBreaks(Array.isArray(dataBreaks) ? dataBreaks : (dataBreaks?.breaks || []));
      }
      if (resQueues.ok) {
        const dataQueues = await resQueues.json();
        setQueues(Array.isArray(dataQueues) ? dataQueues : (dataQueues?.queues || []));
      }
    } catch (err) {
      console.error("Agent verileri yüklenemedi:", err);
    } finally {
      setQueuesLoaded(true);
    }
  };

  const updateStateOnBackend = async (newState, opts = {}) => {
    const isSilent = Boolean(opts?.silent);
    if (!isSilent) {
      setLoading(true);
      setBreakError("");
      setBreakBlockInfo(null);
    }
    try {
      const payload = {
        ...newState,
        user_id: newState.user_id !== undefined ? newState.user_id : (currentUser?.id || agentState?.user_id),
        extension: currentUser?.extension || newState.extension || ""
      };
      const res = await fetch(`${API_BASE}/api/agent/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok && data.status === "success") {
        const updated = data.agent_state || data.state || payload;
        if (!acwActiveRef.current || newState.status === "acw") {
          setAgentState(updated);
        }
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("AGENT_STATUS_UPDATED", { detail: updated }));
        }
      } else if (!res.ok && !isSilent) {
        const errText = data?.detail || "Durum değiştirilemedi (kota/limit dolu olabilir).";
        setBreakError(errText);
        if (data?.can_request_approval && newState?.status === "break" && newState?.current_break) {
          setBreakBlockInfo({
            breakItem: newState.current_break,
            reason_type: data.reason_type || "daily_quota_exceeded",
            queue_name: data.queue_name || "",
            detail: errText
          });
          setApprovalNote("");
        } else {
          setBreakBlockInfo(null);
        }
      }
    } catch (err) {
      if (!isSilent) {
        console.error("Agent durumu güncellenemedi:", err);
      }
    } finally {
      if (!isSilent) {
        setLoading(false);
      }
    }
  };

  const fetchMyBreakApprovalStatus = async () => {
    if (!effectiveUserId || typeof window === "undefined") return;
    try {
      const res = await fetch(`${API_BASE}/api/agent/break-requests/my?t=${Date.now()}`);
      if (!res.ok) return;
      const data = await res.json();
      setPendingBreakReq(data.pending || null);

      const resolved = data.recent_resolved;
      if (resolved && resolved.id && lastResolvedReqIdRef.current !== resolved.id) {
        // Only announce resolutions that occurred during/after this session or when we were waiting
        const wasWaiting = Boolean(pendingBreakReq && pendingBreakReq.id === resolved.id);
        const resolvedAgeSec = resolved.resolved_at
          ? (Date.now() - new Date(resolved.resolved_at).getTime()) / 1000
          : 999;
        if (wasWaiting || resolvedAgeSec <= 25) {
          lastResolvedReqIdRef.current = resolved.id;
          if (resolved.status === "approved") {
            fetchAgentStatus();
            if (typeof window !== "undefined") {
              window.dispatchEvent(new CustomEvent("AGENT_STATUS_UPDATED", { detail: { status: "break" } }));
            }
            const durText =
              resolved.approved_extra_minutes > 0
                ? ` (${resolved.approved_extra_minutes} dk ek süre)`
                : "";
            setApprovalFeedback({
              type: "approved",
              text: `'${resolved.break_name}' talebiniz ${resolved.reviewer_name || "Yönetici"} tarafından onaylandı${durText}. Otomatik olarak molaya geçildi.`
            });
            setTimeout(() => setApprovalFeedback(null), 6500);
          } else if (resolved.status === "rejected") {
            const noteSuffix = resolved.reviewer_note ? ` Not: "${resolved.reviewer_note}"` : "";
            setApprovalFeedback({
              type: "rejected",
              text: `'${resolved.break_name}' talebiniz ${resolved.reviewer_name || "Yönetici"} tarafından reddedildi.${noteSuffix}`
            });
            setTimeout(() => setApprovalFeedback(null), 6500);
          } else if (resolved.status === "expired" && wasWaiting) {
            setApprovalFeedback({
              type: "info",
              text: `'${resolved.break_name}' onay talebiniz yanıtlanmadığı için zaman aşımına uğradı.`
            });
            setTimeout(() => setApprovalFeedback(null), 5000);
          }
        }
      }
    } catch (e) {}
  };

  useEffect(() => {
    if (!effectiveUserId) return;
    fetchMyBreakApprovalStatus();
  }, [effectiveUserId]);

  useEffect(() => {
    if (!pendingBreakReq || !effectiveUserId) return;
    const t = setInterval(() => {
      fetchMyBreakApprovalStatus();
    }, 3000);
    return () => clearInterval(t);
  }, [pendingBreakReq?.id, effectiveUserId]);

  const handleSubmitBreakApprovalRequest = async () => {
    if (!breakBlockInfo?.breakItem || approvalSubmitting) return;
    setApprovalSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/agent/break-requests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: effectiveUserId,
          extension: currentUser?.extension || "",
          agent_name: currentUser?.full_name || "",
          break_item: breakBlockInfo.breakItem,
          reason_type: breakBlockInfo.reason_type,
          limit_detail: breakBlockInfo.detail,
          queue_name: breakBlockInfo.queue_name,
          agent_note: approvalNote.trim()
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.request) {
        setPendingBreakReq(data.request);
        setBreakError("");
        setBreakBlockInfo(null);
        setApprovalNote("");
        setApprovalFeedback({
          type: "info",
          text: `'${data.request.break_name}' için kuyruk yöneticisine onay talebi iletildi. Onaylandığında otomatik olarak molaya geçeceksiniz.`
        });
        setTimeout(() => setApprovalFeedback(null), 5500);
      } else {
        setBreakError(data?.detail || "Onay talebi gönderilemedi.");
      }
    } catch (err) {
      setBreakError("Onay talebi gönderilirken sunucu hatası oluştu.");
    } finally {
      setApprovalSubmitting(false);
    }
  };

  const handleCancelPendingBreakRequest = async () => {
    if (!pendingBreakReq?.id) return;
    try {
      await fetch(`${API_BASE}/api/agent/break-requests/${pendingBreakReq.id}/cancel`, {
        method: "POST"
      });
      setPendingBreakReq(null);
    } catch (e) {}
  };

  const handleSaveDisposition = async (code) => {
    setSelectedDisposition(code);
    const targetCallId = activeCallId || lastEndedCallId;
    if (targetCallId) {
      try {
        await fetch(`${API_BASE}/api/calls/${targetCallId}/notes`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            topic: code,
            notes: `Çağrı Sonuç Kodu (Disposition): ${code}`
          })
        });
      } catch (e) {
        console.error("Disposition kaydedilemedi:", e);
      }
    }
    setDispositionSaved(true);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("CALL_DISPOSITION_SELECTED", { detail: { code, callId: targetCallId } }));
    }
  };

  const safeUsers = Array.isArray(users) ? users : [];
  const safeRoles = Array.isArray(roles) ? roles : [];
  const safeBreaks = Array.isArray(breaks) ? breaks : [];

  const handleLogin = async () => {
    if (!currentUser) return;
    setLoading(true);
    setBreakError("");
    let activeQueues = queues;
    try {
      const freshQueues = await fetchLatestQueuesAndBreaks();
      if (Array.isArray(freshQueues)) {
        activeQueues = freshQueues;
      }
    } catch (e) {}

    const { isQueueMember } = getAgentQueueConfig(activeQueues);
    if (Array.isArray(activeQueues) && activeQueues.length > 0 && !isQueueMember) {
      setLoading(false);
      setBreakError("Herhangi bir çağrı kuyruğuna üye olmadığınız için oturum açamazsınız. Lütfen yöneticinizle iletişime geçiniz.");
      return;
    }
    const newState = {
      is_logged_in: true,
      status: "online",
      current_break: null,
      user_id: currentUser.id,
      extension: currentUser.extension
    };
    await updateStateOnBackend(newState);
    // Asterisk PJSIP kaydının canlı (Reachable) olduğundan emin ol — kuyrukta bekleyen çağrı anında çalsın
    webphoneManager.forceRegisterNow("agent_login");
  };

  const handleLogout = () => {
    const newState = {
      is_logged_in: false,
      status: "offline",
      current_break: null,
      user_id: effectiveUserId,
      extension: currentUser?.extension
    };
    updateStateOnBackend(newState);
    setShowDropdown(false);
  };

  const handleSelectBreak = (breakItem) => {
    const newState = {
      is_logged_in: true,
      status: "break",
      current_break: breakItem,
      user_id: effectiveUserId,
      extension: currentUser?.extension
    };
    updateStateOnBackend(newState);
    setShowDropdown(false);
  };

  const finishAcwSession = () => {
    acwActiveRef.current = false;
    smartAcwExtendedSecRef.current = 0;
    smartAcwBackendModeRef.current = "";
    smartNoteActivityRef.current = {
      lastTypingAt: 0,
      isDictating: false,
      isAiNoteLoading: false,
      hasUnsavedNote: false
    };
    setSmartAcwHold({ active: false, mode: "", maxRemaining: 90 });
    setAcwRemaining(0);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("AGENT_ACW_STATE", {
          detail: { active: false, remaining: 0, explicitEnd: true }
        })
      );
    }
    const wasLoggedIn = Boolean(preAcwStateRef.current?.is_logged_in);
    if (wasLoggedIn) {
      const nextState = {
        is_logged_in: true,
        status: "online",
        current_break: null,
        user_id: effectiveUserId,
        extension: currentUser?.extension
      };
      setAgentState((prev) => ({ ...prev, ...nextState }));
      updateStateOnBackend(nextState, { silent: true });
    } else {
      const nextOffline = {
        is_logged_in: false,
        status: "offline",
        current_break: null,
        user_id: effectiveUserId,
        extension: currentUser?.extension
      };
      setAgentState((prev) => ({ ...prev, ...nextOffline }));
      updateStateOnBackend(nextOffline, { silent: true });
    }
  };

  const handleEndBreak = () => {
    if (acwActiveRef.current || agentState?.status === "acw") {
      finishAcwSession();
      return;
    }
    setAcwRemaining(0);
    const newState = {
      is_logged_in: true,
      status: "online",
      current_break: null,
      user_id: effectiveUserId,
      extension: currentUser?.extension
    };
    updateStateOnBackend(newState);
    webphoneManager.forceRegisterNow("agent_available");
  };

  // Find currently logged in user profile
  const loggedInUser = safeUsers.find(u => String(u.id) === String(effectiveUserId) || (currentUser?.extension && String(u.extension) === String(currentUser.extension))) || currentUser;
  const loggedInUserRoleObj = loggedInUser ? safeRoles.find(r => r.role_code === loggedInUser.role) : null;

  // Filter breaks allowed for this user's role (fallback to all breaks if role has no restriction or is admin)
  const allowedBreakIds = loggedInUserRoleObj ? loggedInUserRoleObj.allowed_breaks || [] : [];
  const roleFiltered = safeBreaks.filter(b => allowedBreakIds.includes(b.id));
  const filteredBreaks = roleFiltered.length > 0 ? roleFiltered : safeBreaks;

  // Check if current break exceeded max_duration_minutes
  const activeBreakMaxMin = Number(agentState?.current_break?.max_duration_minutes || 0);
  const isBreakOvertime = agentState?.status === "break" && activeBreakMaxMin > 0 && liveBreakSeconds > activeBreakMaxMin * 60;

  const { dispositionCodes } = getAgentQueueConfig();

  const isCurrentBreakAuto =
    agentState?.status === "break" &&
    (Boolean(agentState?.current_break?.is_auto_break) ||
      String(agentState?.current_break?.name || "").toLowerCase().startsWith("otomatik mola") ||
      String(agentState?.current_break?.name || "").toLowerCase().includes("çağrı kaçırma") ||
      String(agentState?.current_break?.name || "").toLowerCase().includes("bağlantı koptu"));

  // Status style helper
  const getStatusDisplay = () => {
    if (!agentState?.is_logged_in) {
      return {
        text: "Çevrimdışı (Giriş Yapılmadı)",
        badgeClass: "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200/50 dark:border-slate-700/50",
        indicatorClass: "bg-slate-400"
      };
    }
    if (agentState?.status === "online") {
      if (agentState?.omnichannel_busy) {
        const omniLabel = agentState.omnichannel_label || "Yazışmada";
        return {
          text: `Meşgul (${omniLabel})`,
          badgeClass: "bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 border-rose-200/70 dark:border-rose-800/60",
          indicatorClass: "bg-rose-500 animate-pulse"
        };
      }
      return {
        text: `Müsait (Çağrı Alabilir) • ${formatTimer(liveBreakSeconds)}`,
        badgeClass: "bg-emerald-50 dark:bg-emerald-950/20 text-primary dark:text-emerald-400 border-emerald-200/50 dark:border-emerald-900/30",
        indicatorClass: "bg-primary animate-pulse"
      };
    }
    if (agentState?.status === "acw") {
      const subLbl = smartAcwHold.active
        ? smartAcwHold.mode === "dictating"
          ? "Dikte Ediyor"
          : smartAcwHold.mode === "ai_note"
          ? "AI Not Hazırlanıyor"
          : "Not Yazıyor"
        : "Çağrı Sonrası İşlem";
      return {
        text: `ACW (${subLbl}) • ${formatTimer(acwRemaining || liveBreakSeconds)}`,
        badgeClass: `${lightBg} ${text} ${borderLight}`,
        indicatorClass: `${bg} animate-pulse`
      };
    }
    if (agentState?.status === "break" && agentState?.current_break) {
      if (isCurrentBreakAuto) {
        return {
          text: `${agentState.current_break.name} • ${formatTimer(liveBreakSeconds)}`,
          badgeClass: "bg-slate-800 text-white dark:bg-slate-700 border-slate-600",
          indicatorClass: "bg-white animate-pulse",
          customColor: "#ffffff"
        };
      }
      return {
        text: `Molada (${agentState.current_break.name}) • ${formatTimer(liveBreakSeconds)}`,
        badgeClass: isBreakOvertime
          ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/40 animate-pulse"
          : "bg-amber-50 dark:bg-amber-950/20 text-primary dark:text-amber-400 border-amber-200/50 dark:border-amber-900/30",
        indicatorClass: "bg-primary animate-pulse",
        customColor: agentState.current_break.color
      };
    }
    return {
      text: "Bilinmeyen Durum",
      badgeClass: "bg-slate-100 text-slate-600",
      indicatorClass: "bg-slate-400"
    };
  };

  const statusDisplay = getStatusDisplay();

  const closeBreakErrorModal = () => {
    setBreakError("");
    setBreakBlockInfo(null);
    setApprovalNote("");
  };

  const renderBreakWarningPortal = () => {
    if (!breakError || typeof document === "undefined") return null;
    const canAskSupervisor = Boolean(breakBlockInfo?.breakItem);
    return createPortal(
      <div
        className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-200"
        onClick={closeBreakErrorModal}
      >
        <div
          className="relative w-full max-w-md p-6 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-2xl space-y-5 animate-in zoom-in-95 duration-200 text-center flex flex-col items-center"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={closeBreakErrorModal}
            className="absolute top-4 right-4 h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            title="Kapat"
          >
            <X size={16} />
          </button>
          <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-100 dark:border-rose-900/50 shadow-inner shrink-0">
            <ShieldAlert size={34} className="animate-pulse" />
          </div>
          <div className="space-y-2 w-full">
            <h4 className="font-extrabold text-base text-slate-900 dark:text-white tracking-tight">
              {breakError.includes("kuyruğuna üye olmadığınız")
                ? "Kuyruk Üyeliği Bulunamadı"
                : canAskSupervisor
                ? "Mola Limiti Doldu — Yönetici Onayı Gerekli"
                : "Oturum & Mola Uyarısı"}
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold leading-relaxed">
              {breakError}
            </p>
            {currentUser?.extension && (
              <div className="pt-1">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700">
                  Dahili: {currentUser.extension}
                </span>
              </div>
            )}
          </div>

          {canAskSupervisor ? (
            <div className="w-full space-y-3 text-left">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 space-y-2">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  Kuyruk Yöneticisine Açıklama (Opsiyonel)
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={approvalNote}
                  onChange={(e) => setApprovalNote(e.target.value)}
                  placeholder="Örn: Acil ihtiyaç / İlaç / Kısa ara..."
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
                <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Kuyruk yöneticinize anlık bildirim gönderilir. Yönetici onayladığında otomatik olarak{" "}
                  <strong>{breakBlockInfo.breakItem.name}</strong> molasına geçersiniz.
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={closeBreakErrorModal}
                  disabled={approvalSubmitting}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer"
                >
                  Vazgeç
                </button>
                <button
                  type="button"
                  onClick={handleSubmitBreakApprovalRequest}
                  disabled={approvalSubmitting}
                  className={`flex-[1.7] inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-extrabold text-white transition-all shadow-md cursor-pointer disabled:opacity-60 ${bg} ${hover}`}
                >
                  {approvalSubmitting ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>Gönderiliyor...</span>
                    </>
                  ) : (
                    <>
                      <Send size={13} />
                      <span>Yöneticiden Onay İste</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={closeBreakErrorModal}
              className={`w-full py-2.5 rounded-xl text-xs font-extrabold text-white uppercase tracking-wider transition-all shadow-md cursor-pointer ${bg} ${hover}`}
            >
              Anladım
            </button>
          )}
        </div>
      </div>,
      document.body
    );
  };

  const renderApprovalFeedbackPortal = () => {
    if (!approvalFeedback || typeof document === "undefined") return null;
    return createPortal(
      <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[9995] max-w-md w-[calc(100vw-2rem)] animate-in fade-in slide-in-from-bottom-3 duration-200">
        <div
          className={`px-4 py-3 rounded-2xl border shadow-2xl flex items-start gap-2.5 text-xs font-bold ${
            approvalFeedback.type === "approved"
              ? "bg-emerald-600 border-emerald-500 text-white"
              : approvalFeedback.type === "rejected"
              ? "bg-rose-600 border-rose-500 text-white"
              : "bg-slate-900 dark:bg-slate-800 border-slate-700 text-white"
          }`}
        >
          {approvalFeedback.type === "approved" ? (
            <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
          ) : approvalFeedback.type === "rejected" ? (
            <ShieldAlert size={16} className="shrink-0 mt-0.5" />
          ) : (
            <BellRing size={16} className="shrink-0 mt-0.5" />
          )}
          <span className="flex-1 leading-relaxed">{approvalFeedback.text}</span>
          <button
            type="button"
            onClick={() => setApprovalFeedback(null)}
            className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>
      </div>,
      document.body
    );
  };

  // Kullanıcı herhangi bir aktif çağrı kuyruğuna dahil değilse Oturum / Mola / Çıkış butonunu gösterme
  const isMemberOfAnyQueue = getAgentQueueConfig().isQueueMember;
  if (!queuesLoaded || !isMemberOfAnyQueue) {
    return null;
  }

  if (headerBar) {
    return (
      <div className="shrink-0 pl-2 border-l border-slate-200/80 dark:border-slate-800 flex items-center gap-2">
        {/* Status Indicator Badge (Only shown when logged in) */}
        {agentState.is_logged_in && (
          <span className={`hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-extrabold uppercase border ${statusDisplay.badgeClass}`}>
            <span
              className={`h-2 w-2 rounded-full shrink-0 ${statusDisplay.customColor ? "" : statusDisplay.indicatorClass}`}
              style={statusDisplay.customColor ? { backgroundColor: statusDisplay.customColor } : {}}
            />
            <span className="truncate max-w-[180px]" title={statusDisplay.text}>
              {agentState.status === "online"
                ? (agentState.omnichannel_busy
                    ? `Meşgul (${agentState.omnichannel_label || "Yazışmada"})`
                    : `Müsait • ${formatTimer(liveBreakSeconds)}`)
                : statusDisplay.text}
            </span>
          </span>
        )}

        {!agentState.is_logged_in ? (
          <button
            type="button"
            onClick={handleLogin}
            disabled={!currentUser || loading}
            className={`px-3 py-1.5 rounded-xl ${bg} ${hover} disabled:opacity-40 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer whitespace-nowrap`}
          >
            <LogIn size={14} />
            <span>Sistem Girişi Yap</span>
          </button>
        ) : agentState.status === "acw" ? (
          <button
            type="button"
            onClick={handleEndBreak}
            className={`px-3 py-1.5 rounded-xl ${bg} ${hover} text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer whitespace-nowrap`}
          >
            <Play size={13} />
            <span>Hazırım ({formatTimer(acwRemaining)})</span>
          </button>
        ) : agentState.status === "break" ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleEndBreak}
              className={`px-3 py-1.5 rounded-xl ${bg} ${hover} text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer whitespace-nowrap`}
            >
              <Play size={13} />
              <span>Molayı Bitir ({formatTimer(liveBreakSeconds)})</span>
            </button>
            <button
              type="button"
              onClick={() => setShowDropdown(true)}
              className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer"
              title="Mola Değiştir / Oturumu Kapat"
            >
              <ChevronDown size={14} />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            {pendingBreakReq && (
              <div
                title={`'${pendingBreakReq.break_name}' için kuyruk yöneticisi onayı bekleniyor`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-[11px] font-bold whitespace-nowrap"
              >
                <Loader2 size={12} className="animate-spin shrink-0" />
                <span className="max-w-[130px] truncate">Onay Bekleniyor: {pendingBreakReq.break_name}</span>
                <button
                  type="button"
                  onClick={handleCancelPendingBreakRequest}
                  title="Mola Onay Talebini İptal Et"
                  className="ml-0.5 p-0.5 rounded-md hover:bg-amber-200/60 dark:hover:bg-amber-800/60 transition-colors cursor-pointer"
                >
                  <X size={11} />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowDropdown(true)}
              className={`px-3 py-1.5 rounded-xl ${bg} ${hover} text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer whitespace-nowrap`}
            >
              <Coffee size={14} />
              <span>Mola & Oturum</span>
              <ChevronDown size={13} />
            </button>
          </div>
        )}

        {/* Queue Membership / Break Quota Warning & Approval Modal + Feedback Toast */}
        {renderBreakWarningPortal()}
        {renderApprovalFeedbackPortal()}

        {/* Break Status & Session Popup Modal (Portal) */}
        {showDropdown && typeof document !== "undefined" && createPortal(
          <div
            className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-200"
            onClick={() => setShowDropdown(false)}
          >
            <div
              className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-200"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`p-2.5 rounded-xl ${lightBg} ${text} border ${borderLight}`}>
                    <Coffee size={18} />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-tight">
                      Mola Durumları & Oturum
                    </h3>
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {agentState.status === "break" && agentState?.current_break
                        ? `Aktif Mola: ${agentState.current_break.name} (${formatTimer(liveBreakSeconds)})`
                        : `Durum: Müsait • ${formatTimer(liveBreakSeconds)}`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDropdown(false)}
                  className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  title="Kapat"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="p-5 overflow-y-auto space-y-4">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full py-3.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold shadow-md shadow-rose-500/20 transition-all flex items-center justify-center gap-2.5 cursor-pointer"
                >
                  <LogOut size={16} />
                  <span>Oturumu Kapat (Logout)</span>
                </button>
                {agentState.status === "break" && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowDropdown(false);
                      handleEndBreak();
                    }}
                    className={`w-full flex items-center justify-between px-4 py-3 rounded-xl ${bg} ${hover} text-white text-xs font-bold shadow-md transition-all cursor-pointer`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Play size={15} />
                      <span>Molayı Bitir ve Müsait Duruma Geç</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-lg bg-white/20 text-[10px] font-mono">
                      {formatTimer(liveBreakSeconds)}
                    </span>
                  </button>
                )}
                <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between mb-2.5 pt-2">
                    <span className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      Mola Türü Seçin ({filteredBreaks.length})
                    </span>
                    <span className="text-[10px] text-slate-400">
                      Tıklayarak molaya ayrılabilirsiniz
                    </span>
                  </div>
                  {filteredBreaks.length === 0 ? (
                    <div className="text-xs text-slate-450 text-center py-6 bg-slate-50 dark:bg-slate-950/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 italic">
                      Bu role izin verilen mola bulunmamaktadır.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {filteredBreaks.map((b) => {
                        const isCurrent = agentState.status === "break" && String(agentState?.current_break?.id) === String(b.id);
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => handleSelectBreak(b)}
                            className={`flex items-center justify-between gap-2 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                              isCurrent
                                ? `${lightBg} ${border} ring-1 ring-current`
                                : "bg-slate-50/70 dark:bg-slate-950/40 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-100/70 dark:hover:bg-slate-800/50"
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="h-3 w-3 rounded-full shrink-0 shadow-sm ring-2 ring-white dark:ring-slate-900"
                                style={{ backgroundColor: b.color || "#f59e0b" }}
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                                  {b.name}
                                </div>
                                {Number(b.max_duration_minutes) > 0 ? (
                                  <div className="text-[10px] font-semibold text-slate-400 flex items-center gap-1 mt-0.5">
                                    <Clock size={10} /> Maks {b.max_duration_minutes} dk
                                  </div>
                                ) : (
                                  <div className="text-[10px] text-slate-400 mt-0.5">
                                    Süre sınırı yok
                                  </div>
                                )}
                              </div>
                            </div>
                            {isCurrent && (
                              <span className={`px-2 py-0.5 rounded-md text-[9px] font-extrabold uppercase ${bg} text-white shrink-0`}>
                                Aktif
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
              <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowDropdown(false)}
                  className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm shadow-rose-500/20 transition-all cursor-pointer"
                >
                  Vazgeç
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
      </div>
    );
  }

  return (
    <div className={compact ? "mt-4 pt-3 border-t border-slate-100 dark:border-slate-800" : ""}>
    <div
      className={`${
        compact
          ? "p-3.5 bg-slate-50/70 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800/80 rounded-2xl"
          : "p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/85 rounded-2xl shadow-sm"
      } transition-all duration-300`}
    >
      <div className="pb-3 border-b border-slate-100 dark:border-slate-800/60 mb-3 flex flex-col gap-2">
        <div className={`flex ${compact ? "flex-col items-start gap-1.5" : "items-center justify-between"}`}>
          <h4 className="font-bold text-[11px] text-slate-700 dark:text-slate-300 uppercase tracking-wide">
            Temsilci Oturumu
          </h4>
          
          {/* Status Indicator Badge (Only shown when logged in) */}
          {agentState.is_logged_in && (
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase border ${statusDisplay.badgeClass}`}>
              <span 
                className={`h-1.5 w-1.5 rounded-full shrink-0 ${statusDisplay.customColor ? "" : statusDisplay.indicatorClass}`} 
                style={statusDisplay.customColor ? { backgroundColor: statusDisplay.customColor } : {}}
              />
              <span className="truncate">{statusDisplay.text}</span>
            </span>
          )}
        </div>

        {/* Logged In User Profile Summary */}
        {agentState.is_logged_in && loggedInUser && (
          <div className="flex items-center gap-2.5 p-2 bg-white dark:bg-slate-900 border border-slate-200/50 dark:border-slate-800/60 rounded-xl mt-0.5">
            <img src={loggedInUser.avatar} className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200/20 shrink-0" alt="" />
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-slate-800 dark:text-white leading-tight truncate">{loggedInUser.full_name}</p>
              <p className="text-[8px] font-bold text-slate-450 dark:text-slate-500 uppercase tracking-wider mt-0.5 truncate">
                Dahili: {loggedInUser.extension} • {loggedInUserRoleObj ? loggedInUserRoleObj.name : loggedInUser.role}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Automatic Break (RONA / Disconnect) Anthracite Warning Banner */}
      {isCurrentBreakAuto && (
        <div className="mb-3 p-3 rounded-xl bg-slate-800 text-white border border-slate-600 flex items-start gap-2.5 text-[11px] font-semibold shadow-sm">
          <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-400" />
          <div className="flex-1">
            <div className="font-extrabold">Otomatik Mola Aktif ({agentState?.current_break?.name})</div>
            <div className="text-[10px] text-slate-300 mt-0.5">
              Çağrı kaçırma veya bağlantı kopması nedeniyle sistem sizi otomatik molaya aldı. Çağrı alabilmek için &quot;Molayı Bitir&quot; butonuna tıklayın.
            </div>
          </div>
        </div>
      )}

      {/* Automatic Queue Logout (End of Shift) Info Banner */}
      {!agentState?.is_logged_in && agentState?.auto_logout_info?.reason && (
        <div className="mb-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 flex items-start gap-2.5 text-[11px] font-semibold shadow-sm">
          <Clock size={16} className="shrink-0 mt-0.5 text-amber-500" />
          <div className="flex-1">
            <div className="font-extrabold">Otomatik Çıkış Yapıldı</div>
            <div className="text-[10px] opacity-90 mt-0.5">
              {agentState.auto_logout_info.reason}
            </div>
          </div>
        </div>
      )}

      {/* Pending Graceful Auto-Logout (While In Call) Info Banner */}
      {agentState?.is_logged_in && agentState?.pending_auto_logout && (
        <div className="mb-3 p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center gap-2 text-amber-700 dark:text-amber-300 text-[11px] font-bold">
          <Clock size={15} className="shrink-0" />
          <span>Mesai süresi doldu; mevcut görüşmeniz bittiğinde oturumunuz otomatik kapatılacaktır.</span>
        </div>
      )}

      {/* Pending Break Supervisor Approval Banner (Card Mode) */}
      {pendingBreakReq && agentState?.status !== "break" && (
        <div className="mb-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800/60 flex items-center justify-between gap-2 text-[11px] font-semibold shadow-sm">
          <div className="flex items-center gap-2 min-w-0">
            <Loader2 size={14} className="animate-spin text-amber-600 dark:text-amber-400 shrink-0" />
            <div className="min-w-0">
              <div className="font-extrabold truncate">
                Yönetici Onayı Bekleniyor ({pendingBreakReq.break_name})
              </div>
              <div className="text-[10px] opacity-80">
                Onaylandığında otomatik olarak molaya geçeceksiniz.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCancelPendingBreakRequest}
            className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-[10px] font-bold hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-colors cursor-pointer shrink-0"
          >
            İptal
          </button>
        </div>
      )}

      {/* Queue Membership / Break Quota Warning & Approval Modal + Feedback Toast */}
      {renderBreakWarningPortal()}
      {renderApprovalFeedbackPortal()}

      {/* Break Overtime Warning Banner */}
      {isBreakOvertime && (
        <div className="mb-3 p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center gap-2 text-amber-700 dark:text-amber-300 text-[11px] font-bold animate-pulse">
          <AlertTriangle size={15} className="shrink-0" />
          <span>Mola süre sınırını ({activeBreakMaxMin} dk) aştınız! Lütfen oturuma dönün.</span>
        </div>
      )}

      {loading ? (
        <div className="text-center py-6 text-xs text-slate-500">Güncelleniyor...</div>
      ) : (
        <div className="space-y-3 relative">
          
          {/* OFFLINE: User select and Login Button */}
          {!agentState.is_logged_in && (
            <div className="space-y-2.5">
              <button
                onClick={handleLogin}
                disabled={!currentUser || loading}
                className="w-full flex items-center justify-center gap-2 py-3 bg-primary hover:bg-primary disabled:opacity-40 text-white rounded-xl text-xs font-bold transition-all shadow-sm shadow-indigo-500/10"
              >
                <LogIn size={15} />
                <span>Sistem Girişi Yap</span>
              </button>
            </div>
          )}

          {/* ACW MODE: Countdown + Quick Disposition Selector + Finish ACW Button */}
          {agentState.is_logged_in && agentState.status === "acw" && (
            <div className={`p-3.5 rounded-xl border ${borderLight} ${lightBg} space-y-3`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Clock size={14} className={text} />
                  <span className={`text-xs font-extrabold ${text}`}>Çağrı Sonrası İşlem (ACW)</span>
                </div>
                <span className={`px-2 py-0.5 rounded-lg text-xs font-black font-mono ${bg} text-white`}>
                  {formatTimer(acwRemaining)}
                </span>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                    <Tag size={11} /> Çağrı Sonuç Kodu Seçin:
                  </span>
                  {dispositionSaved && (
                    <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 size={11} /> Kaydedildi
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {dispositionCodes.map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => handleSaveDisposition(code)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all ${
                        selectedDisposition === code
                          ? `${bg} text-white ${border} shadow-sm`
                          : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-400"
                      }`}
                    >
                      {code}
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={handleEndBreak}
                className={`w-full flex items-center justify-center gap-2 py-2.5 ${bg} ${hover} text-white rounded-xl text-xs font-bold transition-all shadow-sm`}
              >
                <Play size={14} />
                <span>Hazırım (ACW Bitir & Müsait Ol)</span>
              </button>
            </div>
          )}

          {/* ONLINE/BREAK: Interactive Buttons */}
          {agentState.is_logged_in && agentState.status !== "acw" && (
            <div className="space-y-2">
              
              {agentState.status === "break" ? (
                /* IN BREAK: End Break Button */
                <button
                  onClick={handleEndBreak}
                  className={`w-full flex items-center justify-center gap-2 py-3 ${bg} ${hover} text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer`}
                >
                  <Play size={15} />
                  <span>Molayı Bitir ({formatTimer(liveBreakSeconds)})</span>
                </button>
              ) : (
                /* ONLINE: Break Options Modal Trigger */
                <button
                  onClick={() => setShowDropdown(true)}
                  className={`w-full flex items-center justify-between gap-2 px-4 py-3 ${bg} ${hover} text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer`}
                >
                  <div className="flex items-center gap-2">
                    <Coffee size={15} />
                    <span>Mola Durumları</span>
                  </div>
                  <ChevronDown size={15} />
                </button>
              )}

              {/* Mola Toggle Helper for break state */}
              {agentState.status === "break" && (
                <button
                  onClick={() => setShowDropdown(true)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 transition-all cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Coffee size={13} className={text} />
                    Mola Değiştir / Oturumu Kapat
                  </span>
                  <ChevronDown size={13} />
                </button>
              )}

              {/* Break Status & Session Popup Modal (Portal) */}
              {showDropdown && typeof document !== "undefined" && createPortal(
                <div
                  className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-200"
                  onClick={() => setShowDropdown(false)}
                >
                  <div
                    className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-200"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {/* Modal Header */}
                    <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className={`p-2.5 rounded-xl ${lightBg} ${text} border ${borderLight}`}>
                          <Coffee size={18} />
                        </div>
                        <div>
                          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-tight">
                            Mola Durumları & Oturum
                          </h3>
                          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            {agentState.status === "break" && agentState?.current_break
                              ? `Aktif Mola: ${agentState.current_break.name} (${formatTimer(liveBreakSeconds)})`
                              : `Durum: Müsait • ${formatTimer(liveBreakSeconds)}`}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowDropdown(false)}
                        className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                        title="Kapat"
                      >
                        <X size={16} />
                      </button>
                    </div>

                    {/* Modal Content */}
                    <div className="p-5 overflow-y-auto space-y-4">
                      {/* Full-width red Logout Button above break options */}
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full py-3.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold shadow-md shadow-rose-500/20 transition-all flex items-center justify-center gap-2.5 cursor-pointer"
                      >
                        <LogOut size={16} />
                        <span>Oturumu Kapat (Logout)</span>
                      </button>

                      {/* If currently on break, show quick Resume button */}
                      {agentState.status === "break" && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowDropdown(false);
                            handleEndBreak();
                          }}
                          className={`w-full flex items-center justify-between px-4 py-3 rounded-xl ${bg} ${hover} text-white text-xs font-bold shadow-md transition-all cursor-pointer`}
                        >
                          <div className="flex items-center gap-2.5">
                            <Play size={15} />
                            <span>Molayı Bitir ve Müsait Duruma Geç</span>
                          </div>
                          <span className="px-2 py-0.5 rounded-lg bg-white/20 text-[10px] font-mono">
                            {formatTimer(liveBreakSeconds)}
                          </span>
                        </button>
                      )}

                      <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
                        <div className="flex items-center justify-between mb-2.5 pt-2">
                          <span className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                            Mola Türü Seçin ({filteredBreaks.length})
                          </span>
                          <span className="text-[10px] text-slate-400">
                            Tıklayarak molaya ayrılabilirsiniz
                          </span>
                        </div>

                        {filteredBreaks.length === 0 ? (
                          <div className="text-xs text-slate-450 text-center py-6 bg-slate-50 dark:bg-slate-950/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 italic">
                            Bu role izin verilen mola bulunmamaktadır.
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {filteredBreaks.map((b) => {
                              const isCurrent = agentState.status === "break" && String(agentState?.current_break?.id) === String(b.id);
                              return (
                                <button
                                  key={b.id}
                                  type="button"
                                  onClick={() => handleSelectBreak(b)}
                                  className={`flex items-center justify-between gap-2 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                                    isCurrent
                                      ? `${lightBg} ${border} ring-1 ring-current`
                                      : "bg-slate-50/70 dark:bg-slate-950/40 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-100/70 dark:hover:bg-slate-800/50"
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span
                                      className="h-3 w-3 rounded-full shrink-0 shadow-sm ring-2 ring-white dark:ring-slate-900"
                                      style={{ backgroundColor: b.color || "#f59e0b" }}
                                    />
                                    <div className="min-w-0">
                                      <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                                        {b.name}
                                      </div>
                                      {Number(b.max_duration_minutes) > 0 ? (
                                        <div className="text-[10px] font-semibold text-slate-400 flex items-center gap-1 mt-0.5">
                                          <Clock size={10} /> Maks {b.max_duration_minutes} dk
                                        </div>
                                      ) : (
                                        <div className="text-[10px] text-slate-400 mt-0.5">
                                          Süre sınırı yok
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                  {isCurrent && (
                                    <span className={`px-2 py-0.5 rounded-md text-[9px] font-extrabold uppercase ${bg} text-white shrink-0`}>
                                      Aktif
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Modal Footer */}
                    <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex items-center justify-end gap-3">
                      <button
                        type="button"
                        onClick={() => setShowDropdown(false)}
                        className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm shadow-rose-500/20 transition-all cursor-pointer"
                      >
                        Vazgeç
                      </button>
                    </div>
                  </div>
                </div>,
                document.body
              )}

            </div>
          )}

        </div>
      )}
    </div>
    </div>
  );
}
