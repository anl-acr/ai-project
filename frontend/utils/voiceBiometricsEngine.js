/**
 * Nornia WebAudio Acoustic Voice Biometrics Extractor.
 *
 * Captures real customer speech frames from the active WebRTC remote MediaStream
 * without muting or interrupting call audio, filters out silence via VAD, and
 * computes a 48-dimensional L2-normalized Mel-band acoustic speaker embedding
 * plus a conservative spectral anti-spoofing risk indicator.
 */

const NUM_MEL_BANDS = 24;
const MIN_FREQ_HZ = 120;
const MAX_FREQ_HZ = 3800;

function hzToMel(hz) {
  return 2595 * Math.log10(1 + hz / 700);
}

function melToHz(mel) {
  return 700 * (Math.pow(10, mel / 2595) - 1);
}

function buildMelFilterbank(fftSize, sampleRate, numBands = NUM_MEL_BANDS) {
  const numBins = Math.floor(fftSize / 2);
  const melMin = hzToMel(MIN_FREQ_HZ);
  const melMax = hzToMel(Math.min(MAX_FREQ_HZ, sampleRate / 2 - 100));
  const melPoints = [];
  for (let i = 0; i < numBands + 2; i++) {
    melPoints.push(melMin + ((melMax - melMin) * i) / (numBands + 1));
  }
  const binPoints = melPoints.map((m) =>
    Math.max(1, Math.min(numBins - 1, Math.floor(((fftSize + 1) * melToHz(m)) / sampleRate)))
  );

  const filters = [];
  for (let b = 0; b < numBands; b++) {
    const left = binPoints[b];
    const center = Math.max(left + 1, binPoints[b + 1]);
    const right = Math.max(center + 1, binPoints[b + 2]);
    const weights = [];
    for (let k = left; k <= right && k < numBins; k++) {
      let w = 0;
      if (k <= center) {
        w = (k - left) / Math.max(1, center - left);
      } else {
        w = (right - k) / Math.max(1, right - center);
      }
      if (w > 0) weights.push([k, w]);
    }
    filters.push(weights);
  }
  return filters;
}

/**
 * Captures voiced speech from `remoteStream` and extracts a 48-dim acoustic embedding.
 *
 * @param {MediaStream} remoteStream - Live customer WebRTC MediaStream
 * @param {Object} options
 * @param {number} [options.targetSpeechMs=3000] - Target voiced speech milliseconds
 * @param {number} [options.maxWaitMs=14000] - Maximum total capture timeout
 * @param {function} [options.onProgress] - Callback ({ pct, speechMs, targetSpeechMs, isSpeaking, level })
 * @param {AbortSignal} [options.signal] - Optional abort signal
 * @returns {Promise<{ embedding: number[], spoofScore: number, speechMs: number, frameCount: number }>}
 */
export function captureVoiceprintFromStream(
  remoteStream,
  { targetSpeechMs = 3000, maxWaitMs = 14000, onProgress = null, signal = null } = {}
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
    let analyser = null;
    let silentGain = null;
    let timer = null;
    let settled = false;

    const cleanup = () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      try {
        if (sourceNode) sourceNode.disconnect();
      } catch (e) {}
      try {
        if (analyser) analyser.disconnect();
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

    try {
      audioCtx = new AudioCtx();
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }

      // Tap remote stream in read-only mode (do not affect call audio output)
      const tapStream = new MediaStream([audioTracks[0]]);
      sourceNode = audioCtx.createMediaStreamSource(tapStream);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.2;

      // Silent sink keeps WebAudio graph pulling frames in Chromium/Safari without echo
      silentGain = audioCtx.createGain();
      silentGain.gain.value = 0;

      sourceNode.connect(analyser);
      analyser.connect(silentGain);
      silentGain.connect(audioCtx.destination);
    } catch (e) {
      fail(new Error("Ses analiz motoru başlatılamadı: " + (e?.message || "")));
      return;
    }

    const fftSize = analyser.fftSize;
    const binCount = analyser.frequencyBinCount;
    const sampleRate = audioCtx.sampleRate || 48000;
    const melFilters = buildMelFilterbank(fftSize, sampleRate, NUM_MEL_BANDS);

    const timeBuf = new Float32Array(fftSize);
    const freqBuf = new Float32Array(binCount);

    const frameVectors = [];
    const flatnessSamples = [];
    const energySamples = [];
    const stepMs = 40;
    const startedAt = Date.now();
    let speechMs = 0;

    const finalize = () => {
      if (settled) return;
      if (frameVectors.length < 18) {
        fail(new Error("Yeterli müşteri konuşma sesi algılanamadı. Müşteri konuşurken tekrar deneyin."));
        return;
      }
      settled = true;
      cleanup();

      const n = frameVectors.length;
      const means = new Array(NUM_MEL_BANDS).fill(0);
      for (let i = 0; i < n; i++) {
        const v = frameVectors[i];
        for (let b = 0; b < NUM_MEL_BANDS; b++) {
          means[b] += v[b];
        }
      }
      for (let b = 0; b < NUM_MEL_BANDS; b++) {
        means[b] /= n;
      }

      const stds = new Array(NUM_MEL_BANDS).fill(0);
      for (let i = 0; i < n; i++) {
        const v = frameVectors[i];
        for (let b = 0; b < NUM_MEL_BANDS; b++) {
          const d = v[b] - means[b];
          stds[b] += d * d;
        }
      }
      for (let b = 0; b < NUM_MEL_BANDS; b++) {
        stds[b] = Math.sqrt(stds[b] / n);
      }

      // Combine mean spectral envelope + dynamic formant variance into 48-dim speaker embedding
      const rawVec = [...means, ...stds];
      let norm = 0;
      for (let i = 0; i < rawVec.length; i++) {
        norm += rawVec[i] * rawVec[i];
      }
      norm = Math.sqrt(norm) || 1;
      const embedding = rawVec.map((x) => Number((x / norm).toFixed(6)));

      // Conservative acoustic anti-spoofing indicator (real human speech has natural pitch/energy variance)
      const avgFlatness =
        flatnessSamples.reduce((acc, x) => acc + x, 0) / Math.max(1, flatnessSamples.length);
      const meanEnergy =
        energySamples.reduce((acc, x) => acc + x, 0) / Math.max(1, energySamples.length);
      const energyVar =
        energySamples.reduce((acc, x) => acc + Math.pow(x - meanEnergy, 2), 0) /
        Math.max(1, energySamples.length);
      const energyCv = Math.sqrt(energyVar) / Math.max(1e-5, meanEnergy);

      // High flatness (overly synthetic vocoder buzz) or ultra-flat energy dynamics increase spoof risk
      const flatnessRisk = Math.max(0, Math.min(1, (avgFlatness - 0.32) / 0.45));
      const monotonyRisk = Math.max(0, Math.min(1, (0.28 - energyCv) / 0.25));
      const spoofScore = Math.round(Math.max(2, Math.min(95, (flatnessRisk * 55 + monotonyRisk * 40) + 4)));

      resolve({
        embedding,
        spoofScore,
        speechMs: Math.round(speechMs),
        frameCount: n
      });
    };

    timer = setInterval(() => {
      if (settled) return;
      const elapsed = Date.now() - startedAt;

      if (audioTracks[0].readyState !== "live") {
        finalize();
        return;
      }

      analyser.getFloatTimeDomainData(timeBuf);
      let sumSq = 0;
      for (let i = 0; i < timeBuf.length; i++) {
        sumSq += timeBuf[i] * timeBuf[i];
      }
      const rms = Math.sqrt(sumSq / timeBuf.length);
      const level = Math.min(100, Math.round(rms * 420));
      const isSpeaking = rms > 0.011;

      if (isSpeaking) {
        analyser.getFloatFrequencyData(freqBuf);

        // Compute log-mel band vector with per-frame mean subtraction (volume/channel invariant!)
        const melVals = new Array(NUM_MEL_BANDS);
        let melMean = 0;
        let geoLogSum = 0;
        let arithSum = 0;
        let activeBands = 0;

        for (let b = 0; b < NUM_MEL_BANDS; b++) {
          const weights = melFilters[b];
          let bandPower = 0;
          let weightSum = 0;
          for (let j = 0; j < weights.length; j++) {
            const [binIdx, w] = weights[j];
            const db = Number.isFinite(freqBuf[binIdx]) ? Math.max(-110, freqBuf[binIdx]) : -110;
            const linPower = Math.pow(10, db / 10);
            bandPower += linPower * w;
            weightSum += w;
          }
          const avgPow = bandPower / Math.max(1e-6, weightSum);
          const logVal = Math.log10(Math.max(1e-11, avgPow));
          melVals[b] = logVal;
          melMean += logVal;

          if (avgPow > 1e-10) {
            geoLogSum += Math.log(avgPow);
            arithSum += avgPow;
            activeBands++;
          }
        }

        melMean /= NUM_MEL_BANDS;
        for (let b = 0; b < NUM_MEL_BANDS; b++) {
          melVals[b] -= melMean; // Cepstral/spectral mean normalization
        }

        frameVectors.push(melVals);
        energySamples.push(rms);

        if (activeBands > 4 && arithSum > 0) {
          const geomMean = Math.exp(geoLogSum / activeBands);
          const arithMean = arithSum / activeBands;
          flatnessSamples.push(Math.max(0, Math.min(1, geomMean / Math.max(1e-12, arithMean))));
        }

        speechMs += stepMs;
      }

      if (typeof onProgress === "function") {
        onProgress({
          pct: Math.min(100, Math.round((speechMs / targetSpeechMs) * 100)),
          speechMs: Math.round(speechMs),
          targetSpeechMs,
          isSpeaking,
          level
        });
      }

      if (speechMs >= targetSpeechMs || elapsed >= maxWaitMs) {
        finalize();
      }
    }, stepMs);
  });
}
