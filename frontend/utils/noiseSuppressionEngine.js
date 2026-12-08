// AI Noise Suppression & Call-Center Crystal Voice DSP Engine
// Supports:
//   - "ai_ultra": GTCRN (ICASSP 2024 Complex-Spectrum 48kHz WASM) + RNNoise Dual-Stage + Bandpass (180-6800Hz) + Fast Gate (95ms) + Gentle Peak Limiter
//   - "ai":       RNNoise (48kHz WASM+SIMD) + Bandpass (160-7000Hz) + Fast Gate (110ms) + Gentle Peak Limiter
//   - "standard": Browser-native NS/AEC/AGC
//   - "off":      Raw mic (AEC only)

import { resolveAudioDeviceId } from "./audioHelper";

const STORAGE_KEY = "webphone_noise_mode";
const GATE_STORAGE_KEY = "webphone_noise_gate_db";
export const VALID_NOISE_MODES = ["ai_ultra", "ai", "standard", "off"];
export const DEFAULT_NOISE_GATE_DB = -38;
export const MIN_NOISE_GATE_DB = -54;
export const MAX_NOISE_GATE_DB = -22;

let cachedRnnoiseModulePromise = null;
let cachedRnnoiseWasmPromise = null;
let cachedGtcrnWasmPromise = null;

export function isAiNoiseMode(mode) {
  return mode === "ai" || mode === "ai_ultra";
}

// Track active processed streams/tracks so we can always release hardware mic & WASM memory cleanly
const activePipelinesByTrackId = new Map();

export function clampNoiseGateThreshold(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return DEFAULT_NOISE_GATE_DB;
  return Math.round(Math.max(MIN_NOISE_GATE_DB, Math.min(MAX_NOISE_GATE_DB, num)));
}

export function getSavedNoiseGateThreshold() {
  if (typeof window === "undefined") return DEFAULT_NOISE_GATE_DB;
  try {
    const raw = localStorage.getItem(GATE_STORAGE_KEY);
    if (raw !== null && raw !== "") {
      return clampNoiseGateThreshold(raw);
    }
  } catch (e) {}
  return DEFAULT_NOISE_GATE_DB;
}

export function saveNoiseGateThreshold(dbVal) {
  const safeDb = clampNoiseGateThreshold(dbVal);
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(GATE_STORAGE_KEY, String(safeDb));
    } catch (e) {}
  }
  return safeDb;
}

export function getNoiseGatePresetLabel(dbVal) {
  const safeDb = clampNoiseGateThreshold(dbVal);
  if (safeDb <= -46) return "Yumuşak (Sessiz Ortam)";
  if (safeDb <= -35) return "Dengeli (Önerilen Ofis)";
  return "Agresif (Gürültülü / Yan Masa)";
}

export function getSavedNoiseSuppressionMode() {
  if (typeof window === "undefined") return "ai";
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    if (val && VALID_NOISE_MODES.includes(val)) {
      return val;
    }
  } catch (e) {}
  return "ai";
}

export function saveNoiseSuppressionMode(mode) {
  const safeMode = VALID_NOISE_MODES.includes(mode) ? mode : "ai";
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, safeMode);
    } catch (e) {}
  }
  return safeMode;
}

export function getNoiseModeLabel(mode) {
  if (mode === "ai_ultra") return "AI Ultra (GTCRN + Çift Katman)";
  if (mode === "ai") return "AI Dengeli (RNNoise + Akıllı DSP)";
  if (mode === "standard") return "Standart (Tarayıcı Filtresi)";
  return "Kapalı (Ham Mikrofon)";
}

async function ensureRnnoiseAssetsLoaded() {
  if (typeof window === "undefined") {
    throw new Error("Tarayıcı ortamı gerekli.");
  }
  if (!cachedRnnoiseModulePromise) {
    cachedRnnoiseModulePromise = import("@sapphi-red/web-noise-suppressor");
  }
  const mod = await cachedRnnoiseModulePromise;
  if (!cachedRnnoiseWasmPromise) {
    cachedRnnoiseWasmPromise = mod
      .loadRnnoise({
        url: "/worklets/rnnoise.wasm",
        simdUrl: "/worklets/rnnoise_simd.wasm"
      })
      .catch((err) => {
        cachedRnnoiseWasmPromise = null;
        throw err;
      });
  }
  const wasmBinary = await cachedRnnoiseWasmPromise;
  return {
    RnnoiseWorkletNode: mod.RnnoiseWorkletNode,
    NoiseGateWorkletNode: mod.NoiseGateWorkletNode,
    GtcrnWorkletNode: mod.GtcrnWorkletNode,
    wasmBinary
  };
}

async function ensureGtcrnAssetsLoaded() {
  if (typeof window === "undefined") {
    throw new Error("Tarayıcı ortamı gerekli.");
  }
  if (!cachedRnnoiseModulePromise) {
    cachedRnnoiseModulePromise = import("@sapphi-red/web-noise-suppressor");
  }
  const mod = await cachedRnnoiseModulePromise;
  if (!cachedGtcrnWasmPromise) {
    cachedGtcrnWasmPromise = mod
      .loadGtcrn({
        url: "/worklets/gtcrn.wasm"
      })
      .catch((err) => {
        cachedGtcrnWasmPromise = null;
        throw err;
      });
  }
  const gtcrnWasmBinary = await cachedGtcrnWasmPromise;
  return {
    GtcrnWorkletNode: mod.GtcrnWorkletNode,
    gtcrnWasmBinary
  };
}

/**
 * Builds getUserMedia audio constraints tailored to the selected noise suppression mode.
 * When mode is "ai" or "ai_ultra", browser-native noiseSuppression & AGC are disabled
 * to avoid boosting distant chatter before the 48kHz neural network + NoiseGate chain.
 */
export function buildMicConstraintsForMode(mode = "ai", deviceIdSpec = null) {
  const safeMode = VALID_NOISE_MODES.includes(mode) ? mode : "ai";
  const baseAudio =
    isAiNoiseMode(safeMode)
      ? {
          echoCancellation: true,
          noiseSuppression: false,
          // Keep browser AGC OFF before neural suppressor + NoiseGate so Chrome never boosts distant adjacent-desk speech during silence.
          autoGainControl: false,
          sampleRate: { ideal: 48000 },
          channelCount: { ideal: 1 }
        }
      : safeMode === "standard"
      ? {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      : {
          echoCancellation: true,
          noiseSuppression: false,
          autoGainControl: false
        };

  if (deviceIdSpec) {
    return {
      audio: {
        ...baseAudio,
        deviceId: deviceIdSpec
      },
      video: false
    };
  }

  return {
    audio: baseAudio,
    video: false
  };
}

/**
 * Wraps a raw microphone MediaStream in the 48kHz RNNoise + NoiseGate AudioWorklet DSP graph
 * when mode === "ai". Automatically hooks processedTrack.stop() so releasing the WebRTC sender
 * track immediately releases the underlying physical microphone and WASM memory.
 */
export async function processMicrophoneStream(rawStream, mode = "ai", options = {}) {
  const safeMode = VALID_NOISE_MODES.includes(mode) ? mode : "ai";
  if (!rawStream) return rawStream;

  const rawAudioTracks = rawStream.getAudioTracks();
  if (rawAudioTracks.length === 0 || !isAiNoiseMode(safeMode)) {
    return rawStream;
  }

  const isUltra = safeMode === "ai_ultra";

  // Fallback gracefully if AudioWorklet is unavailable
  const AudioCtx = typeof window !== "undefined" ? window.AudioContext || window.webkitAudioContext : null;
  if (!AudioCtx || !AudioCtx.prototype || !("audioWorklet" in AudioCtx.prototype)) {
    console.warn("[NoiseSuppression] AudioWorklet desteklenmiyor, standart mikrofon akışı kullanılıyor.");
    return rawStream;
  }

  let audioCtx = null;
  let gtcrnNode = null;
  let rnnoiseNode = null;
  let noiseGateNode = null;
  let highpassNode = null;
  let lowpassNode = null;
  let compressorNode = null;
  let makeupGainNode = null;
  let sourceNode = null;
  let destNode = null;
  let inputAnalyser = null;
  let outputAnalyser = null;

  try {
    const { RnnoiseWorkletNode, NoiseGateWorkletNode, wasmBinary } = await ensureRnnoiseAssetsLoaded();

    let gtcrnBundle = null;
    if (isUltra) {
      try {
        gtcrnBundle = await ensureGtcrnAssetsLoaded();
      } catch (gtErr) {
        console.warn("[NoiseSuppression] GTCRN yüklenemedi, RNNoise + Akıllı DSP kullanılacak:", gtErr);
      }
    }

    // Both GTCRN (48kHz mode) and RNNoise run cleanly at 48,000 Hz
    audioCtx = new AudioCtx({
      sampleRate: 48000,
      latencyHint: "interactive"
    });

    if (audioCtx.state === "suspended") {
      await audioCtx.resume().catch(() => {});
    }

    const workletLoads = [
      audioCtx.audioWorklet.addModule("/worklets/rnnoiseWorklet.js"),
      audioCtx.audioWorklet.addModule("/worklets/noiseGateWorklet.js")
    ];
    if (isUltra && gtcrnBundle) {
      workletLoads.push(audioCtx.audioWorklet.addModule("/worklets/gtcrnWorklet.js"));
    }
    await Promise.all(workletLoads);

    sourceNode = audioCtx.createMediaStreamSource(rawStream);

    const enforceMonoNode = (node) => {
      if (!node) return;
      try {
        node.channelCount = 1;
        node.channelCountMode = "explicit";
        node.channelInterpretation = "speakers";
      } catch (e) {}
    };

    // 1. Voice Bandpass Pre-Filter: strips sub-vocal rumble/HVAC AND high-frequency room hiss/bleed
    // Enforcing explicit mono (1ch) prevents 2ch stereo USB mics from leaving Right channel silent
    // when processed by single-channel (maxChannels: 1) GTCRN / RNNoise / NoiseGate worklets.
    highpassNode = audioCtx.createBiquadFilter();
    highpassNode.type = "highpass";
    highpassNode.frequency.value = isUltra ? 180 : 160;
    highpassNode.Q.value = 0.707;
    enforceMonoNode(highpassNode);

    lowpassNode = audioCtx.createBiquadFilter();
    lowpassNode.type = "lowpass";
    lowpassNode.frequency.value = isUltra ? 6800 : 7000;
    lowpassNode.Q.value = 0.707;
    enforceMonoNode(lowpassNode);

    // 2A. (AI Ultra) GTCRN Complex STFT Spectral-Phase Deep Neural Suppressor (48kHz WASM)
    if (isUltra && gtcrnBundle && gtcrnBundle.GtcrnWorkletNode && gtcrnBundle.gtcrnWasmBinary) {
      try {
        gtcrnNode = new gtcrnBundle.GtcrnWorkletNode(audioCtx, {
          maxChannels: 1,
          wasmBinary: gtcrnBundle.gtcrnWasmBinary
        });
        enforceMonoNode(gtcrnNode);
      } catch (gtNodeErr) {
        console.warn("[NoiseSuppression] GTCRN node başlatılamadı, RNNoise ile devam ediliyor:", gtNodeErr);
        gtcrnNode = null;
      }
    }

    // 2B. RNNoise Neural Network Suppressor (primary in "ai", secondary residual polish in "ai_ultra")
    rnnoiseNode = new RnnoiseWorkletNode(audioCtx, {
      maxChannels: 1,
      wasmBinary
    });
    enforceMonoNode(rnnoiseNode);

    // 3. Tight Call-Center Hysteresis Noise Gate
    // Faster holdMs (95ms Ultra / 110ms Balanced) eliminates long inter-word bleed windows
    const gateOpenDb =
      options.gateThresholdDb !== undefined && options.gateThresholdDb !== null
        ? clampNoiseGateThreshold(options.gateThresholdDb)
        : getSavedNoiseGateThreshold();
    const gateCloseDb = Math.max(-62, gateOpenDb - 5);
    noiseGateNode = new NoiseGateWorkletNode(audioCtx, {
      openThreshold: gateOpenDb,
      closeThreshold: gateCloseDb,
      holdMs: isUltra ? 95 : 110,
      maxChannels: 1
    });
    enforceMonoNode(noiseGateNode);

    // 4. Gentle Peak Limiter (prevents shouting clips WITHOUT lifting background chatter when gate opens)
    compressorNode = audioCtx.createDynamicsCompressor();
    compressorNode.threshold.value = isUltra ? -14 : -16;
    compressorNode.knee.value = isUltra ? 8 : 10;
    compressorNode.ratio.value = isUltra ? 1.8 : 2.0;
    compressorNode.attack.value = 0.005;
    compressorNode.release.value = 0.09;
    enforceMonoNode(compressorNode);

    makeupGainNode = audioCtx.createGain();
    makeupGainNode.gain.value = isUltra ? 1.05 : 1.08;
    enforceMonoNode(makeupGainNode);

    destNode = audioCtx.createMediaStreamDestination();
    enforceMonoNode(destNode);

    // Connect ordered DSP chain: Source -> Highpass -> Lowpass -> [GTCRN] -> RNNoise -> NoiseGate -> GentleLimiter -> Gain -> Dest
    if (options.enableMeters) {
      inputAnalyser = audioCtx.createAnalyser();
      inputAnalyser.fftSize = 256;
      outputAnalyser = audioCtx.createAnalyser();
      outputAnalyser.fftSize = 256;
      sourceNode.connect(inputAnalyser);
    }

    sourceNode.connect(highpassNode);
    highpassNode.connect(lowpassNode);
    if (gtcrnNode) {
      lowpassNode.connect(gtcrnNode);
      gtcrnNode.connect(rnnoiseNode);
    } else {
      lowpassNode.connect(rnnoiseNode);
    }
    rnnoiseNode.connect(noiseGateNode);
    noiseGateNode.connect(compressorNode);
    compressorNode.connect(makeupGainNode);
    if (outputAnalyser) {
      makeupGainNode.connect(outputAnalyser);
    }
    makeupGainNode.connect(destNode);

    const processedStream = destNode.stream;
    const processedTrack = processedStream.getAudioTracks()[0];
    const rawPrimaryTrack = rawAudioTracks[0];

    if (!processedTrack) {
      throw new Error("İşlenmiş ses kanalı oluşturulamadı.");
    }

    let cleanedUp = false;
    const origStop = processedTrack.stop.bind(processedTrack);

    const cleanupPipeline = (stopRawHardware = true) => {
      if (cleanedUp) return;
      cleanedUp = true;
      activePipelinesByTrackId.delete(processedTrack.id);
      rawAudioTracks.forEach((rt) => {
        if (rt?.id) activePipelinesByTrackId.delete(rt.id);
      });

      try {
        origStop();
      } catch (e) {}

      try {
        if (sourceNode) sourceNode.disconnect();
      } catch (e) {}
      try {
        if (highpassNode) highpassNode.disconnect();
        if (lowpassNode) lowpassNode.disconnect();
      } catch (e) {}
      try {
        if (gtcrnNode) {
          gtcrnNode.disconnect();
          if (typeof gtcrnNode.destroy === "function") {
            gtcrnNode.destroy();
          }
        }
      } catch (e) {}
      try {
        if (rnnoiseNode) {
          rnnoiseNode.disconnect();
          if (typeof rnnoiseNode.destroy === "function") {
            rnnoiseNode.destroy();
          }
        }
      } catch (e) {}
      try {
        if (noiseGateNode) noiseGateNode.disconnect();
      } catch (e) {}
      try {
        if (compressorNode) compressorNode.disconnect();
        if (makeupGainNode) makeupGainNode.disconnect();
      } catch (e) {}
      try {
        if (inputAnalyser) inputAnalyser.disconnect();
        if (outputAnalyser) outputAnalyser.disconnect();
      } catch (e) {}

      if (audioCtx && audioCtx.state !== "closed") {
        audioCtx.close().catch(() => {});
      }

      if (stopRawHardware) {
        rawAudioTracks.forEach((t) => {
          try {
            t.stop();
          } catch (e) {}
        });
      }
    };

    // Ensure SIP.js or WebphoneManager calling track.stop() tears down the entire DSP & hardware mic
    processedTrack.stop = () => {
      cleanupPipeline(true);
    };

    // Also hook native 'ended' on processedTrack in case Blink/WebRTC C++ sender stops the underlying track
    if (typeof processedTrack.addEventListener === "function") {
      processedTrack.addEventListener(
        "ended",
        () => {
          cleanupPipeline(true);
        },
        { once: true }
      );
    }

    // If physical USB/Bluetooth headset disconnects, clean up AudioWorklet nodes automatically
    if (rawPrimaryTrack && typeof rawPrimaryTrack.addEventListener === "function") {
      rawPrimaryTrack.addEventListener(
        "ended",
        () => {
          cleanupPipeline(false);
        },
        { once: true }
      );
    }

    // Preserve getSettings() deviceId forwarding so device hot-swap detection knows which mic is active
    const origGetSettings =
      typeof processedTrack.getSettings === "function" ? processedTrack.getSettings.bind(processedTrack) : () => ({});
    processedTrack.getSettings = () => {
      const base = origGetSettings() || {};
      const rawSettings =
        rawPrimaryTrack && typeof rawPrimaryTrack.getSettings === "function" ? rawPrimaryTrack.getSettings() : {};
      return {
        ...base,
        deviceId: rawSettings.deviceId || base.deviceId,
        groupId: rawSettings.groupId || base.groupId,
        noiseSuppressionMode: safeMode
      };
    };

    const meta = {
      processedTrack,
      processedStream,
      rawStream,
      audioCtx,
      destNode,
      inputAnalyser,
      outputAnalyser,
      mode: safeMode,
      isLoopbackTest: Boolean(options.isLoopbackTest),
      cleanup: cleanupPipeline
    };

    processedStream.__noisePipeline = meta;
    processedTrack.__noisePipeline = meta;
    rawStream.__noisePipeline = meta;
    activePipelinesByTrackId.set(processedTrack.id, meta);
    rawAudioTracks.forEach((rt) => {
      if (rt?.id) {
        rt.__noisePipeline = meta;
        activePipelinesByTrackId.set(rt.id, meta);
      }
    });

    return processedStream;
  } catch (err) {
    console.warn("[NoiseSuppression] AI gürültü filtresi başlatılamadı, standart tarayıcı filtresine geçiliyor:", err);
    try {
      if (gtcrnNode && typeof gtcrnNode.destroy === "function") gtcrnNode.destroy();
    } catch (e) {}
    try {
      if (rnnoiseNode && typeof rnnoiseNode.destroy === "function") rnnoiseNode.destroy();
    } catch (e) {}
    try {
      if (audioCtx && audioCtx.state !== "closed") audioCtx.close().catch(() => {});
    } catch (e) {}
    // Enable browser native noiseSuppression on the existing raw track as fallback
    rawAudioTracks.forEach((t) => {
      if (typeof t.applyConstraints === "function") {
        t.applyConstraints({ noiseSuppression: true, echoCancellation: true }).catch(() => {});
      }
    });
    return rawStream;
  }
}

export function disposeAudioTrackAndPipeline(trackOrStream) {
  if (!trackOrStream) return;
  try {
    if (trackOrStream.__noisePipeline && typeof trackOrStream.__noisePipeline.cleanup === "function") {
      trackOrStream.__noisePipeline.cleanup(true);
      return;
    }
    if (typeof trackOrStream.getTracks === "function") {
      trackOrStream.getTracks().forEach((t) => {
        if (t.__noisePipeline && typeof t.__noisePipeline.cleanup === "function") {
          t.__noisePipeline.cleanup(true);
        } else if (activePipelinesByTrackId.has(t.id)) {
          activePipelinesByTrackId.get(t.id).cleanup(true);
        } else {
          try {
            t.stop();
          } catch (e) {}
        }
      });
      return;
    }
    if (trackOrStream.id && activePipelinesByTrackId.has(trackOrStream.id)) {
      activePipelinesByTrackId.get(trackOrStream.id).cleanup(true);
      return;
    }
    if (typeof trackOrStream.stop === "function") {
      trackOrStream.stop();
    }
  } catch (e) {}
}

export function disposeAllActiveNoisePipelines({ includeLoopbackTest = false } = {}) {
  const uniqueMetas = new Set(activePipelinesByTrackId.values());
  uniqueMetas.forEach((meta) => {
    if (!meta) return;
    if (!includeLoopbackTest && meta.isLoopbackTest) return;
    try {
      if (typeof meta.cleanup === "function") {
        meta.cleanup(true);
      }
    } catch (e) {}
  });
}

/**
 * Interactive Microphone Test Session ("Kendini Dinle") for Audio Settings Modal.
 * Routes mic -> (Selected Noise Suppression Mode) -> Short 320ms Monitor Delay -> Speaker Output,
 * and emits real-time input/output audio level percentages for visual verification.
 */
export async function createMicLoopbackTester({
  micDeviceId = "",
  speakerDeviceId = "",
  mode = "ai",
  gateThresholdDb = null,
  onLevels = null
}) {
  if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    throw new Error("Mikrofon erişimi için HTTPS bağlantısı gereklidir.");
  }

  const savedMicLabel = typeof window !== "undefined" ? localStorage.getItem("selected_mic_label") || "" : "";
  const resolvedMicId = await resolveAudioDeviceId("audioinput", micDeviceId, savedMicLabel);
  const hasMic = Boolean(resolvedMicId && resolvedMicId !== "default" && resolvedMicId !== "communications");

  let rawStream = null;
  if (hasMic) {
    try {
      rawStream = await navigator.mediaDevices.getUserMedia(
        buildMicConstraintsForMode(mode, { exact: resolvedMicId })
      );
    } catch (exactErr) {
      rawStream = await navigator.mediaDevices.getUserMedia(
        buildMicConstraintsForMode(mode, { ideal: resolvedMicId })
      );
    }
  } else {
    rawStream = await navigator.mediaDevices.getUserMedia(buildMicConstraintsForMode(mode, null));
  }

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  let processedStream = rawStream;
  let monitorCtx = null;
  let monitorSource = null;
  let delayNode = null;
  let monitorDest = null;
  let rawAnalyser = null;
  let outAnalyser = null;
  let audioEl = null;
  let rafId = null;

  try {
    if (isAiNoiseMode(mode)) {
      processedStream = await processMicrophoneStream(rawStream, mode, {
        enableMeters: true,
        isLoopbackTest: true,
        ...(gateThresholdDb !== null && gateThresholdDb !== undefined ? { gateThresholdDb } : {})
      });
    }

    const aiPipelineMeta = processedStream?.__noisePipeline;
    const reuseAiMeters = Boolean(aiPipelineMeta?.inputAnalyser && aiPipelineMeta?.outputAnalyser);

    monitorCtx = new AudioCtx({
      ...(isAiNoiseMode(mode) ? { sampleRate: 48000 } : {}),
      latencyHint: "interactive"
    });
    if (monitorCtx.state === "suspended") {
      await monitorCtx.resume().catch(() => {});
    }

    if (reuseAiMeters) {
      rawAnalyser = aiPipelineMeta.inputAnalyser;
      outAnalyser = aiPipelineMeta.outputAnalyser;
    } else {
      rawAnalyser = monitorCtx.createAnalyser();
      rawAnalyser.fftSize = 256;
      const rawMonSrc = monitorCtx.createMediaStreamSource(rawStream);
      rawMonSrc.connect(rawAnalyser);

      outAnalyser = monitorCtx.createAnalyser();
      outAnalyser.fftSize = 256;
    }

    monitorSource = monitorCtx.createMediaStreamSource(processedStream);

    // Explicit mono-to-dual-mono (stereo L+R equal) routing so Duo headsets ALWAYS hear loopback
    // identically in both left and right earpieces across all noise suppression modes.
    const monoCenterNode = monitorCtx.createGain();
    monoCenterNode.gain.value = 1.0;
    try {
      monoCenterNode.channelCount = 1;
      monoCenterNode.channelCountMode = "explicit";
      monoCenterNode.channelInterpretation = "speakers";
    } catch (e) {}

    // 320ms monitor delay so the agent hears their own phrase clearly without instant acoustic howling
    delayNode = monitorCtx.createDelay(1.0);
    delayNode.delayTime.value = 0.32;
    try {
      delayNode.channelCount = 2;
      delayNode.channelCountMode = "explicit";
      delayNode.channelInterpretation = "speakers";
    } catch (e) {}

    monitorDest = monitorCtx.createMediaStreamDestination();
    try {
      monitorDest.channelCount = 2;
      monitorDest.channelCountMode = "explicit";
      monitorDest.channelInterpretation = "speakers";
    } catch (e) {}

    if (reuseAiMeters) {
      monitorSource.connect(monoCenterNode);
      monoCenterNode.connect(delayNode);
    } else {
      monitorSource.connect(outAnalyser);
      outAnalyser.connect(monoCenterNode);
      monoCenterNode.connect(delayNode);
    }
    delayNode.connect(monitorDest);

    audioEl = document.createElement("audio");
    audioEl.autoplay = true;
    audioEl.playsInline = true;
    audioEl.srcObject = monitorDest.stream;

    if (speakerDeviceId && speakerDeviceId !== "default" && typeof audioEl.setSinkId === "function") {
      try {
        await audioEl.setSinkId(speakerDeviceId);
      } catch (e) {}
    }

    await audioEl.play();

    const rawBuf = new Uint8Array(rawAnalyser.frequencyBinCount);
    const outBuf = new Uint8Array(outAnalyser.frequencyBinCount);

    const calcLevel = (analyser, buf) => {
      analyser.getByteTimeDomainData(buf);
      let sumSq = 0;
      for (let i = 0; i < buf.length; i++) {
        const norm = (buf[i] - 128) / 128;
        sumSq += norm * norm;
      }
      const rms = Math.sqrt(sumSq / buf.length);
      return Math.min(100, Math.round(rms * 320));
    };

    const tick = () => {
      if (typeof onLevels === "function" && rawAnalyser && outAnalyser) {
        const inputLevel = calcLevel(rawAnalyser, rawBuf);
        const outputLevel = calcLevel(outAnalyser, outBuf);
        onLevels({ inputLevel, outputLevel });
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return {
      stop: () => {
        if (rafId) cancelAnimationFrame(rafId);
        try {
          if (audioEl) {
            audioEl.pause();
            audioEl.srcObject = null;
          }
        } catch (e) {}
        disposeAudioTrackAndPipeline(processedStream);
        rawStream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch (e) {}
        });
        if (monitorCtx && monitorCtx.state !== "closed") {
          monitorCtx.close().catch(() => {});
        }
      }
    };
  } catch (err) {
    disposeAudioTrackAndPipeline(processedStream);
    rawStream.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch (e) {}
    });
    if (monitorCtx && monitorCtx.state !== "closed") {
      monitorCtx.close().catch(() => {});
    }
    throw err;
  }
}
