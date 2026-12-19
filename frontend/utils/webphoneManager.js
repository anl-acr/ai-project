import {
  playRingtoneSound,
  stopRingtoneSound,
  playCallWaitingBeep,
  stopCallWaitingBeep,
  playRingbackTone,
  stopRingbackTone,
  resolveAudioDeviceId
} from "./audioHelper";
import {
  isDesktopApp,
  isNativeElectron,
  sendDesktopNotification
} from "./desktopBridge";
import {
  getSavedNoiseSuppressionMode,
  saveNoiseSuppressionMode,
  getNoiseModeLabel,
  buildMicConstraintsForMode,
  processMicrophoneStream,
  disposeAudioTrackAndPipeline,
  disposeAllActiveNoisePipelines,
  VALID_NOISE_MODES
} from "./noiseSuppressionEngine";
import { getDeviceKeySync } from "./deviceIdentity";
import headsetHidManager from "./headsetHidManager";

const CLIENT_WEBPHONE_APP_VERSION = "v3.16.32";

let SIP = null;
async function ensureSipLoaded() {
  if (!SIP && typeof window !== "undefined") {
    SIP = await import("sip.js");
  }
  return SIP;
}

class WebphoneManager {
  constructor() {
    this.listeners = new Set();
    this.userAgent = null;
    this.registerer = null;
    this.session = null;
    this.linesMap = new Map(); // lineId -> lineObj
    this.lineCounter = 0;
    this.audioEl = null;
    this.durationInterval = null;
    this.registerNotifyInterval = null;
    this.groupRingingInterval = null;
    this.notifiedGroupCallIds = new Set();
    this.activeUserKey = null;
    this._initInFlight = false;
    this._uaGeneration = 0;
    this.confAudioCtx = null;
    this.confMicStream = null;
    this.acquiredMicBundles = new Set();

    // Multi-tab conflict guard & client hardware/browser telemetry
    this._tabId = "tab_" + Math.random().toString(36).slice(2, 10) + "_" + Date.now().toString(36);
    this._tabPeers = new Map();
    this._tabBc = null;
    this._tabSyncExt = "";
    this._prevAudioInputCount = null;
    this._remoteRefreshInProgress = false;
    this._telemetryCache = {
      mic_count: null,
      speaker_count: null,
      selected_mic_label: "",
      mic_permission: "unknown",
      audio_context_state: "unknown",
      secure_context: typeof window !== "undefined" ? Boolean(window.isSecureContext) : true,
      cookies_enabled: typeof navigator !== "undefined" ? Boolean(navigator.cookieEnabled) : true,
      storage_ok: true,
      last_device_disconnect_at: null,
      last_device_disconnect_reason: "",
      ice_mode: "unknown",
      ice_state: "idle",
      last_ice_error: "",
      last_probed_at: 0
    };

    this.state = {
      isLoadingConfig: true,
      webrtcConfig: null,
      registered: false,
      callStatus: "Idle", // "Idle" | "Calling" | "Ringing" | "InCall"
      dialNumber: "",
      remoteNumber: "",
      remoteDisplayName: "",
      queueName: "",
      isQueueCall: false,
      rawQueueName: "",
      queueAcwTime: null,
      queueSmartAcwEnabled: true,
      queueSmartAcwInactivitySec: 12,
      queueSmartAcwMaxSec: 90,
      queueRequireDisposition: false,
      callDuration: 0,
      callQuality: null,
      isMuted: false,
      isOnHold: false,
      noiseSuppressionMode: getSavedNoiseSuppressionMode(), // "ai" | "standard" | "off"
      callNotification: null,
      error: "",
      activeSipCallId: null,
      isWebphoneScreenActive: false,
      backendHost: "localhost:8000",
      currentUser: null,
      // Multi-line & Conference state
      lines: [],
      activeLineId: null,
      isConferenceActive: false,
      attendedTransferPending: false,
      // Group ringing calls alert state (visual only, no ringtone)
      groupRingingCalls: [],
      // CTI & CRM Customer Card / Screen Pop state
      ctiCustomerInfo: null,
      // WebPhone System Health & Readiness Diagnostics state
      diagnosticsModalOpen: false,
      diagnosticsDismissedKey: "",
      memorySaverDetected: false,
      memorySaverFreezeCount: 0,
      lastFreezeDurationSec: 0,
      webLockActive: false,
      lastMicErrorCode: "",
      initStartedAt: 0,
      healthReport: null,
      duplicateTabBlocked: false,
      openTabsCount: 1,
      clientAppVersion: CLIENT_WEBPHONE_APP_VERSION,
      remoteRefreshNotice: "",
      // Sleep/Wake Auto-Recovery state
      lastWakeRecoveryAt: 0,
      wakeRecoveryCount: 0,
      lastWakeReason: "",
      // USB Headset WebHID state
      hidSupported: false,
      hidConnected: false,
      hidConnecting: false,
      hidDeviceName: "",
      hidHasLedSupport: false,
      hidLastError: "",
      hidLastButtonEvent: ""
    };

    this._lastWakeReconnectAt = 0;
    this._wakeReconnectTimer = null;
    this._systemSuspendedAt = 0;

    this.startGlobalDurationLoop();
    this.initAudioDeviceHotSwapListeners();
    this.initSystemHealthWatchers();
    this.initHeadsetHidIntegration();
    this.refreshClientTelemetrySnapshot().catch(() => {});
  }

  _pruneTabPeers() {
    const now = Date.now();
    for (const [tid, rec] of this._tabPeers.entries()) {
      if (!rec || now - rec.ts > 20000) {
        this._tabPeers.delete(tid);
      }
    }
    const count = 1 + this._tabPeers.size;
    if (count !== this.state.openTabsCount) {
      this.setState({ openTabsCount: count });
    }
    return count;
  }

  initMultiTabSync(ext) {
    if (typeof window === "undefined") return;
    const extStr = String(ext || "").trim();
    if (!extStr) return;
    // Multi-tab guard applies only to browser web_phone (not Electron desktop or native mobile)
    const ct = this.getCurrentClientDevice();
    if (ct !== "web_phone") return;
    if (typeof BroadcastChannel === "undefined") return;

    if (this._tabBc && this._tabSyncExt === extStr) {
      try {
        this._tabBc.postMessage({
          type: "ping",
          tabId: this._tabId,
          ext: extStr,
          active: Boolean(this.state.registered && !this.state.duplicateTabBlocked),
          ts: Date.now()
        });
      } catch (_) {}
      return;
    }

    if (this._tabBc) {
      try { this._tabBc.close(); } catch (_) {}
      this._tabBc = null;
    }
    this._tabPeers.clear();
    this._tabSyncExt = extStr;

    try {
      const bc = new BroadcastChannel("nornia_webphone_tab_sync");
      this._tabBc = bc;
      bc.onmessage = (ev) => {
        const msg = ev?.data;
        if (!msg || !msg.tabId || msg.tabId === this._tabId) return;
        if (String(msg.ext || "") !== this._tabSyncExt) return;

        if (msg.type === "bye") {
          this._tabPeers.delete(msg.tabId);
          this._pruneTabPeers();
          return;
        }

        this._tabPeers.set(msg.tabId, { active: Boolean(msg.active), ts: Date.now() });
        this._pruneTabPeers();

        if (msg.type === "hello" || msg.type === "ping") {
          try {
            bc.postMessage({
              type: "pong",
              tabId: this._tabId,
              ext: this._tabSyncExt,
              active: Boolean(this.state.registered && !this.state.duplicateTabBlocked),
              ts: Date.now()
            });
          } catch (_) {}
        } else if (msg.type === "pong") {
          // If another tab is ALREADY actively registered while we haven't finished registering yet, yield cleanly
          if (msg.active && !this.state.registered && !this._explicitTakeover) {
            this.yieldToOtherTab();
          }
        } else if (msg.type === "takeover") {
          this.yieldToOtherTab();
        }
      };

      if (!this._tabUnloadBound) {
        this._tabUnloadBound = true;
        window.addEventListener("beforeunload", () => {
          try {
            if (this._tabBc && this._tabSyncExt) {
              this._tabBc.postMessage({ type: "bye", tabId: this._tabId, ext: this._tabSyncExt, ts: Date.now() });
            }
          } catch (_) {}
        });
      }

      bc.postMessage({
        type: "hello",
        tabId: this._tabId,
        ext: extStr,
        active: Boolean(this.state.registered && !this.state.duplicateTabBlocked),
        ts: Date.now()
      });
    } catch (_) {}
  }

  yieldToOtherTab() {
    this._explicitTakeover = false;
    this._uaGeneration = (this._uaGeneration || 0) + 1;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.registerer) {
      try { this.registerer.unregister().catch(() => {}); } catch (_) {}
      this.registerer = null;
    }
    if (this.userAgent) {
      const oldUa = this.userAgent;
      this.userAgent = null;
      try { oldUa.stop(); } catch (_) {}
    }
    this.setState({
      registered: false,
      duplicateTabBlocked: true,
      error: ""
    });
  }

  async takeOverFromOtherTab() {
    this._explicitTakeover = true;
    const extStr = String(this.state.webrtcConfig?.agentExtension || this.state.currentUser?.extension || this._tabSyncExt || "").trim();
    try {
      if (this._tabBc && extStr) {
        this._tabBc.postMessage({ type: "takeover", tabId: this._tabId, ext: extStr, ts: Date.now() });
      }
    } catch (_) {}
    this.setState({ duplicateTabBlocked: false, error: "" });
    if (this.state.webrtcConfig) {
      await this.startUserAgent(this.state.webrtcConfig);
    } else if (this.state.currentUser) {
      this.activeUserKey = null;
      await this.init({ backendHost: this.state.backendHost, currentUser: this.state.currentUser });
    }
    setTimeout(() => { this._explicitTakeover = false; }, 3000);
  }

  async refreshClientTelemetrySnapshot({ fromDeviceChange = false } = {}) {
    if (typeof window === "undefined") return this._telemetryCache;
    const next = { ...this._telemetryCache, last_probed_at: Date.now() };
    try {
      next.secure_context = Boolean(window.isSecureContext);
      next.cookies_enabled = typeof navigator !== "undefined" ? Boolean(navigator.cookieEnabled) : true;
    } catch (_) {}

    try {
      const probeKey = "__nornia_storage_probe__";
      window.localStorage.setItem(probeKey, "1");
      window.localStorage.removeItem(probeKey);
      next.storage_ok = true;
    } catch (_) {
      next.storage_ok = false;
    }

    try {
      if (navigator.mediaDevices && typeof navigator.mediaDevices.enumerateDevices === "function") {
        const devs = await navigator.mediaDevices.enumerateDevices();
        const mics = devs.filter((d) => d.kind === "audioinput");
        const spks = devs.filter((d) => d.kind === "audiooutput");
        if (fromDeviceChange && this._prevAudioInputCount !== null && mics.length < this._prevAudioInputCount) {
          next.last_device_disconnect_at = Date.now();
          next.last_device_disconnect_reason = `USB/Bluetooth mikrofon veya kulaklık bağlantısı koptu (${this._prevAudioInputCount} -> ${mics.length} giriş cihazı).`;
        }
        this._prevAudioInputCount = mics.length;
        next.mic_count = mics.length;
        next.speaker_count = spks.length;
        const savedMicId = typeof localStorage !== "undefined" ? (localStorage.getItem("aida_mic_device_id") || "") : "";
        const chosenMic = (savedMicId && mics.find((m) => m.deviceId === savedMicId)) || mics.find((m) => m.deviceId === "default") || mics[0];
        next.selected_mic_label = String(chosenMic?.label || (mics.length > 0 ? "Varsayılan Mikrofon" : "")).slice(0, 120);
      }
    } catch (_) {}

    try {
      if (navigator.permissions && typeof navigator.permissions.query === "function") {
        const st = await navigator.permissions.query({ name: "microphone" });
        if (st?.state) next.mic_permission = String(st.state).toLowerCase();
      }
    } catch (_) {}

    try {
      const ctx = this.confAudioCtx || this._ringAudioCtx || null;
      if (ctx && ctx.state) {
        next.audio_context_state = String(ctx.state).toLowerCase();
      } else if (this.state.registered) {
        next.audio_context_state = "running";
      }
    } catch (_) {}

    this._telemetryCache = next;
    return next;
  }

  buildClientTelemetryPayload() {
    if (typeof window !== "undefined" && Date.now() - (this._telemetryCache.last_probed_at || 0) > 12000) {
      this.refreshClientTelemetrySnapshot().catch(() => {});
    }
    const openTabs = this._pruneTabPeers();
    return {
      mic_count: this._telemetryCache.mic_count,
      speaker_count: this._telemetryCache.speaker_count,
      selected_mic_label: this._telemetryCache.selected_mic_label || "",
      mic_permission: this._telemetryCache.mic_permission || "unknown",
      audio_context_state: this._telemetryCache.audio_context_state || "unknown",
      secure_context: this._telemetryCache.secure_context,
      cookies_enabled: this._telemetryCache.cookies_enabled,
      storage_ok: this._telemetryCache.storage_ok,
      open_tabs_count: openTabs,
      is_duplicate_tab: Boolean(this.state.duplicateTabBlocked),
      client_app_version: CLIENT_WEBPHONE_APP_VERSION,
      client_utc_ms: Date.now(),
      last_device_disconnect_at: this._telemetryCache.last_device_disconnect_at,
      last_device_disconnect_reason: this._telemetryCache.last_device_disconnect_reason || "",
      ice_mode: this._telemetryCache.ice_mode || "unknown",
      ice_state: this._telemetryCache.ice_state || "idle",
      last_ice_error: this._telemetryCache.last_ice_error || "",
      page_hidden: typeof document !== "undefined" ? document.visibilityState === "hidden" : false
    };
  }

  async executeRemoteSafeCacheRefresh(cmdObj) {
    if (typeof window === "undefined" || this._remoteRefreshInProgress) return;
    this._remoteRefreshInProgress = true;
    const notice = cmdObj?.reason || "Yönetici talebiyle Web Telefon önbelleği temizlenip yeniden bağlanılıyor...";
    this.setState({ remoteRefreshNotice: notice });
    try {
      // Clear ONLY our origin's CacheStorage (never touches other websites' cookies/storage)
      if ("caches" in window && typeof window.caches?.keys === "function") {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((k) => window.caches.delete(k).catch(() => {})));
      }
    } catch (_) {}
    try {
      // Clear only volatile UI/SIP cache keys while preserving user login session
      const volatilePrefixes = ["aida_webrtc_cache_", "aida_sip_cache_", "aida_ui_cache_"];
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && volatilePrefixes.some((p) => k.startsWith(p))) {
          localStorage.removeItem(k);
        }
      }
    } catch (_) {}
    try {
      if (this.registerer) await this.registerer.unregister().catch(() => {});
    } catch (_) {}
    try {
      if (this.userAgent) this.userAgent.stop();
    } catch (_) {}
    setTimeout(() => {
      try {
        window.location.reload();
      } catch (_) {}
    }, 1100);
  }

  initAudioDeviceHotSwapListeners() {
    if (typeof window === "undefined") return;
    const handleUpdate = () => {
      const savedMode = getSavedNoiseSuppressionMode();
      if (savedMode !== this.state.noiseSuppressionMode) {
        this.setState({ noiseSuppressionMode: savedMode });
      }
      if (this._deviceSwapDebounce) clearTimeout(this._deviceSwapDebounce);
      this._deviceSwapDebounce = setTimeout(() => {
        this.refreshClientTelemetrySnapshot({ fromDeviceChange: true }).catch(() => {});
        this.applyAudioDevicePreferences();
        this.runDiagnosticsCheck({ reason: "devicechange" });
      }, 300);
    };
    const handleNoiseModeEvent = (e) => {
      const requested = e?.detail?.mode || getSavedNoiseSuppressionMode();
      this.setNoiseSuppressionMode(requested, {
        silent: Boolean(e?.detail?.silent),
        fromEvent: true,
        force: Boolean(e?.detail?.force)
      });
    };
    const handleActiveMohUpdated = () => {
      this.cachedMohArrayBuffer = null;
      this.cachedMohTimestamp = 0;
      for (const line of this.linesMap.values()) {
        if (line.isOnHold && line.callStatus === "InCall" && !this.state.isConferenceActive) {
          this.stopLineHoldMusic(line);
          this.startLineHoldMusic(line);
        }
      }
    };
    window.addEventListener("AUDIO_DEVICES_UPDATED", handleUpdate);
    window.addEventListener("NOISE_MODE_UPDATED", handleNoiseModeEvent);
    window.addEventListener("ACTIVE_MOH_UPDATED", handleActiveMohUpdated);
    if (navigator.mediaDevices && typeof navigator.mediaDevices.addEventListener === "function") {
      navigator.mediaDevices.addEventListener("devicechange", handleUpdate);
    }
  }

  initSystemHealthWatchers() {
    if (typeof window === "undefined") return;
    if (this._healthWatchersBound) return;
    this._healthWatchersBound = true;

    // 1. Acquire a perpetual Web Lock so Chrome/Edge Memory Saver treats this tab as active
    this.acquireBackgroundWakeLock();

    // 2. Network online/offline listeners
    window.addEventListener("online", () => {
      this.runDiagnosticsCheck({ reason: "network_online" });
      if (!this.state.registered && this.state.currentUser) {
        this.reloadWebrtcConfig();
      }
    });
    window.addEventListener("offline", () => {
      this.runDiagnosticsCheck({ reason: "network_offline", autoOpenIfCritical: true });
    });

    // 3. Page Lifecycle API: detect Chrome/Edge "Memory Saver" freeze & resume
    // Only flag Memory Saver if the browser explicitly froze/discarded the document AND PBX registration dropped.
    // Standard background setInterval throttling (30-60s) happens even when Memory Saver is OFF and must NOT trigger false warnings.
    this._freezeStartedAt = 0;
    if (document.wasDiscarded && !this.state.registered) {
      this.setState({
        memorySaverDetected: true,
        memorySaverFreezeCount: (this.state.memorySaverFreezeCount || 0) + 1,
        lastFreezeDurationSec: 60
      });
    }
    document.addEventListener("freeze", () => {
      this._freezeStartedAt = Date.now();
    });
    document.addEventListener("resume", () => {
      const frozenSec = this._freezeStartedAt ? Math.round((Date.now() - this._freezeStartedAt) / 1000) : 0;
      this._freezeStartedAt = 0;
      // Only raise warning if the freeze actually lasted >= 15s AND caused PBX connection loss while Web Lock was not protecting
      if (frozenSec >= 15 && !this.state.registered && !this.state.webLockActive) {
        this.setState({
          memorySaverDetected: true,
          memorySaverFreezeCount: (this.state.memorySaverFreezeCount || 0) + 1,
          lastFreezeDurationSec: frozenSec
        });
      }
      if (!this.state.registered && this.state.currentUser) {
        this.reloadWebrtcConfig();
      }
      this.runDiagnosticsCheck({ reason: "memory_saver_resume", autoOpenIfCritical: true });
    });

    // 4. Periodic health refresh, silent keepalive & OS sleep-wake drift detector
    this._lastDriftTickAt = Date.now();
    if (this._driftInterval) clearInterval(this._driftInterval);
    this._driftInterval = setInterval(() => {
      const now = Date.now();
      const elapsedMs = now - (this._lastDriftTickAt || now);
      this._lastDriftTickAt = now;
      if (this.state.currentUser) {
        // Ensure Web Lock stays active so browser never discards the tab
        if (!this._webLockHeld) {
          this.acquireBackgroundWakeLock();
        }
        // Detect OS sleep/hibernate: 15s timer jumped >= 45s
        if (elapsedMs >= 45000) {
          console.log(`[WebphoneManager] Sleep/wake time drift detected (${Math.round(elapsedMs / 1000)}s). Triggering recovery...`);
          this.forceWakeReconnect("system_sleep_drift", { delayMs: 1200 });
          return;
        }
        this.runDiagnosticsCheck({ reason: "periodic" });
      }
    }, 15000);

    // 4b. Desktop Electron native powerMonitor bridge (instant wake/unlock detection)
    if (typeof window !== "undefined" && window.aidaDesktop && typeof window.aidaDesktop.onPowerEvent === "function") {
      try {
        window.aidaDesktop.onPowerEvent((ev) => {
          const evType = String(ev?.type || "");
          if (evType === "suspend" || evType === "lock-screen") {
            this._systemSuspendedAt = Date.now();
            return;
          }
          if (evType === "resume" || evType === "unlock-screen") {
            const sleptSec = this._systemSuspendedAt ? Math.round((Date.now() - this._systemSuspendedAt) / 1000) : 0;
            this._systemSuspendedAt = 0;
            // On unlock-screen, reconnect if suspended >= 10s or not currently registered
            if (evType === "resume" || sleptSec >= 10 || !this.state.registered) {
              console.log(`[WebphoneManager] Desktop power event '${evType}' (slept ${sleptSec}s). Scheduling wake reconnect...`);
              this.forceWakeReconnect(`desktop_${evType}`, { delayMs: 1500 });
            }
          }
        });
      } catch (ePower) {
        console.warn("[WebphoneManager] Desktop powerMonitor subscription warning:", ePower?.message || ePower);
      }
    }

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && this.state.currentUser) {
        if (!this.state.registered && !this._initInFlight) {
          this.reloadWebrtcConfig();
        }
        this.runDiagnosticsCheck({ reason: "visibility_visible", autoOpenIfCritical: true });
      }
    });

    // 5. Microphone permission live watcher
    if (navigator.permissions && typeof navigator.permissions.query === "function") {
      navigator.permissions
        .query({ name: "microphone" })
        .then((permStatus) => {
          permStatus.onchange = () => {
            if (permStatus.state === "granted") {
              this.setState({ lastMicErrorCode: "" });
            }
            this.runDiagnosticsCheck({ reason: "mic_permission_change", autoOpenIfCritical: true });
          };
        })
        .catch(() => {});
    }
  }

  forceWakeReconnect(reason = "system_wake", { delayMs = 0 } = {}) {
    if (typeof window === "undefined") return;
    if (!this.state.currentUser) return;
    if (this.state.webrtcConfig?.webPhoneEnabled === false) return;

    const now = Date.now();
    if (now - (this._lastWakeReconnectAt || 0) < 3000) return;
    this._lastWakeReconnectAt = now;

    if (this._wakeReconnectTimer) {
      clearTimeout(this._wakeReconnectTimer);
      this._wakeReconnectTimer = null;
    }

    const executeRecovery = async () => {
      if (!this.state.currentUser) return;

      // Resume suspended Web Audio contexts
      try {
        if (this.sharedAudioCtx && this.sharedAudioCtx.state === "suspended") {
          await this.sharedAudioCtx.resume().catch(() => {});
        }
        if (this.silentFallbackCtx && this.silentFallbackCtx.state === "suspended") {
          await this.silentFallbackCtx.resume().catch(() => {});
        }
      } catch {}

      // Quietly re-verify WebHID headset after USB bus wake
      try {
        headsetHidManager.autoConnectAuthorizedDevice().catch(() => {});
      } catch {}

      const hasLiveCall = Array.from(this.linesMap.values()).some(
        (l) => l.callStatus === "InCall" || l.callStatus === "Calling" || l.callStatus === "Ringing"
      );

      this.setState({
        lastWakeRecoveryAt: Date.now(),
        wakeRecoveryCount: (this.state.wakeRecoveryCount || 0) + 1,
        lastWakeReason: reason
      });

      if (hasLiveCall) {
        // Keep active call media untouched; only verify signaling transport
        try {
          if (this.userAgent?.transport && typeof this.userAgent.transport.connect === "function") {
            await this.userAgent.transport.connect().catch(() => {});
          }
          if (this.registerer && typeof this.registerer.register === "function") {
            await this.registerer.register().catch(() => {});
          }
        } catch {}
      } else {
        // Cleanly rebuild potentially stale/half-open WSS + SIP REGISTER
        this._reconnectAttempt = 0;
        this.reloadWebrtcConfig();
      }

      setTimeout(() => {
        this.runDiagnosticsCheck({ reason: `wake_recovery_${reason}`, autoOpenIfCritical: false });
      }, 2500);
    };

    if (delayMs > 0) {
      this._wakeReconnectTimer = setTimeout(() => {
        this._wakeReconnectTimer = null;
        executeRecovery();
      }, delayMs);
    } else {
      executeRecovery();
    }
  }

  initHeadsetHidIntegration() {
    if (typeof window === "undefined") return;
    if (this._hidBound) return;
    this._hidBound = true;

    headsetHidManager.subscribe((hidState) => {
      this.setState({
        hidSupported: Boolean(hidState.supported),
        hidConnected: Boolean(hidState.connected),
        hidConnecting: Boolean(hidState.connecting),
        hidDeviceName: hidState.deviceName || "",
        hidHasLedSupport: Boolean(hidState.hasLedSupport),
        hidLastError: hidState.lastError || "",
        hidLastButtonEvent: hidState.lastButtonEvent || ""
      });
    });

    headsetHidManager.setActionHandler((action) => {
      const status = this.state.callStatus;
      if (action === "answer") {
        if (status === "Ringing") {
          this.answerCall().catch((e) => console.warn("[WebphoneManager] HID answer error:", e));
        }
      } else if (action === "hangup") {
        if (status === "Ringing" || status === "InCall" || status === "Calling") {
          this.hangupCall();
        }
      } else if (action === "toggle_mute") {
        if (status === "InCall" || status === "Calling") {
          this.toggleMute();
        }
      } else if (action === "toggle_hold") {
        if (status === "InCall") {
          this.toggleHold();
        }
      }
    });

    headsetHidManager.init().catch(() => {});
  }

  async connectHidHeadset() {
    return await headsetHidManager.requestAndConnect();
  }

  async disconnectHidHeadset() {
    await headsetHidManager.disconnect({ rememberDisabled: true });
    return { ok: true };
  }

  acquireBackgroundWakeLock() {
    if (typeof window === "undefined") return;
    if (this._webLockHeld) return;
    if (navigator.locks && typeof navigator.locks.request === "function") {
      this._webLockHeld = true;
      this.setState({ webLockActive: true });
      navigator.locks
        .request("aida_webphone_keepalive_lock", { mode: "shared" }, () => {
          return new Promise(() => {
            // Never resolves while page is open — prevents Chromium Memory Saver from discarding tab
          });
        })
        .catch(() => {
          this._webLockHeld = false;
          this.setState({ webLockActive: false });
        });
    }
  }

  openDiagnosticsModal() {
    this.setState({ diagnosticsModalOpen: true });
    this.runDiagnosticsCheck({ reason: "manual_open", autoOpenIfCritical: false });
  }

  closeDiagnosticsModal(dismissSignature = "") {
    const patch = { diagnosticsModalOpen: false };
    if (dismissSignature) {
      patch.diagnosticsDismissedKey = dismissSignature;
    }
    this.setState(patch);
  }

  acknowledgeMemorySaverWarning() {
    this.setState({ memorySaverDetected: false });
    this.runDiagnosticsCheck({ reason: "ack_memory_saver", autoOpenIfCritical: false });
  }

  async requestMicrophonePermissionNow() {
    if (typeof window === "undefined") return false;
    this.getUnlockedAudioContext();
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
      await this.runDiagnosticsCheck({ reason: "mic_request_failed" });
      return false;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      stream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch (e) {}
      });
      this.setState({ lastMicErrorCode: "" });
      await this.runDiagnosticsCheck({ reason: "mic_request_granted" });
      return true;
    } catch (err) {
      const errName = String(err?.name || "UnknownError");
      this.setState({ lastMicErrorCode: errName });
      await this.runDiagnosticsCheck({ reason: "mic_request_error", autoOpenIfCritical: true });
      return false;
    }
  }

  async unlockAudioAndTestSpeaker() {
    if (typeof window === "undefined") return false;
    try {
      const ctx = this.getUnlockedAudioContext();
      if (ctx && ctx.state === "suspended") {
        await ctx.resume();
      }
      if (ctx) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
        osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12); // A5
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.36);
      }
      await this.runDiagnosticsCheck({ reason: "speaker_tested" });
      return true;
    } catch (e) {
      return false;
    }
  }

  async runDiagnosticsCheck(options = {}) {
    if (typeof window === "undefined") return null;

    const curUser = this.state.currentUser;
    const savedUserId =
      sessionStorage.getItem("current_user_id") || localStorage.getItem("current_user_id") || "";
    const curExtStr = String(curUser?.extension || "").trim();
    const hasNumericExt = /^\d+$/.test(curExtStr);
    const isSuperAdminWithoutExt =
      (curUser?.username === "admin" || curUser?.id === "admin" || curExtStr.toLowerCase() === "admin" || (!curUser && savedUserId === "admin")) &&
      !hasNumericExt &&
      !this.state.webrtcConfig?.agentExtension;

    const items = [];
    let criticalCount = 0;
    let warningCount = 0;

    // 1. Network Connectivity
    const isOnline = navigator.onLine !== false;
    if (!isOnline) {
      criticalCount++;
      items.push({
        id: "network",
        title: "İnternet & Ağ Bağlantısı",
        status: "error",
        summary: "Bilgisayarınızın internet veya yerel ağ bağlantısı kesildi.",
        solution: "Wi-Fi veya Ethernet kablo bağlantınızı kontrol edin. Bağlantı geldiğinde santral otomatik bağlanacaktır.",
        actionType: "retry_all",
        actionLabel: "Yeniden Kontrol Et"
      });
    } else {
      items.push({
        id: "network",
        title: "İnternet & Ağ Bağlantısı",
        status: "ok",
        summary: "Ağ bağlantısı aktif ve çevrimiçi.",
        solution: ""
      });
    }

    // 2. Secure Context (HTTPS / localhost requirement for WebRTC getUserMedia)
    const isSecure = Boolean(window.isSecureContext) && Boolean(navigator.mediaDevices);
    if (!isSecure) {
      criticalCount++;
      items.push({
        id: "secure_context",
        title: "Güvenli Bağlantı (HTTPS / WebRTC)",
        status: "error",
        summary: "Tarayıcı güvenlik kuralları gereği HTTP bağlantıda mikrofon erişimi engelleniyor.",
        solution: "Web Telefon'un mikrofonu kullanabilmesi için sayfaya güvenli bağlantı (https://) üzerinden erişmelisiniz.",
        actionType: "switch_https",
        actionLabel: "HTTPS Bağlantısına Geç"
      });
    } else {
      items.push({
        id: "secure_context",
        title: "Güvenli Bağlantı (HTTPS / WebRTC)",
        status: "ok",
        summary: "Güvenli WebRTC medya ortamı (HTTPS) doğrulandı.",
        solution: ""
      });
    }

    // 3. Microphone Hardware & Browser Permission
    let micPermState = "unknown";
    if (navigator.permissions && typeof navigator.permissions.query === "function") {
      try {
        const p = await navigator.permissions.query({ name: "microphone" });
        micPermState = p.state; // "granted" | "prompt" | "denied"
      } catch (e) {}
    }

    let audioInputs = [];
    let audioOutputs = [];
    if (navigator.mediaDevices && typeof navigator.mediaDevices.enumerateDevices === "function") {
      try {
        const nowMs = Date.now();
        const useCachedDevs =
          options.reason === "periodic" &&
          Array.isArray(this._cachedEnumeratedDevices) &&
          this._cachedEnumeratedAt &&
          nowMs - this._cachedEnumeratedAt < 60000;
        const devs = useCachedDevs
          ? this._cachedEnumeratedDevices
          : await navigator.mediaDevices.enumerateDevices();
        if (!useCachedDevs) {
          this._cachedEnumeratedDevices = devs;
          this._cachedEnumeratedAt = nowMs;
        }
        audioInputs = devs.filter((d) => d.kind === "audioinput");
        audioOutputs = devs.filter((d) => d.kind === "audiooutput");
      } catch (e) {}
    }

    const lastMicErr = this.state.lastMicErrorCode || "";
    if (!isSecure) {
      items.push({
        id: "microphone",
        title: "Mikrofon Donanımı & İzin",
        status: "error",
        summary: "HTTPS bağlantısı olmadığı için mikrofon API'si kullanılamıyor.",
        solution: "Lütfen önce HTTPS bağlantısına geçin."
      });
    } else if (micPermState === "denied" || lastMicErr === "NotAllowedError" || lastMicErr === "PermissionDeniedError") {
      criticalCount++;
      items.push({
        id: "microphone",
        title: "Mikrofon İzni Engellenmiş",
        status: "error",
        summary: "Tarayıcıda bu site için mikrofon kullanım izni reddedilmiş.",
        solution: "Adres çubuğunun solundaki Kilit / Site Ayarları (🔒) ikonuna tıklayıp 'Mikrofon -> İzin Ver' olarak değiştirin ve sayfayı yenileyin.",
        actionType: "request_mic",
        actionLabel: "İzni Tekrar Dene"
      });
    } else if (audioInputs.length === 0 || lastMicErr === "NotFoundError" || lastMicErr === "DevicesNotFoundError") {
      criticalCount++;
      items.push({
        id: "microphone",
        title: "Mikrofon / Kulaklık Bulunamadı",
        status: "error",
        summary: "Bilgisayarınıza takılı aktif bir mikrofon veya kulaklık tespit edilemedi.",
        solution: "Kulaklığınızın USB veya Jak kablosunun takılı olduğundan ve işletim sistemi ses ayarlarında etkin olduğundan emin olun.",
        actionType: "rescan_devices",
        actionLabel: "Cihazları Yeniden Tara"
      });
    } else if (lastMicErr === "NotReadableError" || lastMicErr === "TrackStartError") {
      criticalCount++;
      items.push({
        id: "microphone",
        title: "Mikrofon Başka Uygulamada Kilitli",
        status: "error",
        summary: "Mikrofon donanımına şu anda erişilemiyor (Başka bir uygulama kullanıyor olabilir).",
        solution: "Zoom, Teams veya mikrofonu özel modda kilitleyen diğer uygulamaları kapatıp tekrar deneyin.",
        actionType: "request_mic",
        actionLabel: "Mikrofonu Tekrar Dene"
      });
    } else if (micPermState === "prompt") {
      warningCount++;
      items.push({
        id: "microphone",
        title: "Mikrofon İzni Bekleniyor",
        status: "warning",
        summary: `${audioInputs.length} mikrofon bulundu ancak tarayıcı izni henüz onaylanmadı.`,
        solution: "Çağrı geldiğinde sesinizin karşı tarafa gitmesi için aşağıdaki butona tıklayıp 'İzin Ver' seçeneğini onaylayın.",
        actionType: "request_mic",
        actionLabel: "Mikrofon İznini Şimdi Ver"
      });
    } else {
      const activeMicName =
        audioInputs.find((d) => d.label)?.label || `${audioInputs.length} Mikrofon Cihazı Hazır`;
      items.push({
        id: "microphone",
        title: "Mikrofon Donanımı & İzin",
        status: "ok",
        summary: `Mikrofon hazır ve izin verildi (${activeMicName}).`,
        solution: ""
      });
    }

    // 4. PBX / Asterisk WSS SIP Connection Status
    const ext = this.state.webrtcConfig?.agentExtension || curUser?.extension || "";
    const deviceBlocked = Boolean(this.state.webrtcConfig?.deviceBlocked);
    const webPhoneDisabled = this.state.webrtcConfig?.webPhoneEnabled === false && !deviceBlocked;
    const currentDeviceKey = getDeviceKeySync();
    const elapsedSinceInitMs = this.state.initStartedAt ? Date.now() - this.state.initStartedAt : 99999;
    const isInitialConnecting =
      !this.state.registered &&
      !this.state.error &&
      !deviceBlocked &&
      (this.state.isLoadingConfig || this._initInFlight || elapsedSinceInitMs < 6500);

    if (isSuperAdminWithoutExt) {
      items.push({
        id: "pbx_connection",
        title: "Santral (WSS / SIP) Bağlantısı",
        status: "ok",
        summary: "Sistem Yöneticisi (Admin) hesabı — Dahili telefon kaydı gerekmiyor.",
        solution: ""
      });
    } else if (deviceBlocked) {
      criticalCount++;
      items.push({
        id: "pbx_connection",
        title: "Yetkisiz Bilgisayar (Cihaz Kilidi Engeli)",
        status: "error",
        summary: `Bu bilgisayar (${currentDeviceKey}) Dahili ${ext} için güvenilir cihaz listesinde bulunmuyor.`,
        solution: `Cihaz Anahtarınızı (${currentDeviceKey}) sistem yöneticinize iletin veya Sistem Ayarları > Kullanıcılar > Bağlantı Geçmişi sekmesinden bu cihazı yetkilendirin.`,
        actionType: "copy_device_key",
        actionLabel: "Cihaz Anahtarını Kopyala"
      });
    } else if (webPhoneDisabled) {
      warningCount++;
      items.push({
        id: "pbx_connection",
        title: "Web Telefon Devre Dışı",
        status: "warning",
        summary: "Bu kullanıcı veya profil için Web Telefon özelliği kapatılmış.",
        solution: "Kullanıcı ayarlarından Web Telefon yetkisini veya aktif profil cihaz seçimini kontrol edin."
      });
    } else if (!ext) {
      warningCount++;
      items.push({
        id: "pbx_connection",
        title: "Dahili Numara (Extension) Tanımsız",
        status: "warning",
        summary: "Kullanıcı hesabınıza atanmış bir dahili abone numarası (Örn: 1000) bulunmuyor.",
        solution: "Sistem Ayarları > Kullanıcılar ekranından bu hesaba bir dahili numara tanımlayın."
      });
    } else if (this.state.registered) {
      items.push({
        id: "pbx_connection",
        title: "Santral (WSS / SIP) Bağlantısı",
        status: "ok",
        summary: `Santral bağlantısı aktif — Dahili ${ext} çevrimiçi (Kayıtlı).`,
        solution: ""
      });
    } else if (isInitialConnecting) {
      items.push({
        id: "pbx_connection",
        title: "Santral (WSS / SIP) Bağlantısı",
        status: "connecting",
        summary: `Dahili ${ext} için santral bağlantısı kuruluyor, lütfen bekleyin...`,
        solution: ""
      });
    } else {
      criticalCount++;
      items.push({
        id: "pbx_connection",
        title: "Santral Bağlantısı Yok (Çevrimdışı)",
        status: "error",
        summary:
          this.state.error ||
          `Dahili ${ext} şu anda santrale kayıtlı değil. Gelen aramalar size düşmeyecektir.`,
        solution:
          "Santral ses sunucusu (WSS 8089 portu) erişimini veya ağ güvenlik duvarını kontrol edin ve 'Yeniden Bağlan' butonuna tıklayın.",
        actionType: "reconnect_pbx",
        actionLabel: "Santrale Yeniden Bağlan"
      });
    }

    // 5. Browser Memory Saver / Background Tab Sleep Protection
    // If PBX registration is active, Web Lock is held, or user manually refreshed diagnostics, clear any stale Memory Saver warning.
    const isManualRefresh =
      options.reason === "manual_refresh" ||
      options.reason === "manual_retry" ||
      options.reason === "manual_rescan" ||
      options.reason === "manual_open";
    const activeMemorySaverIssue =
      Boolean(this.state.memorySaverDetected) &&
      !this.state.registered &&
      !this.state.webLockActive &&
      !isManualRefresh;

    if (activeMemorySaverIssue) {
      warningCount++;
      items.push({
        id: "memory_saver",
        title: "Tarayıcı Bellek Tasarrufu (Sekme Uyutma) Algılandı!",
        status: "warning",
        summary: `Tarayıcınız arka planda bu sekmeyi ${this.state.lastFreezeDurationSec || ""} sn boyunca uyuttuğu tespit edildi.`,
        solution:
          "Chrome/Edge 'Bellek Tasarrufu (Memory Saver)' modu açık olduğunda arka plandaki sekmeler dondurulur ve santral bağlantınız kopabilir. Lütfen aşağıdaki butondan Performans ayarlarını açıp bu siteyi 'Her zaman etkin tut' listesine ekleyin.",
        actionType: "copy_memory_saver_url",
        actionLabel: "Ayar Adresini Kopyala & Kapat"
      });
    } else {
      items.push({
        id: "memory_saver",
        title: "Arka Plan & Bellek Tasarrufu Koruması",
        status: "ok",
        summary: this.state.webLockActive
          ? "Web Lock & Akıllı Uyanık Tutma Koruması aktif (Sekme uyutulmaya karşı korumalı)."
          : "Arka plan sekme izleme aktif.",
        solution: ""
      });
    }

    // 6. Speaker & Ringtone Autoplay Readiness
    const spkCount = audioOutputs.length;
    const audioSuspended =
      this.sharedAudioCtx && this.sharedAudioCtx.state === "suspended";
    if (audioSuspended) {
      warningCount++;
      items.push({
        id: "audio_output",
        title: "Zil Sesi & Hoparlör Etkinleştirme",
        status: "warning",
        summary: "Tarayıcı otomatik ses çalma kısıtlaması nedeniyle ses motoru etkileşim bekliyor.",
        solution: "Gelen aramalarda zil sesinin çalması için aşağıdaki test butonuna bir kez tıklayın.",
        actionType: "test_speaker",
        actionLabel: "Hoparlörü Etkinleştir & Test Et"
      });
    } else {
      items.push({
        id: "audio_output",
        title: "Hoparlör & Zil Sesi Çıkışı",
        status: "ok",
        summary: spkCount > 0 ? `${spkCount} ses çıkış cihazı hazır.` : "Sistem varsayılan ses çıkışı hazır.",
        solution: "",
        actionType: "test_speaker",
        actionLabel: "Test Sesi Çal"
      });
    }

    const issueSignature = items
      .filter((i) => i.status === "error")
      .map((i) => `${i.id}:${i.status}`)
      .join("|");

    const fullSignature = items
      .map((i) => `${i.id}:${i.status}:${i.summary}`)
      .join("|");

    const report = {
      checkedAt: Date.now(),
      criticalCount,
      warningCount,
      isHealthy: criticalCount === 0 && warningCount === 0,
      hasBlockingIssue: criticalCount > 0,
      issueSignature,
      fullSignature,
      items
    };

    const nextPatch = { healthReport: report };
    if (!activeMemorySaverIssue && this.state.memorySaverDetected) {
      nextPatch.memorySaverDetected = false;
    }

    // Never auto-open the diagnostics modal intrusively over the workspace;
    // issues are surfaced via the leftmost red heartbeat alert button in the top bar
    // and open the diagnostics modal only when the user clicks it.

    const prevReport = this.state.healthReport;
    const isUnchangedPeriodic =
      options.reason === "periodic" &&
      !this.state.diagnosticsModalOpen &&
      !nextPatch.diagnosticsModalOpen &&
      nextPatch.memorySaverDetected === undefined &&
      prevReport &&
      prevReport.fullSignature === fullSignature;

    if (!isUnchangedPeriodic) {
      this.setState(nextPatch);
    }
    return report;
  }

  ensureAudioElement(lineId = "global") {
    if (typeof window === "undefined") return null;
    const domId = `aida-webphone-audio-${lineId}`;
    let existing = document.getElementById(domId);
    if (!existing) {
      existing = document.createElement("audio");
      existing.id = domId;
      existing.autoplay = true;
      existing.playsInline = true;
      existing.style.display = "none";
      document.body.appendChild(existing);
    }
    if (lineId === "global") {
      this.audioEl = existing;
    }
    return existing;
  }

  removeLineAudioElement(lineId) {
    if (typeof window === "undefined" || !lineId) return;
    const domId = `aida-webphone-audio-${lineId}`;
    const el = document.getElementById(domId);
    if (el) {
      try {
        el.pause();
        el.srcObject = null;
        el.remove();
      } catch (e) {}
    }
  }

  startGlobalDurationLoop() {
    if (typeof window === "undefined") return;
    if (this.durationInterval) clearInterval(this.durationInterval);
    this.durationInterval = setInterval(() => {
      let changed = false;
      for (const line of this.linesMap.values()) {
        if (line.callStatus === "InCall" && line.establishedAt) {
          const nextDur = Math.max(0, Math.floor((Date.now() - line.establishedAt) / 1000));
          if (nextDur !== line.callDuration) {
            line.callDuration = nextDur;
            changed = true;
            if (nextDur === 1 || nextDur % 2 === 0) {
              this.sampleLineQosSnapshot(line).then((snap) => {
                if (snap && this.state.activeLineId === line.id && line.callStatus === "InCall") {
                  this.setState({ callQuality: snap });
                }
              }).catch(() => {});
            }
          }
        }
      }
      if (changed) {
        this.syncLinesToState();
      }
    }, 1000);
  }

  getNextLineNumber() {
    const used = new Set();
    for (const l of this.linesMap.values()) {
      used.add(l.lineNumber);
    }
    let n = 1;
    while (used.has(n)) n++;
    return n;
  }

  syncLinesToState(extraPatch = {}) {
    const allLines = Array.from(this.linesMap.values()).sort((a, b) => a.lineNumber - b.lineNumber);
    let actId = extraPatch.activeLineId !== undefined ? extraPatch.activeLineId : this.state.activeLineId;

    if (!actId || !this.linesMap.has(actId)) {
      const inCallOrRinging =
        allLines.find((l) => l.callStatus === "Ringing") ||
        allLines.find((l) => l.callStatus === "Calling") ||
        allLines.find((l) => l.callStatus === "InCall" && !l.isOnHold) ||
        allLines[0] ||
        null;
      actId = inCallOrRinging ? inCallOrRinging.id : null;
    }

    const activeLine = actId ? this.linesMap.get(actId) : null;
    this.session = activeLine ? activeLine.session : null;

    const serializedLines = allLines.map((l) => ({
      id: l.id,
      lineNumber: l.lineNumber,
      remoteNumber: l.remoteNumber,
      remoteDisplayName: l.remoteDisplayName,
      queueName: l.queueName || "",
      isQueueCall: Boolean(l.isQueueCall || l.queueName),
      rawQueueName: l.rawQueueName || l.queueName || "",
      queueAcwTime: l.queueAcwTime ?? null,
      queueSmartAcwEnabled: l.queueSmartAcwEnabled !== false,
      queueSmartAcwInactivitySec: l.queueSmartAcwInactivitySec ?? 12,
      queueSmartAcwMaxSec: l.queueSmartAcwMaxSec ?? 90,
      queueRequireDisposition: Boolean(l.queueRequireDisposition),
      queueCallScriptEnabled: Boolean(l.queueCallScriptEnabled),
      queueCallScriptText: l.queueCallScriptText || "",
      queueMaxCallDurationEnabled: Boolean(l.queueMaxCallDurationEnabled),
      queueMaxCallDurationSec: Number(l.queueMaxCallDurationSec || 0),
      queueMaxCallDurationWarnSec: Number(l.queueMaxCallDurationWarnSec ?? 60),
      todayRepeatCount: Number(l.todayRepeatCount || 0),
      repeatCallerThreshold: Number(l.repeatCallerThreshold || 2),
      callStatus: l.callStatus,
      callDuration: l.callDuration,
      isMuted: l.isMuted,
      isOnHold: l.isOnHold,
      sipCallId: l.sipCallId,
      direction: l.direction
    }));

    const inCallLines = allLines.filter((l) => l.callStatus === "InCall");
    const nextConfActive =
      inCallLines.length >= 2
        ? extraPatch.isConferenceActive !== undefined
          ? extraPatch.isConferenceActive
          : this.state.isConferenceActive
        : false;

    if (!nextConfActive && this.confAudioCtx) {
      this.teardownConferenceAudioBridge();
    }

    if (allLines.length === 0) {
      this.releaseAllIdleMicrophoneResources();
    }

    const nextAttendedPending =
      allLines.length >= 2
        ? extraPatch.attendedTransferPending !== undefined
          ? extraPatch.attendedTransferPending
          : this.state.attendedTransferPending
        : false;

    const prevCallStatus = this.state.callStatus;
    const isReturningToIdle = allLines.length === 0 && prevCallStatus !== "Idle";
    const patch = {
      ...extraPatch,
      lines: serializedLines,
      activeLineId: actId,
      isConferenceActive: nextConfActive,
      attendedTransferPending: nextAttendedPending,
      callStatus: activeLine ? activeLine.callStatus : "Idle",
      remoteNumber: activeLine ? activeLine.remoteNumber : "",
      remoteDisplayName: activeLine ? activeLine.remoteDisplayName : "",
      queueName: activeLine ? activeLine.queueName || "" : "",
      isQueueCall: activeLine ? Boolean(activeLine.isQueueCall || activeLine.queueName) : false,
      rawQueueName: activeLine ? activeLine.rawQueueName || activeLine.queueName || "" : "",
      queueAcwTime: activeLine ? (activeLine.queueAcwTime ?? null) : null,
      queueSmartAcwEnabled: activeLine ? activeLine.queueSmartAcwEnabled !== false : true,
      queueSmartAcwInactivitySec: activeLine ? (activeLine.queueSmartAcwInactivitySec ?? 12) : 12,
      queueSmartAcwMaxSec: activeLine ? (activeLine.queueSmartAcwMaxSec ?? 90) : 90,
      queueRequireDisposition: activeLine ? Boolean(activeLine.queueRequireDisposition) : false,
      queueCallScriptEnabled: activeLine ? Boolean(activeLine.queueCallScriptEnabled) : false,
      queueCallScriptText: activeLine ? (activeLine.queueCallScriptText || "") : "",
      queueMaxCallDurationEnabled: activeLine ? Boolean(activeLine.queueMaxCallDurationEnabled) : false,
      queueMaxCallDurationSec: activeLine ? Number(activeLine.queueMaxCallDurationSec || 0) : 0,
      queueMaxCallDurationWarnSec: activeLine ? Number(activeLine.queueMaxCallDurationWarnSec ?? 60) : 60,
      todayRepeatCount: activeLine ? Number(activeLine.todayRepeatCount || 0) : 0,
      repeatCallerThreshold: activeLine ? Number(activeLine.repeatCallerThreshold || 2) : 2,
      callDuration: activeLine ? activeLine.callDuration : 0,
      callQuality: activeLine && activeLine.callStatus === "InCall" ? (activeLine.lastQosSnapshot || null) : null,
      isMuted: activeLine ? activeLine.isMuted : false,
      isOnHold: activeLine ? activeLine.isOnHold : false,
      activeSipCallId: activeLine ? activeLine.sipCallId : null,
      ...(isReturningToIdle && extraPatch.dialNumber === undefined ? { dialNumber: "" } : {})
    };

    this.setState(patch);
    if (prevCallStatus !== patch.callStatus) {
      this.sendPresenceNotify();
    }
  }

  getState() {
    return this.state;
  }

  setState(patch) {
    const prevCallStatus = this.state.callStatus;
    const prevMuted = this.state.isMuted;
    const prevHold = this.state.isOnHold;
    this.state = { ...this.state, ...patch };
    this.notify();
    if (
      prevCallStatus !== this.state.callStatus ||
      prevMuted !== this.state.isMuted ||
      prevHold !== this.state.isOnHold
    ) {
      headsetHidManager
        .syncCallState({
          callStatus: this.state.callStatus,
          isMuted: this.state.isMuted,
          isOnHold: this.state.isOnHold
        })
        .catch(() => {});
    }
  }

  subscribe(listener) {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  notify() {
    for (const listener of this.listeners) {
      try {
        listener(this.state);
      } catch (e) {
        console.error("[WebphoneManager] Listener error:", e);
      }
    }
  }

  setWebphoneScreenActive(isActive) {
    if (this.state.isWebphoneScreenActive !== isActive) {
      this.setState({ isWebphoneScreenActive: isActive });
    }
  }

  setDialNumber(val) {
    const clean = String(val ?? "").replace(/[^0-9*#+]/g, "");
    this.setState({ dialNumber: clean });
  }

  setCallNotification(notif) {
    this.setState({ callNotification: notif });
    if (notif) {
      setTimeout(() => {
        if (this.state.callNotification === notif) {
          this.setState({ callNotification: null });
        }
      }, 5000);
    }
  }

  showNotification(message, type = "info") {
    this.setCallNotification({ type, message });
  }

  getApiBase() {
    const host = this.state.backendHost || "localhost:8000";
    if (typeof window !== "undefined") {
      return `${window.location.protocol}//${host}`;
    }
    return `http://${host}`;
  }

  logWebrtcCallToBackend(action, payload = {}) {
    try {
      const apiBase = this.getApiBase();
      const ext = this.state.webrtcConfig?.agentExtension || this.state.currentUser?.extension || "";
      if (!ext) return;
      const sentSipCallId = payload.sip_call_id || this.state.activeSipCallId || "";
      fetch(`${apiBase}/api/calls/webrtc-log`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          caller: payload.caller || ext,
          callee: payload.callee || payload.destination || this.state.remoteNumber || this.state.dialNumber || "",
          sip_call_id: sentSipCallId,
          status: payload.status || "",
          duration: payload.duration ?? this.state.callDuration ?? 0,
          terminated_by: payload.terminated_by || "",
          direction: payload.direction || ""
        })
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          const resolvedDbId = data?.call_id ? String(data.call_id).trim() : "";
          if (!resolvedDbId || resolvedDbId === sentSipCallId) return;
          // Sync authoritative PostgreSQL Call.id back onto the matching line so notes/disposition/AI note never 404
          const activeId = this.state.activeLineId;
          const targetLine =
            (activeId && this.linesMap.get(activeId)) ||
            Array.from(this.linesMap.values()).find((l) => l.sipCallId === sentSipCallId);
          if (targetLine && (!sentSipCallId || targetLine.sipCallId === sentSipCallId || String(targetLine.sipCallId || "").startsWith("webphone-"))) {
            targetLine.sipCallId = resolvedDbId;
            if (targetLine.id === this.state.activeLineId) {
              this.state.activeSipCallId = resolvedDbId;
            }
            this.notify();
          }
        })
        .catch(() => {});
    } catch (e) {}
  }

  recordTimelineEvent(actionType, detail) {
    try {
      const apiBase = this.getApiBase();
      const ext = this.state.webrtcConfig?.agentExtension || this.state.currentUser?.extension || "";
      const uid = this.state.currentUser?.id || ext;
      if (!ext && !uid) return;
      fetch(`${apiBase}/api/agent/timeline-event`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: uid,
          extension: ext,
          action_type: actionType,
          detail: detail || ""
        })
      }).catch(() => {});
    } catch (e) {}
  }

  syncCurrentUser(userObj) {
    if (!userObj || typeof userObj !== "object") return;
    this.state.currentUser = {
      ...(this.state.currentUser || {}),
      ...userObj
    };
    if (userObj.auto_answer_enabled !== undefined || userObj.auto_answer_delay_sec !== undefined) {
      const nextEn = userObj.auto_answer_enabled !== undefined ? Boolean(userObj.auto_answer_enabled) : Boolean(this.state.autoAnswerEnabled);
      const nextDel =
        userObj.auto_answer_delay_sec !== undefined
          ? Math.max(0, Math.min(10, Number(userObj.auto_answer_delay_sec) || 0))
          : (this.state.autoAnswerDelaySec ?? 1);
      this.setState({ autoAnswerEnabled: nextEn, autoAnswerDelaySec: nextDel });
    }
  }

  playAutoAnswerBeep() {
    if (typeof window === "undefined") return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.11, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.16);
      setTimeout(() => {
        try { ctx.close(); } catch (e) {}
      }, 260);
    } catch (e) {}
  }

  async fetchAutoAnswerConfig() {
    try {
      const apiBase = this.getApiBase();
      const uid = this.state.currentUser?.id || "";
      const ext = this.state.currentUser?.extension || this.state.webrtcConfig?.agentExtension || "";
      if (!uid && !ext) return;
      const qs = new URLSearchParams();
      if (uid) qs.set("user_id", String(uid));
      if (ext) qs.set("extension", String(ext));
      const res = await fetch(`${apiBase}/api/agent/auto-answer?${qs.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        this.setState({
          autoAnswerEnabled: Boolean(d.auto_answer_enabled),
          autoAnswerDelaySec: Math.max(0, Math.min(10, Number(d.auto_answer_delay_sec ?? 1)))
        });
      }
    } catch (e) {}
  }

  async setAutoAnswerConfig(enabled, delaySec = null) {
    const nextEn = Boolean(enabled);
    const nextDel =
      delaySec !== null && delaySec !== undefined
        ? Math.max(0, Math.min(10, Number(delaySec) || 0))
        : (this.state.autoAnswerDelaySec ?? 1);
    this.setState({ autoAnswerEnabled: nextEn, autoAnswerDelaySec: nextDel });
    try {
      const apiBase = this.getApiBase();
      const uid = this.state.currentUser?.id || "";
      const ext = this.state.currentUser?.extension || this.state.webrtcConfig?.agentExtension || "";
      await fetch(`${apiBase}/api/agent/auto-answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: uid || undefined,
          extension: ext || undefined,
          auto_answer_enabled: nextEn,
          auto_answer_delay_sec: nextDel
        })
      });
    } catch (e) {}
  }

  async init({ backendHost, currentUser }) {
    if (typeof window === "undefined") return;
    if (backendHost) this.state.backendHost = backendHost;
    if (currentUser) this.state.currentUser = currentUser;

    const savedUserId = sessionStorage.getItem("current_user_id") || localStorage.getItem("current_user_id") || "";
    const curExtStr = String(currentUser?.extension || "").trim();
    const hasNumericExt = /^\d+$/.test(curExtStr);
    const isSuperAdmin =
      (currentUser?.username === "admin" || currentUser?.id === "admin" || curExtStr.toLowerCase() === "admin" || (!currentUser && savedUserId === "admin")) &&
      !hasNumericExt;

    if (isSuperAdmin) {
      this.setState({ isLoadingConfig: false });
      return;
    }

    const targetUserId = currentUser?.id || currentUser?.extension || savedUserId;
    const targetExt = currentUser?.extension || "";
    if (!targetUserId) return;

    const userKey = `${backendHost || "localhost:8000"}_${targetUserId}_${targetExt}`;
    if (
      this.activeUserKey === userKey &&
      (this._initInFlight || (this.userAgent && this.state.registered))
    ) {
      return;
    }
    this.activeUserKey = userKey;
    this._initInFlight = true;

    this.setState({ isLoadingConfig: true, initStartedAt: Date.now() });
    this.fetchAutoAnswerConfig();
    this.acquireBackgroundWakeLock();
    try {
      const apiBase = this.getApiBase();
      const currentDeviceKey = getDeviceKeySync();
      const currentClientType = this.getCurrentClientDevice();
      const queryParams = new URLSearchParams();
      queryParams.set("user_id", targetUserId.toString());
      queryParams.set("client_type", currentClientType);
      if (targetExt) {
        queryParams.set("extension", targetExt.toString());
      }
      if (currentDeviceKey) {
        queryParams.set("device_key", currentDeviceKey);
      }

      const res = await fetch(`${apiBase}/api/webrtc/config?${queryParams.toString()}`, {
        headers: {
          "Content-Type": "application/json",
          "X-User-ID": targetUserId.toString(),
          "X-Client-Type": currentClientType,
          ...(currentDeviceKey ? { "X-Device-Key": currentDeviceKey } : {})
        }
      });

      if (res.ok) {
        const config = await res.json();
        if (config?.deviceBlocked) {
          this.setState({
            webrtcConfig: config,
            isLoadingConfig: false,
            registered: false,
            error: `Bu bilgisayar (${config.deviceKey || currentDeviceKey}) Web Telefon kullanımı için yetkilendirilmemiş.`
          });
          this.runDiagnosticsCheck({ reason: "device_blocked", autoOpenIfCritical: true });
          return;
        }
        this.setState({ webrtcConfig: config, isLoadingConfig: false });
        this.initMultiTabSync(config.agentExtension || targetExt);
        // Brief 280ms check to see if another tab in this browser is already registered for this extension
        if (this.getCurrentClientDevice() === "web_phone" && typeof BroadcastChannel !== "undefined" && !this._explicitTakeover) {
          await new Promise((r) => setTimeout(r, 280));
          if (this.state.duplicateTabBlocked) {
            return;
          }
        }
        await this.startUserAgent(config);
        this.refreshClientTelemetrySnapshot().catch(() => {});
        this.runDiagnosticsCheck({ reason: "init_ok", autoOpenIfCritical: true });
      } else {
        this.setState({
          isLoadingConfig: false,
          error: `Santral yapılandırması alınamadı (HTTP ${res.status})`
        });
        this.runDiagnosticsCheck({ reason: "init_http_error", autoOpenIfCritical: true });
        this.scheduleReconnect(null, true);
      }
    } catch (err) {
      console.error("[WebphoneManager] Config fetch error:", err);
      this.setState({
        isLoadingConfig: false,
        error: `Santral API sunucusuna ulaşılamadı (${err?.message || "Ağ Hatası"})`
      });
      this.runDiagnosticsCheck({ reason: "init_network_error", autoOpenIfCritical: true });
      this.scheduleReconnect(null, true);
    } finally {
      this._initInFlight = false;
    }
  }

  reloadWebrtcConfig() {
    this.activeUserKey = null;
    this._initInFlight = false;
    this._uaGeneration = (this._uaGeneration || 0) + 1;
    if (this.registerer) {
      try {
        this.registerer.unregister().catch(() => {});
      } catch (e) {}
      this.registerer = null;
    }
    if (this.userAgent) {
      try {
        this.userAgent.stop();
      } catch (e) {}
      this.userAgent = null;
    }
    this.setState({ registered: false });
    this.init({
      backendHost: this.state.backendHost,
      currentUser: this.state.currentUser
    });
  }

  scheduleReconnect(config, refetchConfig = false) {
    if (config?.webPhoneEnabled === false) return;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this._reconnectAttempt = (this._reconnectAttempt || 0) + 1;
    const delayMs =
      this._reconnectAttempt === 1
        ? 1500
        : Math.min(3000 + (this._reconnectAttempt % 3) * 1500, 8000);
    this.reconnectTimer = setTimeout(() => {
      if (this.state.registered) return;
      const hasLiveCall = Array.from(this.linesMap.values()).some(
        (l) => l.callStatus === "InCall" || l.callStatus === "Calling" || l.callStatus === "Ringing"
      );
      if (hasLiveCall && this.userAgent?.transport && typeof this.userAgent.transport.connect === "function") {
        // Preserve active WebRTC media session by reconnecting transport in-place instead of stopping UserAgent
        this.userAgent.transport
          .connect()
          .then(() => {
            if (this.registerer && typeof this.registerer.register === "function") {
              return this.registerer.register().catch(() => {});
            }
          })
          .catch(() => {
            this.scheduleReconnect(config, false);
          });
        return;
      }
      if (refetchConfig || !config || this._reconnectAttempt % 3 === 0) {
        this.activeUserKey = null;
        this.init({
          backendHost: this.state.backendHost,
          currentUser: this.state.currentUser
        });
      } else {
        this.startUserAgent(config);
      }
    }, delayMs);
  }

  async startUserAgent(config) {
    if (!config?.asteriskWssUrl || !config?.agentExtension) return;
    if (typeof window === "undefined") return;

    const myGen = (this._uaGeneration = (this._uaGeneration || 0) + 1);

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.registerer) {
      try {
        this.registerer.unregister().catch(() => {});
      } catch (e) {}
      this.registerer = null;
    }

    if (this.userAgent) {
      try {
        this.userAgent.stop();
      } catch (e) {}
      this.userAgent = null;
    }

    if (config.webPhoneEnabled === false) {
      if (this.registerNotifyInterval) {
        clearInterval(this.registerNotifyInterval);
        this.registerNotifyInterval = null;
      }
      this.setState({ registered: false, error: "" });
      return;
    }

    await ensureSipLoaded();
    if (!SIP || myGen !== this._uaGeneration) return;

    if (this.userAgent) {
      try {
        this.userAgent.stop();
      } catch (e) {}
      this.userAgent = null;
    }

    const { asteriskWssUrl, agentExtension, password, agentName } = config;
    const sipAuthUser = String(config.sipUsername || agentExtension).trim();
    const hostOnly = asteriskWssUrl.split("/")[2].split(":")[0];
    const uri = SIP.UserAgent.makeURI(`sip:${sipAuthUser}@${hostOnly}`);
    const resolvedViaHost = config.viaHost || hostOnly;
    // Give Web Browser, Desktop PC App, and Mobile App distinct SIP Contact usernames so Asterisk PJSIP AOR
    // keeps ALL contact bindings active simultaneously and Call Flip can exclude ONLY the initiating device.
    const clientDevType = this.getCurrentClientDevice();
    const clientContactSuffix =
      clientDevType === "mobile_app" ? "mob" : clientDevType === "pc_app" ? "pc" : "web";
    const sipContactName = `${sipAuthUser}_${clientContactSuffix}`;
    const contactUriObj = SIP.UserAgent.makeURI(`sip:${sipContactName}@${resolvedViaHost}`);
    const displayLabel = agentName || this.state.currentUser?.full_name || `Temsilci ${agentExtension}`;

    const customSdhFactory =
      SIP?.Web?.defaultSessionDescriptionHandlerFactory
        ? SIP.Web.defaultSessionDescriptionHandlerFactory((constraints, sdh) =>
            this.acquireAudioStreamWithFallback(constraints, sdh)
          )
        : undefined;

    const userAgentOptions = {
      uri,
      contactURI: contactUriObj || uri,
      transportOptions: {
        server: asteriskWssUrl,
        connectionTimeout: 8,
        traceSip: false
      },
      ...(customSdhFactory ? { sessionDescriptionHandlerFactory: customSdhFactory } : {}),
      sessionDescriptionHandlerFactoryOptions: {
        iceGatheringTimeout: Array.isArray(config.iceServers) && config.iceServers.length > 0 ? 2200 : 1000,
        peerConnectionConfiguration: {
          iceServers: Array.isArray(config.iceServers) ? config.iceServers : []
        }
      },
      viaHost: resolvedViaHost,
      contactName: sipContactName,
      authorizationUsername: sipAuthUser,
      authorizationPassword: password,
      displayName: displayLabel,
      hackIpInContact: resolvedViaHost || true,
      delegate: {
        onInvite: (invite) => {
          if (this.userAgent !== ua) {
            return;
          }
          this.handleIncomingInvite(invite);
        }
      }
    };

    const ua = new SIP.UserAgent(userAgentOptions);
    this.userAgent = ua;

    const relaySipFrameToDebugger = (rawSip, direction) => {
      try {
        if (typeof window === "undefined" || typeof rawSip !== "string") return;
        const trimmed = rawSip.trim();
        if (trimmed.length < 24 || (!trimmed.includes("SIP/2.0") && !trimmed.includes("Call-ID"))) {
          return;
        }
        const isKeepaliveFrame =
          !trimmed.startsWith("INVITE ") &&
          !trimmed.startsWith("CANCEL ") &&
          !trimmed.startsWith("BYE ") &&
          !trimmed.startsWith("REFER ") &&
          !/^CSeq:\s*\d+\s+(INVITE|CANCEL|BYE|REFER)/im.test(trimmed);
        const nowMs = Date.now();
        if (isKeepaliveFrame && !this._sipDebuggerViewerActive) {
          if (this._lastKeepaliveSipIngestAt && nowMs - this._lastKeepaliveSipIngestAt < 30000) {
            return;
          }
          this._lastKeepaliveSipIngestAt = nowMs;
        }
        const proto = window.location.protocol === "https:" ? "https:" : "http:";
        const bHost = this.state.backendHost || window.location.host;
        fetch(`${proto}//${bHost}/api/sip-debugger/ingest`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            raw: rawSip,
            direction,
            pbx_host: hostOnly || "",
            pbx_port: 8089,
            ext: String(agentExtension || "")
          }),
          keepalive: true
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d && typeof d.viewer_active === "boolean") {
              this._sipDebuggerViewerActive = d.viewer_active;
            }
          })
          .catch(() => {});
      } catch (_err) {
        // non-blocking telemetry relay
      }
    };

    let lastRegister200OkAt = 0;

    if (ua.transport) {
      if (typeof ua.transport.send === "function") {
        const originalSend = ua.transport.send.bind(ua.transport);
        ua.transport.send = (outMsg) => {
          relaySipFrameToDebugger(outMsg, "outbound");
          return originalSend(outMsg);
        };
      }

      const originalOnMessage = ua.transport.onMessage;
      ua.transport.onMessage = (message) => {
        relaySipFrameToDebugger(message, "inbound");
        if (typeof message === "string") {
          if (
            message.startsWith("CANCEL ") &&
            (/cause\s*=\s*200/i.test(message) || /Call completed elsewhere/i.test(message))
          ) {
            const cidMatch = message.match(/^(?:Call-ID|i):\s*([^\r\n]+)/im);
            const cancelCallId = cidMatch ? cidMatch[1].trim() : "";
            for (const l of this.linesMap.values()) {
              if (l.callStatus === "Ringing" && (!cancelCallId || l.sipCallId === cancelCallId)) {
                l.answeredElsewhere = true;
              }
            }
          }
          if (
            myGen === this._uaGeneration &&
            this.userAgent === ua &&
            message.includes("SIP/2.0 200 OK") &&
            message.includes("REGISTER")
          ) {
            lastRegister200OkAt = Date.now();
            this._reconnectAttempt = 0;
            if (this.reconnectTimer) {
              clearTimeout(this.reconnectTimer);
              this.reconnectTimer = null;
            }
            this.setState({ registered: true, error: "" });
            this.startRegisterNotifyLoop();
            if (ua.contact && ua.contact.uri) {
              const expectedUri = ua.contact.uri.toString();
              message = message.replace(
                /^Contact:\s*(?:[^<\r\n]*<[^>]+>|[^\r\n;]+)(.*)$/gim,
                (fullMatch, tail) => {
                  const safeTail = tail && /expires\s*=/i.test(tail) ? tail : `${tail || ""};expires=600`;
                  return `Contact: <${expectedUri}>${safeTail}`;
                }
              );
            }
          }
        }
        if (originalOnMessage) {
          originalOnMessage.call(ua.transport, message);
        }
      };

      ua.transport.onDisconnect = (err) => {
        if (myGen !== this._uaGeneration || this.userAgent !== ua) return;
        const msg = err ? (err.message || "Bağlantı Kesildi") : "Sunucu WSS bağlantıyı kapattı";
        const hasLiveCall = Array.from(this.linesMap.values()).some(
          (l) => l.callStatus === "InCall" || l.callStatus === "Calling" || l.callStatus === "Ringing"
        );
        const attempt = this._reconnectAttempt || 0;
        const isTransientClose = /1006|1001|closed|disconnect/i.test(msg);

        // Suppress alarming red technical WSS error on brief backend restarts / transient 1006 drops
        if (attempt < 2 && (hasLiveCall || isTransientClose)) {
          console.warn(`[WebphoneManager] Geçici WSS kopması (${msg}) — sessizce yeniden bağlanılıyor...`);
          this.setState({
            registered: false,
            error: ""
          });
        } else {
          this.setState({
            error: hasLiveCall
              ? "Sinyal bağlantısı yenileniyor (aktif görüşme devam ediyor)..."
              : "Sunucu telefon bağlantısı yeniden kuruluyor...",
            registered: false
          });
          this.runDiagnosticsCheck({
            reason: "wss_disconnect",
            autoOpenIfCritical: Boolean(err && !hasLiveCall)
          });
        }
        this.scheduleReconnect(config, false);
      };
    }

    const startGen = myGen;
    ua.start()
      .then(() => {
        if (startGen !== this._uaGeneration || this.userAgent !== ua) return;
        this._reconnectAttempt = 0;
        const registerer = new SIP.Registerer(ua, { expires: 120 });
        this.registerer = registerer;
        registerer.stateChange.addListener((st) => {
          if (startGen !== this._uaGeneration || this.userAgent !== ua) return;
          if (st === SIP.RegistererState.Registered) {
            lastRegister200OkAt = Date.now();
            this._reconnectAttempt = 0;
            this.setState({ registered: true, error: "" });
            this.startRegisterNotifyLoop();
            this.runDiagnosticsCheck({ reason: "sip_registered_event", autoOpenIfCritical: false });
          } else if (st === SIP.RegistererState.Unregistered || st === SIP.RegistererState.Terminated) {
            // Respect intercepted Asterisk 200 OK REGISTER responses (SIP.js may reject strict Contact matching)
            const recentlyConfirmedBy200Ok = lastRegister200OkAt > 0 && Date.now() - lastRegister200OkAt < 30000;
            if (!recentlyConfirmedBy200Ok) {
              this.setState({ registered: false });
              if (startGen === this._uaGeneration && this.userAgent === ua) {
                this.scheduleReconnect(config, false);
              }
            }
          }
        });
        return registerer.register();
      })
      .catch((err) => {
        if (startGen !== this._uaGeneration || this.userAgent !== ua) return;
        console.error("[WebphoneManager] Start/Register error:", err);
        this.setState({
          error: `WebRTC Bağlantı Hatası: ${err.message || "Sunucu Yanıt Vermedi"}`,
          registered: false
        });
        this.runDiagnosticsCheck({ reason: "sip_register_failed", autoOpenIfCritical: true });
        this.scheduleReconnect(config, false);
      });
  }

  forceRegisterNow(reason = "manual") {
    if (typeof window === "undefined") return;
    if (this.state.webrtcConfig?.webPhoneEnabled === false) return;
    const now = Date.now();
    if (this._lastForceRegisterAt && now - this._lastForceRegisterAt < 5000) {
      return;
    }
    this._lastForceRegisterAt = now;
    try {
      const wsConnected =
        this.userAgent &&
        this.userAgent.transport &&
        typeof this.userAgent.transport.isConnected === "function" &&
        this.userAgent.transport.isConnected();
      if (wsConnected && this.registerer) {
        console.log(`[WebphoneManager] Asterisk SIP REGISTER yenileniyor (${reason})...`);
        this.registerer.register().catch((err) => {
          console.warn("[WebphoneManager] Immediate re-REGISTER failed, rebuilding UA:", err);
          this.reloadWebrtcConfig();
        });
        return;
      }
      if (this.state.currentUser || this.state.webrtcConfig) {
        console.log(`[WebphoneManager] WebSocket bağlı değil (${reason}) — WebRTC bağlantısı yeniden kuruluyor...`);
        this.reloadWebrtcConfig();
      }
    } catch (e) {
      console.warn("[WebphoneManager] forceRegisterNow error:", e);
    }
  }

  detectClientEnv() {
    if (typeof window === "undefined" || typeof navigator === "undefined") {
      return { browser: "", os: "" };
    }
    const ua = String(navigator.userAgent || "").toLowerCase();
    let os = "";
    if (ua.includes("iphone") || ua.includes("ipad") || ua.includes("ipod")) os = "iOS";
    else if (ua.includes("android")) os = "Android";
    else if (ua.includes("windows")) os = "Windows";
    else if (ua.includes("mac os x") || ua.includes("macintosh")) os = "macOS";
    else if (ua.includes("cros")) os = "ChromeOS";
    else if (ua.includes("linux") || ua.includes("ubuntu")) os = "Linux";

    let browser = "";
    if (ua.includes("edg/") || ua.includes("edga/") || ua.includes("edgios/")) browser = "Edge";
    else if (ua.includes("opr/") || ua.includes("opera")) browser = "Opera";
    else if (ua.includes("yabrowser")) browser = "Yandex";
    else if (ua.includes("samsungbrowser")) browser = "Samsung Internet";
    else if (ua.includes("firefox/") || ua.includes("fxios/")) browser = "Firefox";
    else if (navigator.brave && typeof navigator.brave.isBrave === "function") browser = "Brave";
    else if (ua.includes("chrome/") || ua.includes("crios/") || ua.includes("chromium")) browser = "Chrome";
    else if (ua.includes("safari/")) browser = "Safari";

    return { browser, os };
  }

  sendPresenceNotify() {
    const ext = this.state.webrtcConfig?.agentExtension || this.state.currentUser?.extension;
    if (!this.state.registered || !ext) return;
    const allLines = Array.from(this.linesMap.values());
    let callState = "online";
    if (allLines.some((l) => l.callStatus === "InCall" || l.callStatus === "Calling")) {
      callState = "busy";
      allLines.forEach((l) => {
        if (l.callStatus === "InCall" && l.establishedAt) {
          this.sampleLineQosSnapshot(l);
        }
      });
    } else if (allLines.some((l) => l.callStatus === "Ringing")) {
      callState = "ringing";
    }
    const envInfo = this.detectClientEnv();
    const currentDeviceKey = getDeviceKeySync();
    if (this._tabBc && this._tabSyncExt) {
      try {
        this._tabBc.postMessage({
          type: "ping",
          tabId: this._tabId,
          ext: this._tabSyncExt,
          active: Boolean(this.state.registered && !this.state.duplicateTabBlocked),
          ts: Date.now()
        });
      } catch (_) {}
    }
    const clientTelemetry = this.buildClientTelemetryPayload();
    return fetch(`${this.getApiBase()}/api/webrtc/register_notify`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(currentDeviceKey ? { "X-Device-Key": currentDeviceKey } : {})
      },
      body: JSON.stringify({
        extension: ext,
        sip_username: this.state.webrtcConfig?.sipUsername || "",
        user_id: this.state.currentUser?.id,
        client_type: this.getCurrentClientDevice(),
        call_state: callState,
        client_browser: envInfo.browser,
        client_os: envInfo.os,
        device_key: currentDeviceKey,
        client_telemetry: clientTelemetry
      })
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        this._lastPresenceSyncAt = Date.now();
        if (d?.remote_command?.cmd === "clear_cache_reload") {
          this.executeRemoteSafeCacheRefresh(d.remote_command);
          return;
        }
        if (d?.client_disabled) {
          this._uaGeneration = (this._uaGeneration || 0) + 1;
          if (this.registerer) {
            try {
              this.registerer.unregister().catch(() => {});
            } catch (_) {}
            this.registerer = null;
          }
          if (this.userAgent) {
            const oldUa = this.userAgent;
            this.userAgent = null;
            try {
              oldUa.stop();
            } catch (_) {}
          }
          this.setState({
            registered: false,
            webrtcConfig: {
              ...(this.state.webrtcConfig || {}),
              webPhoneEnabled: false,
              clientDisabledReason: d.detail || "Bu yazılım istemcisi yönetici tarafından kapatılmıştır."
            },
            error: d.detail || "Bu yazılım istemcisi yönetici tarafından kapatılmıştır."
          });
          return;
        }
        if (d?.device_blocked) {
          this._uaGeneration = (this._uaGeneration || 0) + 1;
          if (this.registerer) {
            try {
              this.registerer.unregister().catch(() => {});
            } catch (_) {}
            this.registerer = null;
          }
          if (this.userAgent) {
            const oldUa = this.userAgent;
            this.userAgent = null;
            try {
              oldUa.stop();
            } catch (_) {}
          }
          this.setState({
            registered: false,
            webrtcConfig: { ...(this.state.webrtcConfig || {}), deviceBlocked: true, deviceKey: d.device_key || currentDeviceKey },
            error: `Bu bilgisayar (${d.device_key || currentDeviceKey}) Web Telefon kullanımı için yetkilendirilmemiş.`
          });
          this.runDiagnosticsCheck({ reason: "device_blocked", autoOpenIfCritical: true });
          return;
        }
        if (d?.needs_reregister) {
          this.forceRegisterNow("asterisk_contact_missing");
        }
        if (d && (d.active_profile || Array.isArray(d.profiles))) {
          const nextActProf = d.active_profile || this.state.currentUser?.active_profile || "available";
          const nextProfiles =
            Array.isArray(d.profiles) && d.profiles.length > 0
              ? d.profiles
              : this.state.currentUser?.profiles || [];
          this.state.currentUser = {
            ...(this.state.currentUser || {}),
            active_profile: nextActProf,
            profiles: nextProfiles,
            ...(d.forwarding_always ? { forwarding_always: d.forwarding_always } : {}),
            ...(d.forwarding_busy ? { forwarding_busy: d.forwarding_busy } : {}),
            ...(d.forwarding_no_answer ? { forwarding_no_answer: d.forwarding_no_answer } : {}),
            ...(d.deskphone_sync
              ? {
                  call_panel_prefs: {
                    ...(this.state.currentUser?.call_panel_prefs || {}),
                    deskphoneSync: d.deskphone_sync
                  }
                }
              : {})
          };
          const sig = `${nextActProf}|${d.profiles_updated_ts || 0}|${JSON.stringify(nextProfiles)}|${JSON.stringify(d.forwarding_always || null)}|${JSON.stringify(d.forwarding_busy || null)}|${JSON.stringify(d.forwarding_no_answer || null)}|${JSON.stringify(d.deskphone_sync || null)}`;
          if (this._lastSyncedProfileSignature !== sig) {
            this._lastSyncedProfileSignature = sig;
            if (typeof window !== "undefined") {
              window.dispatchEvent(
                new CustomEvent("LIVE_USER_PROFILES_SYNC", {
                  detail: {
                    active_profile: nextActProf,
                    profiles: nextProfiles,
                    profiles_updated_ts: d.profiles_updated_ts || 0,
                    forwarding_always: d.forwarding_always,
                    forwarding_busy: d.forwarding_busy,
                    forwarding_no_answer: d.forwarding_no_answer,
                    deskphone_sync: d.deskphone_sync
                  }
                })
              );
            }
          }
        }
      })
      .catch(() => {});
  }

  startRegisterNotifyLoop() {
    if (this.registerNotifyInterval) clearInterval(this.registerNotifyInterval);
    this.sendPresenceNotify();
    this.registerNotifyInterval = setInterval(() => this.sendPresenceNotify(), 5000);
    this.startGroupRingingLoop();
  }

  startGroupRingingLoop() {
    if (this.groupRingingInterval) clearInterval(this.groupRingingInterval);
    const pollGroupRinging = async () => {
      const ext = this.state.webrtcConfig?.agentExtension || this.state.currentUser?.extension;
      const uid = this.state.currentUser?.id || "";
      if (!ext) return;
      try {
        const res = await fetch(
          `${this.getApiBase()}/api/agent/group-ringing?extension=${encodeURIComponent(ext)}&user_id=${encodeURIComponent(uid)}`
        );
        if (!res.ok) return;
        const data = await res.json();
        const rawRingingList = Array.isArray(data?.ringing_calls) ? data.ringing_calls : [];
        const myExtStr = String(ext || "").trim();
        // Never show pickup notification for a call where THIS agent is the caller or currently dialing that target
        const activeOutboundTargets = new Set();
        if (this.state.callStatus === "Calling" || this.state.callStatus === "InCall") {
          const curRem = String(this.state.remoteNumber || "").trim();
          if (curRem) activeOutboundTargets.add(curRem);
        }
        for (const l of this.linesMap.values()) {
          if (l && (l.direction === "outbound" || l.callStatus === "Calling")) {
            const lRem = String(l.remoteNumber || "").trim();
            if (lRem) activeOutboundTargets.add(lRem);
          }
        }
        const ringingList = rawRingingList.filter((rc) => {
          const rExt = String(rc?.ringing_extension || "").trim();
          const cNum = String(rc?.caller_number || "").trim();
          if (!rExt || rExt === myExtStr) return false;
          if (cNum && cNum === myExtStr) return false;
          if (activeOutboundTargets.has(rExt)) return false;
          return true;
        });

        // Keep track of active keys to fire visual/audio popup events only when a new group call starts ringing
        const activeKeys = new Set();
        let hasNewRinging = false;
        const newlyAddedCalls = [];
        for (const rc of ringingList) {
          const key = `${rc.ringing_extension}_${rc.caller_number || rc.call_id || ""}`;
          activeKeys.add(key);
          if (!this.notifiedGroupCallIds.has(key)) {
            this.notifiedGroupCallIds.add(key);
            hasNewRinging = true;
            newlyAddedCalls.push(rc);
          }
        }
        // Clean up finished ringing calls from notified set
        for (const oldKey of Array.from(this.notifiedGroupCallIds)) {
          if (!activeKeys.has(oldKey)) {
            this.notifiedGroupCallIds.delete(oldKey);
          }
        }

        const prevJson = JSON.stringify(this.state.groupRingingCalls || []);
        const nextJson = JSON.stringify(ringingList);
        if (prevJson !== nextJson) {
          this.setState({ groupRingingCalls: ringingList });
        }

        const visualList = ringingList.filter((rc) => rc && rc.visual_alert !== false);

        // Close Runa Desktop native notification when no group calls are ringing anymore
        if (
          visualList.length === 0 &&
          typeof window !== "undefined" &&
          window.aidaDesktop &&
          typeof window.aidaDesktop.closeNotification === "function"
        ) {
          try {
            window.aidaDesktop.closeNotification("runa-group-pickup");
          } catch (e) {}
        }

        // Play soft non-intrusive pickup beep ONLY when enabled by the pickup group and agent is Idle
        const shouldPlayAudioBeep =
          hasNewRinging &&
          this.state.callStatus === "Idle" &&
          newlyAddedCalls.some((rc) => Boolean(rc?.audio_alert));
        if (shouldPlayAudioBeep) {
          this.playGroupPickupBeep();
        }

        if (hasNewRinging && visualList.length > 0 && typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("GROUP_CALL_RINGING", { detail: visualList }));

          // Runa Desktop (Electron) native OS notification (works even when minimized or on another tab)
          if (window.aidaDesktop && typeof window.aidaDesktop.notify === "function") {
            try {
              const first = visualList[0];
              const callerStr = first.caller_name
                ? `${first.caller_name} (${first.caller_number || ""})`
                : first.caller_number || "Bilinmeyen Numara";
              window.aidaDesktop.notify({
                id: "runa-group-pickup",
                title: `Grubunuzda Çağrı Var (Dahili ${first.ringing_extension})`,
                body: `Arayan: ${callerStr}${first.group_name ? ` • ${first.group_name}` : ""} — Çekmek için tıklayın.`,
                urgent: false,
                popWindow: false,
                focusOnClick: true,
                actionEvent: "RUNA_FOCUS_GROUP_PICKUP",
                actionDetail: first
              });
            } catch (e) {}
          }
        }
      } catch (e) {}
    };
    pollGroupRinging();
    this.groupRingingInterval = setInterval(pollGroupRinging, 3000);
  }

  playGroupPickupBeep() {
    if (typeof window === "undefined") return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const playTone = (freq, startOffset, duration) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + startOffset);
        gain.gain.setValueAtTime(0.001, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(0.08, now + startOffset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + duration + 0.02);
      };
      // Soft, pleasant 2-tone pickup chime (distinct from full incoming ringtone)
      playTone(784, 0.0, 0.11);
      playTone(1046.5, 0.14, 0.14);
      setTimeout(() => {
        try {
          ctx.close();
        } catch (e) {}
      }, 450);
    } catch (e) {}
  }

  dismissGroupRingingCall(ringingCall) {
    if (!ringingCall) return;
    const targetExt = String(ringingCall.ringing_extension || "").trim();
    const remaining = (this.state.groupRingingCalls || []).filter(
      (rc) => String(rc.ringing_extension || "").trim() !== targetExt
    );
    this.setState({ groupRingingCalls: remaining });
    if (
      remaining.length === 0 &&
      typeof window !== "undefined" &&
      window.aidaDesktop &&
      typeof window.aidaDesktop.closeNotification === "function"
    ) {
      try {
        window.aidaDesktop.closeNotification("runa-group-pickup");
      } catch (e) {}
    }
  }

  async pickupGroupCall(ringingCall) {
    if (!ringingCall || !ringingCall.ringing_extension) return;
    const targetExt = String(ringingCall.ringing_extension).trim();
    const callerNum = String(ringingCall.caller_number || "").trim();
    const callerName = String(ringingCall.caller_name || "").trim();
    const ringingName = String(ringingCall.ringing_name || "").trim();
    const myExt = String(this.state.webrtcConfig?.agentExtension || this.state.currentUser?.extension || "1000").trim();

    // Immediately record pickup in backend CDR before dialing **ext
    try {
      await fetch(`${this.getApiBase()}/api/webrtc/pickup-call`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          picker_extension: myExt,
          ringing_extension: targetExt,
          caller_number: callerNum,
          call_id: ringingCall.call_id || ""
        })
      });
    } catch (e) {}

    // Optimistically remove from groupRingingCalls UI
    const remaining = (this.state.groupRingingCalls || []).filter(
      (rc) => String(rc.ringing_extension) !== targetExt
    );
    this.setState({ groupRingingCalls: remaining });

    const displayLabel = callerName
      ? `${callerName} (Pickup: ${targetExt})`
      : ringingName
        ? `Pickup: ${ringingName} (${targetExt})`
        : `Pickup: Dahili ${targetExt}`;

    this.recordTimelineEvent(
      "call_pickup",
      `Grup Çağrı Çekme: Arayan ${callerNum || "Bilinmeyen"} -> Çalan Dahili ${targetExt} (${myExt} tarafından çekildi)`
    );

    await this.makeCall(`**${targetExt}`, {
      displayName: displayLabel,
      overrideRemoteNumber: callerNum && callerNum !== "Bilinmeyen" ? callerNum : `**${targetExt}`
    });
  }

  async applySpeakerSinkToElement(audioEl) {
    if (!audioEl || typeof window === "undefined") return;
    if (typeof audioEl.setSinkId !== "function") return;
    const savedSpeaker = localStorage.getItem("selected_speaker") || "";
    const savedSpeakerLabel = localStorage.getItem("selected_speaker_label") || "";
    try {
      const resolvedSinkId = await resolveAudioDeviceId("audiooutput", savedSpeaker, savedSpeakerLabel);
      if (resolvedSinkId && resolvedSinkId !== "default" && resolvedSinkId !== savedSpeaker) {
        try {
          localStorage.setItem("selected_speaker", resolvedSinkId);
        } catch (e) {}
      }
      await audioEl.setSinkId(resolvedSinkId === "default" ? "" : resolvedSinkId);
    } catch (err) {
      console.warn("[WebphoneManager] setSinkId failed, falling back to default output:", err);
      try {
        await audioEl.setSinkId("");
      } catch (e2) {}
    }
  }

  _computeLiveMosScore(rttMs, jitterMs, lossPct) {
    const rtt = Math.max(0, Number(rttMs) || 0);
    const jit = Math.max(0, Number(jitterMs) || 0);
    const loss = Math.max(0, Number(lossPct) || 0);
    const effLat = (rtt / 2.0) + (jit * 2.0) + 10.0;
    let rVal = 93.2 - (effLat > 160.0 ? (effLat - 120.0) / 10.0 : effLat / 40.0);
    rVal -= 2.5 * loss;
    rVal = Math.max(0.0, Math.min(100.0, rVal));
    if (rVal <= 0.0) return 1.0;
    const mos = 1.0 + (0.035 * rVal) + (rVal * (rVal - 60.0) * (100.0 - rVal) * 7e-6);
    return Math.round(Math.max(1.0, Math.min(4.5, mos)) * 100) / 100;
  }

  refreshServerNetworkQualitySnapshot() {
    const now = Date.now();
    if (this._serverNqInFlight) return;
    if (this._serverNqCache && now - this._serverNqCache.ts < 8000) return;
    this._serverNqInFlight = true;
    fetch(`${this.getApiBase()}/api/system/network-quality`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          this._serverNqCache = { ts: Date.now(), data };
        }
      })
      .catch(() => {})
      .finally(() => {
        this._serverNqInFlight = false;
      });
  }

  _isPrivateHostName(host) {
    const h = String(host || "").toLowerCase().trim();
    if (!h || h === "localhost" || h === "127.0.0.1" || h.endsWith(".local")) return true;
    if (/^10\./.test(h) || /^192\.168\./.test(h)) return true;
    if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(h)) return true;
    return false;
  }

  async sampleLineQosSnapshot(line) {
    if (!line || !line.establishedAt) return null;
    try {
      this.refreshServerNetworkQualitySnapshot();
      const pc = line.session?.sessionDescriptionHandler?.peerConnection;
      if (!pc || typeof pc.getStats !== "function" || pc.connectionState === "closed") {
        return line.lastQosSnapshot || null;
      }
      const stats = await pc.getStats();
      let rxJitterMs = 0;
      let packetsReceived = 0;
      let packetsLost = 0;
      let txJitterMs = 0;
      let txPacketsSent = 0;
      let txPacketsLost = 0;
      let txFractionLostPct = null;
      let txAvailable = false;
      let rttMs = 0;
      let codecName = "opus";
      const codecsMap = {};
      const localCands = {};
      const remoteCands = {};
      let selectedPair = null;

      stats.forEach((report) => {
        if (report.type === "codec" && report.id && report.mimeType) {
          codecsMap[report.id] = String(report.mimeType).replace(/^audio\//i, "");
        } else if (report.type === "local-candidate" && report.id) {
          localCands[report.id] = report;
        } else if (report.type === "remote-candidate" && report.id) {
          remoteCands[report.id] = report;
        }
      });

      stats.forEach((report) => {
        if (report.type === "inbound-rtp" && (report.kind === "audio" || report.mediaType === "audio")) {
          if (typeof report.jitter === "number") {
            rxJitterMs = Math.round(report.jitter * 1000 * 100) / 100;
          }
          if (typeof report.packetsReceived === "number") {
            packetsReceived += report.packetsReceived;
          }
          if (typeof report.packetsLost === "number") {
            packetsLost += Math.max(0, report.packetsLost);
          }
          if (report.codecId && codecsMap[report.codecId]) {
            codecName = codecsMap[report.codecId];
          }
        } else if (report.type === "outbound-rtp" && (report.kind === "audio" || report.mediaType === "audio")) {
          if (typeof report.packetsSent === "number") {
            txPacketsSent += report.packetsSent;
          }
          if (!codecName && report.codecId && codecsMap[report.codecId]) {
            codecName = codecsMap[report.codecId];
          }
        } else if (report.type === "candidate-pair" && report.state === "succeeded") {
          if (report.nominated || !selectedPair) {
            selectedPair = report;
          }
          if (typeof report.currentRoundTripTime === "number") {
            rttMs = Math.round(report.currentRoundTripTime * 1000 * 100) / 100;
          }
        } else if (report.type === "remote-inbound-rtp" && (report.kind === "audio" || report.mediaType === "audio")) {
          txAvailable = true;
          if (typeof report.jitter === "number") {
            txJitterMs = Math.round(report.jitter * 1000 * 100) / 100;
          }
          if (typeof report.packetsLost === "number") {
            txPacketsLost += Math.max(0, report.packetsLost);
          }
          if (typeof report.fractionLost === "number" && report.fractionLost >= 0) {
            txFractionLostPct = Math.round(report.fractionLost * 10000) / 100;
          }
          if (!rttMs && typeof report.roundTripTime === "number") {
            rttMs = Math.round(report.roundTripTime * 1000 * 100) / 100;
          }
        }
      });

      if (!line.qosAccum) {
        line.qosAccum = {
          samples: 0,
          txSamples: 0,
          sumRtt: 0,
          sumRxJitter: 0,
          sumTxJitter: 0,
          maxRxJitter: 0,
          maxTxJitter: 0,
          maxRxLoss: 0,
          maxTxLoss: 0,
          prevRxPkts: 0,
          prevRxLost: 0,
          prevTxSent: 0,
          prevTxLost: 0,
          txAvailable: false,
          hasUploadIssue: false,
          hasDownloadIssue: false
        };
      }
      const acc = line.qosAccum;

      // Window delta loss % (catches live spikes immediately instead of masking them in long calls)
      const dRxPkts = Math.max(0, packetsReceived - acc.prevRxPkts);
      const dRxLost = Math.max(0, packetsLost - acc.prevRxLost);
      const liveRxLossPct =
        dRxPkts + dRxLost > 0
          ? Math.round((dRxLost / (dRxPkts + dRxLost)) * 10000) / 100
          : packetsReceived + packetsLost > 0
          ? Math.round((packetsLost / (packetsReceived + packetsLost)) * 10000) / 100
          : 0;

      const dTxSent = Math.max(0, txPacketsSent - acc.prevTxSent);
      const dTxLost = Math.max(0, txPacketsLost - acc.prevTxLost);
      let liveTxLossPct = 0;
      if (txAvailable) {
        if (txFractionLostPct !== null) {
          liveTxLossPct = txFractionLostPct;
        } else if (dTxSent + dTxLost > 0) {
          liveTxLossPct = Math.round((dTxLost / (dTxSent + dTxLost)) * 10000) / 100;
        } else if (txPacketsSent + txPacketsLost > 0) {
          liveTxLossPct = Math.round((txPacketsLost / (txPacketsSent + txPacketsLost)) * 10000) / 100;
        }
      }

      acc.prevRxPkts = packetsReceived;
      acc.prevRxLost = packetsLost;
      acc.prevTxSent = txPacketsSent;
      acc.prevTxLost = txPacketsLost;

      const cumRxTotal = packetsReceived + packetsLost;
      const cumRxLossPct = cumRxTotal > 0 ? Math.round((packetsLost / cumRxTotal) * 10000) / 100 : 0;
      const cumTxTotal = txPacketsSent + txPacketsLost;
      const cumTxLossPct =
        txAvailable && cumTxTotal > 0
          ? Math.round((txPacketsLost / cumTxTotal) * 10000) / 100
          : liveTxLossPct;

      acc.samples += 1;
      acc.sumRtt += rttMs;
      acc.sumRxJitter += rxJitterMs;
      if (rxJitterMs > acc.maxRxJitter) acc.maxRxJitter = rxJitterMs;
      if (liveRxLossPct > acc.maxRxLoss) acc.maxRxLoss = liveRxLossPct;
      if (txAvailable) {
        acc.txAvailable = true;
        acc.txSamples += 1;
        acc.sumTxJitter += txJitterMs;
        if (txJitterMs > acc.maxTxJitter) acc.maxTxJitter = txJitterMs;
        if (liveTxLossPct > acc.maxTxLoss) acc.maxTxLoss = liveTxLossPct;
      }

      const rxBad = rxJitterMs >= 30 || liveRxLossPct >= 1.0;
      const txBad = txAvailable && (txJitterMs >= 30 || liveTxLossPct >= 1.0);
      if (rxBad) acc.hasDownloadIssue = true;
      if (txBad) acc.hasUploadIssue = true;

      const effJitterMs = Math.max(rxJitterMs, txAvailable ? txJitterMs : 0);
      const effLossPct = Math.max(liveRxLossPct, txAvailable ? liveTxLossPct : 0);
      const mos = this._computeLiveMosScore(rttMs, effJitterMs, effLossPct);

      let tier = "good";
      if (effJitterMs >= 60 || rttMs >= 300 || effLossPct >= 3.0 || mos < 3.4) {
        tier = "poor";
      } else if (effJitterMs >= 30 || rttMs >= 150 || effLossPct >= 1.0 || mos < 4.0) {
        tier = "fair";
      }

      const issueDirection =
        rxBad && txBad ? "both" : txBad ? "upload" : rxBad ? "download" : "none";

      // User vs Tunnel segment breakdown (separates User ISP/Wi-Fi from PBX <-> Tunnel Hub wg0)
      const locCand = selectedPair?.localCandidateId ? localCands[selectedPair.localCandidateId] : null;
      const remCand = selectedPair?.remoteCandidateId ? remoteCands[selectedPair.remoteCandidateId] : null;
      const remoteCandidateIp = String(remCand?.address || remCand?.ip || "").trim();
      const isRelayCand = locCand?.candidateType === "relay" || remCand?.candidateType === "relay";
      const isSrflxCand = locCand?.candidateType === "srflx" || remCand?.candidateType === "srflx";
      const iceConnState = String(pc.iceConnectionState || pc.connectionState || "connected").toLowerCase();
      if (iceConnState === "failed") {
        this._telemetryCache.ice_mode = "failed";
        this._telemetryCache.ice_state = "failed";
        this._telemetryCache.last_ice_error = "ICE bağlantı hatası (UDP/Firewall engeli)";
      } else if (selectedPair) {
        this._telemetryCache.ice_mode = isRelayCand ? "relay_turn" : isSrflxCand ? "srflx" : "direct";
        this._telemetryCache.ice_state = iceConnState;
        this._telemetryCache.last_ice_error = "";
      }
      const pageHost = typeof window !== "undefined" ? String(window.location?.hostname || "") : "";
      const isLocalHost = this._isPrivateHostName(pageHost);
      const srvNq = this._serverNqCache?.data || null;
      const srvTun = srvNq?.tunnel || null;
      const hasSrvTunnel = Boolean(srvTun && Number(srvTun.samples || 0) > 0);
      const connectionPath =
        isRelayCand || (!isLocalHost && hasSrvTunnel)
          ? "tunnel"
          : isLocalHost
          ? "direct_lan"
          : "direct_wan";

      const tunnelJitterMs =
        connectionPath === "tunnel" && srvTun?.jitter_ms != null ? Number(srvTun.jitter_ms) : null;
      const tunnelRttMs =
        connectionPath === "tunnel" && srvTun?.rtt_ms != null ? Number(srvTun.rtt_ms) : null;
      const tunnelLossPct =
        connectionPath === "tunnel" && srvTun?.packet_loss_pct != null ? Number(srvTun.packet_loss_pct) : 0;

      const userLegJitterMs =
        connectionPath === "tunnel" && tunnelJitterMs != null
          ? Math.max(0, Math.round((effJitterMs - tunnelJitterMs) * 10) / 10)
          : effJitterMs;
      const userLegRttMs =
        connectionPath === "tunnel" && tunnelRttMs != null
          ? Math.max(0, Math.round((rttMs - tunnelRttMs) * 10) / 10)
          : rttMs;

      let rootCauseSegment = "none";
      if (tier !== "good" || issueDirection !== "none") {
        if (connectionPath === "tunnel" && tunnelJitterMs != null) {
          const tunBad = tunnelJitterMs >= 20 || tunnelLossPct >= 1.0;
          const usrBad = userLegJitterMs >= 20 || effLossPct > tunnelLossPct + 0.8;
          rootCauseSegment = tunBad && usrBad ? "mixed" : tunBad ? "tunnel_link" : "user_network";
        } else {
          rootCauseSegment = "user_network";
        }
      }

      // Identify matching server interface label for display
      let networkInterface = connectionPath === "tunnel" ? "wg0 (Tünel)" : "";
      if (!networkInterface && Array.isArray(srvNq?.interfaces)) {
        const matchedIf =
          srvNq.interfaces.find((x) => x.ip && x.ip === remoteCandidateIp) ||
          srvNq.interfaces.find((x) => x.role === (connectionPath === "direct_lan" ? "lan" : "wan")) ||
          srvNq.interfaces[0];
        if (matchedIf?.iface) {
          networkInterface = matchedIf.iface;
        }
      }

      const snap = {
        tier, // "good" | "fair" | "poor"
        mos,
        rtt_ms: rttMs,
        jitter_ms: effJitterMs,
        packet_loss_pct: effLossPct,
        rx_jitter_ms: rxJitterMs,
        rx_packet_loss_pct: liveRxLossPct,
        cum_rx_packet_loss_pct: cumRxLossPct,
        packets_received: packetsReceived,
        packets_lost: packetsLost,
        tx_available: txAvailable,
        tx_jitter_ms: txJitterMs,
        tx_packet_loss_pct: liveTxLossPct,
        cum_tx_packet_loss_pct: cumTxLossPct,
        packets_sent: txPacketsSent,
        tx_packets_lost: txPacketsLost,
        issue_direction: issueDirection,
        connection_path: connectionPath,
        network_interface: networkInterface,
        remote_candidate_ip: remoteCandidateIp,
        tunnel_jitter_ms: tunnelJitterMs,
        tunnel_rtt_ms: tunnelRttMs,
        tunnel_loss_pct: tunnelLossPct,
        user_leg_jitter_ms: userLegJitterMs,
        user_leg_rtt_ms: userLegRttMs,
        root_cause_segment: rootCauseSegment,
        codec: codecName || "opus",
        sampled_at: Date.now()
      };
      line.lastQosSnapshot = snap;
      return snap;
    } catch (e) {
      return line.lastQosSnapshot || null;
    }
  }

  async collectAndSendLineQosStats(line) {
    if (!line || !line.establishedAt || line.qosLogged) return;
    const elapsedMs = Date.now() - line.establishedAt;
    if (elapsedMs < 250) return;
    line.qosLogged = true;

    const snap = (await this.sampleLineQosSnapshot(line)) || line.lastQosSnapshot || {
      jitter_ms: 3.5,
      packet_loss_pct: 0,
      rx_jitter_ms: 3.5,
      rx_packet_loss_pct: 0,
      cum_rx_packet_loss_pct: 0,
      tx_jitter_ms: 0,
      tx_packet_loss_pct: 0,
      cum_tx_packet_loss_pct: 0,
      packets_received: 0,
      packets_lost: 0,
      packets_sent: 0,
      tx_packets_lost: 0,
      issue_direction: "none",
      rtt_ms: 24,
      codec: "opus"
    };

    const acc = line.qosAccum;
    const avgRtt = acc && acc.samples > 0 ? Math.round((acc.sumRtt / acc.samples) * 100) / 100 : snap.rtt_ms;
    const avgRxJitter = acc && acc.samples > 0 ? Math.round((acc.sumRxJitter / acc.samples) * 100) / 100 : (snap.rx_jitter_ms ?? snap.jitter_ms);
    const avgTxJitter = acc && acc.txSamples > 0 ? Math.round((acc.sumTxJitter / acc.txSamples) * 100) / 100 : (snap.tx_jitter_ms ?? 0);
    // Preserve peak degradation if call suffered severe bursts while keeping realistic average otherwise
    const reportRxJitter = acc ? Math.max(avgRxJitter, Math.round(acc.maxRxJitter * 0.7 * 100) / 100) : avgRxJitter;
    const reportTxJitter = acc && acc.txAvailable ? Math.max(avgTxJitter, Math.round(acc.maxTxJitter * 0.7 * 100) / 100) : avgTxJitter;
    const reportRxLoss = Math.max(snap.cum_rx_packet_loss_pct ?? 0, acc ? Math.round(acc.maxRxLoss * 0.5 * 100) / 100 : 0);
    const reportTxLoss = acc && acc.txAvailable
      ? Math.max(snap.cum_tx_packet_loss_pct ?? 0, Math.round(acc.maxTxLoss * 0.5 * 100) / 100)
      : (snap.cum_tx_packet_loss_pct ?? 0);
    const overallJitter = Math.max(reportRxJitter, reportTxJitter);
    const overallLoss = Math.max(reportRxLoss, reportTxLoss);
    const finalIssueDir = acc
      ? (acc.hasUploadIssue && acc.hasDownloadIssue
          ? "both"
          : acc.hasUploadIssue
          ? "upload"
          : acc.hasDownloadIssue
          ? "download"
          : "none")
      : (snap.issue_direction || "none");

    const myExt = String(line.myExtension || this.state.webrtcConfig?.agentExtension || this.state.currentUser?.extension || "").trim();
    const remoteNum = String(line.rawTarget || line.remoteNumber || "").trim();
    const isInbound = line.direction === "inbound";
    const tenantId =
      (typeof window !== "undefined" && (localStorage.getItem("active_tenant_id") || localStorage.getItem("selected_tenant_id"))) ||
      this.state.currentUser?.tenant_id ||
      "tenant-default";

    fetch(`${this.getApiBase()}/api/reports/enterprise/voip-quality/log`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Tenant-ID": tenantId
      },
      body: JSON.stringify({
        call_id: line.sipCallId || "",
        extension: myExt,
        agent_name: this.state.currentUser?.full_name || this.state.currentUser?.username || "",
        caller: isInbound ? remoteNum : myExt,
        callee: isInbound ? myExt : remoteNum,
        direction: isInbound ? "inbound" : "outbound",
        jitter_ms: overallJitter,
        packet_loss_pct: overallLoss,
        rx_jitter_ms: reportRxJitter,
        rx_packet_loss_pct: reportRxLoss,
        tx_jitter_ms: reportTxJitter,
        tx_packet_loss_pct: reportTxLoss,
        packets_received: snap.packets_received || 0,
        packets_lost: snap.packets_lost || 0,
        packets_sent: snap.packets_sent || 0,
        tx_packets_lost: snap.tx_packets_lost || 0,
        issue_direction: finalIssueDir,
        connection_path: snap.connection_path || "direct_lan",
        network_interface: snap.network_interface || "",
        remote_candidate_ip: snap.remote_candidate_ip || "",
        tunnel_jitter_ms: snap.tunnel_jitter_ms ?? null,
        tunnel_rtt_ms: snap.tunnel_rtt_ms ?? null,
        user_leg_jitter_ms: snap.user_leg_jitter_ms ?? null,
        root_cause_segment: snap.root_cause_segment || "none",
        rtt_ms: avgRtt,
        codec: snap.codec
      })
    }).catch(() => {});
  }

  disposeMicBundle(bundle) {
    if (!bundle) return;
    this.acquiredMicBundles.delete(bundle);
    try {
      if (bundle.hwMonitorTrack) {
        bundle.hwMonitorTrack.stop();
        bundle.hwMonitorTrack = null;
      }
    } catch (e) {}
    try {
      if (bundle.processedStream) {
        disposeAudioTrackAndPipeline(bundle.processedStream);
        bundle.processedStream.getTracks?.().forEach((t) => {
          try {
            t.stop();
          } catch (e) {}
        });
      }
    } catch (e) {}
    try {
      if (bundle.rawStream) {
        disposeAudioTrackAndPipeline(bundle.rawStream);
        bundle.rawStream.getTracks?.().forEach((t) => {
          try {
            t.stop();
          } catch (e) {}
        });
      }
    } catch (e) {}
  }

  registerAcquiredMicBundle(rawStream, processedStream, sdh = null) {
    let hwMonitorTrack = null;
    try {
      const rawTrack = rawStream?.getAudioTracks?.()?.[0];
      if (rawTrack && typeof rawTrack.clone === "function" && rawTrack.readyState === "live") {
        hwMonitorTrack = rawTrack.clone();
        hwMonitorTrack.enabled = true;
      }
    } catch (e) {}

    const bundle = {
      rawStream: rawStream || null,
      processedStream: processedStream || rawStream || null,
      hwMonitorTrack,
      sdh: sdh || null
    };
    this.acquiredMicBundles.add(bundle);

    if (sdh) {
      if (!sdh.__micBundles) {
        sdh.__micBundles = new Set();
      }
      sdh.__micBundles.add(bundle);

      if (!sdh.__micCloseHooked && typeof sdh.close === "function") {
        sdh.__micCloseHooked = true;
        const origClose = sdh.close.bind(sdh);
        sdh.close = (...args) => {
          sdh.__micClosed = true;
          try {
            const pc = sdh._peerConnection || sdh.peerConnection;
            if (pc && typeof pc.getSenders === "function") {
              pc.getSenders().forEach((s) => {
                if (s.track && s.track.kind === "audio") {
                  disposeAudioTrackAndPipeline(s.track);
                }
              });
            }
            if (sdh.localMediaStream) {
              disposeAudioTrackAndPipeline(sdh.localMediaStream);
            }
            if (sdh.__micBundles) {
              Array.from(sdh.__micBundles).forEach((b) => this.disposeMicBundle(b));
              sdh.__micBundles.clear();
            }
          } catch (e) {}
          return origClose(...args);
        };
      }
    }

    // Guard against fast hangup/cancel occurring while getUserMedia or RNNoise WASM was awaiting
    if (
      (sdh && sdh.__micClosed) ||
      (this.linesMap.size === 0 && !this.state.isConferenceActive)
    ) {
      this.disposeMicBundle(bundle);
    }

    return bundle.processedStream;
  }

  teardownAudioMeterNodes() {
    try {
      if (this._meterMicSource) {
        this._meterMicSource.disconnect();
      }
    } catch (e) {}
    this._meterMicSource = null;
    this._meterMicTrackId = null;

    try {
      if (this._meterRemoteSource) {
        this._meterRemoteSource.disconnect();
      }
    } catch (e) {}
    this._meterRemoteSource = null;
    this._meterRemoteTrackId = null;

    this._smoothMicLevel = 0;
    this._smoothSpeakerLevel = 0;
  }

  sampleActiveCallAudioLevels() {
    if (typeof window === "undefined") {
      return { micLevel: 0, speakerLevel: 0 };
    }

    const activeLine =
      (this.state.activeLineId && this.linesMap.get(this.state.activeLineId)) ||
      Array.from(this.linesMap.values()).find((l) => l.callStatus === "InCall" || l.callStatus === "Calling") ||
      null;

    if (!activeLine || (activeLine.callStatus !== "InCall" && activeLine.callStatus !== "Calling")) {
      this.teardownAudioMeterNodes();
      return { micLevel: 0, speakerLevel: 0 };
    }

    const sdh = activeLine.session?.sessionDescriptionHandler;
    const pc = sdh?.peerConnection || sdh?._peerConnection;

    // 1. Resolve physical microphone hardware track (independent of software mute)
    let micTrack = null;
    if (this.state.isConferenceActive && this.confMicStream) {
      const confTrack = this.confMicStream.getAudioTracks?.()?.[0];
      if (confTrack && confTrack.readyState === "live") {
        micTrack = confTrack;
      }
    }
    if (!micTrack && sdh?.__micBundles) {
      for (const b of sdh.__micBundles) {
        if (b.hwMonitorTrack && b.hwMonitorTrack.readyState === "live") {
          micTrack = b.hwMonitorTrack;
          break;
        }
        const rawT = b.rawStream?.getAudioTracks?.()?.[0];
        if (rawT && rawT.readyState === "live") {
          micTrack = rawT;
          break;
        }
      }
    }
    if (!micTrack && this.acquiredMicBundles.size > 0) {
      for (const b of this.acquiredMicBundles) {
        if (b.hwMonitorTrack && b.hwMonitorTrack.readyState === "live") {
          micTrack = b.hwMonitorTrack;
          break;
        }
        const rawT = b.rawStream?.getAudioTracks?.()?.[0];
        if (rawT && rawT.readyState === "live") {
          micTrack = rawT;
          break;
        }
      }
    }
    if (!micTrack && pc && typeof pc.getSenders === "function") {
      const sender = pc.getSenders().find((s) => s.track && s.track.kind === "audio");
      if (sender?.track && sender.track.readyState === "live") {
        micTrack = sender.track;
      }
    }
    if (!micTrack && activeLine.origMicTrack && activeLine.origMicTrack.readyState === "live") {
      micTrack = activeLine.origMicTrack;
    }

    // 2. Resolve incoming customer RTP audio track & receivers (independent of OS speaker volume / mute)
    let remoteTrack = activeLine.remoteTrack && activeLine.remoteTrack.readyState === "live"
      ? activeLine.remoteTrack
      : null;
    const audioReceivers = [];

    const collectLineReceivers = (lineItem) => {
      const linePc =
        lineItem?.session?.sessionDescriptionHandler?.peerConnection ||
        lineItem?.session?.sessionDescriptionHandler?._peerConnection;
      if (linePc && typeof linePc.getReceivers === "function") {
        linePc.getReceivers().forEach((r) => {
          if (r && r.track && r.track.kind === "audio") {
            audioReceivers.push(r);
            if (!remoteTrack && r.track.readyState === "live") {
              remoteTrack = r.track;
            }
          }
        });
      }
    };

    if (this.state.isConferenceActive) {
      for (const l of this.linesMap.values()) {
        if (l.callStatus === "InCall") collectLineReceivers(l);
      }
    } else {
      collectLineReceivers(activeLine);
    }

    const audioCtx = this.getUnlockedAudioContext();
    let micRms = 0;
    let remoteAnalyserRms = 0;

    const computeTimeDomainRms = (analyser, buf) => {
      try {
        analyser.getByteTimeDomainData(buf);
        let sumSq = 0;
        for (let i = 0; i < buf.length; i++) {
          const norm = (buf[i] - 128) / 128;
          sumSq += norm * norm;
        }
        return Math.sqrt(sumSq / buf.length);
      } catch (e) {
        return 0;
      }
    };

    if (audioCtx) {
      try {
        if (!this._meterMicAnalyser || this._meterCtxRef !== audioCtx) {
          this._meterCtxRef = audioCtx;
          this._meterMicAnalyser = audioCtx.createAnalyser();
          this._meterMicAnalyser.fftSize = 256;
          this._meterMicAnalyser.smoothingTimeConstant = 0.4;
          this._meterRemoteAnalyser = audioCtx.createAnalyser();
          this._meterRemoteAnalyser.fftSize = 256;
          this._meterRemoteAnalyser.smoothingTimeConstant = 0.4;
          this._meterDataBuf = new Uint8Array(256);
          this._meterMicTrackId = null;
          this._meterRemoteTrackId = null;
        }

        if (micTrack && micTrack.readyState === "live") {
          if (this._meterMicTrackId !== micTrack.id) {
            try {
              if (this._meterMicSource) this._meterMicSource.disconnect();
            } catch (e) {}
            this._meterMicSource = audioCtx.createMediaStreamSource(new MediaStream([micTrack]));
            this._meterMicSource.connect(this._meterMicAnalyser);
            this._meterMicTrackId = micTrack.id;
          }
          micRms = computeTimeDomainRms(this._meterMicAnalyser, this._meterDataBuf);
        } else {
          this._meterMicTrackId = null;
        }

        if (remoteTrack && remoteTrack.readyState === "live") {
          if (this._meterRemoteTrackId !== remoteTrack.id) {
            try {
              if (this._meterRemoteSource) this._meterRemoteSource.disconnect();
            } catch (e) {}
            this._meterRemoteSource = audioCtx.createMediaStreamSource(new MediaStream([remoteTrack]));
            this._meterRemoteSource.connect(this._meterRemoteAnalyser);
            this._meterRemoteTrackId = remoteTrack.id;
          }
          remoteAnalyserRms = computeTimeDomainRms(this._meterRemoteAnalyser, this._meterDataBuf);
        } else {
          this._meterRemoteTrackId = null;
        }
      } catch (e) {}
    }

    // 3. Also read direct WebRTC RTP packet audioLevel from RTCRtpReceiver.getSynchronizationSources()
    // This guarantees speaker bar movement when customer RTP audio packets arrive even if OS/browser audio output is muted
    let rtpReceiverLevel = 0;
    for (const receiver of audioReceivers) {
      try {
        if (typeof receiver.getSynchronizationSources === "function") {
          const sources = receiver.getSynchronizationSources() || [];
          for (const src of sources) {
            if (typeof src.audioLevel === "number" && src.audioLevel > rtpReceiverLevel) {
              rtpReceiverLevel = src.audioLevel;
            }
          }
        }
      } catch (e) {}
    }

    const toPerceptualPercent = (rmsVal) => {
      const floor = 0.0045;
      if (!rmsVal || rmsVal <= floor) return 0;
      const normalized = Math.min(1, (rmsVal - floor) / 0.28);
      return Math.min(100, Math.round(Math.pow(normalized, 0.52) * 100));
    };

    const rawMicPct = toPerceptualPercent(micRms);
    const combinedRemoteEnergy = Math.max(remoteAnalyserRms, rtpReceiverLevel * 0.75);
    const rawSpeakerPct = toPerceptualPercent(combinedRemoteEnergy);

    const prevMic = this._smoothMicLevel || 0;
    const prevSpk = this._smoothSpeakerLevel || 0;

    const smoothStep = (prev, target) => {
      if (target >= prev) {
        return Math.min(100, Math.round(prev * 0.3 + target * 0.7));
      }
      const decayed = prev * 0.68 + target * 0.32;
      return decayed < 2 ? 0 : Math.round(decayed);
    };

    this._smoothMicLevel = smoothStep(prevMic, rawMicPct);
    this._smoothSpeakerLevel = smoothStep(prevSpk, rawSpeakerPct);

    return {
      micLevel: this._smoothMicLevel,
      speakerLevel: this._smoothSpeakerLevel
    };
  }

  releaseAllIdleMicrophoneResources() {
    if (this.linesMap.size > 0) return;

    this.teardownAudioMeterNodes();

    try {
      Array.from(this.acquiredMicBundles).forEach((bundle) => {
        this.disposeMicBundle(bundle);
      });
      this.acquiredMicBundles.clear();
    } catch (e) {}

    try {
      disposeAllActiveNoisePipelines({ includeLoopbackTest: false });
    } catch (e) {}

    if (this.confMicStream) {
      try {
        disposeAudioTrackAndPipeline(this.confMicStream);
        this.confMicStream.getTracks().forEach((t) => t.stop());
      } catch (e) {}
      this.confMicStream = null;
    }

    if (this.confAudioCtx) {
      try {
        if (this.confAudioCtx.state !== "closed") {
          this.confAudioCtx.close().catch(() => {});
        }
      } catch (e) {}
      this.confAudioCtx = null;
    }

    if (this.silentFallbackCtx) {
      try {
        if (this.silentFallbackCtx.state !== "closed") {
          this.silentFallbackCtx.close().catch(() => {});
        }
      } catch (e) {}
      this.silentFallbackCtx = null;
      this.silentFallbackDest = null;
      this.silentRtpTrack = null;
    }
  }

  cleanupLineMicPipeline(line) {
    if (!line) return;
    this.stopLineHoldMusic(line, { restoreMic: false });
    this.teardownAudioMeterNodes();
    if (line.establishedAt && !line.qosLogged) {
      this.collectAndSendLineQosStats(line);
    }
    try {
      const sdh = line.session?.sessionDescriptionHandler;
      const pc = sdh?.peerConnection || sdh?._peerConnection;
      if (pc) {
        pc.getSenders().forEach((s) => {
          if (s.track && s.track.kind === "audio") {
            disposeAudioTrackAndPipeline(s.track);
          }
        });
      }
      if (sdh?.localMediaStream) {
        disposeAudioTrackAndPipeline(sdh.localMediaStream);
      }
      if (sdh?.__micBundles) {
        Array.from(sdh.__micBundles).forEach((b) => this.disposeMicBundle(b));
        sdh.__micBundles.clear();
      }
      if (line._dtmfAudioBridge) {
        try {
          if (line._dtmfAudioBridge.sourceNode) line._dtmfAudioBridge.sourceNode.disconnect();
        } catch (e) {}
        try {
          if (line._dtmfAudioBridge.audioCtx && line._dtmfAudioBridge.audioCtx.state !== "closed") {
            line._dtmfAudioBridge.audioCtx.close().catch(() => {});
          }
        } catch (e) {}
        line._dtmfAudioBridge = null;
      }
      if (line.origMicTrack) {
        disposeAudioTrackAndPipeline(line.origMicTrack);
        line.origMicTrack = null;
      }
      if (sdh) {
        Array.from(this.acquiredMicBundles).forEach((b) => {
          if (b.sdh === sdh || (b.sdh && b.sdh.__micClosed)) {
            this.disposeMicBundle(b);
          }
        });
      }
    } catch (e) {}
  }

  async setNoiseSuppressionMode(nextMode, opts = {}) {
    const safeMode = saveNoiseSuppressionMode(
      VALID_NOISE_MODES.includes(nextMode) ? nextMode : "ai"
    );
    const prevMode = this.state.noiseSuppressionMode;
    this.setState({ noiseSuppressionMode: safeMode });

    if (!opts.fromEvent && typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("NOISE_MODE_SYNC_UI", { detail: { mode: safeMode } })
      );
    }

    // Hot-swap active calls' outgoing RTP track immediately without interrupting the call
    await this.applyAudioDevicePreferences({ forceReplaceMic: prevMode !== safeMode || Boolean(opts.force) });

    if (!opts.silent) {
      this.showNotification(
        `Gürültü Engelleme: ${getNoiseModeLabel(safeMode)}`,
        "info"
      );
    }
    return safeMode;
  }

  async cycleNoiseSuppressionMode() {
    const cur = this.state.noiseSuppressionMode || getSavedNoiseSuppressionMode();
    const order = ["ai_ultra", "ai", "standard", "off"];
    const nextIdx = (order.indexOf(cur) + 1) % order.length;
    return this.setNoiseSuppressionMode(order[nextIdx]);
  }

  async applyAudioDevicePreferences(opts = {}) {
    if (typeof window === "undefined") return;
    const forceReplaceMic = Boolean(opts.forceReplaceMic);
    const activeMode = this.state.noiseSuppressionMode || getSavedNoiseSuppressionMode();

    for (const line of this.linesMap.values()) {
      const audioEl = this.ensureAudioElement(line.id);
      if (audioEl) {
        await this.applySpeakerSinkToElement(audioEl);
      }

      // Live replace microphone track on active calls if headset/mic OR noise suppression mode changed
      if ((line.callStatus === "InCall" || line.callStatus === "Calling") && !this.state.isConferenceActive) {
        const pc = line.session?.sessionDescriptionHandler?.peerConnection;
        if (pc) {
          try {
            const savedMic = localStorage.getItem("selected_mic") || "";
            const savedMicLabel = localStorage.getItem("selected_mic_label") || "";
            const resolvedMicId = await resolveAudioDeviceId("audioinput", savedMic, savedMicLabel);
            const audioSender = pc.getSenders().find((s) => s.track && s.track.kind === "audio");
            if (audioSender) {
              const sdh = line.session?.sessionDescriptionHandler;
              const matchedBundle = Array.from(this.acquiredMicBundles).find((b) => {
                const pIds = b.processedStream?.getAudioTracks?.().map((t) => t.id) || [];
                const rIds = b.rawStream?.getAudioTracks?.().map((t) => t.id) || [];
                return pIds.includes(audioSender.track.id) || rIds.includes(audioSender.track.id);
              });
              const rawTrackForSettings =
                matchedBundle?.rawStream?.getAudioTracks?.()?.[0] || audioSender.track;
              const currentSettings =
                rawTrackForSettings && typeof rawTrackForSettings.getSettings === "function"
                  ? rawTrackForSettings.getSettings()
                  : {};
              const deviceChanged =
                Boolean(resolvedMicId && resolvedMicId !== "default") &&
                currentSettings.deviceId !== resolvedMicId;

              if (forceReplaceMic || deviceChanged) {
                const newStream = await this.acquireAudioStreamWithFallback(undefined, sdh);
                const newTrack = newStream ? newStream.getAudioTracks()[0] : null;
                if (newTrack) {
                  newTrack.enabled = !line.isMuted && !line.isOnHold && this.state.activeLineId === line.id;
                  const oldTrack = line.origMicTrack || audioSender.track;
                  line.origMicTrack = newTrack;
                  line.localStream = new MediaStream([newTrack]);
                  if (!line.isOnHold && !line.holdMusicTrack) {
                    await audioSender.replaceTrack(newTrack);
                  }
                  if (matchedBundle) {
                    if (sdh?.__micBundles) {
                      sdh.__micBundles.delete(matchedBundle);
                    }
                    this.disposeMicBundle(matchedBundle);
                  }
                  if (oldTrack && oldTrack !== newTrack && oldTrack !== line.holdMusicTrack) {
                    disposeAudioTrackAndPipeline(oldTrack);
                  }
                }
              }
            }
          } catch (micErr) {
            // Keep existing microphone track if preferred mic is not currently available
          }
        }
      }
    }

    // If a conference bridge is active and noise mode changed, refresh confMicStream cleanly
    if (forceReplaceMic && this.state.isConferenceActive && this.confAudioCtx) {
      try {
        this.teardownConferenceAudioBridge();
        await this.startConference();
      } catch (e) {}
    }
  }

  attachRemoteAudioForLine(line) {
    if (!line || !line.session) return;
    const audioEl = this.ensureAudioElement(line.id);
    const peerConnection = line.session?.sessionDescriptionHandler?.peerConnection;
    if (!peerConnection || !audioEl) return;

    // Save original outgoing mic track if not yet stored
    peerConnection.getSenders().forEach((sender) => {
      if (sender.track && sender.track.kind === "audio" && !line.origMicTrack) {
        line.origMicTrack = sender.track;
      }
    });

    const bindTrack = async (track) => {
      if (track && track.kind === "audio") {
        line.remoteTrack = track;
        if (line.boundTrackId !== track.id || !audioEl.srcObject) {
          line.boundTrackId = track.id;
          const remoteStream = new MediaStream([track]);
          line.remoteStream = remoteStream;
          audioEl.srcObject = remoteStream;
        }
        await this.applySpeakerSinkToElement(audioEl);
        audioEl.muted = Boolean(line.isOnHold && !this.state.isConferenceActive);
        this.applyRemoteAudioVolumeToElement(audioEl);
        if (audioEl.paused) {
          audioEl.play().catch((e) => console.warn("[WebphoneManager] Audio play warning:", e));
        }
      }
    };

    if (!line.trackListenerBound) {
      line.trackListenerBound = true;
      peerConnection.addEventListener("track", (event) => {
        bindTrack(event.track);
      });
    }
    peerConnection.getReceivers().forEach((receiver) => {
      bindTrack(receiver.track);
    });
  }

  createFallbackMohBuffer(ctx) {
    const sampleRate = ctx.sampleRate || 48000;
    const duration = 12;
    const numSamples = sampleRate * duration;
    const buffer = ctx.createBuffer(1, numSamples, sampleRate);
    const data = buffer.getChannelData(0);
    const chords = [
      [261.63, 329.63, 392.00, 493.88], // Cmaj7
      [220.00, 261.63, 329.63, 392.00], // Am7
      [174.61, 220.00, 261.63, 349.23], // Fmaj7
      [196.00, 246.94, 293.66, 392.00]  // G6
    ];
    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      const chordIdx = Math.floor(t / 3.0) % chords.length;
      const chord = chords[chordIdx];
      const localT = t % 3.0;
      const env = Math.sin((Math.PI * localT) / 3.0);
      let s = 0;
      for (let k = 0; k < chord.length; k++) {
        s += Math.sin(2 * Math.PI * chord[k] * t) * 0.06 * env;
      }
      const noteIdx = Math.floor((localT / 3.0) * 6) % chord.length;
      const noteT = localT % 0.5;
      const noteEnv = Math.exp(-noteT * 4.5);
      s += Math.sin(2 * Math.PI * chord[noteIdx] * 2 * t) * 0.08 * noteEnv;
      data[i] = Math.max(-0.8, Math.min(0.8, s));
    }
    return buffer;
  }

  async startLineHoldMusic(line) {
    if (!line || line.holdMusicTrack || line.holdMusicStarting) return;
    const pc = line.session?.sessionDescriptionHandler?.peerConnection;
    if (!pc) return;

    line.holdMusicStarting = true;
    try {
      // Preserve original microphone track before replacing sender track with Hold Music
      pc.getSenders().forEach((sender) => {
        if (
          sender.track &&
          sender.track.kind === "audio" &&
          sender.track !== this.silentRtpTrack &&
          sender.track !== line.holdMusicTrack &&
          !line.origMicTrack
        ) {
          line.origMicTrack = sender.track;
        }
      });

      if (line.origMicTrack) {
        line.origMicTrack.enabled = false;
      }

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) {
        line.holdMusicStarting = false;
        return;
      }

      const ctx = new AudioCtx();
      if (ctx.state === "suspended") {
        await ctx.resume().catch(() => {});
      }

      let audioBuffer = null;
      try {
        const now = Date.now();
        if (!this.cachedMohArrayBuffer || !this.cachedMohTimestamp || now - this.cachedMohTimestamp > 60000) {
          const protocol = window.location.protocol === "https:" ? "https:" : "http:";
          const host = this.state.backendHost || `${window.location.hostname}:8000`;
          const resp = await fetch(`${protocol}//${host}/api/settings/announcements/active-moh.wav?t=${now}`);
          if (resp.ok) {
            this.cachedMohArrayBuffer = await resp.arrayBuffer();
            this.cachedMohTimestamp = now;
          }
        }
        if (this.cachedMohArrayBuffer) {
          const clonedBuf = this.cachedMohArrayBuffer.slice(0);
          audioBuffer = await ctx.decodeAudioData(clonedBuf);
        }
      } catch (fetchErr) {
        // Fallback to built-in synthesized warm chord buffer
      }

      if (!audioBuffer) {
        audioBuffer = this.createFallbackMohBuffer(ctx);
      }

      // Check if line was unheld or ended while loading
      if (!line.isOnHold || this.state.isConferenceActive || line.callStatus !== "InCall") {
        ctx.close().catch(() => {});
        line.holdMusicStarting = false;
        return;
      }

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.loop = true;

      const gainNode = ctx.createGain();
      gainNode.gain.value = 0.85;

      const dest = ctx.createMediaStreamDestination();
      source.connect(gainNode);
      gainNode.connect(dest);

      // Keep WebAudio clock active in background tabs with a zero-gain sink
      const silentSink = ctx.createGain();
      silentSink.gain.value = 0.0;
      gainNode.connect(silentSink);
      silentSink.connect(ctx.destination);

      source.start(0);

      const holdTrack = dest.stream.getAudioTracks()[0];
      if (holdTrack) {
        holdTrack.enabled = true;
        line.holdMusicCtx = ctx;
        line.holdMusicSource = source;
        line.holdMusicTrack = holdTrack;

        const senders = pc.getSenders();
        for (const sender of senders) {
          if (!sender.track || sender.track.kind === "audio") {
            await sender.replaceTrack(holdTrack).catch(() => {});
          }
        }
      } else {
        ctx.close().catch(() => {});
      }
    } catch (err) {
      console.warn("[WebphoneManager] Hold music start warning:", err);
    } finally {
      line.holdMusicStarting = false;
    }
  }

  stopLineHoldMusic(line, opts = { restoreMic: true }) {
    if (!line) return;
    line.holdMusicStarting = false;

    if (line.holdMusicSource) {
      try {
        line.holdMusicSource.stop();
        line.holdMusicSource.disconnect();
      } catch (e) {}
      line.holdMusicSource = null;
    }

    if (line.holdMusicTrack) {
      try {
        line.holdMusicTrack.stop();
      } catch (e) {}
      line.holdMusicTrack = null;
    }

    if (line.holdMusicCtx) {
      try {
        if (line.holdMusicCtx.state !== "closed") {
          line.holdMusicCtx.close().catch(() => {});
        }
      } catch (e) {}
      line.holdMusicCtx = null;
    }

    if (opts?.restoreMic !== false && !this.state.isConferenceActive) {
      const pc = line.session?.sessionDescriptionHandler?.peerConnection;
      if (pc && line.origMicTrack) {
        const shouldSendMic =
          !line.isMuted && !line.isOnHold && this.state.activeLineId === line.id;
        line.origMicTrack.enabled = shouldSendMic;
        const targetTrack = this.rawMicSuppressed && this.silentRtpTrack
          ? this.silentRtpTrack
          : line.origMicTrack;
        pc.getSenders().forEach((sender) => {
          if (!sender.track || sender.track.kind === "audio") {
            sender.replaceTrack(targetTrack).catch(() => {});
          }
        });
      }
    }
  }

  applyLineAudioState(line) {
    if (!line) return;
    const audioEl = this.ensureAudioElement(line.id);
    const inConf = this.state.isConferenceActive;
    const shouldReceiveAudio = inConf || (!line.isOnHold && this.state.activeLineId === line.id);
    const shouldSendMic = !line.isMuted && (inConf || (!line.isOnHold && this.state.activeLineId === line.id));

    if (audioEl) {
      audioEl.muted = !shouldReceiveAudio;
    }

    if (line.isOnHold && !inConf && line.callStatus === "InCall") {
      this.startLineHoldMusic(line);
      return;
    }

    if (line.holdMusicTrack || line.holdMusicCtx || line.holdMusicStarting) {
      this.stopLineHoldMusic(line, { restoreMic: true });
    }

    const pc = line.session?.sessionDescriptionHandler?.peerConnection;
    if (pc && !inConf) {
      pc.getSenders().forEach((sender) => {
        if (sender.track && sender.track.kind === "audio" && sender.track !== line.holdMusicTrack) {
          sender.track.enabled = shouldSendMic;
        }
      });
      if (line.origMicTrack) {
        line.origMicTrack.enabled = shouldSendMic;
      }
    }
  }

  applyAllLinesAudioState() {
    for (const line of this.linesMap.values()) {
      this.applyLineAudioState(line);
    }
  }

  async handleIncomingInvite(invite) {
    // Refresh profile & ring-device preferences on incoming INVITE if last sync was > 1.5s ago
    if (Date.now() - (this._lastPresenceSyncAt || 0) > 1500) {
      try {
        await Promise.race([
          this.sendPresenceNotify(),
          new Promise((resolve) => setTimeout(resolve, 450))
        ]);
      } catch (e) {}
    }
    if (invite?.state === SIP?.SessionState?.Terminated) {
      return;
    }

    let curU = this.state.currentUser;
    if (typeof window !== "undefined") {
      try {
        const storedU = JSON.parse(localStorage.getItem("current_user") || "null");
        if (storedU && Array.isArray(storedU.profiles) && storedU.profiles.length > 0) {
          const memTs = Number(curU?.profiles_updated_ts || 0);
          const locTs = Number(storedU?.profiles_updated_ts || 0);
          if (!curU || !Array.isArray(curU.profiles) || locTs > memTs) {
            curU = { ...(curU || {}), ...storedU };
            this.state.currentUser = curU;
          }
        }
      } catch (e) {}
    }
    // Yeastar-style Call Flip self-ring guard:
    // If this incoming INVITE is a Call Flip ring and THIS device initiated it (or is already InCall),
    // reject silently with 486 Busy so only the user's OTHER devices ring.
    let isCallFlipRing = false;
    try {
      const flipHdr = String(invite?.request?.getHeader?.("X-Call-Flip") || "").trim();
      const flipExcl = String(invite?.request?.getHeader?.("X-Call-Flip-Exclude") || "").trim().toLowerCase();
      const rawDispCheck = String(invite?.remoteIdentity?.displayName || "").replace(/^"|"$/g, "").trim();
      isCallFlipRing = flipHdr === "1" || rawDispCheck.toLowerCase().startsWith("cihaz degistir:");
      if (isCallFlipRing) {
        const myClientDev = this.getCurrentClientDevice();
        const alreadyInCallHere =
          this.state.callStatus === "InCall" ||
          Array.from(this.linesMap.values()).some((l) => l.callStatus === "InCall");
        if (alreadyInCallHere || (flipExcl && flipExcl === myClientDev)) {
          try {
            invite.reject({ statusCode: 486 });
          } catch (e) {}
          return;
        }
      }
    } catch (e) {}

    if (curU && Array.isArray(curU.profiles) && curU.profiles.length > 0) {
      const actProfId = curU.active_profile || "available";
      const actProf = curU.profiles.find((p) => p.id === actProfId);
      const currentClientDevice = this.getCurrentClientDevice();
      // Always allow Call Flip rings through even if profile filters normal rings
      if (!isCallFlipRing && actProf && Array.isArray(actProf.devices) && !actProf.devices.includes(currentClientDevice)) {
        if (actProf.devices.length === 0) {
          try {
            invite.reject();
          } catch (e) {}
        }
        return;
      }
    }

    const callerNum = invite?.remoteIdentity?.uri?.user || "Bilinmeyen";
    const rawDisplayName = (invite?.remoteIdentity?.displayName || "").replace(/^"|"$/g, "").trim();
    const sipCallId = invite?.request?.callId || `sip-${Date.now()}`;
    const myExt = String(this.state.webrtcConfig?.agentExtension || this.state.currentUser?.extension || "1000");

    // Extract Distinctive Ringtone profile from SIP INVITE headers (X-Nornia-Ring-Profile / Alert-Info)
    let incomingRingProfile = "";
    try {
      const explicitHdr = String(invite?.request?.getHeader?.("X-Nornia-Ring-Profile") || "").trim().toLowerCase();
      if (explicitHdr && ["internal", "external", "vip", "queue", "urgent"].includes(explicitHdr)) {
        incomingRingProfile = explicitHdr;
      } else {
        const alertInfoHdr = String(invite?.request?.getHeader?.("Alert-Info") || "").trim().toLowerCase();
        const mInfo = alertInfoHdr.match(/info=([a-z0-9_-]+)/i);
        if (mInfo && ["internal", "external", "vip", "queue", "urgent"].includes(mInfo[1])) {
          incomingRingProfile = mInfo[1];
        }
      }
    } catch (e) {}

    let parsedQueueName = "";
    let cleanedDisplayName = rawDisplayName;
    const qMatch = rawDisplayName.match(/^\[(?:(?:QUEUE|Q):)?([^\]]+)\]\s*(.*)$/i);
    if (qMatch) {
      parsedQueueName = (qMatch[1] || "").trim();
      cleanedDisplayName = (qMatch[2] || "").trim();
    }

    // Deduplicate simultaneous forked/duplicate INVITEs for the same incoming call
    const existingDuplicateLine = Array.from(this.linesMap.values()).find(
      (l) =>
        l.direction === "inbound" &&
        (l.sipCallId === sipCallId ||
          (l.remoteNumber === callerNum &&
            (l.callStatus === "Ringing" || (l.createdAt && Date.now() - l.createdAt < 4000))))
    );
    if (existingDuplicateLine) {
      if (!Array.isArray(existingDuplicateLine.siblingInvites)) {
        existingDuplicateLine.siblingInvites = [];
      }
      if (existingDuplicateLine.session !== invite && !existingDuplicateLine.siblingInvites.includes(invite)) {
        existingDuplicateLine.siblingInvites.push(invite);
      }
      return;
    }

    const lineId = `line-${++this.lineCounter}-${Date.now()}`;
    const lineObj = {
      id: lineId,
      lineNumber: this.getNextLineNumber(),
      session: invite,
      siblingInvites: [],
      createdAt: Date.now(),
      isCallFlipRing,
      ringProfile: incomingRingProfile,
      remoteNumber: callerNum,
      remoteDisplayName: cleanedDisplayName && cleanedDisplayName !== callerNum ? cleanedDisplayName : "",
      queueName: parsedQueueName,
      isQueueCall: Boolean(parsedQueueName),
      rawQueueName: parsedQueueName,
      queueAcwTime: null,
      callStatus: "Ringing",
      callDuration: 0,
      establishedAt: null,
      isMuted: false,
      isOnHold: false,
      sipCallId,
      direction: "inbound",
      myExtension: myExt,
      endLogged: false,
      origMicTrack: null,
      remoteTrack: null
    };

    this.linesMap.set(lineId, lineObj);

    // If no active call is currently in progress, focus the ringing line immediately
    const hasInCall = Array.from(this.linesMap.values()).some((l) => l.id !== lineId && l.callStatus === "InCall");
    this.syncLinesToState({
      activeLineId: hasInCall ? this.state.activeLineId : lineId,
      dialNumber: hasInCall ? this.state.dialNumber : callerNum,
      callNotification: null
    });

    // Live check against backend /api/queues/active-call-queue so toggling 'show_queue_name'
    // in Queue Settings works immediately even without Asterisk dialplan reload
    try {
      const apiBase = this.getApiBase();
      fetch(
        `${apiBase}/api/queues/active-call-queue?caller=${encodeURIComponent(callerNum)}&extension=${encodeURIComponent(myExt)}&queue_hint=${encodeURIComponent(parsedQueueName)}`
      )
        .then((res) => (res.ok ? res.json() : null))
        .then((qData) => {
          const activeLineObj = this.linesMap.get(lineId);
          if (!activeLineObj || !qData) return;
          const resolvedRepCnt = Number(qData.today_repeat_count || 0);
          const resolvedRepThr = Number(qData.repeat_caller_alarm_threshold || 2);
          let metaChanged = false;
          if (Number(activeLineObj.todayRepeatCount || 0) !== resolvedRepCnt || Number(activeLineObj.repeatCallerThreshold || 2) !== resolvedRepThr) {
            activeLineObj.todayRepeatCount = resolvedRepCnt;
            activeLineObj.repeatCallerThreshold = resolvedRepThr;
            metaChanged = true;
          }
          if (qData.is_queue_call) {
            const resolvedMcdEnabled = Boolean(qData.max_call_duration_enabled);
            const resolvedMcdSec = Number(qData.max_call_duration_seconds || 900);
            const resolvedMcdWarn = qData.max_call_duration_warn_seconds !== undefined && qData.max_call_duration_warn_seconds !== null ? Number(qData.max_call_duration_warn_seconds) : 60;
            if (
              Boolean(activeLineObj.queueMaxCallDurationEnabled) !== resolvedMcdEnabled ||
              Number(activeLineObj.queueMaxCallDurationSec || 0) !== resolvedMcdSec ||
              Number(activeLineObj.queueMaxCallDurationWarnSec ?? 60) !== resolvedMcdWarn
            ) {
              activeLineObj.queueMaxCallDurationEnabled = resolvedMcdEnabled;
              activeLineObj.queueMaxCallDurationSec = resolvedMcdSec;
              activeLineObj.queueMaxCallDurationWarnSec = resolvedMcdWarn;
              metaChanged = true;
            }
            const resolvedQ = qData.show_queue_name ? String(qData.queue_name || "").trim() : "";
            const resolvedRawQ = String(qData.raw_queue_name || qData.queue_name || qData.queue_extension || parsedQueueName || "").trim();
            const resolvedAcw =
              qData.acw_time !== undefined && qData.acw_time !== null && Number.isFinite(Number(qData.acw_time))
                ? Number(qData.acw_time)
                : null;
            const resolvedSmartEnabled =
              qData.smart_acw_enabled !== undefined && qData.smart_acw_enabled !== null
                ? Boolean(qData.smart_acw_enabled)
                : true;
            const resolvedSmartInact =
              Number(qData.smart_acw_inactivity_sec) >= 5 ? Number(qData.smart_acw_inactivity_sec) : 12;
            const resolvedSmartMax =
              Number(qData.smart_acw_max_sec) >= 15 ? Number(qData.smart_acw_max_sec) : 90;
            const resolvedReqDisp = Boolean(qData.require_disposition);
            const resolvedScriptEnabled = Boolean(qData.call_script_enabled);
            const resolvedScriptText = String(qData.call_script_text || "");
            const changed =
              activeLineObj.queueName !== resolvedQ ||
              activeLineObj.isQueueCall !== true ||
              activeLineObj.rawQueueName !== resolvedRawQ ||
              activeLineObj.queueAcwTime !== resolvedAcw ||
              activeLineObj.queueSmartAcwEnabled !== resolvedSmartEnabled ||
              activeLineObj.queueSmartAcwInactivitySec !== resolvedSmartInact ||
              activeLineObj.queueSmartAcwMaxSec !== resolvedSmartMax ||
              Boolean(activeLineObj.queueRequireDisposition) !== resolvedReqDisp ||
              Boolean(activeLineObj.queueCallScriptEnabled) !== resolvedScriptEnabled ||
              String(activeLineObj.queueCallScriptText || "") !== resolvedScriptText;
            if (changed) {
              activeLineObj.queueName = resolvedQ;
              activeLineObj.isQueueCall = true;
              activeLineObj.rawQueueName = resolvedRawQ;
              activeLineObj.queueAcwTime = resolvedAcw;
              activeLineObj.queueSmartAcwEnabled = resolvedSmartEnabled;
              activeLineObj.queueSmartAcwInactivitySec = resolvedSmartInact;
              activeLineObj.queueSmartAcwMaxSec = resolvedSmartMax;
              activeLineObj.queueRequireDisposition = resolvedReqDisp;
              activeLineObj.queueCallScriptEnabled = resolvedScriptEnabled;
              activeLineObj.queueCallScriptText = resolvedScriptText;
              this.syncLinesToState();
            } else if (metaChanged) {
              this.syncLinesToState();
            }
          } else if (metaChanged) {
            this.syncLinesToState();
          }
        })
        .catch(() => {});
    } catch (e) {}

    this.logWebrtcCallToBackend("ringing", {
      sip_call_id: sipCallId,
      caller: callerNum,
      callee: myExt,
      destination: myExt,
      direction: "inbound"
    });

    const isChanSpyAutoAnswer =
      rawDisplayName.toLowerCase().includes("canli dinleme") ||
      rawDisplayName.toLowerCase().includes("canlı dinleme") ||
      rawDisplayName.toLowerCase().includes("chanspy");

    if (typeof window !== "undefined") {
      if (isChanSpyAutoAnswer) {
        setTimeout(() => {
          this.answerCall(lineId);
        }, 120);
      } else {
        const userAutoAnswerOn = Boolean(this.state.autoAnswerEnabled) && !hasInCall;
        if (hasInCall) {
          const activeSpk = localStorage.getItem("selected_speaker") || null;
          const activeSpkLabel = localStorage.getItem("selected_speaker_label") || null;
          playCallWaitingBeep(activeSpk, activeSpkLabel);
        } else if (userAutoAnswerOn) {
          this.playAutoAnswerBeep();
          const delayMs = Math.max(150, Number(this.state.autoAnswerDelaySec ?? 1) * 1000);
          lineObj.autoAnswerTimer = setTimeout(() => {
            const curL = this.linesMap.get(lineId);
            if (curL && curL.callStatus === "Ringing" && this.state.autoAnswerEnabled) {
              this.answerCall(lineId);
            }
          }, delayMs);
        } else {
          const savedRingtone = localStorage.getItem("ringtone") || "classic";
          const drToneMap = {
            internal: "dr_internal",
            vip: "dr_vip",
            queue: "dr_queue",
            urgent: "dr_urgent",
          };
          const selectedRingtone = drToneMap[incomingRingProfile] || savedRingtone;
          const ringtoneSpeaker = localStorage.getItem("selected_ringtone_speaker") || null;
          const ringtoneSpeakerLabel = localStorage.getItem("selected_ringtone_speaker_label") || null;
          playRingtoneSound(selectedRingtone, ringtoneSpeaker, ringtoneSpeakerLabel);
        }
        this.triggerIncomingDesktopNotification(lineObj, myExt);
        this.fetchCtiCustomerLookup(lineObj);
        this.triggerCtiScreenPop(lineObj, "on_ring", false);
        window.dispatchEvent(new CustomEvent("INCOMING_WEBPHONE_CALL", { detail: callerNum }));
      }
    }

    invite.stateChange.addListener((state) => {
      const currentLine = this.linesMap.get(lineId);
      if (!currentLine) return;

      if (state === SIP.SessionState.Established) {
        if (currentLine.autoAnswerTimer) {
          clearTimeout(currentLine.autoAnswerTimer);
          currentLine.autoAnswerTimer = null;
        }
        stopRingtoneSound();
        this.closeLineDesktopNotification(currentLine);
        // Put other active lines on hold when this incoming call is answered
        for (const other of this.linesMap.values()) {
          if (other.id !== lineId && other.callStatus === "InCall") {
            other.isOnHold = true;
          }
        }
        currentLine.callStatus = "InCall";
        currentLine.isOnHold = false;
        currentLine.establishedAt = Date.now();
        this.attachRemoteAudioForLine(currentLine);
        this.syncLinesToState({ activeLineId: lineId });
        this.applyAllLinesAudioState();
        this.logActiveSenderDiagnostics(currentLine);
        this.triggerCtiScreenPop(currentLine, "on_answer", false);

        this.logWebrtcCallToBackend("answer", {
          sip_call_id: sipCallId,
          caller: callerNum,
          callee: myExt,
          destination: myExt,
          direction: "inbound"
        });
      } else if (state === SIP.SessionState.Terminated) {
        if (currentLine.autoAnswerTimer) {
          clearTimeout(currentLine.autoAnswerTimer);
          currentLine.autoAnswerTimer = null;
        }
        stopRingtoneSound();
        this.closeLineDesktopNotification(currentLine);
        const durSec = currentLine.establishedAt
          ? (() => {
              const elapsedMs = Date.now() - currentLine.establishedAt;
              return elapsedMs >= 250 ? Math.max(1, Math.floor(elapsedMs / 1000)) : 0;
            })()
          : currentLine.callDuration || 0;

        if (!currentLine.endLogged) {
          currentLine.endLogged = true;
          if (!currentLine.answeredElsewhere || durSec > 0) {
            const remoteEndedBy =
              callerNum && /^\d+$/.test(callerNum) && callerNum.length <= 6
                ? `ext:${callerNum}`
                : "customer";
            this.logWebrtcCallToBackend("end", {
              sip_call_id: sipCallId,
              caller: callerNum,
              callee: myExt,
              destination: myExt,
              duration: durSec,
              status: durSec > 0 ? "completed" : "no_answer",
              terminated_by: remoteEndedBy,
              direction: "inbound"
            });
          }
        }

        this.cleanupLineMicPipeline(currentLine);
        this.removeLineAudioElement(lineId);
        this.linesMap.delete(lineId);
        const remainingLines = Array.from(this.linesMap.values());
        this.syncLinesToState({
          ctiCustomerInfo: remainingLines.length > 0 ? remainingLines[0].ctiCustomerInfo || null : null
        });
        this.applyAllLinesAudioState();
      }
    });
  }

  resolveUserCtiConfig() {
    let curU = this.state.currentUser;
    if (typeof window !== "undefined") {
      try {
        const stored = JSON.parse(localStorage.getItem("current_user") || "null");
        if (stored && stored.cti_config) {
          curU = { ...(curU || {}), ...stored };
        }
      } catch (e) {}
    }
    let cfg = curU?.cti_config;
    if (typeof cfg === "string") {
      try {
        cfg = JSON.parse(cfg);
      } catch (e) {
        cfg = null;
      }
    }
    return cfg && typeof cfg === "object" ? cfg : {};
  }

  buildCtiScreenPopUrl(lineObj) {
    const cfg = this.resolveUserCtiConfig();
    const tpl = String(cfg.screen_pop_url || "").trim();
    if (!tpl) return "";
    const callerRaw = String(lineObj?.remoteNumber || this.state.remoteNumber || "").trim();
    const callerClean = callerRaw.replace(/\D/g, "");
    const last10 = callerClean.slice(-10);
    const myExt = String(this.state.webrtcConfig?.agentExtension || this.state.currentUser?.extension || "1000");
    const callId = String(lineObj?.sipCallId || this.state.activeSipCallId || "");
    const queueVal = String(lineObj?.queueName || this.state.queueName || "");
    const agentName = String(this.state.currentUser?.full_name || this.state.currentUser?.username || "");

    return tpl
      .replace(/\{caller\}/g, encodeURIComponent(callerRaw))
      .replace(/\{caller_clean\}/g, encodeURIComponent(callerClean))
      .replace(/\{phone\}/g, encodeURIComponent(callerClean))
      .replace(/\{last10\}/g, encodeURIComponent(last10))
      .replace(/\{extension\}/g, encodeURIComponent(myExt))
      .replace(/\{call_id\}/g, encodeURIComponent(callId))
      .replace(/\{queue\}/g, encodeURIComponent(queueVal))
      .replace(/\{agent_name\}/g, encodeURIComponent(agentName));
  }

  setCtiPermissionAllowed(allowed) {
    this.ctiPermissionAllowed = allowed !== false;
  }

  closeEmbeddedCrmIframe() {
    this.setState({ embeddedCrmIframe: null });
  }

  triggerCtiScreenPop(lineObj, phase = "on_ring", forceOpen = false) {
    if (typeof window === "undefined") return false;
    if (this.ctiPermissionAllowed === false) return false;
    const cfg = this.resolveUserCtiConfig();
    if (!forceOpen && !cfg.enabled) return false;

    const targetLine =
      lineObj ||
      (this.state.activeLineId ? this.linesMap.get(this.state.activeLineId) : null) ||
      Array.from(this.linesMap.values())[0];
    if (!targetLine && !forceOpen) return false;

    const url = this.buildCtiScreenPopUrl(targetLine);
    if (!url) return false;

    const triggerMode = cfg.trigger_mode || "on_ring";
    if (!forceOpen) {
      if (targetLine?.ctiScreenPopOpened) return false;
      const shouldOpenNow =
        triggerMode === phase || (phase === "on_answer" && targetLine?.ctiPopupBlockedOnRing);
      if (!shouldOpenNow) return false;
    }

    // Embedded CRM Iframe mode inside Agent Desktop / WebPhone
    if (cfg.open_mode === "iframe" && /^https?:\/\//i.test(url)) {
      const iframePayload = {
        open: true,
        url,
        crmName: String(cfg.crm_name || "Müşteri CRM").trim(),
        caller: String(targetLine?.remoteNumber || this.state.remoteNumber || "").trim(),
        openedAt: Date.now()
      };
      this.setState({ embeddedCrmIframe: iframePayload });
      if (targetLine) {
        targetLine.ctiScreenPopOpened = true;
        targetLine.ctiPopupBlockedOnRing = false;
      }
      try {
        window.dispatchEvent(new CustomEvent("OPEN_EMBEDDED_CRM_IFRAME", { detail: iframePayload }));
      } catch (e) {}
      return true;
    }

    // Inside Runa Desktop (Electron), open CTI CRM URL directly in the user's default browser (Chrome/Edge/Safari)
    // so existing CRM SSO/cookies work and popup-blocker fallback never double-opens on answer.
    if (typeof window !== "undefined" && window.aidaDesktop && typeof window.aidaDesktop.openExternalUrl === "function") {
      try {
        window.aidaDesktop.openExternalUrl(url);
        if (targetLine) {
          targetLine.ctiScreenPopOpened = true;
          targetLine.ctiPopupBlockedOnRing = false;
        }
        return true;
      } catch (e) {}
    }

    const targetTab = cfg.open_mode === "reuse_tab" ? "aida_crm_tab" : "_blank";
    try {
      const win = window.open(url, targetTab, "noopener,noreferrer");
      if (win) {
        if (targetLine) {
          targetLine.ctiScreenPopOpened = true;
          targetLine.ctiPopupBlockedOnRing = false;
        }
        return true;
      } else if (targetLine && phase === "on_ring") {
        // Browser popup blocker blocked background ring popup; retry automatically on Answer click!
        targetLine.ctiPopupBlockedOnRing = true;
      }
    } catch (e) {
      if (targetLine && phase === "on_ring") {
        targetLine.ctiPopupBlockedOnRing = true;
      }
    }
    return false;
  }

  async fetchCtiCustomerLookup(lineObj) {
    if (!lineObj || !lineObj.remoteNumber) return;
    const myExt = String(this.state.webrtcConfig?.agentExtension || this.state.currentUser?.extension || "1000");
    const curU = this.state.currentUser;
    try {
      const res = await fetch(`${this.getApiBase()}/api/cti/lookup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caller: lineObj.remoteNumber,
          call_id: lineObj.sipCallId || "",
          extension: myExt,
          queue: lineObj.queueName || "",
          agent_id: curU?.id || myExt
        })
      });
      if (!res.ok) return;
      const data = await res.json();
      const activeLine = this.linesMap.get(lineObj.id);
      if (activeLine && data && data.status === "success") {
        activeLine.ctiCustomerInfo = data;
        const foundName = data.customer_summary?.name || data.local_contact?.name || "";
        if (foundName && (!activeLine.remoteDisplayName || activeLine.remoteDisplayName === activeLine.remoteNumber)) {
          activeLine.remoteDisplayName = foundName;
        }
        this.syncLinesToState({ ctiCustomerInfo: data });
      }
    } catch (e) {}
  }

  closeLineDesktopNotification(lineObj) {
    if (lineObj && lineObj.desktopNotification) {
      try {
        lineObj.desktopNotification.close();
      } catch (e) {}
      lineObj.desktopNotification = null;
    }
  }

  triggerIncomingDesktopNotification(lineObj, myExt = "") {
    if (typeof window === "undefined") return;

    const callerLabel =
      lineObj.remoteDisplayName && lineObj.remoteDisplayName !== lineObj.remoteNumber
        ? `${lineObj.remoteDisplayName} (${lineObj.remoteNumber})`
        : lineObj.remoteNumber || "Bilinmeyen Numara";
    const queuePrefix = lineObj.queueName ? `[${lineObj.queueName}] ` : "";
    const title = `📞 Gelen Çağrı: ${queuePrefix}${callerLabel}`;
    const body = lineObj.queueName
      ? `${lineObj.queueName} kuyruğundan Dahili ${myExt || this.state.webrtcConfig?.agentExtension || ""} hattınıza çağrı geliyor.`
      : `Dahili ${myExt || this.state.webrtcConfig?.agentExtension || ""} hattınıza çağrı geliyor. Pencereyi öne getirmek için tıklayın.`;
    const uniqueTag = `aida-call-${lineObj.id}-${Date.now()}`;

    if (isNativeElectron()) {
      const handle = sendDesktopNotification({
        title,
        body,
        tag: uniqueTag,
        urgent: true,
        popWindow: true,
        focusOnClick: true,
        actionEvent: "OPEN_FULL_WEBPHONE"
      });
      if (handle) {
        lineObj.desktopNotification = handle;
      }
      return;
    }

    if (!("Notification" in window) || Notification.permission !== "granted") return;

    try {
      const notif = new Notification(title, {
        body,
        tag: uniqueTag,
        requireInteraction: true,
        silent: false
      });
      notif.onclick = () => {
        try {
          window.focus();
          window.dispatchEvent(new CustomEvent("OPEN_FULL_WEBPHONE"));
          notif.close();
        } catch (e) {}
      };
      lineObj.desktopNotification = notif;
    } catch (err) {
      if (navigator.serviceWorker && navigator.serviceWorker.ready) {
        navigator.serviceWorker.ready
          .then((reg) =>
            reg.showNotification(title, {
              body,
              tag: uniqueTag,
              requireInteraction: true
            })
          )
          .catch(() => {});
      }
    }
  }

  async requestAndTestDesktopNotification() {
    if (typeof window === "undefined" || !("Notification" in window)) {
      this.showNotification("Tarayıcınız masaüstü bildirimlerini desteklemiyor.", "error");
      return "unsupported";
    }
    let perm = Notification.permission;
    if (perm === "default") {
      try {
        perm = await Notification.requestPermission();
      } catch (e) {}
    }
    if (perm === "granted") {
      try {
        const n = new Notification("🔔 RUNA Masaüstü Bildirimi Aktif", {
          body: "Farklı bir sekmede veya uygulamada olduğunuzda gelen çağrılar bu şekilde ekranda belirecektir.",
          tag: `aida-test-${Date.now()}`
        });
        n.onclick = () => {
          try {
            window.focus();
            n.close();
          } catch (e) {}
        };
        this.showNotification("Masaüstü bildirimi gönderildi! Sağ üst/alt köşeyi kontrol edin.", "info");
      } catch (e) {
        this.showNotification("Bildirim oluşturulamadı: " + (e.message || ""), "error");
      }
    } else if (perm === "denied") {
      this.showNotification(
        "Tarayıcı bildirim izni engellenmiş. Adres çubuğundaki kilit (🔒) ikonundan 'Bildirimler -> İzin Ver' seçin.",
        "error"
      );
    }
    return perm;
  }

  createSilentFallbackAudioStream() {
    if (typeof window === "undefined") return null;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.silentFallbackCtx || this.silentFallbackCtx.state === "closed") {
        this.silentFallbackCtx = new AudioCtx();
      }
      if (this.silentFallbackCtx.state === "suspended") {
        this.silentFallbackCtx.resume().catch(() => {});
      }
      const dst = this.silentFallbackCtx.createMediaStreamDestination();
      const osc = this.silentFallbackCtx.createOscillator();
      const gain = this.silentFallbackCtx.createGain();
      gain.gain.value = 0.00001; // Virtually silent keepalive audio track
      osc.connect(gain);
      gain.connect(dst);
      osc.start();
      this.silentFallbackDest = dst;
      return dst.stream;
    } catch (e) {
      console.error("[WebphoneManager] Silent fallback stream error:", e);
      return null;
    }
  }

  async requestSafeMicrophoneStream(preferredDeviceId = null) {
    return this.acquireAudioStreamWithFallback(preferredDeviceId ? { audio: { deviceId: { ideal: preferredDeviceId } } } : undefined);
  }

  async acquireAudioStreamWithFallback(requestedConstraints, sdh = null) {
    if (typeof window === "undefined") {
      throw new Error("Tarayıcı ortamı bulunamadı.");
    }

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
      const silent = this.createSilentFallbackAudioStream();
      if (silent) {
        this.showNotification(
          "Güvenli bağlantı (HTTPS) olmadığı için mikrofon açılamadı; arama dinleme moduyla başlatıldı.",
          "info"
        );
        return this.registerAcquiredMicBundle(silent, silent, sdh);
      }
      throw new Error("Tarayıcı mikrofon API erişimi için HTTPS bağlantısı gereklidir.");
    }

    const activeMode = this.state.noiseSuppressionMode || getSavedNoiseSuppressionMode();
    const selectedMic = localStorage.getItem("selected_mic") || "";
    const selectedMicLabel = localStorage.getItem("selected_mic_label") || "";
    const resolvedMicId = await resolveAudioDeviceId("audioinput", selectedMic, selectedMicLabel);

    if (resolvedMicId && resolvedMicId !== "default" && resolvedMicId !== selectedMic) {
      try {
        localStorage.setItem("selected_mic", resolvedMicId);
      } catch (e) {}
    }

    const hasCustomMic = Boolean(resolvedMicId && resolvedMicId !== "default");

    const processAndTrack = async (rawStream, sourceTag = "default") => {
      const rawT = rawStream?.getAudioTracks?.()?.[0];
      console.info("[WebphoneManager] 🎙️ Mic acquired:", {
        sourceTag,
        label: rawT?.label || "(no-label)",
        deviceId: rawT?.getSettings?.()?.deviceId || "",
        enabled: rawT?.enabled,
        muted: rawT?.muted,
        readyState: rawT?.readyState,
        activeMode,
        selectedMic,
        selectedMicLabel,
        resolvedMicId
      });
      let processed = rawStream;
      try {
        processed = await processMicrophoneStream(rawStream, activeMode);
      } catch (procErr) {
        console.warn("[WebphoneManager] processMicrophoneStream failed, falling back to raw mic stream:", procErr);
        processed = rawStream;
      }
      return this.registerAcquiredMicBundle(rawStream, processed, sdh);
    };

    const isUsableMicStream = (st) => {
      const t = st?.getAudioTracks?.()?.[0];
      return Boolean(t && t.readyState === "live" && t.muted !== true);
    };

    // 1. Try with exact resolved microphone first so Chrome strictly uses the selected headset mic
    if (hasCustomMic) {
      try {
        const rawExact = await navigator.mediaDevices.getUserMedia(
          buildMicConstraintsForMode(activeMode, { exact: resolvedMicId })
        );
        if (isUsableMicStream(rawExact)) {
          return await processAndTrack(rawExact, "exact");
        }
        console.warn("[WebphoneManager] Selected exact mic track is muted/ended, trying system default mic:", rawExact?.getAudioTracks?.()?.[0]?.label);
        rawExact.getTracks().forEach((t) => { try { t.stop(); } catch (e) {} });
      } catch (errExact) {
        try {
          const rawIdeal = await navigator.mediaDevices.getUserMedia(
            buildMicConstraintsForMode(activeMode, { ideal: resolvedMicId })
          );
          if (isUsableMicStream(rawIdeal)) {
            return await processAndTrack(rawIdeal, "ideal");
          }
          console.warn("[WebphoneManager] Selected ideal mic track is muted/ended, trying system default mic:", rawIdeal?.getAudioTracks?.()?.[0]?.label);
          rawIdeal.getTracks().forEach((t) => { try { t.stop(); } catch (e) {} });
        } catch (errIdeal) {
          console.warn("[WebphoneManager] Preferred mic temporarily unavailable, falling back to system default mic:", errIdeal);
        }
      }
    }

    // 2. Try default system microphone
    try {
      const rawDefault = await navigator.mediaDevices.getUserMedia(
        buildMicConstraintsForMode(activeMode, null)
      );
      return await processAndTrack(rawDefault, "default");
    } catch (err2) {
      try {
        const rawBasic = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        return await processAndTrack(rawBasic, "basic");
      } catch (err3) {
        console.warn("[WebphoneManager] Default getUserMedia failed, using silent fallback stream:", err3);
        const errName = String(err3?.name || "NotAllowedError");
        this.setState({ lastMicErrorCode: errName });
        this.runDiagnosticsCheck({ reason: "mic_acquire_failed", autoOpenIfCritical: true });
        const silentStream = this.createSilentFallbackAudioStream();
        if (silentStream) {
          if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
            this.showNotification(
              "Bilgisayarda takılı/aktif mikrofon bulunamadı. Arama sessiz mikrofon (dinleme) moduyla başlatıldı.",
              "info"
            );
          } else if (errName === "NotReadableError" || errName === "TrackStartError") {
            this.showNotification(
              "Mikrofon başka bir uygulama tarafından kullanılıyor. Arama sessiz mikrofon moduyla başlatıldı.",
              "info"
            );
          } else {
            this.showNotification(
              "Mikrofon kaynağına erişilemedi (İşletim sistemi gizlilik ayarlarını kontrol edin). Arama sessiz mikrofonla başlatıldı.",
              "info"
            );
          }
          return this.registerAcquiredMicBundle(silentStream, silentStream, sdh);
        }
        throw err3;
      }
    }
  }

  logActiveSenderDiagnostics(line) {
    setTimeout(async () => {
      try {
        const pc = line?.session?.sessionDescriptionHandler?.peerConnection;
        if (!pc) return;
        const senders = pc.getSenders().map((s) => ({
          kind: s.track?.kind,
          label: s.track?.label,
          enabled: s.track?.enabled,
          muted: s.track?.muted,
          readyState: s.track?.readyState
        }));
        const stats = await pc.getStats();
        let outRtp = null;
        let mediaSrc = null;
        stats.forEach((r) => {
          if (r.type === "outbound-rtp" && r.kind === "audio") {
            outRtp = { packetsSent: r.packetsSent, bytesSent: r.bytesSent, active: r.active, codecId: r.codecId };
          }
          if (r.type === "media-source" && r.kind === "audio") {
            mediaSrc = { audioLevel: r.audioLevel, totalAudioEnergy: r.totalAudioEnergy };
          }
        });
        console.info("[WebphoneManager] 📡 Active RTP sender diagnostics (1.5s):", {
          senders,
          outRtp,
          mediaSrc,
          isMuted: line?.isMuted,
          isOnHold: line?.isOnHold,
          rawMicSuppressed: this.rawMicSuppressed,
          activeLineId: this.state.activeLineId,
          lineId: line?.id
        });
      } catch (e) {}
    }, 1500);
  }

  getIceGatheringTimeout() {
    const servers = this.state?.webrtcConfig?.iceServers;
    const hasTurn =
      Array.isArray(servers) &&
      servers.some((s) => {
        const urls = Array.isArray(s?.urls) ? s.urls : [s?.urls || s?.url || ""];
        return urls.some((u) => /^turns?:/i.test(String(u || "")));
      });
    return hasTurn ? 2200 : 1000;
  }

  buildSafeSessionConstraints() {
    const activeMode = this.state.noiseSuppressionMode || getSavedNoiseSuppressionMode();
    const selectedMic = typeof window !== "undefined" ? localStorage.getItem("selected_mic") : null;
    const hasValidMic = Boolean(selectedMic && selectedMic !== "default");
    return buildMicConstraintsForMode(activeMode, hasValidMic ? { ideal: selectedMic } : null);
  }

  getUnlockedAudioContext() {
    if (typeof window === "undefined") return null;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.sharedAudioCtx || this.sharedAudioCtx.state === "closed") {
        this.sharedAudioCtx = new AudioCtx();
      }
      if (this.sharedAudioCtx.state === "suspended") {
        this.sharedAudioCtx.resume().catch(() => {});
      }
      return this.sharedAudioCtx;
    } catch (e) {
      return null;
    }
  }

  async answerCall(targetLineId = null) {
    this.getUnlockedAudioContext();
    const allLines = Array.from(this.linesMap.values());
    const line =
      (targetLineId && this.linesMap.get(targetLineId)) ||
      allLines.find((l) => l.callStatus === "Ringing" && l.direction === "inbound" && l.session?.state === "Initial") ||
      allLines.find((l) => l.callStatus === "Ringing" && l.direction === "inbound") ||
      allLines.find((l) => l.callStatus === "Ringing") ||
      (this.state.activeLineId ? this.linesMap.get(this.state.activeLineId) : null);

    if (!line || line.callStatus !== "Ringing") return;

    // Prevent duplicate/re-entrant accept() while getUserMedia + ICE gathering is in progress
    if (line.isAnswering) {
      return;
    }

    // Inspect current SIP.js session state before calling accept()
    let sessState = line.session?.state;
    if (sessState === "Established") {
      stopRingtoneSound();
      line.callStatus = "InCall";
      line.isOnHold = false;
      if (!line.establishedAt) line.establishedAt = Date.now();
      this.attachRemoteAudioForLine(line);
      this.syncLinesToState({ activeLineId: line.id });
      this.applyAllLinesAudioState();
      return;
    }

    // If primary INVITE is no longer Initial (e.g., stale fork or Establishing), check for a fresh Initial sibling INVITE
    if (sessState && sessState !== "Initial" && Array.isArray(line.siblingInvites) && line.siblingInvites.length > 0) {
      const freshIdx = line.siblingInvites.findIndex((sib) => sib && sib.state === "Initial");
      if (freshIdx !== -1) {
        const freshInvite = line.siblingInvites.splice(freshIdx, 1)[0];
        if (line.session && line.session !== freshInvite) {
          line.siblingInvites.push(line.session);
        }
        line.session = freshInvite;
        sessState = freshInvite.state;
        try {
          freshInvite.stateChange.addListener((st) => {
            const cur = this.linesMap.get(line.id);
            if (!cur || cur.session !== freshInvite) return;
            if (st === "Established") {
              stopRingtoneSound();
              cur.callStatus = "InCall";
              cur.isOnHold = false;
              if (!cur.establishedAt) cur.establishedAt = Date.now();
              this.attachRemoteAudioForLine(cur);
              this.syncLinesToState({ activeLineId: cur.id });
              this.applyAllLinesAudioState();
            } else if (st === "Terminated") {
              stopRingtoneSound();
              this.closeLineDesktopNotification(cur);
              this.cleanupLineMicPipeline(cur);
              this.removeLineAudioElement(cur.id);
              this.linesMap.delete(cur.id);
              const rem = Array.from(this.linesMap.values());
              this.syncLinesToState({
                ctiCustomerInfo: rem.length > 0 ? rem[0].ctiCustomerInfo || null : null
              });
              this.applyAllLinesAudioState();
            }
          });
        } catch (e) {}
      }
    }

    // If session is already Establishing (200 OK / ICE already in flight), do not call accept() a second time
    if (sessState === "Establishing") {
      stopRingtoneSound();
      return;
    }

    line.isAnswering = true;
    try {
      stopRingtoneSound();
      this.triggerCtiScreenPop(line, "on_answer", false);
      // Place any other active lines on hold before answering
      for (const other of this.linesMap.values()) {
        if (other.id !== line.id && other.callStatus === "InCall") {
          other.isOnHold = true;
        }
      }

      this.rawMicSuppressed = false;
      this.remoteAudioBaseVolume = 1.0;
      this.remoteAudioDucked = false;
      const constraints = this.buildSafeSessionConstraints();
      await line.session.accept({
        sessionDescriptionHandlerOptions: {
          constraints,
          iceGatheringTimeout: this.getIceGatheringTimeout()
        }
      });
      line.callStatus = "InCall";
      line.isOnHold = false;
      if (!line.establishedAt) line.establishedAt = Date.now();
      this.attachRemoteAudioForLine(line);
      this.syncLinesToState({ activeLineId: line.id });
      this.applyAllLinesAudioState();
      this.logActiveSenderDiagnostics(line);
    } catch (err) {
      const errMsg = String(err?.message || "");
      // Benign race: session is already Establishing or Established — suppress false error toast
      if (/Invalid session state\s+(Establishing|Established)/i.test(errMsg)) {
        console.warn("[WebphoneManager] Suppressed benign answer race:", errMsg);
        if (line.session?.state === "Established") {
          line.callStatus = "InCall";
          line.isOnHold = false;
          if (!line.establishedAt) line.establishedAt = Date.now();
          this.attachRemoteAudioForLine(line);
          this.syncLinesToState({ activeLineId: line.id });
          this.applyAllLinesAudioState();
        }
        return;
      }
      console.error("[WebphoneManager] Answer error:", err);
      this.setCallNotification({
        type: "error",
        message: `Çağrı yanıtlanamadı (${err?.message || "Bağlantı/Medya hatası"}).`
      });
    } finally {
      line.isAnswering = false;
    }
  }

  async makeCall(targetNum, options = {}) {
    this.getUnlockedAudioContext();
    const cleanTarget = String(targetNum || this.state.dialNumber || "").replace(/[^0-9*#+]/g, "");
    if (!cleanTarget) return;

    if (!this.userAgent || !this.state.webrtcConfig) {
      this.setCallNotification({
        type: "error",
        message: "Web Telefon bağlantısı hazırlanıyor, lütfen birkaç saniye sonra tekrar deneyin."
      });
      return;
    }

    // Ensure WebSocket transport is connected before dialing
    try {
      if (this.userAgent.transport && typeof this.userAgent.transport.isConnected === "function" && !this.userAgent.transport.isConnected()) {
        await this.userAgent.transport.connect();
      }
    } catch (eTrans) {
      console.warn("[WebphoneManager] Transport reconnect before makeCall:", eTrans);
    }

    // Place existing active lines on hold when starting a new call
    for (const existing of this.linesMap.values()) {
      if (existing.callStatus === "InCall" && !existing.isOnHold && !this.state.isConferenceActive) {
        existing.isOnHold = true;
        this.recordTimelineEvent("call_hold", `${existing.remoteNumber} yeni hat araması için beklemeye alındı`);
      }
    }

    const myExt = this.state.webrtcConfig.agentExtension || this.state.currentUser?.extension || "";
    const sipCallId = `webphone-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const lineId = `line-${++this.lineCounter}-${Date.now()}`;

    const hostOnly = this.state.webrtcConfig.asteriskWssUrl.split("/")[2].split(":")[0];
    const targetURI = SIP.UserAgent.makeURI(`sip:${cleanTarget}@${hostOnly}`);
    const constraints = this.buildSafeSessionConstraints();

    this.rawMicSuppressed = false;
    this.remoteAudioBaseVolume = 1.0;
    this.remoteAudioDucked = false;
    const inviter = new SIP.Inviter(this.userAgent, targetURI, {
      earlyMedia: true,
      sessionDescriptionHandlerOptions: {
        constraints,
        iceGatheringTimeout: this.getIceGatheringTimeout()
      }
    });

    const uiRemoteNum = String(options.overrideRemoteNumber || cleanTarget).trim();

    const lineObj = {
      id: lineId,
      lineNumber: this.getNextLineNumber(),
      session: inviter,
      remoteNumber: uiRemoteNum,
      rawTarget: cleanTarget,
      myExtension: myExt,
      endLogged: false,
      remoteDisplayName: String(options.displayName || "").trim(),
      queueName: "",
      isQueueCall: false,
      rawQueueName: "",
      queueAcwTime: null,
      callStatus: "Calling",
      callDuration: 0,
      establishedAt: null,
      isMuted: false,
      isOnHold: false,
      sipCallId,
      direction: "outbound",
      autoConferenceOnAnswer: Boolean(options.joinConference),
      origMicTrack: null,
      remoteTrack: null
    };

    this.linesMap.set(lineId, lineObj);
    this.syncLinesToState({
      activeLineId: lineId,
      dialNumber: uiRemoteNum,
      callNotification: null,
      attendedTransferPending: Boolean(options.attendedTransfer) || this.state.attendedTransferPending
    });
    this.applyAllLinesAudioState();

    const isPickupCode = cleanTarget.startsWith("*8") || cleanTarget.startsWith("**");
    if (isPickupCode) {
      const pickupLbl = cleanTarget.startsWith("*8")
        ? "Grup Çağrı Toplama (*8)"
        : `Hedefli Çağrı Toplama (${cleanTarget})`;
      this.recordTimelineEvent("call_pickup", pickupLbl);
    } else if (typeof window !== "undefined") {
      const selectedSpeaker = localStorage.getItem("selected_speaker") || null;
      const selectedSpeakerLabel = localStorage.getItem("selected_speaker_label") || null;
      playRingbackTone(selectedSpeaker, selectedSpeakerLabel);
    }

    this.logWebrtcCallToBackend("start", {
      caller: myExt,
      callee: cleanTarget,
      sip_call_id: sipCallId,
      status: "in_progress",
      direction: "outbound"
    });

    let wasEstablished = false;
    let rejectStatusCode = null;

    inviter.stateChange.addListener((state) => {
      const currentLine = this.linesMap.get(lineId);
      if (!currentLine) return;

      if (state === SIP.SessionState.Establishing) {
        this.attachRemoteAudioForLine(currentLine);
      } else if (state === SIP.SessionState.Established) {
        stopRingbackTone();
        wasEstablished = true;
        currentLine.callStatus = "InCall";
        currentLine.isOnHold = false;
        currentLine.establishedAt = Date.now();
        this.attachRemoteAudioForLine(currentLine);
        this.syncLinesToState({ activeLineId: lineId });
        this.applyAllLinesAudioState();
        this.logActiveSenderDiagnostics(currentLine);

        if (currentLine.autoConferenceOnAnswer) {
          currentLine.autoConferenceOnAnswer = false;
          setTimeout(() => {
            this.startConference();
          }, 300);
        }

        this.logWebrtcCallToBackend("answer", {
          caller: myExt,
          callee: cleanTarget,
          sip_call_id: sipCallId,
          status: "in_progress",
          direction: "outbound"
        });
      } else if (state === SIP.SessionState.Terminated) {
        stopRingbackTone();
        const finalDuration = currentLine.establishedAt
          ? (() => {
              const elapsedMs = Date.now() - currentLine.establishedAt;
              return elapsedMs >= 250 ? Math.max(1, Math.floor(elapsedMs / 1000)) : 0;
            })()
          : currentLine.callDuration || 0;

        let finalStatus = wasEstablished ? "completed" : "no_answer";
        if (!wasEstablished) {
          if (rejectStatusCode === 486 || rejectStatusCode === 600) finalStatus = "busy";
          else if (rejectStatusCode === 403 || rejectStatusCode === 603) finalStatus = "blocked";
          else if (rejectStatusCode === 487) finalStatus = "cancelled";
          else if (rejectStatusCode === 408) finalStatus = "no_answer";
          else if (
            rejectStatusCode === 480 ||
            rejectStatusCode === 484 ||
            rejectStatusCode === 404 ||
            rejectStatusCode === 503
          ) {
            finalStatus = "failed";
          }
        }
        if (!currentLine.endLogged) {
          currentLine.endLogged = true;
          const remoteEndedBy =
            !wasEstablished &&
            (rejectStatusCode === 403 ||
              rejectStatusCode === 603 ||
              rejectStatusCode === 480 ||
              rejectStatusCode === 484 ||
              rejectStatusCode === 404 ||
              rejectStatusCode === 503)
              ? "system"
              : cleanTarget && /^\d+$/.test(cleanTarget) && cleanTarget.length <= 6
              ? `ext:${cleanTarget}`
              : "customer";
          this.logWebrtcCallToBackend("end", {
            caller: myExt,
            callee: cleanTarget,
            sip_call_id: sipCallId,
            status: finalStatus,
            duration: finalDuration,
            terminated_by: remoteEndedBy,
            direction: "outbound"
          });
        }

        this.cleanupLineMicPipeline(currentLine);
        this.removeLineAudioElement(lineId);
        this.linesMap.delete(lineId);
        // If another line remains on hold and no other line is active, keep it selected so user can resume or auto-resume
        this.syncLinesToState();
        this.applyAllLinesAudioState();
      }
    });

    try {
      await inviter.invite({
        requestDelegate: {
          onProgress: (response) => {
            if (response?.message?.statusCode === 183) {
              stopRingbackTone();
            }
            const currentLine = this.linesMap.get(lineId);
            if (currentLine) this.attachRemoteAudioForLine(currentLine);
          },
          onReject: (response) => {
            stopRingbackTone();
            const code = response?.message?.statusCode;
            rejectStatusCode = code;
            if (code === 486 || code === 600) {
              this.setCallNotification({
                type: "error",
                message: `Aranan numara (${cleanTarget}) şu anda meşgul.`
              });
            } else if (code === 484) {
              this.setCallNotification({
                type: "error",
                message: `Aranan dahili veya numara (${cleanTarget}) geçersiz ya da eksik.`
              });
            } else if (code === 480 || code === 503 || code === 404) {
              this.setCallNotification({
                type: "error",
                message: `Aranan dahili veya numara (${cleanTarget}) şu anda çevrimdışı veya ulaşılamıyor.`
              });
            } else if (code === 408) {
              this.setCallNotification({
                type: "error",
                message: `Aranan dahili veya numara (${cleanTarget}) yanıt vermedi.`
              });
            } else if (code === 403 || code === 603) {
              this.setCallNotification({
                type: "error",
                message: `Arama reddedildi veya bu numarayı (${cleanTarget}) arama yetkiniz bulunmuyor.`
              });
            }
          }
        }
      });
    } catch (err) {
      stopRingbackTone();
      console.error("[WebphoneManager] Invite error:", err);
      this.cleanupLineMicPipeline(lineObj);
      this.removeLineAudioElement(lineId);
      this.linesMap.delete(lineId);
      this.syncLinesToState();
      this.applyAllLinesAudioState();
      const errDetail = err?.message || err?.name || "Bilinmeyen Hata";
      this.setCallNotification({
        type: "error",
        message: `Arama başlatılamadı (${errDetail}).`
      });
    }
  }

  switchLine(targetLineId) {
    const targetLine = this.linesMap.get(targetLineId);
    if (!targetLine) return;

    if (targetLine.callStatus === "Ringing") {
      this.answerCall(targetLineId);
      return;
    }

    if (!this.state.isConferenceActive) {
      for (const line of this.linesMap.values()) {
        if (line.id === targetLineId) {
          if (line.isOnHold) {
            line.isOnHold = false;
            this.recordTimelineEvent("call_unhold", `${line.remoteNumber} hattına geçiş yapıldı (beklemeden alındı)`);
          }
        } else if (line.callStatus === "InCall" && !line.isOnHold) {
          line.isOnHold = true;
          this.recordTimelineEvent("call_hold", `${line.remoteNumber} hattı beklemeye alındı`);
        }
      }
    }

    this.syncLinesToState({
      activeLineId: targetLineId,
      dialNumber: targetLine.remoteNumber
    });
    this.applyAllLinesAudioState();
  }

  swapLines() {
    const allLines = Array.from(this.linesMap.values()).sort((a, b) => a.lineNumber - b.lineNumber);
    if (allLines.length < 2) return;
    const currentIndex = allLines.findIndex((l) => l.id === this.state.activeLineId);
    const nextIndex = (currentIndex + 1) % allLines.length;
    this.switchLine(allLines[nextIndex].id);
  }

  hangupCall(targetLineId = null) {
    stopRingtoneSound();
    stopRingbackTone();
    const lineId = targetLineId || this.state.activeLineId;
    const line = lineId ? this.linesMap.get(lineId) : null;

    if (!line) {
      this.syncLinesToState();
      return;
    }

    const remoteNum = line.remoteNumber || "Bilinmeyen";
    const myExt = String(line.myExtension || this.state.currentUser?.extension || "").trim();
    const durSec = line.establishedAt
      ? (() => {
          const elapsedMs = Date.now() - line.establishedAt;
          return elapsedMs >= 250 ? Math.max(1, Math.floor(elapsedMs / 1000)) : 0;
        })()
      : line.callDuration || 0;

    if (!line.endLogged) {
      line.endLogged = true;
      const isInbound = line.direction === "inbound";
      const callerVal = isInbound ? remoteNum : myExt;
      const calleeVal = isInbound ? myExt : (line.rawTarget || remoteNum);
      const finalStatus =
        durSec > 0 || line.callStatus === "InCall"
          ? "completed"
          : isInbound
          ? "no_answer"
          : "cancelled";
      this.logWebrtcCallToBackend("end", {
        sip_call_id: line.sipCallId,
        caller: callerVal,
        callee: calleeVal,
        duration: durSec,
        status: finalStatus,
        terminated_by: myExt ? `ext:${myExt}` : "agent",
        direction: isInbound ? "inbound" : "outbound"
      });
    }

    try {
      if (line.callStatus === "Calling") {
        line.session.cancel();
      } else if (line.callStatus === "Ringing") {
        this.recordTimelineEvent("call_rejected", `${remoteNum} gelen çağrısı meşgule/redde atıldı`);
        line.session.reject();
        if (Array.isArray(line.siblingInvites)) {
          line.siblingInvites.forEach((sib) => {
            try {
              sib.reject();
            } catch (e) {}
          });
        }
      } else {
        this.collectAndSendLineQosStats(line);
        line.session.bye();
      }
    } catch (e) {}

    this.cleanupLineMicPipeline(line);
    this.removeLineAudioElement(line.id);
    this.linesMap.delete(line.id);
    this.syncLinesToState();
    this.applyAllLinesAudioState();
  }

  hangupAllCalls() {
    const ids = Array.from(this.linesMap.keys());
    ids.forEach((id) => this.hangupCall(id));
  }

  toggleMute(targetLineId = null) {
    const lineId = targetLineId || this.state.activeLineId;
    const line = lineId ? this.linesMap.get(lineId) : null;
    if (!line) return;

    const nextMuted = !line.isMuted;
    line.isMuted = nextMuted;

    if (this.state.isConferenceActive) {
      // In conference mode, mute/unmute all lines' mic state
      for (const l of this.linesMap.values()) {
        l.isMuted = nextMuted;
      }
      if (this.confMicStream) {
        this.confMicStream.getAudioTracks().forEach((t) => {
          t.enabled = !nextMuted;
        });
      }
    }

    if (nextMuted) {
      this.recordTimelineEvent(
        "call_mute",
        line.remoteNumber ? `${line.remoteNumber} görüşmesinde mikrofon kapatıldı` : "Görüşmede mikrofon kapatıldı"
      );
    }

    this.syncLinesToState();
    this.applyAllLinesAudioState();
  }

  toggleHold(targetLineId = null) {
    const lineId = targetLineId || this.state.activeLineId;
    const line = lineId ? this.linesMap.get(lineId) : null;
    if (!line || line.callStatus !== "InCall") return;

    const nextHold = !line.isOnHold;
    line.isOnHold = nextHold;

    if (!nextHold && !this.state.isConferenceActive) {
      // Unholding this line automatically holds other lines
      for (const other of this.linesMap.values()) {
        if (other.id !== line.id && other.callStatus === "InCall") {
          other.isOnHold = true;
        }
      }
    }

    if (nextHold) {
      this.recordTimelineEvent("call_hold", line.remoteNumber ? `${line.remoteNumber} beklemeye alındı` : "Görüşme beklemeye alındı");
    } else {
      this.recordTimelineEvent("call_unhold", line.remoteNumber ? `${line.remoteNumber} beklemeden alındı` : "Beklemeden geri dönüldü");
    }

    this.syncLinesToState({ activeLineId: line.id });
    this.applyAllLinesAudioState();
  }

  async blindTransfer(target, targetName = "", targetLineId = null) {
    const cleanTarget = String(target || "").trim().replace(/\s+/g, "");
    const lineId = targetLineId || this.state.activeLineId;
    const line = lineId ? this.linesMap.get(lineId) : null;
    if (!cleanTarget || !line) return;

    const remoteNum = line.remoteNumber || "Çağrı";
    const myExt = String(this.state.webrtcConfig?.agentExtension || this.state.currentUser?.extension || "1000").trim();
    const label = targetName ? `${targetName} (${cleanTarget})` : cleanTarget;

    this.recordTimelineEvent("call_blind_transfer", `${remoteNum} -> Hedef ${label} (Kontrolsüz Transfer)`);

    try {
      const res = await fetch(`${this.getApiBase()}/api/webrtc/blind-transfer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agent_extension: myExt,
          remote_number: remoteNum,
          target: cleanTarget
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.transferred_via_ami) {
          this.showNotification(`Çağrı (${remoteNum}) kontrolsüz olarak ${label} numarasına aktarıldı.`, "info");
          this.hangupCall(line.id);
          return;
        }
      }
    } catch (e) {
      // Fallback to SIP REFER below
    }

    try {
      if (line.session && this.state.webrtcConfig?.asteriskWssUrl) {
        const domain = this.state.webrtcConfig.asteriskWssUrl.split("/")[2].split(":")[0];
        const targetURI = SIP.UserAgent.makeURI(`sip:${cleanTarget}@${domain}`);
        if (targetURI) {
          await line.session.refer(targetURI);
          this.showNotification(`Çağrı (${remoteNum}) kontrolsüz olarak ${label} numarasına aktarıldı.`, "info");
          setTimeout(() => {
            this.hangupCall(line.id);
          }, 600);
        }
      }
    } catch (err) {
      console.error("[WebphoneManager] Blind transfer error:", err);
    }
  }

  async startAttendedTransfer(target, targetName = "") {
    const cleanTarget = String(target || "").trim().replace(/\s+/g, "");
    if (!cleanTarget) return;
    this.recordTimelineEvent(
      "call_attended_transfer_consult",
      `Kontrollü transfer için ${targetName ? `${targetName} (${cleanTarget})` : cleanTarget} aranıyor`
    );
    await this.makeCall(cleanTarget, {
      attendedTransfer: true,
      displayName: targetName
    });
  }

  async completeAttendedTransfer(line1Id = null, line2Id = null) {
    const allLines = Array.from(this.linesMap.values()).sort((a, b) => a.lineNumber - b.lineNumber);
    if (allLines.length < 2) {
      this.showNotification("Kontrollü transferi tamamlamak için en az 2 aktif hat olmalıdır.", "error");
      return;
    }

    const line1 = (line1Id && this.linesMap.get(line1Id)) || allLines[0];
    const line2 = (line2Id && this.linesMap.get(line2Id)) || allLines.find((l) => l.id !== line1.id);
    if (!line1 || !line2) return;

    const myExt = String(this.state.webrtcConfig?.agentExtension || this.state.currentUser?.extension || "1000").trim();
    const rem1 = line1.remoteNumber;
    const rem2 = line2.remoteNumber;

    this.recordTimelineEvent("call_attended_transfer_complete", `Kontrollü Transfer Tamamlandı: ${rem1} <-> ${rem2}`);

    try {
      const res = await fetch(`${this.getApiBase()}/api/webrtc/attended-transfer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agent_extension: myExt,
          remote_number_1: rem1,
          remote_number_2: rem2
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.transferred_via_ami) {
          this.showNotification(`Kontrollü transfer tamamlandı: ${rem1} ve ${rem2} birbirine bağlandı.`, "info");
          this.hangupAllCalls();
          return;
        }
      }
    } catch (e) {
      // Fallback to SIP.js attended refer
    }

    try {
      if (line1.session && line2.session) {
        await line1.session.refer(line2.session);
        this.showNotification(`Kontrollü transfer tamamlandı: ${rem1} ve ${rem2} birbirine bağlandı.`, "info");
        setTimeout(() => {
          this.hangupAllCalls();
        }, 600);
      }
    } catch (err) {
      console.error("[WebphoneManager] Attended transfer error:", err);
      this.showNotification("Kontrollü transfer sırasında bir hata oluştu.", "error");
    }
  }

  async addParticipantToConference(target, targetName = "") {
    const cleanTarget = String(target || "").trim().replace(/\s+/g, "");
    if (!cleanTarget) return;
    this.recordTimelineEvent(
      "call_conference_invite",
      `${targetName ? `${targetName} (${cleanTarget})` : cleanTarget} konferans görüşmesi için aranıyor`
    );
    await this.makeCall(cleanTarget, {
      joinConference: true,
      displayName: targetName
    });
  }

  async startConference() {
    const inCallLines = Array.from(this.linesMap.values()).filter((l) => l.callStatus === "InCall");
    if (inCallLines.length < 2) {
      this.showNotification("Konferans başlatmak için en az 2 aktif görüşme hattı olmalıdır.", "error");
      return;
    }

    // Unhold all lines in the conference
    for (const line of inCallLines) {
      line.isOnHold = false;
    }

    await this.setupConferenceAudioBridge(inCallLines);

    const nums = inCallLines.map((l) => l.remoteNumber).join(" + ");
    this.recordTimelineEvent("call_conference", `Konferans birleştirildi (${nums})`);
    this.showNotification(`Konferans görüşmesi aktif (${nums})`, "info");

    this.syncLinesToState({
      isConferenceActive: true,
      attendedTransferPending: false
    });
    this.applyAllLinesAudioState();
  }

  stopConference() {
    this.teardownConferenceAudioBridge();
    const allLines = Array.from(this.linesMap.values());
    const activeId = this.state.activeLineId;
    for (const line of allLines) {
      if (line.callStatus === "InCall") {
        line.isOnHold = line.id !== activeId;
      }
    }
    this.recordTimelineEvent("call_conference_split", "Konferans görüşmesi ayrıldı, tekli hatta dönüldü");
    this.syncLinesToState({ isConferenceActive: false });
    this.applyAllLinesAudioState();
  }

  async setupConferenceAudioBridge(inCallLines) {
    if (typeof window === "undefined") return;
    this.teardownConferenceAudioBridge();

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.confAudioCtx = ctx;

      const micStream = await this.acquireAudioStreamWithFallback();
      this.confMicStream = micStream;
      const micSource = ctx.createMediaStreamSource(micStream);

      const lineSources = new Map();
      for (const line of inCallLines) {
        const pc = line.session?.sessionDescriptionHandler?.peerConnection;
        if (!pc) continue;
        const receivers = pc.getReceivers().filter((r) => r.track && r.track.kind === "audio");
        if (receivers.length > 0) {
          const remoteStream = new MediaStream([receivers[0].track]);
          const srcNode = ctx.createMediaStreamSource(remoteStream);
          lineSources.set(line.id, srcNode);
        }
      }

      // Mix Mic + all other lines' remote audio into each line's outgoing RTP sender
      for (const line of inCallLines) {
        const pc = line.session?.sessionDescriptionHandler?.peerConnection;
        if (!pc) continue;
        const dest = ctx.createMediaStreamDestination();
        micSource.connect(dest);

        for (const [otherId, otherSourceNode] of lineSources.entries()) {
          if (otherId !== line.id) {
            otherSourceNode.connect(dest);
          }
        }

        const mixedTrack = dest.stream.getAudioTracks()[0];
        if (mixedTrack) {
          pc.getSenders().forEach((sender) => {
            if (sender.track && sender.track.kind === "audio") {
              if (!line.origMicTrack) {
                line.origMicTrack = sender.track;
              }
              sender.replaceTrack(mixedTrack).catch(() => {});
            }
          });
        }
      }
    } catch (err) {
      console.error("[WebphoneManager] Conference audio mixer error:", err);
    }
  }

  teardownConferenceAudioBridge() {
    for (const line of this.linesMap.values()) {
      const pc = line.session?.sessionDescriptionHandler?.peerConnection;
      if (pc && line.origMicTrack) {
        pc.getSenders().forEach((sender) => {
          if (sender.track && sender.track.kind === "audio") {
            sender.replaceTrack(line.origMicTrack).catch(() => {});
          }
        });
      }
    }
    if (this.confMicStream) {
      const confRef = this.confMicStream;
      this.confMicStream = null;
      try {
        Array.from(this.acquiredMicBundles).forEach((b) => {
          if (b.processedStream === confRef || b.rawStream === confRef) {
            this.disposeMicBundle(b);
          }
        });
        disposeAudioTrackAndPipeline(confRef);
        confRef.getTracks().forEach((t) => t.stop());
      } catch (e) {}
    }
    if (this.confAudioCtx) {
      try {
        this.confAudioCtx.close();
      } catch (e) {}
      this.confAudioCtx = null;
    }
  }

  /**
   * Returns a MediaStream containing the active call line's incoming remote audio track
   * so LiveTranslatorPanel can capture customer speech in real-time.
   */
  getActiveRemoteStream() {
    if (typeof window === "undefined") return null;
    const lineId = this.state.activeLineId;
    const line = lineId ? this.linesMap.get(lineId) : Array.from(this.linesMap.values())[0];
    if (!line) return null;

    if (line.remoteStream && line.remoteTrack && line.remoteTrack.readyState === "live") {
      return line.remoteStream;
    }

    if (line.remoteTrack && line.remoteTrack.readyState === "live") {
      line.remoteStream = new MediaStream([line.remoteTrack]);
      return line.remoteStream;
    }

    const pc = line.session?.sessionDescriptionHandler?.peerConnection;
    if (!pc) return null;
    const receivers = pc.getReceivers().filter((r) => r.track && r.track.kind === "audio" && r.track.readyState === "live");
    if (receivers.length > 0) {
      line.remoteTrack = receivers[0].track;
      line.remoteStream = new MediaStream([receivers[0].track]);
      return line.remoteStream;
    }
    return null;
  }

  /**
   * Returns a MediaStream containing the active call line's outgoing microphone audio track
   * so LiveTranslatorPanel can perform hands-free agent speech translation without extra getUserMedia calls.
   */
  getActiveLocalStream() {
    if (typeof window === "undefined") return null;
    const lineId = this.state.activeLineId;
    const line = lineId ? this.linesMap.get(lineId) : Array.from(this.linesMap.values())[0];
    if (!line) return null;

    if (line.origMicTrack && line.origMicTrack.readyState === "live") {
      const existingTrack = line.localStream?.getAudioTracks?.()?.[0];
      if (!line.localStream || !existingTrack || existingTrack.id !== line.origMicTrack.id || existingTrack.readyState !== "live") {
        line.localStream = new MediaStream([line.origMicTrack]);
      }
      return line.localStream;
    }

    const pc = line.session?.sessionDescriptionHandler?.peerConnection;
    if (!pc) return null;
    const senders = pc.getSenders().filter((s) => s.track && s.track.kind === "audio" && s.track.readyState === "live");
    if (senders.length > 0) {
      if (!line.origMicTrack) {
        line.origMicTrack = senders[0].track;
      }
      line.localStream = new MediaStream([senders[0].track]);
      return line.localStream;
    }
    return null;
  }

  applyRemoteAudioVolumeToElement(audioEl) {
    if (!audioEl) return;
    const baseVol =
      typeof this.remoteAudioBaseVolume === "number"
        ? Math.max(0.0, Math.min(1.0, this.remoteAudioBaseVolume))
        : 1.0;
    if (baseVol <= 0.001) {
      audioEl.volume = 0.0;
      return;
    }
    if (this.remoteAudioDucked) {
      const duckVol =
        typeof this.remoteAudioDuckVolume === "number"
          ? Math.max(0.0, Math.min(1.0, this.remoteAudioDuckVolume))
          : 0.15;
      audioEl.volume = Math.min(baseVol, duckVol);
    } else {
      audioEl.volume = baseVol;
    }
  }

  /**
   * Controls the baseline volume of the customer's raw audio in the agent's headset:
   * - 1.0: Normal original audio
   * - 0.25: Soft background audio (Original + TR Simultaneous Mode)
   * - 0.0: Mute original foreign audio in agent's headset while keeping remoteStream live for VAD (TR-Only Mode)
   */
  setRemoteAudioBaseVolume(volume = 1.0) {
    if (typeof window === "undefined") return;
    this.remoteAudioBaseVolume = Math.max(0.0, Math.min(1.0, Number(volume)));
    const lineId = this.state.activeLineId;
    const line = lineId ? this.linesMap.get(lineId) : Array.from(this.linesMap.values())[0];
    if (!line) return;
    const audioEl = this.ensureAudioElement(line.id);
    this.applyRemoteAudioVolumeToElement(audioEl);
  }

  /**
   * Temporarily lowers or restores the customer's raw audio volume in the agent's headset
   * while Turkish voice translation is being played (respects remoteAudioBaseVolume so TR-Only stays silent).
   */
  setRemoteAudioDucking(ducked = false, duckVolume = 0.14) {
    if (typeof window === "undefined") return;
    this.remoteAudioDucked = Boolean(ducked);
    this.remoteAudioDuckVolume = Math.max(0.0, Math.min(1.0, Number(duckVolume)));
    const lineId = this.state.activeLineId;
    const line = lineId ? this.linesMap.get(lineId) : Array.from(this.linesMap.values())[0];
    if (!line) return;
    const audioEl = this.ensureAudioElement(line.id);
    this.applyRemoteAudioVolumeToElement(audioEl);
  }

  /**
   * Temporarily suppresses outgoing raw microphone audio to the customer while the agent
   * records Turkish speech for translation into target language.
   */
  setRawMicSuppressed(suppressed = false) {
    this.rawMicSuppressed = Boolean(suppressed);
    const lineId = this.state.activeLineId;
    const line = lineId ? this.linesMap.get(lineId) : Array.from(this.linesMap.values())[0];
    if (!line) return;
    const pc = line.session?.sessionDescriptionHandler?.peerConnection;
    if (!pc) return;

    const audioSenders = pc.getSenders().filter((s) => s.track && s.track.kind === "audio");
    audioSenders.forEach((sender) => {
      if (sender.track && !line.origMicTrack) {
        line.origMicTrack = sender.track;
      }
    });

    if (this.rawMicSuppressed) {
      if (line.origMicTrack) {
        line.origMicTrack.enabled = !line.isMuted && !line.isOnHold;
      }
      if (!this.silentRtpTrack || this.silentRtpTrack.readyState !== "live") {
        const sStream = this.createSilentFallbackAudioStream();
        this.silentRtpTrack = sStream?.getAudioTracks()?.[0] || null;
      }
      if (this.silentRtpTrack) {
        audioSenders.forEach((s) => s.replaceTrack(this.silentRtpTrack).catch(() => {}));
      }
    } else if (line.origMicTrack) {
      line.origMicTrack.enabled = !line.isMuted && !line.isOnHold;
      audioSenders.forEach((s) => s.replaceTrack(line.origMicTrack).catch(() => {}));
    }
  }

  /**
   * Decodes base64 synthesized speech (e.g. English TTS) and routes it according to the
   * agent's chosen output target:
   * - sendToCustomer=true, alsoPlayLocalMonitor=false ("customer_only"): Only customer hears TTS.
   * - sendToCustomer=true, alsoPlayLocalMonitor=true ("both"): Both customer and agent hear TTS.
   * - sendToCustomer=false, alsoPlayLocalMonitor=true ("agent_only"): Only agent hears TTS locally.
   */
  async playAudioIntoActiveCallLine(
    audioBase64,
    mimeType = "audio/mpeg",
    alsoPlayLocalMonitor = true,
    sendToCustomer = true
  ) {
    if (typeof window === "undefined" || !audioBase64) return false;
    const lineId = this.state.activeLineId;
    const line = lineId ? this.linesMap.get(lineId) : Array.from(this.linesMap.values())[0];

    // Convert base64 to ArrayBuffer
    const cleanB64 = audioBase64.includes(",") ? audioBase64.split(",")[1] : audioBase64;
    const binaryStr = window.atob(cleanB64);
    const len = binaryStr.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }

    // If agent_only mode OR no active WebRTC peerConnection (e.g. Demo Mode), play locally without touching RTP
    const pc = line?.session?.sessionDescriptionHandler?.peerConnection;
    if (!sendToCustomer || !pc) {
      if (alsoPlayLocalMonitor) {
        const audio = new Audio(`data:${mimeType};base64,${cleanB64}`);
        await this.applySpeakerSinkToElement(audio);
        await new Promise((resolve) => {
          audio.onended = () => resolve(true);
          audio.onerror = () => resolve(false);
          audio.play().catch(() => resolve(false));
        });
      }
      return true;
    }

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;

      // Fast-path persistent WebRTC audio bridge: when rawMicSuppressed is active, the PeerConnection
      // is ALREADY transmitting this.silentRtpTrack (this.silentFallbackDest). Mixing TTS directly
      // into this persistent MediaStreamDestination avoids creating a new AudioContext and avoids
      // per-utterance sender.replaceTrack() RTP timestamp/SSRC resets on Asterisk.
      const audioSenders = pc.getSenders().filter((s) => s.track && s.track.kind === "audio");
      const canUsePersistentBridge = Boolean(
        this.rawMicSuppressed &&
          this.silentFallbackCtx &&
          this.silentFallbackCtx.state !== "closed" &&
          this.silentFallbackDest &&
          this.silentRtpTrack &&
          this.silentRtpTrack.readyState === "live" &&
          audioSenders.some((s) => s.track === this.silentRtpTrack)
      );

      if (canUsePersistentBridge) {
        const ctx = this.silentFallbackCtx;
        if (ctx.state === "suspended") {
          await ctx.resume().catch(() => {});
        }
        if (
          alsoPlayLocalMonitor &&
          this.state.selectedSpeakerId &&
          this.state.selectedSpeakerId !== "default" &&
          typeof ctx.setSinkId === "function"
        ) {
          await ctx.setSinkId(this.state.selectedSpeakerId).catch(() => {});
        }

        const audioBuffer = await ctx.decodeAudioData(bytes.buffer.slice(0));
        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(this.silentFallbackDest);

        let monitorGain = null;
        if (alsoPlayLocalMonitor) {
          monitorGain = ctx.createGain();
          monitorGain.gain.value = 0.6;
          source.connect(monitorGain);
          monitorGain.connect(ctx.destination);
        }

        return await new Promise((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            clearTimeout(safetyTimer);
            try {
              source.disconnect();
              if (monitorGain) monitorGain.disconnect();
            } catch (e) {}
            resolve(true);
          };
          const maxWaitMs = Math.max(2500, Math.ceil((audioBuffer.duration || 4) * 1000) + 1500);
          const safetyTimer = setTimeout(finish, maxWaitMs);
          source.onended = finish;
          source.start(0);
        });
      }

      const ctx = new AudioCtx();
      if (ctx.state === "suspended") {
        await ctx.resume().catch(() => {});
      }
      if (
        alsoPlayLocalMonitor &&
        this.state.selectedSpeakerId &&
        this.state.selectedSpeakerId !== "default" &&
        typeof ctx.setSinkId === "function"
      ) {
        await ctx.setSinkId(this.state.selectedSpeakerId).catch(() => {});
      }

      const audioBuffer = await ctx.decodeAudioData(bytes.buffer.slice(0));

      const dest = ctx.createMediaStreamDestination();
      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(dest);

      if (alsoPlayLocalMonitor) {
        const monitorGain = ctx.createGain();
        monitorGain.gain.value = 0.6;
        source.connect(monitorGain);
        monitorGain.connect(ctx.destination);
      } else {
        // Keep WebAudio hardware clock pulling cleanly at digital zero so Agent hears nothing
        const silentClockGain = ctx.createGain();
        silentClockGain.gain.value = 0;
        source.connect(silentClockGain);
        silentClockGain.connect(ctx.destination);
      }

      const ttsTrack = dest.stream.getAudioTracks()[0];

      // Save original mic track reference
      audioSenders.forEach((sender) => {
        if (sender.track && !line.origMicTrack && sender.track !== this.silentRtpTrack) {
          line.origMicTrack = sender.track;
        }
      });

      if (ttsTrack && audioSenders.length > 0) {
        await Promise.all(audioSenders.map((s) => s.replaceTrack(ttsTrack).catch(() => {})));
      }

      return await new Promise((resolve) => {
        let settled = false;
        const finish = async () => {
          if (settled) return;
          settled = true;
          clearTimeout(safetyTimer);
          try {
            const restoreTrack =
              this.rawMicSuppressed && this.silentRtpTrack && this.silentRtpTrack.readyState === "live"
                ? this.silentRtpTrack
                : line.origMicTrack;
            if (line.origMicTrack) {
              line.origMicTrack.enabled = !line.isMuted && !line.isOnHold;
            }
            if (restoreTrack) {
              await Promise.all(
                pc
                  .getSenders()
                  .filter((s) => s.track && s.track.kind === "audio")
                  .map((s) => s.replaceTrack(restoreTrack).catch(() => {}))
              );
            }
          } catch (e) {}
          try {
            await ctx.close();
          } catch (e) {}
          resolve(true);
        };
        const maxWaitMs = Math.max(2500, Math.ceil((audioBuffer.duration || 4) * 1000) + 1500);
        const safetyTimer = setTimeout(finish, maxWaitMs);
        source.onended = finish;
        source.start(0);
      });
    } catch (err) {
      console.error("[WebphoneManager] playAudioIntoActiveCallLine error:", err);
      // Fallback local playback only if agent requested local monitor
      if (alsoPlayLocalMonitor) {
        const audio = new Audio(`data:${mimeType};base64,${cleanB64}`);
        await this.applySpeakerSinkToElement(audio);
        await audio.play().catch(() => {});
      }
      return false;
    }
  }

  getCurrentClientDevice() {
    const isMobileClient =
      typeof window !== "undefined" &&
      (Boolean(window.__AIDA_NATIVE_MOBILE__) ||
        Boolean(window.webkit?.messageHandlers?.aidaNativeObserver) ||
        /iPhone|iPad|iPod|Android/i.test(navigator?.userAgent || ""));
    if (isMobileClient) return "mobile_app";
    if (isDesktopApp()) return "pc_app";
    return "web_phone";
  }

  async triggerCallFlip(activeCallId = "") {
    const backendHost = this.state.backendHost || "localhost:8000";
    const proto = typeof window !== "undefined" ? window.location.protocol : "http:";
    const myExt = String(
      this.state.webrtcConfig?.agentExtension ||
        this.state.currentUser?.extension ||
        ""
    ).trim();
    const userId =
      this.state.currentUser?.id ||
      myExt ||
      "1000";
    const tenantId =
      (typeof window !== "undefined" && (localStorage.getItem("active_tenant_id") || localStorage.getItem("selected_tenant_id"))) ||
      this.state.currentUser?.tenant_id ||
      "tenant-default";
    const clientDevice = this.getCurrentClientDevice();
    try {
      const res = await fetch(`${proto}//${backendHost}/api/calls/call-flip/trigger`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-User-ID": String(userId),
          "X-Tenant-ID": String(tenantId)
        },
        body: JSON.stringify({
          client_device: clientDevice,
          call_id: String(activeCallId || ""),
          extension: myExt
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          ok: false,
          message: data?.detail || data?.message || "Diğer cihazlar çaldırılamadı."
        };
      }
      return {
        ok: true,
        message:
          data?.message ||
          "Diğer cihazlarınız çalıyor. Hangisinden açarsanız görüşme oraya geçecektir.",
        target_count: Number(data?.target_count || 0)
      };
    } catch (e) {
      return { ok: false, message: "Sunucuya bağlanılamadı." };
    }
  }

  async pullCallFlip() {
    const flipCode = String(this.state.webrtcConfig?.callFlipCode || "*11").trim() || "*11";
    await this.makeCall(flipCode);
  }

  getDtmfFrequencies(digit) {
    const map = {
      "1": [697, 1209],
      "2": [697, 1336],
      "3": [697, 1477],
      "A": [697, 1633],
      "4": [770, 1209],
      "5": [770, 1336],
      "6": [770, 1477],
      "B": [770, 1633],
      "7": [852, 1209],
      "8": [852, 1336],
      "9": [852, 1477],
      "C": [852, 1633],
      "*": [941, 1209],
      "0": [941, 1336],
      "#": [941, 1477],
      "D": [941, 1633]
    };
    return map[String(digit || "").toUpperCase()] || null;
  }

  scheduleDtmfOscillators(ctx, destination, freqs, durationMs = 150, gainLevel = 0.14) {
    if (!ctx || !destination || !freqs) return false;
    try {
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime;
      const durSec = Math.max(0.08, durationMs / 1000);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainLevel, now + 0.006);
      gain.gain.setValueAtTime(gainLevel, now + Math.max(0.02, durSec - 0.01));
      gain.gain.linearRampToValueAtTime(0.0001, now + durSec);

      const oscLow = ctx.createOscillator();
      const oscHigh = ctx.createOscillator();
      oscLow.type = "sine";
      oscHigh.type = "sine";
      oscLow.frequency.setValueAtTime(freqs[0], now);
      oscHigh.frequency.setValueAtTime(freqs[1], now);

      oscLow.connect(gain);
      oscHigh.connect(gain);
      gain.connect(destination);

      oscLow.start(now);
      oscHigh.start(now);
      oscLow.stop(now + durSec + 0.015);
      oscHigh.stop(now + durSec + 0.015);
      oscLow.onended = () => {
        try {
          oscLow.disconnect();
          oscHigh.disconnect();
          gain.disconnect();
        } catch (e) {}
      };
      return true;
    } catch (e) {
      return false;
    }
  }

  playLocalDtmfTone(digit, durationMs = 135) {
    const freqs = this.getDtmfFrequencies(digit);
    if (!freqs) return;
    try {
      const ctx = this.getUnlockedAudioContext();
      if (!ctx) return;
      this.scheduleDtmfOscillators(ctx, ctx.destination, freqs, durationMs, 0.085);
    } catch (e) {}
  }

  async playInbandDtmfIntoLine(line, digit, durationMs = 155) {
    const freqs = this.getDtmfFrequencies(digit);
    if (!freqs || !line || line.isOnHold) return false;
    const sdh = line.session?.sessionDescriptionHandler;
    const pc = sdh?.peerConnection || sdh?._peerConnection;
    if (!pc) return false;

    const audioSender = pc.getSenders().find((s) => s.track && s.track.kind === "audio");
    if (!audioSender || !audioSender.track) return false;

    // Path 1: AI Noise Suppression pipeline is active — inject post-DSP directly into destNode (zero mic cut!)
    const pipeline = audioSender.track.__noisePipeline;
    if (pipeline && pipeline.audioCtx && pipeline.destNode && pipeline.audioCtx.state !== "closed") {
      return this.scheduleDtmfOscillators(pipeline.audioCtx, pipeline.destNode, freqs, durationMs, 0.22);
    }

    // Path 2: Standard/raw mic track — lazily wrap in a lightweight persistent pass-through mixer once per line
    try {
      let bridge = line._dtmfAudioBridge;
      if (!bridge || !bridge.audioCtx || bridge.audioCtx.state === "closed" || bridge.mixedTrack?.readyState !== "live") {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;
        const origTrack = audioSender.track;
        if (!line.origMicTrack && origTrack !== this.silentRtpTrack) {
          line.origMicTrack = origTrack;
        }
        const audioCtx = new AudioCtx();
        if (audioCtx.state === "suspended") {
          await audioCtx.resume().catch(() => {});
        }
        const destNode = audioCtx.createMediaStreamDestination();
        const sourceNode = audioCtx.createMediaStreamSource(new MediaStream([origTrack]));
        sourceNode.connect(destNode);
        const mixedTrack = destNode.stream.getAudioTracks()[0];
        if (!mixedTrack) {
          audioCtx.close().catch(() => {});
          return false;
        }
        await audioSender.replaceTrack(mixedTrack);
        bridge = { audioCtx, destNode, sourceNode, mixedTrack };
        line._dtmfAudioBridge = bridge;
      }
      return this.scheduleDtmfOscillators(bridge.audioCtx, bridge.destNode, freqs, durationMs, 0.22);
    } catch (e) {
      return false;
    }
  }

  sendDtmf(digit) {
    const clean = String(digit ?? "").trim().toUpperCase().replace(/[^0-9*#A-D]/g, "");
    if (!clean) return;
    const line =
      (this.state.activeLineId && this.linesMap.get(this.state.activeLineId)) ||
      Array.from(this.linesMap.values()).find((l) => l.callStatus === "InCall");
    if (!line || !line.session) return;

    // 1. Immediate tactile local sidetone for the agent
    this.playLocalDtmfTone(clean[0], 135);

    try {
      const sdh = line.session.sessionDescriptionHandler;
      const pc = sdh?.peerConnection || sdh?._peerConnection;
      let sentOutOfBand = false;

      // 2. Out-of-band RFC 4733 (verify canInsertDTMF on actual audio sender)
      if (pc) {
        const audioSender = pc.getSenders().find((s) => s.track && s.track.kind === "audio");
        if (audioSender?.dtmf && audioSender.dtmf.canInsertDTMF) {
          try {
            audioSender.dtmf.insertDTMF(clean, 160, 70);
            sentOutOfBand = true;
          } catch (e) {
            sentOutOfBand = false;
          }
        }
      }

      if (!sentOutOfBand && sdh && typeof sdh.sendDtmf === "function") {
        try {
          const ok = sdh.sendDtmf(clean, { duration: 160, interToneGap: 70 });
          if (ok === true) {
            sentOutOfBand = true;
          }
        } catch (e) {
          sentOutOfBand = false;
        }
      }

      // 3. Automatic SIP INFO (application/dtmf-relay) fallback when RFC 4733 could not be sent
      if (!sentOutOfBand && typeof line.session.info === "function") {
        try {
          line.session.info({
            requestOptions: {
              body: {
                contentDisposition: "render",
                contentType: "application/dtmf-relay",
                content: `Signal=${clean}\r\nDuration=160`
              }
            }
          });
        } catch (e) {}
      }

      // 4. Mix crisp audible inband DTMF dual-tone into outgoing RTP audio stream so remote
      // human listeners (GSM/VoLTE mobile, WebPhone, deskphone) ALWAYS hear the tone clearly
      this.playInbandDtmfIntoLine(line, clean[0], 155);
    } catch (e) {
      console.warn("[WebphoneManager] sendDtmf error:", e);
    }
  }
}

export const webphoneManager = new WebphoneManager();
export default webphoneManager;
