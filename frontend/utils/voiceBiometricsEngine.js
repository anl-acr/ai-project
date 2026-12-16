/**
 * Nornia WebAudio 16 kHz PCM Voice Biometrics Capture Engine (V2).
 *
 * Taps the active WebRTC remote MediaStream in read-only mode (without muting
 * or interrupting call audio), performs adaptive VAD with hangover to keep
 * continuous voiced customer speech while discarding silence, downsamples to
 * 16 kHz mono 16-bit PCM WAV, and sends the audio payload to the backend
 * neural/acoustic speaker verification engine (TitaNet-Small ONNX / Acoustic V2).
 */

const TARGET_SAMPLE_RATE = 16000;
const MAX_CAPTURE_SECONDS = 6.0;

function downsampleTo16k(input, inputRate) {
  if (!input || input.length === 0) return new Float32Array(0);
  if (Math.abs(inputRate - TARGET_SAMPLE_RATE) < 10) {
    return new Float32Array(input);
  }
  const ratio = inputRate / TARGET_SAMPLE_RATE;
  const outLen = Math.max(1, Math.floor(input.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.max(start + 1, Math.floor((i + 1) * ratio)));
    let sum = 0;
    for (let j = start; j < end; j++) {
      sum += input[j];
    }
    out[i] = sum / (end - start);
  }
  return out;
}

function encodeWav16kBase64(floatSamples, sampleRate = TARGET_SAMPLE_RATE) {
  const numSamples = floatSamples.length;
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, floatSamples[i]));
    view.setInt16(offset, s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff), true);
    offset += 2;
  }

  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Captures VAD-filtered customer speech from `remoteStream` as a 16 kHz mono PCM WAV.
 *
 * @param {MediaStream} remoteStream - Live customer WebRTC MediaStream
 * @param {Object} options
 * @param {number} [options.targetSpeechMs=3500] - Target voiced speech milliseconds
 * @param {number} [options.maxWaitMs=18000] - Maximum total capture timeout
 * @param {function} [options.onProgress] - Callback ({ pct, speechMs, targetSpeechMs, isSpeaking, level })
 * @param {AbortSignal} [options.signal] - Optional abort signal
 * @returns {Promise<{ audioWavBase64: string, sampleRate: number, spoofScore: number, speechMs: number, frameCount: number }>}
 */
export function captureVoiceprintFromStream(
  remoteStream,
  { targetSpeechMs = 3500, maxWaitMs = 18000, onProgress = null, signal = null } = {}
) {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") {
      reject(new Error("Tarayıcı ses motoru bulunamadı."));
      return;
    }
    if (!remoteStream || typeof remoteStream.getAudioTracks !== "function") {
      reject(new Error("Aktif müşteri ses akışı bulunamadı."));
      return;
    }
    const audioTracks = remoteStream.getAudioTracks().filter((t) => t.readyState === "live");
    if (audioTracks.length === 0) {
      reject(new Error("Müşteri ses kanalı henüz aktif değil."));
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      reject(new Error("Tarayıcınız Web Audio API desteklemiyor."));
      return;
    }

    let audioCtx = null;
    let sourceNode = null;
    let processorNode = null;
    let silentGain = null;
    let timeoutTimer = null;
    let settled = false;

    const cleanup = () => {
      if (timeoutTimer) {
        clearInterval(timeoutTimer);
        timeoutTimer = null;
      }
      try {
        if (processorNode) {
          processorNode.onaudioprocess = null;
          processorNode.disconnect();
        }
      } catch (e) {}
      try {
        if (sourceNode) sourceNode.disconnect();
      } catch (e) {}
      try {
        if (silentGain) silentGain.disconnect();
      } catch (e) {}
      try {
        if (audioCtx && audioCtx.state !== "closed") {
          audioCtx.close().catch(() => {});
        }
      } catch (e) {}
    };

    const fail = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err instanceof Error ? err : new Error(String(err)));
    };

    if (signal) {
      if (signal.aborted) {
        fail(new Error("İşlem iptal edildi."));
        return;
      }
      signal.addEventListener(
        "abort",
        () => {
          fail(new Error("İşlem iptal edildi."));
        },
        { once: true }
      );
    }

    const voicedChunks = [];
    let totalVoicedSamples = 0;
    const energySamples = [];
    const zcrSamples = [];
    let speechMs = 0;
    let hangoverMs = 0;
    let noiseFloor = 0.004;
    let frameCount = 0;
    const startedAt = Date.now();
    const maxSamples = Math.floor(TARGET_SAMPLE_RATE * MAX_CAPTURE_SECONDS);

    const finalize = () => {
      if (settled) return;
      const minSamples = Math.floor(TARGET_SAMPLE_RATE * 1.5); // at least 1.5s of voiced speech
      if (totalVoicedSamples < minSamples) {
        fail(
          new Error(
            "Yeterli müşteri konuşma sesi algılanamadı (en az 2 saniye net konuşma gerekli). Müşteri konuşurken tekrar deneyin."
          )
        );
        return;
      }
      settled = true;
      cleanup();

      const outLen = Math.min(totalVoicedSamples, maxSamples);
      const merged = new Float32Array(outLen);
      let cursor = 0;
      for (let i = 0; i < voicedChunks.length && cursor < outLen; i++) {
        const chunk = voicedChunks[i];
        const copyLen = Math.min(chunk.length, outLen - cursor);
        merged.set(chunk.subarray(0, copyLen), cursor);
        cursor += copyLen;
      }

      // RMS normalize for consistent gain across soft/loud telephony calls
      let sumSq = 0;
      for (let i = 0; i < merged.length; i++) {
        sumSq += merged[i] * merged[i];
      }
      const overallRms = Math.sqrt(sumSq / Math.max(1, merged.length));
      if (overallRms > 1e-4) {
        const gain = Math.max(0.25, Math.min(8.0, 0.12 / overallRms));
        for (let i = 0; i < merged.length; i++) {
          merged[i] = Math.max(-0.98, Math.min(0.98, merged[i] * gain));
        }
      }

      const audioWavBase64 = encodeWav16kBase64(merged, TARGET_SAMPLE_RATE);

      // Conservative acoustic anti-spoofing indicator (energy dynamics + ZCR variability)
      const meanE = energySamples.reduce((a, b) => a + b, 0) / Math.max(1, energySamples.length);
      const varE =
        energySamples.reduce((a, b) => a + Math.pow(b - meanE, 2), 0) /
        Math.max(1, energySamples.length);
      const cvE = Math.sqrt(varE) / Math.max(1e-5, meanE);

      const meanZcr = zcrSamples.reduce((a, b) => a + b, 0) / Math.max(1, zcrSamples.length);
      const varZcr =
        zcrSamples.reduce((a, b) => a + Math.pow(b - meanZcr, 2), 0) /
        Math.max(1, zcrSamples.length);
      const cvZcr = Math.sqrt(varZcr) / Math.max(1e-5, meanZcr);

      const monotonyRisk = Math.max(0, Math.min(1, (0.24 - cvE) / 0.22));
      const flatZcrRisk = Math.max(0, Math.min(1, (0.22 - cvZcr) / 0.2));
      const spoofScore = Math.round(Math.max(2, Math.min(92, monotonyRisk * 50 + flatZcrRisk * 35 + 4)));

      resolve({
        audioWavBase64,
        sampleRate: TARGET_SAMPLE_RATE,
        spoofScore,
        speechMs: Math.round((outLen / TARGET_SAMPLE_RATE) * 1000),
        frameCount,
      });
    };

    try {
      audioCtx = new AudioCtx();
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }

      const tapStream = new MediaStream([audioTracks[0]]);
      sourceNode = audioCtx.createMediaStreamSource(tapStream);
      processorNode = audioCtx.createScriptProcessor(2048, 1, 1);

      // Silent sink keeps WebAudio pulling frames in Chromium/Safari without echo
      silentGain = audioCtx.createGain();
      silentGain.gain.value = 0;

      const inputRate = audioCtx.sampleRate || 48000;

      processorNode.onaudioprocess = (ev) => {
        if (settled) return;
        const input = ev.inputBuffer.getChannelData(0);
        const chunkMs = (input.length / inputRate) * 1000;

        let sumSq = 0;
        let zc = 0;
        for (let i = 0; i < input.length; i++) {
          const s = input[i];
          sumSq += s * s;
          if (i > 0 && ((s >= 0 && input[i - 1] < 0) || (s < 0 && input[i - 1] >= 0))) {
            zc++;
          }
        }
        const rms = Math.sqrt(sumSq / Math.max(1, input.length));
        const zcr = zc / Math.max(1, input.length);
        const level = Math.min(100, Math.round(rms * 420));

        // Track quiet background noise floor slowly
        if (rms < noiseFloor) {
          noiseFloor = noiseFloor * 0.85 + rms * 0.15;
        } else if (rms < noiseFloor * 1.8) {
          noiseFloor = noiseFloor * 0.98 + rms * 0.02;
        }
        const vadThreshold = Math.max(0.01, Math.min(0.035, noiseFloor * 2.5));
        const activeSpeech = rms > vadThreshold;

        if (activeSpeech) {
          hangoverMs = 180;
        } else if (hangoverMs > 0) {
          hangoverMs = Math.max(0, hangoverMs - chunkMs);
        }

        const keepChunk = activeSpeech || hangoverMs > 0;
        if (keepChunk) {
          const ds = downsampleTo16k(input, inputRate);
          if (ds.length > 0) {
            voicedChunks.push(ds);
            totalVoicedSamples += ds.length;
            frameCount += 1;
            if (activeSpeech) {
              energySamples.push(rms);
              zcrSamples.push(zcr);
              speechMs += chunkMs;
            }
          }
        }

        if (typeof onProgress === "function") {
          onProgress({
            pct: Math.min(100, Math.round((speechMs / targetSpeechMs) * 100)),
            speechMs: Math.round(speechMs),
            targetSpeechMs,
            isSpeaking: activeSpeech,
            level,
          });
        }

        if (speechMs >= targetSpeechMs || totalVoicedSamples >= maxSamples) {
          finalize();
        }
      };

      sourceNode.connect(processorNode);
      processorNode.connect(silentGain);
      silentGain.connect(audioCtx.destination);
    } catch (e) {
      fail(new Error("Ses analiz motoru başlatılamadı: " + (e?.message || "")));
      return;
    }

    timeoutTimer = setInterval(() => {
      if (settled) return;
      if (audioTracks[0].readyState !== "live") {
        finalize();
        return;
      }
      if (Date.now() - startedAt >= maxWaitMs) {
        finalize();
      }
    }, 250);
  });
}
