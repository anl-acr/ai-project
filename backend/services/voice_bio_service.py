"""
Nornia Voice Biometrics & Anti-Spoofing Service (V2).

Two-tier speaker verification engine operating on real 16 kHz mono PCM WAV audio:
  1. Primary Engine (NEURAL_V2): NVIDIA NeMo TitaNet-Small ONNX via `sherpa-onnx`
     (192-dim deep neural speaker embedding, CPU ~100ms, language-independent, <1% EER)
     augmented with a YIN fundamental-frequency (F0) octave sanity guard.
  2. Built-in Fallback Engine (ACOUSTIC_V2): Pure-NumPy calibrated telephony speaker
     biometrics combining YIN Pitch (F0) distribution, 18-dim Type-II DCT MFCCs (C1..C18,
     excluding C0 energy), Delta-MFCCs, and spectral centroid/rolloff/tilt via
     standardized Euclidean + Log-F0 distance (zero positive-vector cosine bias).

Provides tenant-isolated contact voiceprint enrollment and verification.
Never auto-blacklists callers based on phone number patterns or synthetic random scores.
"""

from __future__ import annotations

import base64
import datetime
import hashlib
import hmac
import io
import math
import os
import re
import threading
import wave
from collections import OrderedDict
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from fastapi import HTTPException
from sqlalchemy import or_, select

from backend.database.config import AsyncSessionLocal
from backend.database.models import BlacklistItem, Contact

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_TITANET_MODEL_PATH = os.path.join(BASE_DIR, "models", "voice_bio", "nemo_en_titanet_small.onnx")
TITANET_DOWNLOAD_URL = (
    "https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-recongition-models/nemo_en_titanet_small.onnx"
)

# Bounded LRU cache (max 500 active calls) so memory never leaks
_MAX_CACHE_ENTRIES = 500
live_call_fluctuations: "OrderedDict[str, Dict[str, Any]]" = OrderedDict()

_NEURAL_LOCK = threading.Lock()
_NEURAL_EXTRACTOR = None
_NEURAL_INIT_TRIED = False
_NEURAL_MODEL_PATH_LOADED = ""
_NEURAL_INIT_ERROR = ""


def _resolve_neural_model_path() -> str:
    env_p = str(os.getenv("NORNIA_VOICE_BIO_MODEL") or "").strip()
    if env_p and os.path.isfile(env_p):
        return env_p
    for cand in (
        DEFAULT_TITANET_MODEL_PATH,
        "/opt/ai-project/backend/models/voice_bio/nemo_en_titanet_small.onnx",
        "/opt/ai-project/backend/models/voice_bio/3dspeaker_speech_eres2net_base_sv_zh-cn_3dspeaker_16k.onnx",
        "/opt/ai-project/backend/models/voice_bio/wespeaker_en_voxceleb_resnet34_LM.onnx",
    ):
        if os.path.isfile(cand):
            return cand
    return DEFAULT_TITANET_MODEL_PATH


def _get_neural_extractor():
    """Lazy-loads sherpa-onnx SpeakerEmbeddingExtractor (TitaNet-Small ONNX) once on CPU."""
    global _NEURAL_EXTRACTOR, _NEURAL_INIT_TRIED, _NEURAL_MODEL_PATH_LOADED, _NEURAL_INIT_ERROR
    if _NEURAL_EXTRACTOR is not None:
        return _NEURAL_EXTRACTOR
    if _NEURAL_INIT_TRIED:
        return None
    with _NEURAL_LOCK:
        if _NEURAL_EXTRACTOR is not None:
            return _NEURAL_EXTRACTOR
        if _NEURAL_INIT_TRIED:
            return None
        _NEURAL_INIT_TRIED = True
        try:
            import sherpa_onnx  # type: ignore
        except Exception as e_imp:
            _NEURAL_INIT_ERROR = f"sherpa-onnx yüklü değil ({e_imp})"
            return None

        model_path = _resolve_neural_model_path()
        if not os.path.isfile(model_path):
            _NEURAL_INIT_ERROR = f"ONNX model dosyası bulunamadı: {model_path}"
            return None

        try:
            cfg = sherpa_onnx.SpeakerEmbeddingExtractorConfig(
                model=model_path,
                num_threads=2,
                provider="cpu",
            )
            ext = sherpa_onnx.SpeakerEmbeddingExtractor(cfg)
            _NEURAL_EXTRACTOR = ext
            _NEURAL_MODEL_PATH_LOADED = model_path
            _NEURAL_INIT_ERROR = ""
            print(f"[VoiceBio] Neural Speaker Extractor loaded: {os.path.basename(model_path)} (dim={ext.dim})")
            return _NEURAL_EXTRACTOR
        except Exception as e_load:
            _NEURAL_INIT_ERROR = f"ONNX model yükleme hatası: {e_load}"
            print(f"[VoiceBio] Neural extractor fallback to Acoustic V2: {e_load}")
            return None


def get_biometrics_engine_info() -> Dict[str, Any]:
    """Reports active speaker verification engine for UI & diagnostics."""
    ext = _get_neural_extractor()
    if ext is not None:
        return {
            "engine": "neural_titanet",
            "engine_label": f"Neural AI ({os.path.basename(_NEURAL_MODEL_PATH_LOADED)})",
            "embedding_dim": int(getattr(ext, "dim", 192)),
            "neural_ready": True,
            "model_path": _NEURAL_MODEL_PATH_LOADED,
        }
    return {
        "engine": "acoustic_v2",
        "engine_label": "Akustik DSP V2 (Pitch F0 + MFCC + Formant)",
        "embedding_dim": 46,
        "neural_ready": False,
        "neural_note": _NEURAL_INIT_ERROR or "TitaNet ONNX modeli opsiyonel olarak kurulabilir.",
    }


def _tenant_clause(col, tenant_id: Optional[str]):
    tid = str(tenant_id or "tenant-default").strip()
    if tid in ("", "default", "tenant-default"):
        return or_(col.in_(["tenant-default", "default"]), col.is_(None))
    return col == tid


def _digits_only(val: Optional[str]) -> str:
    return re.sub(r"\D+", "", str(val or ""))


def _phones_match(phone_a: Optional[str], phone_b: Optional[str]) -> bool:
    a_raw = str(phone_a or "").strip()
    b_raw = str(phone_b or "").strip()
    if not a_raw or not b_raw:
        return False
    if a_raw == b_raw:
        return True
    da = _digits_only(a_raw)
    db = _digits_only(b_raw)
    if not da or not db:
        return False
    if da == db:
        return True
    if len(da) >= 10 and len(db) >= 10 and da[-10:] == db[-10:]:
        return True
    return False


async def _find_contact_by_phone(
    session,
    phone_number: str,
    tenant_id: str = "tenant-default",
) -> Optional[Contact]:
    clean_phone = str(phone_number or "").strip()
    if not clean_phone:
        return None

    stmt = select(Contact).where(
        Contact.phone_number == clean_phone,
        _tenant_clause(Contact.tenant_id, tenant_id),
    )
    contact = (await session.execute(stmt)).scalars().first()
    if contact:
        return contact

    target_digits = _digits_only(clean_phone)
    if not target_digits:
        return None
    suffix = target_digits[-10:] if len(target_digits) >= 10 else target_digits
    stmt_all = select(Contact).where(_tenant_clause(Contact.tenant_id, tenant_id))
    candidates = (await session.execute(stmt_all)).scalars().all()
    for cand in candidates:
        if _phones_match(cand.phone_number, clean_phone):
            return cand
        if suffix and _digits_only(cand.phone_number).endswith(suffix) and len(suffix) >= 7:
            return cand
    return None


# ==============================================================================
# Audio Decoding & DSP Feature Extraction (16 kHz Mono PCM)
# ==============================================================================

def _decode_wav_base64(audio_wav_b64: str) -> Tuple[np.ndarray, int]:
    """Decodes a Base64-encoded PCM WAV into normalized 16 kHz mono float32 samples."""
    raw_b64 = str(audio_wav_b64 or "").strip()
    if "," in raw_b64 and raw_b64.startswith("data:"):
        raw_b64 = raw_b64.split(",", 1)[1]
    if not raw_b64:
        raise HTTPException(status_code=400, detail="Ses verisi boş geldi.")
    try:
        wav_bytes = base64.b64decode(raw_b64)
    except Exception:
        raise HTTPException(status_code=400, detail="Geçersiz Base64 ses verisi.")

    if len(wav_bytes) < 4000:
        raise HTTPException(status_code=400, detail="Ses örneği çok kısa. Müşteri konuşurken en az 2-3 saniye kaydedin.")

    try:
        with wave.open(io.BytesIO(wav_bytes), "rb") as wf:
            n_channels = wf.getnchannels()
            sampwidth = wf.getsampwidth()
            sr = wf.getframerate()
            n_frames = wf.getnframes()
            raw_frames = wf.readframes(n_frames)
    except Exception as e_wav:
        raise HTTPException(status_code=400, detail=f"WAV ses dosyası çözümlenemedi: {e_wav}")

    if sampwidth == 2:
        samples = np.frombuffer(raw_frames, dtype=np.int16).astype(np.float32) / 32768.0
    elif sampwidth == 1:
        samples = (np.frombuffer(raw_frames, dtype=np.uint8).astype(np.float32) - 128.0) / 128.0
    elif sampwidth == 4:
        samples = np.frombuffer(raw_frames, dtype=np.int32).astype(np.float32) / 2147483648.0
    else:
        raise HTTPException(status_code=400, detail=f"Desteklenmeyen PCM bit derinliği: {sampwidth * 8}-bit")

    if n_channels > 1:
        samples = samples.reshape(-1, n_channels).mean(axis=1)

    if sr != 16000 and len(samples) > 0:
        target_len = max(1, int(round(len(samples) * 16000.0 / float(sr))))
        x_old = np.linspace(0.0, 1.0, len(samples), endpoint=False)
        x_new = np.linspace(0.0, 1.0, target_len, endpoint=False)
        samples = np.interp(x_new, x_old, samples).astype(np.float32)
        sr = 16000

    # Cap at 8 seconds for fast CPU latency
    max_len = 16000 * 8
    if len(samples) > max_len:
        samples = samples[:max_len]

    if len(samples) < 16000:  # < 1.0s
        raise HTTPException(status_code=400, detail="Ses örneği doğrulama için çok kısa (en az 1.5 saniye konuşma gerekli).")

    rms = float(np.sqrt(np.mean(samples * samples)))
    if rms < 0.002:
        raise HTTPException(status_code=400, detail="Ses kaydında yeterli konuşma seviyesi algılanamadı.")

    return samples.astype(np.float32), sr


def _extract_pitch_stats_f0(samples: np.ndarray, sr: int = 16000) -> Dict[str, float]:
    """
    YIN fundamental frequency (F0) estimator across voiced frames (65 Hz - 380 Hz).
    Accurately distinguishes male (~90-155 Hz) vs female (~175-270 Hz) and individual pitch ranges.
    """
    frame_len = 512  # 32 ms at 16 kHz
    hop = 160        # 10 ms hop
    tau_min = max(16, int(sr / 380))  # ~42
    tau_max = min(frame_len // 2, int(sr / 65))  # ~246
    if len(samples) < frame_len + tau_max:
        return {"f0_median": 0.0, "f0_p25": 0.0, "f0_p75": 0.0, "voicing_ratio": 0.0}

    n_frames = 1 + (len(samples) - frame_len) // hop
    # Compute overall energy threshold for active speech frames
    frame_energies = np.empty(n_frames, dtype=np.float32)
    for i in range(n_frames):
        seg = samples[i * hop : i * hop + frame_len]
        frame_energies[i] = float(np.mean(seg * seg))
    energy_thresh = max(1e-5, float(np.percentile(frame_energies, 35)) * 0.6)

    f0_vals: List[float] = []
    active_cnt = 0
    W = frame_len // 2

    for i in range(n_frames):
        if frame_energies[i] < energy_thresh:
            continue
        active_cnt += 1
        seg = samples[i * hop : i * hop + frame_len]
        # Remove DC offset
        seg = seg - float(np.mean(seg))

        # Vectorized YIN difference function via FFT autocorrelation:
        # d(tau) = sum_{j=0}^{W-1} (x[j] - x[j+tau])^2
        #        = e0 + e_tau - 2 * r(tau)
        n_fft = 1024
        x1 = np.zeros(n_fft, dtype=np.float64)
        x2 = np.zeros(n_fft, dtype=np.float64)
        x1[:W] = seg[:W]
        x2[:frame_len] = seg[:frame_len]
        r_full = np.fft.irfft(np.conj(np.fft.rfft(x1)) * np.fft.rfft(x2), n=n_fft)
        r = r_full[: tau_max + 1]

        sq = seg.astype(np.float64) ** 2
        cs = np.concatenate(([0.0], np.cumsum(sq)))
        e0 = cs[W] - cs[0]
        taus = np.arange(0, tau_max + 1)
        e_tau = cs[W + taus] - cs[taus]
        d = np.maximum(0.0, e0 + e_tau - 2.0 * r)

        # Cumulative mean normalized difference function (CMNDF)
        cmndf = np.ones(tau_max + 1, dtype=np.float64)
        running = np.cumsum(d[1:])
        valid_r = running > 1e-12
        idx_t = np.arange(1, tau_max + 1)
        cmndf[1:] = np.where(valid_r, d[1:] * idx_t / np.where(valid_r, running, 1.0), 1.0)

        # Find first dip below threshold 0.18 in [tau_min, tau_max]
        sub = cmndf[tau_min : tau_max + 1]
        below = np.where(sub < 0.18)[0]
        if len(below) > 0:
            tau = int(below[0]) + tau_min
            while tau + 1 <= tau_max and cmndf[tau + 1] < cmndf[tau]:
                tau += 1
        else:
            best_rel = int(np.argmin(sub))
            if sub[best_rel] >= 0.28:
                continue
            tau = best_rel + tau_min

        # Parabolic interpolation around tau for sub-sample precision
        if tau_min < tau < tau_max:
            s0, s1, s2 = cmndf[tau - 1], cmndf[tau], cmndf[tau + 1]
            denom = 2.0 * (s0 - 2.0 * s1 + s2)
            if abs(denom) > 1e-9:
                tau_refined = tau + (s0 - s2) / denom
            else:
                tau_refined = float(tau)
        else:
            tau_refined = float(tau)

        if tau_refined > 0:
            f0 = float(sr) / tau_refined
            if 65.0 <= f0 <= 380.0:
                f0_vals.append(f0)

    if len(f0_vals) < 6:
        return {"f0_median": 0.0, "f0_p25": 0.0, "f0_p75": 0.0, "voicing_ratio": 0.0}

    arr = np.array(f0_vals, dtype=np.float64)
    # Trim extreme octave-jump outliers (keep 10th-90th percentile)
    p10, p90 = np.percentile(arr, [10, 90])
    core = arr[(arr >= p10) & (arr <= p90)]
    if len(core) < 4:
        core = arr

    return {
        "f0_median": float(np.median(core)),
        "f0_p25": float(np.percentile(core, 25)),
        "f0_p75": float(np.percentile(core, 75)),
        "voicing_ratio": float(len(f0_vals) / max(1, active_cnt)),
    }


def _extract_acoustic_v2_features(samples: np.ndarray, sr: int = 16000) -> Tuple[List[float], float]:
    """
    Extracts a calibrated 46-dim telephony speaker feature vector from 16 kHz PCM:
      [0..7]   : Pitch & Spectral Shape (f0_med, f0_p25, f0_p75, log2_f0, centroid_hz, rolloff_hz, tilt, voicing_ratio)
      [8..25]  : 18 Telephony MFCC Means (C1..C18, excluding C0 energy, 26 Mel bands 150-3600 Hz)
      [26..37] : 12 Telephony MFCC Stds (C1..C12)
      [38..45] : 8 Delta-MFCC Stds (C1..C8)
    """
    pitch = _extract_pitch_stats_f0(samples, sr=sr)
    f0_med = pitch["f0_median"]
    f0_p25 = pitch["f0_p25"]
    f0_p75 = pitch["f0_p75"]
    voicing = pitch["voicing_ratio"]

    # Pre-emphasis filter to balance vocal tract formants
    pre = np.empty_like(samples)
    pre[0] = samples[0]
    pre[1:] = samples[1:] - 0.97 * samples[:-1]

    frame_len = 400  # 25 ms
    hop = 160        # 10 ms
    n_fft = 512
    n_frames = max(1, 1 + (len(pre) - frame_len) // hop)
    window = np.hamming(frame_len).astype(np.float64)

    # Build 26-band telephony Mel filterbank (150 Hz - 3600 Hz)
    num_mel = 26
    num_ceps = 18  # C1..C18 (exclude C0)
    freqs = np.fft.rfftfreq(n_fft, d=1.0 / sr)
    n_bins = len(freqs)

    def _hz2mel(hz: float) -> float:
        return 2595.0 * math.log10(1.0 + hz / 700.0)

    def _mel2hz(m: float) -> float:
        return 700.0 * (10.0 ** (m / 2595.0) - 1.0)

    mel_pts = np.linspace(_hz2mel(150.0), _hz2mel(3600.0), num_mel + 2)
    hz_pts = np.array([_mel2hz(m) for m in mel_pts])
    bin_pts = np.clip(np.floor((n_fft + 1) * hz_pts / sr).astype(int), 1, n_bins - 1)

    fb = np.zeros((num_mel, n_bins), dtype=np.float64)
    for m in range(num_mel):
        left, center, right = bin_pts[m], max(bin_pts[m] + 1, bin_pts[m + 1]), max(bin_pts[m + 1] + 1, bin_pts[m + 2])
        for k in range(left, min(center + 1, n_bins)):
            fb[m, k] = (k - left) / max(1, center - left)
        for k in range(center, min(right + 1, n_bins)):
            fb[m, k] = (right - k) / max(1, right - center)

    # Type-II DCT matrix for C1..C18 (skipping k=0 energy term)
    k_idx = np.arange(1, num_ceps + 1)[:, None]
    m_idx = np.arange(num_mel)[None, :]
    dct_mat = np.sqrt(2.0 / num_mel) * np.cos(math.pi * k_idx * (m_idx + 0.5) / num_mel)

    # Frame spectra (energy-filtered to voiced speech)
    raw_energies = np.array(
        [float(np.mean(samples[i * hop : i * hop + frame_len] ** 2)) for i in range(n_frames)],
        dtype=np.float64,
    )
    e_cut = max(1e-5, float(np.percentile(raw_energies, 30)) * 0.7)

    mfccs_list = []
    centroids = []
    rolloffs = []
    tilts = []

    band_mask = (freqs >= 150.0) & (freqs <= 3600.0)
    band_freqs = freqs[band_mask]
    low_mask = (freqs >= 150.0) & (freqs <= 900.0)
    high_mask = (freqs >= 1200.0) & (freqs <= 3400.0)

    for i in range(n_frames):
        if raw_energies[i] < e_cut:
            continue
        seg = pre[i * hop : i * hop + frame_len].astype(np.float64) * window
        spec = np.fft.rfft(seg, n=n_fft)
        pow_spec = (spec.real ** 2 + spec.imag ** 2) / n_fft

        mel_e = np.maximum(1e-12, fb @ pow_spec)
        log_mel = np.log(mel_e)
        ceps = dct_mat @ log_mel  # 18-dim (C1..C18)
        mfccs_list.append(ceps)

        bp = pow_spec[band_mask]
        bp_sum = float(np.sum(bp))
        if bp_sum > 1e-12:
            centroids.append(float(np.sum(band_freqs * bp) / bp_sum))
            csum = np.cumsum(bp)
            r_idx = int(np.searchsorted(csum, 0.85 * bp_sum))
            rolloffs.append(float(band_freqs[min(r_idx, len(band_freqs) - 1)]))
            lo_e = float(np.mean(pow_spec[low_mask])) + 1e-12
            hi_e = float(np.mean(pow_spec[high_mask])) + 1e-12
            tilts.append(math.log10(hi_e / lo_e))

    if len(mfccs_list) < 10:
        raise HTTPException(status_code=400, detail="Ses analizinde yeterli konuşma çerçevesi bulunamadı.")

    mfcc_arr = np.vstack(mfccs_list)  # (T, 18)
    mfcc_mean = np.mean(mfcc_arr, axis=0)
    mfcc_std = np.std(mfcc_arr, axis=0)

    # First-order Delta MFCCs
    if len(mfcc_arr) >= 5:
        deltas = (mfcc_arr[2:, :8] - mfcc_arr[:-2, :8]) * 0.5
        delta_std = np.std(deltas, axis=0)
    else:
        delta_std = np.zeros(8, dtype=np.float64)

    log2_f0 = math.log2(f0_med) if f0_med > 20.0 else 0.0
    centroid_med = float(np.median(centroids)) if centroids else 1000.0
    rolloff_med = float(np.median(rolloffs)) if rolloffs else 2200.0
    tilt_med = float(np.median(tilts)) if tilts else -1.0

    vec: List[float] = (
        [f0_med, f0_p25, f0_p75, log2_f0, centroid_med, rolloff_med, tilt_med, voicing]
        + [float(x) for x in mfcc_mean[:18]]
        + [float(x) for x in mfcc_std[:12]]
        + [float(x) for x in delta_std[:8]]
    )
    return vec, f0_med


def _extract_neural_embedding(samples: np.ndarray, sr: int = 16000) -> Optional[List[float]]:
    """Computes L2-normalized neural speaker embedding via sherpa-onnx TitaNet-Small."""
    extractor = _get_neural_extractor()
    if extractor is None:
        return None
    try:
        stream = extractor.create_stream()
        stream.accept_waveform(sample_rate=sr, waveform=samples.astype(np.float32))
        stream.input_finished()
        if not extractor.is_ready(stream):
            return None
        emb = np.array(extractor.compute(stream), dtype=np.float64)
        norm = float(np.linalg.norm(emb))
        if norm <= 1e-9:
            return None
        emb = emb / norm
        return [float(x) for x in emb]
    except Exception as e_inf:
        print(f"[VoiceBio] Neural inference warning: {e_inf}")
        return None


# ==============================================================================
# Calibrated Similarity Scoring (Neural V2 & Acoustic V2)
# ==============================================================================

def _score_neural_v2(
    emb_live: List[float],
    emb_stored: List[float],
    f0_live: float = 0.0,
    f0_stored: float = 0.0,
) -> Tuple[float, float]:
    """
    Calibrated similarity score (0..100%) for TitaNet-Small / WeSpeaker neural embeddings.
    Returns (calibrated_confidence_pct, raw_cosine).
    """
    a = np.array(emb_live, dtype=np.float64)
    b = np.array(emb_stored, dtype=np.float64)
    if len(a) == 0 or len(a) != len(b):
        return 0.0, 0.0
    na = float(np.linalg.norm(a))
    nb = float(np.linalg.norm(b))
    if na <= 1e-9 or nb <= 1e-9:
        return 0.0, 0.0
    c = float(np.dot(a, b) / (na * nb))

    # Piecewise calibrated mapping for TitaNet-Small telephony speech:
    #   Different gender: c ~ -0.10..0.15  ->  0..18%
    #   Different same-gender: c ~ 0.05..0.35 -> 10..48%
    #   Borderline: c ~ 0.35..0.50 -> 48..75%
    #   Same speaker: c ~ 0.50..0.88 -> 75..99.5%
    if c <= 0.15:
        conf = max(0.0, ((c + 0.15) / 0.30) * 18.0)
    elif c <= 0.35:
        conf = 18.0 + ((c - 0.15) / 0.20) * 30.0
    elif c <= 0.50:
        conf = 48.0 + ((c - 0.35) / 0.15) * 27.0
    elif c <= 0.72:
        conf = 75.0 + ((c - 0.50) / 0.22) * 20.0
    else:
        conf = 95.0 + min(1.0, (c - 0.72) / 0.18) * 4.5

    # Auxiliary pitch octave sanity guard (catches opposite-gender spoofing on borderline neural scores)
    if 65.0 <= f0_live <= 380.0 and 65.0 <= f0_stored <= 380.0:
        oct_diff = abs(math.log2(f0_live / f0_stored))
        if oct_diff >= 0.45 and c < 0.64:
            penalty = max(0.32, 1.0 - (oct_diff - 0.40) * 0.95)
            conf *= penalty

    return round(max(0.0, min(99.5, conf)), 1), round(c, 4)


def _score_acoustic_v2(vec_live: List[float], vec_stored: List[float]) -> Tuple[float, Dict[str, float]]:
    """
    Calibrated speaker similarity (0..100%) using standardized Euclidean distance across:
      1. Pitch (F0) octave difference (heavily separates opposite gender & pitch range)
      2. Vocal-tract MFCC (C1..C18) Euclidean + centered cosine distance
      3. Spectral shape (centroid, rolloff, tilt) & dynamic cepstral variance
    Completely avoids positive-vector cosine inflation.
    """
    if len(vec_live) < 46 or len(vec_stored) < 46:
        return 0.0, {}

    a = np.array(vec_live[:46], dtype=np.float64)
    b = np.array(vec_stored[:46], dtype=np.float64)

    # 1. Pitch F0 distance (in octaves; typical same-speaker variation <= 0.12 octaves, male vs female ~ 0.65-0.95 octaves)
    f0_a, f0_b = float(a[0]), float(b[0])
    if 65.0 <= f0_a <= 380.0 and 65.0 <= f0_b <= 380.0:
        oct_diff = abs(math.log2(f0_a / f0_b))
        d_f0 = oct_diff / 0.17
        # Also compare 25th/75th pitch quantiles
        p25_diff = abs(math.log2(max(65.0, a[1]) / max(65.0, b[1]))) / 0.22
        p75_diff = abs(math.log2(max(65.0, a[2]) / max(65.0, b[2]))) / 0.22
        d_pitch = 0.65 * d_f0 + 0.175 * p25_diff + 0.175 * p75_diff
    else:
        oct_diff = 0.0
        d_pitch = 0.75  # mild uncertainty when pitch unavailable

    # 2. MFCC C1..C18 distance (vocal tract geometry)
    m_a, m_b = a[8:26], b[8:26]
    # Typical intra-speaker std on log-Mel DCT MFCCs is ~1.1 for C1..C4 and ~0.65 for C5..C18
    mfcc_scales = np.array(
        [1.4, 1.3, 1.2, 1.1, 0.95, 0.85, 0.80, 0.75, 0.70, 0.68, 0.65, 0.62, 0.60, 0.58, 0.56, 0.55, 0.54, 0.52],
        dtype=np.float64,
    )
    d_mfcc_l2 = float(np.sqrt(np.mean(((m_a - m_b) / mfcc_scales) ** 2)))

    # Centered cosine distance on MFCCs (C1..C18 already oscillate around 0)
    mc_a = m_a - np.mean(m_a)
    mc_b = m_b - np.mean(m_b)
    na_m = float(np.linalg.norm(mc_a))
    nb_m = float(np.linalg.norm(mc_b))
    mfcc_cos = float(np.dot(mc_a, mc_b) / (na_m * nb_m)) if (na_m > 1e-6 and nb_m > 1e-6) else 0.0
    d_mfcc_cos = max(0.0, (1.0 - mfcc_cos) / 0.16)
    d_mfcc = 0.60 * d_mfcc_l2 + 0.40 * d_mfcc_cos

    # 3. Spectral shape (centroid, rolloff, tilt) & dynamic stds
    d_cent = abs(a[4] - b[4]) / 260.0
    d_roll = abs(a[5] - b[5]) / 380.0
    d_tilt = abs(a[6] - b[6]) / 0.35
    d_mstd = float(np.sqrt(np.mean(((a[26:38] - b[26:38]) / 0.55) ** 2)))
    d_dstd = float(np.sqrt(np.mean(((a[38:46] - b[38:46]) / 0.28) ** 2)))
    d_spec = 0.28 * d_cent + 0.22 * d_roll + 0.20 * d_tilt + 0.18 * d_mstd + 0.12 * d_dstd

    combined_d = math.sqrt(0.46 * (d_mfcc ** 2) + 0.36 * (d_pitch ** 2) + 0.18 * (d_spec ** 2))
    conf = 100.0 * math.exp(-0.29 * (combined_d ** 1.65))

    # Hard physiological cap for extreme pitch divergence (e.g. male ~120 Hz vs female ~220 Hz)
    if oct_diff >= 0.48:
        cap = max(12.0, 48.0 - (oct_diff - 0.48) * 60.0)
        conf = min(conf, cap)

    return round(max(0.0, min(98.5, conf)), 1), {
        "d_pitch": round(float(d_pitch), 3),
        "d_mfcc": round(float(d_mfcc), 3),
        "d_spec": round(float(d_spec), 3),
        "oct_diff": round(float(oct_diff), 3),
        "mfcc_cos": round(float(mfcc_cos), 3),
    }


def _parse_stored_voiceprint(vp: str) -> Dict[str, Any]:
    """Parses stored voiceprint string into version, signature, f0_hz, and float vector."""
    raw = str(vp or "").strip()
    if not raw:
        return {"version": "none", "vec": [], "f0_hz": 0.0}
    if raw.startswith("NEURAL_V2:"):
        parts = raw.split(":", 3)
        if len(parts) == 4:
            return {
                "version": "NEURAL_V2",
                "sig": parts[1],
                "f0_hz": float(parts[2] or 0.0),
                "vec": [float(x) for x in parts[3].split(",") if x],
            }
    if raw.startswith("ACOUSTIC_V2:"):
        parts = raw.split(":", 3)
        if len(parts) == 4:
            return {
                "version": "ACOUSTIC_V2",
                "sig": parts[1],
                "f0_hz": float(parts[2] or 0.0),
                "vec": [float(x) for x in parts[3].split(",") if x],
            }
    if raw.startswith("EMB_V1:"):
        parts = raw.split(":", 2)
        return {
            "version": "EMB_V1",
            "sig": parts[1] if len(parts) > 1 else "",
            "f0_hz": 0.0,
            "vec": [float(x) for x in parts[2].split(",") if x] if len(parts) == 3 else [],
        }
    return {"version": "LEGACY_PROFILE", "vec": [], "f0_hz": 0.0}


# ==============================================================================
# Public Service API
# ==============================================================================

async def get_voiceprint_status(
    phone_number: str,
    settings: dict,
    tenant_id: str = "tenant-default",
) -> dict:
    """Fast lookup of whether a caller has an enrolled contact & V2 biometric voiceprint."""
    enabled = bool((settings or {}).get("enabled", True))
    threshold = float((settings or {}).get("deepfake_threshold", 80))
    eng = get_biometrics_engine_info()
    if not enabled:
        return {
            "enabled": False,
            "contact_found": False,
            "has_voiceprint": False,
            "has_acoustic_vector": False,
            "needs_reenroll": False,
            "deepfake_threshold": threshold,
            "engine_info": eng,
        }

    async with AsyncSessionLocal() as session:
        contact = await _find_contact_by_phone(session, phone_number, tenant_id=tenant_id)
        if not contact:
            return {
                "enabled": True,
                "contact_found": False,
                "has_voiceprint": False,
                "has_acoustic_vector": False,
                "needs_reenroll": False,
                "caller_number": phone_number,
                "contact_name": "",
                "deepfake_threshold": threshold,
                "engine_info": eng,
            }

        vp = str(contact.voiceprint or "").strip()
        parsed = _parse_stored_voiceprint(vp)
        ver = parsed["version"]
        is_v2 = ver in ("NEURAL_V2", "ACOUSTIC_V2")
        # If Neural engine was newly installed on server while contact has ACOUSTIC_V2, suggest upgrade on re-enroll
        needs_reenroll = bool(vp) and not is_v2
        contact_name = f"{contact.first_name or ''} {contact.last_name or ''}".strip() or contact.phone_number
        return {
            "enabled": True,
            "contact_found": True,
            "contact_id": contact.id,
            "contact_phone": contact.phone_number,
            "contact_name": contact_name,
            "caller_number": phone_number,
            "has_voiceprint": bool(vp),
            "has_acoustic_vector": is_v2,
            "voiceprint_version": ver,
            "needs_reenroll": needs_reenroll,
            "enrolled_f0_hz": round(parsed.get("f0_hz") or 0.0, 1),
            "deepfake_threshold": threshold,
            "engine_info": eng,
        }


async def register_voiceprint(
    phone_number: str,
    tenant_id: str = "tenant-default",
    acoustic_embedding: Optional[List[float]] = None,
    audio_wav_b64: Optional[str] = None,
) -> dict:
    """Enrolls a tenant-scoped contact voiceprint signature in PostgreSQL using real 16 kHz PCM audio."""
    async with AsyncSessionLocal() as session:
        contact = await _find_contact_by_phone(session, phone_number, tenant_id=tenant_id)
        if not contact:
            raise HTTPException(
                status_code=404,
                detail="Bu numara rehberde kayıtlı değil. Önce kişiyi rehbere ekleyin.",
            )

        salt_key = (os.getenv("NORNIA_SESSION_SECRET") or "nornia-voice-bio-key").encode("utf-8")
        engine_used = "profile"
        f0_hz = 0.0

        if audio_wav_b64:
            samples, sr = _decode_wav_base64(audio_wav_b64)
            pitch_info = _extract_pitch_stats_f0(samples, sr=sr)
            f0_hz = float(pitch_info.get("f0_median") or 0.0)

            neural_vec = _extract_neural_embedding(samples, sr=sr)
            if neural_vec and len(neural_vec) >= 64:
                vec_str = ",".join(f"{float(x):.6f}" for x in neural_vec)
                sig = hmac.new(salt_key, vec_str.encode("utf-8"), hashlib.sha256).hexdigest()
                contact.voiceprint = f"NEURAL_V2:{sig}:{f0_hz:.1f}:{vec_str}"
                engine_used = "NEURAL_V2"
            else:
                ac_vec, f0_hz = _extract_acoustic_v2_features(samples, sr=sr)
                vec_str = ",".join(f"{float(x):.5f}" for x in ac_vec)
                sig = hmac.new(salt_key, vec_str.encode("utf-8"), hashlib.sha256).hexdigest()
                contact.voiceprint = f"ACOUSTIC_V2:{sig}:{f0_hz:.1f}:{vec_str}"
                engine_used = "ACOUSTIC_V2"
            has_vec = True
        elif acoustic_embedding and isinstance(acoustic_embedding, list) and len(acoustic_embedding) >= 16:
            # Legacy fallback only if an older client sends raw embedding without WAV
            emb_str = ",".join(f"{float(x):.6f}" for x in acoustic_embedding[:128])
            sig = hmac.new(salt_key, emb_str.encode("utf-8"), hashlib.sha256).hexdigest()
            contact.voiceprint = f"EMB_V1:{sig}:{emb_str}"
            engine_used = "EMB_V1"
            has_vec = True
        else:
            raw_sig = f"vp:{tenant_id}:{contact.id}:{contact.phone_number}:{datetime.datetime.utcnow().date().isoformat()}"
            sig = hmac.new(salt_key, raw_sig.encode("utf-8"), hashlib.sha256).hexdigest()
            contact.voiceprint = f"PROFILE_V1:{sig}"
            has_vec = False

        await session.commit()
        contact_name = f"{contact.first_name or ''} {contact.last_name or ''}".strip() or contact.phone_number
        eng_label = (
            "Neural TitaNet-Small AI"
            if engine_used == "NEURAL_V2"
            else ("Akustik DSP V2 (Pitch + MFCC)" if engine_used == "ACOUSTIC_V2" else "Profil")
        )

        return {
            "status": "success",
            "message": f"Müşterinin biyometrik ses izi ({eng_label}) güvenli şekilde kaydedildi.",
            "phone_number": contact.phone_number,
            "contact_name": contact_name,
            "voiceprint_hash": sig[:16] + "...",
            "voiceprint_version": engine_used,
            "enrolled_f0_hz": round(f0_hz, 1),
            "has_acoustic_vector": has_vec,
            "engine_info": get_biometrics_engine_info(),
        }


async def delete_voiceprint(
    phone_number: str,
    tenant_id: str = "tenant-default",
) -> dict:
    """Removes a contact's enrolled voiceprint using flexible tenant-scoped phone matching."""
    async with AsyncSessionLocal() as session:
        contact = await _find_contact_by_phone(session, phone_number, tenant_id=tenant_id)
        if not contact:
            raise HTTPException(status_code=404, detail="Kişi bulunamadı.")
        contact.voiceprint = None
        await session.commit()
    return {"status": "success", "message": "Ses izi silindi."}


async def analyze_live_call(
    call_id: str,
    caller_number: str,
    settings: dict,
    tenant_id: str = "tenant-default",
    live_embedding: Optional[List[float]] = None,
    audio_wav_b64: Optional[str] = None,
    spoof_score: Optional[float] = None,
) -> dict:
    """
    Evaluates a live call's 16 kHz PCM WAV audio against the contact's enrolled V2 voiceprint.
    - Returns 4 clear states: verified (>=75%), low_confidence (50-74.9%), mismatch (<50%), deepfake_alarm.
    - Flags legacy EMB_V1 voiceprints as `reenroll_required` so inaccurate legacy vectors are never trusted.
    """
    if not settings.get("enabled", True):
        return {"enabled": False, "status": "disabled"}

    async with AsyncSessionLocal() as session:
        contact = await _find_contact_by_phone(session, caller_number, tenant_id=tenant_id)

        if not contact or not contact.voiceprint:
            return {
                "enabled": True,
                "status": "unknown",
                "contact_found": bool(contact),
                "caller_number": caller_number,
                "match_confidence": 0.0,
                "deepfake_risk": 0.0,
                "reason": "Kişi için kayıtlı ses izi bulunamadı.",
            }

        matched_name = f"{contact.first_name or ''} {contact.last_name or ''}".strip() or caller_number
        threshold = float(settings.get("deepfake_threshold", 80))
        stored = _parse_stored_voiceprint(str(contact.voiceprint or ""))
        ver = stored["version"]

        # Legacy V1 voiceprint cannot be accurately compared -> instruct 1-click re-enrollment
        if ver in ("EMB_V1", "LEGACY_PROFILE") and (audio_wav_b64 or live_embedding):
            return {
                "enabled": True,
                "status": "reenroll_required",
                "needs_reenroll": True,
                "contact_found": True,
                "has_acoustic_vector": False,
                "caller_number": caller_number,
                "matched_name": matched_name,
                "match_confidence": 0.0,
                "deepfake_risk": 0.0,
                "reason": "Bu kişi eski sürüm (V1) ses izine sahip. Yeni nesil yüksek doğruluklu motor için 'Ses İzini Yenile' ile sesi bir kez yeniden kaydedin.",
                "engine_info": get_biometrics_engine_info(),
            }

        if audio_wav_b64 and ver in ("NEURAL_V2", "ACOUSTIC_V2"):
            samples, sr = _decode_wav_base64(audio_wav_b64)
            pitch_live = _extract_pitch_stats_f0(samples, sr=sr)
            f0_live = float(pitch_live.get("f0_median") or 0.0)
            f0_stored = float(stored.get("f0_hz") or 0.0)
            diagnostics: Dict[str, Any] = {
                "enrolled_f0_hz": round(f0_stored, 1),
                "live_f0_hz": round(f0_live, 1),
                "voiceprint_version": ver,
            }

            if ver == "NEURAL_V2":
                live_neural = _extract_neural_embedding(samples, sr=sr)
                if not live_neural:
                    return {
                        "enabled": True,
                        "status": "reenroll_required",
                        "needs_reenroll": True,
                        "contact_found": True,
                        "has_acoustic_vector": False,
                        "caller_number": caller_number,
                        "matched_name": matched_name,
                        "match_confidence": 0.0,
                        "deepfake_risk": 0.0,
                        "reason": "Neural ONNX modeli şu an sunucuda yüklü değil. Ses izini mevcut motorla yenileyin veya ONNX modelini kurun.",
                        "engine_info": get_biometrics_engine_info(),
                    }
                conf, raw_cos = _score_neural_v2(live_neural, stored["vec"], f0_live=f0_live, f0_stored=f0_stored)
                diagnostics["raw_cosine"] = raw_cos
                diagnostics["engine"] = "Neural TitaNet-Small"
            else:
                live_ac, f0_live = _extract_acoustic_v2_features(samples, sr=sr)
                diagnostics["live_f0_hz"] = round(f0_live, 1)
                conf, ac_diag = _score_acoustic_v2(live_ac, stored["vec"])
                diagnostics.update(ac_diag)
                diagnostics["engine"] = "Akustik DSP V2"

            risk = round(max(0.0, min(100.0, float(spoof_score or 0.0))), 1)

            if risk >= threshold:
                status = "deepfake_alarm"
                reason = f"Akustik anti-spoofing analizi yüksek sentetik ses riski tespit etti (%{risk})."
                if settings.get("auto_blacklist", False):
                    stmt_black = select(BlacklistItem).where(
                        BlacklistItem.type == "phone",
                        BlacklistItem.value == caller_number,
                        _tenant_clause(BlacklistItem.tenant_id, tenant_id),
                    )
                    existing_bl = (await session.execute(stmt_black)).scalars().first()
                    if not existing_bl:
                        session.add(
                            BlacklistItem(
                                tenant_id=tenant_id,
                                type="phone",
                                value=caller_number,
                                reason=f"Akustik Deepfake Risk Alarmı (%{risk})",
                            )
                        )
                        await session.commit()
            elif conf >= 75.0:
                status = "verified"
                reason = f"Biyometrik ses izi doğrulandı (Benzerlik: %{conf} • {diagnostics['engine']})."
            elif conf >= 50.0:
                status = "low_confidence"
                reason = f"Ses benzerliği sınırda (%{conf}). İkincil kimlik doğrulaması (SMS/kimlik sorusu) önerilir."
            else:
                status = "mismatch"
                pitch_note = ""
                if f0_stored >= 65 and f0_live >= 65 and abs(math.log2(f0_live / f0_stored)) >= 0.40:
                    pitch_note = f" (Ses tonu belirgin farklı: kayıtlı {round(f0_stored)} Hz vs canlı {round(f0_live)} Hz)"
                reason = f"Farklı konuşmacı tespit edildi! Ses izi eşleşmedi (Benzerlik: %{conf}){pitch_note}."

            result_obj = {
                "enabled": True,
                "status": status,
                "contact_found": True,
                "has_acoustic_vector": True,
                "caller_number": caller_number,
                "matched_name": matched_name,
                "match_confidence": conf,
                "deepfake_risk": risk,
                "reason": reason,
                "diagnostics": diagnostics,
                "engine_info": get_biometrics_engine_info(),
            }
            if call_id:
                live_call_fluctuations[call_id] = result_obj
                live_call_fluctuations.move_to_end(call_id)
                while len(live_call_fluctuations) > _MAX_CACHE_ENTRIES:
                    live_call_fluctuations.popitem(last=False)
            return result_obj

        if call_id and call_id in live_call_fluctuations:
            return live_call_fluctuations[call_id]

        is_v2 = ver in ("NEURAL_V2", "ACOUSTIC_V2")
        return {
            "enabled": True,
            "status": "enrolled_awaiting_audio" if is_v2 else "reenroll_required",
            "needs_reenroll": not is_v2,
            "contact_found": True,
            "has_acoustic_vector": is_v2,
            "caller_number": caller_number,
            "matched_name": matched_name,
            "match_confidence": 0.0,
            "deepfake_risk": 0.0,
            "reason": (
                "Kayıtlı biyometrik ses izi mevcut; doğrulamak için 'Canlı Ses Doğrula' butonunu kullanın."
                if is_v2
                else "Eski sürüm ses izi mevcut; yeni nesil biyometrik doğrulama için ses izini yenileyin."
            ),
            "engine_info": get_biometrics_engine_info(),
        }
