/**
 * Nornia Persistent Agent Screen Share & Auto-Capture Manager.
 *
 * - Keeps one-time shift-consented MediaStream alive across SPA tab switches.
 * - Zero disk & zero bandwidth when idle (only lightweight 4s heartbeat).
 * - Streams ~2 FPS compressed JPEG frames to RAM ONLY while a supervisor is actively watching.
 * - Supports automatic periodic WebP/JPEG screenshots and low-FPS WebM call videos
 *   when enabled in System Settings > Ekran İzleme & Kayıt.
 */

class ScreenShareManager {
  constructor() {
    this.stream = null;
    this.videoEl = null;
    this.canvasEl = null;
    this.listeners = new Set();
    this.config = {
      apiBase: "",
      headersFn: null,
      agentExt: "",
      agentName: "",
      activeCallId: "",
      inCall: false,
    };
    this.serverSettings = {
      enabled: false,
      require_login_consent: true,
      auto_screenshot_enabled: false,
      auto_screenshot_interval_sec: 30,
      auto_video_enabled: false,
      auto_video_fps: 2,
      auto_video_bitrate_kbps: 200,
      capture_only_during_call: true,
      retention_days: 15,
    };
    this.watching = false;
    this.watcherCount = 0;
    this.lastError = "";
    this.consentDismissed = false;

    this._heartbeatTimer = null;
    this._liveFrameTimer = null;
    this._autoShotTimer = null;
    this._liveFrameBusy = false;

    // Auto-video recorder state
    this._recorder = null;
    this._recorderCanvas = null;
    this._recorderDrawTimer = null;
    this._recorderChunks = [];
    this._recorderCallId = "";
    this._recorderStartedAt = 0;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    fn(this.getState());
    return () => this.listeners.delete(fn);
  }

  _emit() {
    const snap = this.getState();
    this.listeners.forEach((fn) => {
      try {
        fn(snap);
      } catch (e) {}
    });
  }

  getState() {
    return {
      screenReady: Boolean(this.stream && this.stream.active),
      watching: Boolean(this.watching),
      watcherCount: Number(this.watcherCount || 0),
      settings: { ...this.serverSettings },
      recordingAutoVideo: Boolean(this._recorder && this._recorder.state === "recording"),
      lastError: this.lastError,
      consentDismissed: this.consentDismissed,
    };
  }

  dismissConsentPrompt() {
    this.consentDismissed = true;
    this._emit();
  }

  configure(opts = {}) {
    const prevInCall = this.config.inCall;
    const prevCallId = this.config.activeCallId;
    this.config = { ...this.config, ...opts };

    if (!this._heartbeatTimer && this.config.apiBase && this.config.agentExt) {
      this._startHeartbeatLoop();
    }

    // Handle call state transitions for auto-video recording
    if (prevInCall !== this.config.inCall || prevCallId !== this.config.activeCallId) {
      this._syncAutoCaptureLoops();
    }
  }

  async startConsent() {
    if (typeof window === "undefined" || !navigator?.mediaDevices?.getDisplayMedia) {
      this.lastError = "Tarayıcınız ekran paylaşımını desteklemiyor.";
      this._emit();
      return false;
    }
    try {
      this.lastError = "";
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: 3, max: 5 },
          width: { ideal: 1280, max: 1920 },
          height: { ideal: 720, max: 1080 },
        },
        audio: false,
      });

      this._attachStream(stream);
      this.consentDismissed = false;
      this._emit();
      await this._sendHeartbeat();
      this._syncAutoCaptureLoops();
      return true;
    } catch (e) {
      this.lastError = e?.name === "NotAllowedError" ? "Ekran paylaşım izni reddedildi." : "Ekran paylaşımı başlatılamadı.";
      this._emit();
      return false;
    }
  }

  _attachStream(stream) {
    this.stopConsent(true);
    this.stream = stream;

    const vid = document.createElement("video");
    vid.muted = true;
    vid.playsInline = true;
    vid.srcObject = stream;
    vid.play().catch(() => {});
    this.videoEl = vid;
    this.canvasEl = document.createElement("canvas");

    const tracks = stream.getVideoTracks();
    if (tracks[0]) {
      tracks[0].addEventListener("ended", () => {
        this.stopConsent(false);
      });
    }
  }

  stopConsent(silent = false) {
    this._stopLiveFrameLoop();
    this._stopAutoScreenshotLoop();
    this._stopAutoVideoRecording(false);
    if (this.stream) {
      try {
        this.stream.getTracks().forEach((t) => t.stop());
      } catch (e) {}
    }
    this.stream = null;
    this.videoEl = null;
    if (!silent) {
      this._emit();
      this._sendHeartbeat().catch(() => {});
    }
  }

  _captureDataUrl(maxWidth = 1280, mime = "image/jpeg", quality = 0.68) {
    if (!this.stream || !this.stream.active || !this.videoEl || !this.canvasEl) return null;
    const vw = this.videoEl.videoWidth || 0;
    const vh = this.videoEl.videoHeight || 0;
    if (vw < 16 || vh < 16) return null;
    const scale = vw > maxWidth ? maxWidth / vw : 1;
    const w = Math.max(16, Math.round(vw * scale));
    const h = Math.max(16, Math.round(vh * scale));
    this.canvasEl.width = w;
    this.canvasEl.height = h;
    const ctx = this.canvasEl.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(this.videoEl, 0, 0, w, h);
    try {
      return this.canvasEl.toDataURL(mime, quality);
    } catch (e) {
      return this.canvasEl.toDataURL("image/jpeg", 0.68);
    }
  }

  _headers() {
    if (typeof this.config.headersFn === "function") {
      return this.config.headersFn();
    }
    return { "Content-Type": "application/json" };
  }

  _startHeartbeatLoop() {
    if (this._heartbeatTimer) clearInterval(this._heartbeatTimer);
    this._sendHeartbeat().catch(() => {});
    this._heartbeatTimer = setInterval(() => {
      if (!this.config.apiBase || !this.config.agentExt) return;
      this._sendHeartbeat().catch(() => {});
    }, 4000);
  }

  async _sendHeartbeat() {
    if (!this.config.apiBase || !this.config.agentExt) return;
    try {
      const res = await fetch(`${this.config.apiBase}/api/supervisor/screen/agent/heartbeat`, {
        method: "POST",
        headers: this._headers(),
        body: JSON.stringify({
          agent_ext: String(this.config.agentExt),
          agent_name: String(this.config.agentName || ""),
          screen_ready: Boolean(this.stream && this.stream.active),
          active_call_id: String(this.config.activeCallId || ""),
        }),
      });
      if (!res.ok) return;
      const data = await res.json();
      const prevWatching = this.watching;
      const prevAutoShot = this.serverSettings.auto_screenshot_enabled;
      const prevAutoVid = this.serverSettings.auto_video_enabled;
      const prevEnabled = this.serverSettings.enabled;

      if (data?.settings) {
        this.serverSettings = { ...this.serverSettings, ...data.settings };
      }
      this.watching = Boolean(data?.watching);
      this.watcherCount = Number(data?.watcher_count || 0);

      if (this.watching && this.stream && this.stream.active) {
        this._startLiveFrameLoop();
      } else {
        this._stopLiveFrameLoop();
      }

      if (
        prevWatching !== this.watching ||
        prevAutoShot !== this.serverSettings.auto_screenshot_enabled ||
        prevAutoVid !== this.serverSettings.auto_video_enabled ||
        prevEnabled !== this.serverSettings.enabled
      ) {
        this._syncAutoCaptureLoops();
        this._emit();
      }
    } catch (e) {
      // silent
    }
  }

  _startLiveFrameLoop() {
    if (this._liveFrameTimer) return;
    const sendOne = async () => {
      if (this._liveFrameBusy || !this.watching || !this.stream || !this.stream.active) return;
      const dataUrl = this._captureDataUrl(1280, "image/jpeg", 0.65);
      if (!dataUrl) return;
      this._liveFrameBusy = true;
      try {
        await fetch(
          `${this.config.apiBase}/api/supervisor/screen/frame/${encodeURIComponent(this.config.agentExt)}`,
          {
            method: "POST",
            headers: this._headers(),
            body: JSON.stringify({
              frame_b64: dataUrl,
              mime: "image/jpeg",
              active_call_id: String(this.config.activeCallId || ""),
              agent_name: String(this.config.agentName || ""),
            }),
          }
        );
      } catch (e) {
      } finally {
        this._liveFrameBusy = false;
      }
    };
    sendOne();
    this._liveFrameTimer = setInterval(sendOne, 550); // ~1.8 FPS crisp live view
  }

  _stopLiveFrameLoop() {
    if (this._liveFrameTimer) {
      clearInterval(this._liveFrameTimer);
      this._liveFrameTimer = null;
    }
  }

  _syncAutoCaptureLoops() {
    const s = this.serverSettings;
    const hasStream = Boolean(this.stream && this.stream.active);
    const callOk = !s.capture_only_during_call || Boolean(this.config.inCall);

    // 1. Auto Screenshot loop
    if (s.enabled && s.auto_screenshot_enabled && hasStream && callOk) {
      this._startAutoScreenshotLoop(Math.max(5, Number(s.auto_screenshot_interval_sec || 30)));
    } else {
      this._stopAutoScreenshotLoop();
    }

    // 2. Auto Video loop (records during active call, uploads cleanly on hangup)
    if (s.enabled && s.auto_video_enabled && hasStream && callOk) {
      if (!this._recorder || this._recorder.state !== "recording") {
        this._startAutoVideoRecording();
      }
    } else {
      if (this._recorder && this._recorder.state === "recording") {
        this._stopAutoVideoRecording(true);
      }
    }
  }

  _startAutoScreenshotLoop(intervalSec) {
    if (this._autoShotTimer) return;
    const snapAndUpload = async () => {
      if (!this.stream || !this.stream.active) return;
      const dataUrl = this._captureDataUrl(1280, "image/webp", 0.65);
      if (!dataUrl) return;
      try {
        await fetch(`${this.config.apiBase}/api/supervisor/screen/captures`, {
          method: "POST",
          headers: this._headers(),
          body: JSON.stringify({
            data_b64: dataUrl,
            call_id: String(this.config.activeCallId || ""),
            agent_ext: String(this.config.agentExt || ""),
            agent_name: String(this.config.agentName || ""),
            capture_type: "screenshot",
            source: "auto",
            mime_type: dataUrl.startsWith("data:image/webp") ? "image/webp" : "image/jpeg",
            note: "Otomatik periyodik ekran görüntüsü",
          }),
        });
      } catch (e) {}
    };
    this._autoShotTimer = setInterval(snapAndUpload, intervalSec * 1000);
  }

  _stopAutoScreenshotLoop() {
    if (this._autoShotTimer) {
      clearInterval(this._autoShotTimer);
      this._autoShotTimer = null;
    }
  }

  _startAutoVideoRecording() {
    if (typeof window === "undefined" || typeof MediaRecorder === "undefined") return;
    if (!this.stream || !this.stream.active || !this.videoEl) return;
    try {
      const fps = Math.max(1, Math.min(5, Number(this.serverSettings.auto_video_fps || 2)));
      const bitrate = Math.max(80, Math.min(1000, Number(this.serverSettings.auto_video_bitrate_kbps || 200))) * 1000;
      const c = document.createElement("canvas");
      c.width = 1280;
      c.height = 720;
      this._recorderCanvas = c;
      const ctx = c.getContext("2d");

      this._recorderDrawTimer = setInterval(() => {
        if (!this.videoEl || this.videoEl.videoWidth < 16) return;
        const scale = Math.min(1280 / this.videoEl.videoWidth, 720 / this.videoEl.videoHeight, 1);
        const w = Math.round(this.videoEl.videoWidth * scale);
        const h = Math.round(this.videoEl.videoHeight * scale);
        if (c.width !== w || c.height !== h) {
          c.width = w;
          c.height = h;
        }
        ctx.drawImage(this.videoEl, 0, 0, w, h);
      }, Math.round(1000 / fps));

      const canvasStream = c.captureStream(fps);
      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : "video/webm";
      const rec = new MediaRecorder(canvasStream, { mimeType, videoBitsPerSecond: bitrate });
      this._recorderChunks = [];
      this._recorderCallId = String(this.config.activeCallId || "");
      this._recorderStartedAt = Date.now();
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) this._recorderChunks.push(ev.data);
      };
      rec.start(2000);
      this._recorder = rec;
      this._emit();
    } catch (e) {
      // silent
    }
  }

  _stopAutoVideoRecording(upload = true) {
    if (this._recorderDrawTimer) {
      clearInterval(this._recorderDrawTimer);
      this._recorderDrawTimer = null;
    }
    const rec = this._recorder;
    this._recorder = null;
    if (!rec) return;

    const capturedCallId = this._recorderCallId;
    const durSec = Math.max(1, Math.round((Date.now() - (this._recorderStartedAt || Date.now())) / 1000));

    rec.onstop = async () => {
      if (!upload || this._recorderChunks.length === 0) return;
      try {
        const blob = new Blob(this._recorderChunks, { type: "video/webm" });
        this._recorderChunks = [];
        if (blob.size < 1024) return;
        const fd = new FormData();
        fd.append("file", blob, `auto_screen_${Date.now()}.webm`);
        fd.append("call_id", capturedCallId);
        fd.append("agent_ext", String(this.config.agentExt || ""));
        fd.append("agent_name", String(this.config.agentName || ""));
        fd.append("capture_type", "video");
        fd.append("source", "auto");
        fd.append("mime_type", "video/webm");
        fd.append("duration_sec", String(durSec));
        fd.append("note", "Otomatik düşük FPS çağrı ekran kaydı");
        const hdrs = { ...this._headers() };
        delete hdrs["Content-Type"];
        await fetch(`${this.config.apiBase}/api/supervisor/screen/captures`, {
          method: "POST",
          headers: hdrs,
          body: fd,
        });
      } catch (e) {}
    };

    try {
      if (rec.state !== "inactive") rec.stop();
    } catch (e) {}
    this._emit();
  }
}

export const screenShareManager = new ScreenShareManager();
