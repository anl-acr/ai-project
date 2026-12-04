"""
Ahenk Cep (ozgurguler/ahenk-cep-tr) Local CPU Turkish TTS Service
=================================================================
8.6M parameter (~34 MB) Turkish neural TTS running 100% locally on CPU
with built-in Turkish text normalization (trnorm) and 7 speaking styles.
License: CC-BY-4.0 (Özgür Güler / Ahenk project).
"""

from __future__ import annotations

import asyncio
import gc
import importlib.util
import io
import os
import re
import threading
import urllib.request
import wave
from typing import Any, Dict, Optional, Tuple

AHENK_HF_BASE = "https://huggingface.co/ozgurguler/ahenk-cep-tr/resolve/main"
AHENK_REQUIRED_FILES = ("ahenk_cep.py", "config.json", "student.pt", "decoder.pt")
AHENK_STYLES = (
    "neutral",
    "calm",
    "cheerful",
    "empathetic",
    "sad",
    "angry",
    "surprised",
)

_MODEL_LOCK = threading.Lock()
_ASYNC_LOCK = asyncio.Lock()
_CACHED_TTS: Any = None
_CACHED_MODEL_DIR: str = ""


def resolve_ahenk_model_dir() -> str:
    """Resolve persistent local directory for Ahenk Cep weights & inference script."""
    env_dir = str(os.getenv("AHENK_MODEL_DIR") or "").strip()
    if env_dir:
        return env_dir

    prod_dir = "/opt/ai-project/models/ahenk-cep-tr"
    if os.path.isdir(prod_dir) or os.path.isdir("/opt/ai-project"):
        return prod_dir

    repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
    return os.path.join(repo_root, "models", "ahenk-cep-tr")


def resolve_ahenk_style(voice_or_model: str = "", tone: str = "normal") -> str:
    """Map model string (e.g. 'ahenk-cep-calm') or Nornia tone to a valid Ahenk Cep style."""
    raw = str(voice_or_model or "").strip().lower()
    for st in AHENK_STYLES:
        if raw == st or raw.endswith(f"-{st}") or raw.endswith(f"_{st}") or f"({st})" in raw:
            return st
    if "neşe" in raw or "nese" in raw or "happy" in raw:
        return "cheerful"
    if "sakin" in raw:
        return "calm"
    if "empat" in raw:
        return "empathetic"
    if "üzgün" in raw or "uzgun" in raw:
        return "sad"
    if "kızgın" in raw or "kizgin" in raw:
        return "angry"
    if "şaşır" in raw or "sasir" in raw:
        return "surprised"

    tone_lower = str(tone or "normal").strip().lower()
    if tone_lower == "calm":
        return "calm"
    if tone_lower in ("attractive", "cheerful", "happy"):
        return "cheerful"
    if tone_lower == "empathetic":
        return "empathetic"
    return "neutral"


def get_ahenk_tts_status() -> Dict[str, Any]:
    """Lightweight status probe (does NOT import heavy torch into memory)."""
    model_dir = resolve_ahenk_model_dir()
    required_pkgs = ("torch", "ema_lightning", "trnorm", "numpy")
    missing_pkgs = [p for p in required_pkgs if importlib.util.find_spec(p) is None]

    missing_files = []
    for fname in AHENK_REQUIRED_FILES:
        fp = os.path.join(model_dir, fname)
        if not os.path.isfile(fp) or os.path.getsize(fp) < 100:
            missing_files.append(fname)

    packages_ok = len(missing_pkgs) == 0
    models_ok = len(missing_files) == 0
    return {
        "installed": packages_ok and models_ok,
        "packages_ok": packages_ok,
        "models_ok": models_ok,
        "model_dir": model_dir,
        "missing_packages": missing_pkgs,
        "missing_files": missing_files,
        "styles": list(AHENK_STYLES),
        "install_command": "cd /opt/ai-project && sudo bash scripts/install_ahenk_tts.sh",
    }


def ensure_ahenk_model_files(model_dir: Optional[str] = None) -> str:
    """Ensure Ahenk Cep files (~34 MB total) exist locally; download missing ones from Hugging Face."""
    target_dir = model_dir or resolve_ahenk_model_dir()
    os.makedirs(target_dir, exist_ok=True)
    for fname in AHENK_REQUIRED_FILES:
        fp = os.path.join(target_dir, fname)
        if os.path.isfile(fp) and os.path.getsize(fp) >= 100:
            continue
        url = f"{AHENK_HF_BASE}/{fname}"
        tmp_fp = f"{fp}.part"
        req = urllib.request.Request(url, headers={"User-Agent": "Nornia-Ahenk-TTS/1.0"})
        with urllib.request.urlopen(req, timeout=120) as resp, open(tmp_fp, "wb") as out:
            while True:
                chunk = resp.read(1024 * 256)
                if not chunk:
                    break
                out.write(chunk)
        os.replace(tmp_fp, fp)
    return target_dir


def _load_ahenk_module(model_dir: str):
    script_path = os.path.join(model_dir, "ahenk_cep.py")
    spec = importlib.util.spec_from_file_location("nornia_ahenk_cep_runtime", script_path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"ahenk_cep.py yüklenemedi: {script_path}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _pcm_float_to_wav_bytes(audio_array: Any, sample_rate: int = 48000) -> bytes:
    """Convert float32 waveform (-1..1) to standard 16-bit mono RIFF WAV bytes."""
    import numpy as np

    arr = np.asarray(audio_array, dtype=np.float32)
    if arr.ndim > 1:
        arr = arr.reshape(-1)
    arr = np.nan_to_num(arr, nan=0.0, posinf=1.0, neginf=-1.0)
    peak = float(np.max(np.abs(arr))) if arr.size else 0.0
    if peak > 1.0:
        arr = arr / peak
    pcm16 = np.clip(arr * 32767.0, -32768.0, 32767.0).astype("<i2")

    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(int(sample_rate or 48000))
        wf.writeframes(pcm16.tobytes())
    return buf.getvalue()


def _synthesize_ahenk_sync(
    text: str,
    style: str,
    speed: float,
    max_cpu_threads: int,
    auto_unload_ram: bool,
    allow_auto_download: bool,
) -> bytes:
    global _CACHED_TTS, _CACHED_MODEL_DIR

    status = get_ahenk_tts_status()
    if not status["packages_ok"]:
        missing_str = ", ".join(status["missing_packages"])
        raise RuntimeError(
            f"Ahenk Cep Python paketleri eksik ({missing_str}). "
            f"Sunucuda şu komutu çalıştırın: {status['install_command']}"
        )

    model_dir = status["model_dir"]
    if not status["models_ok"]:
        if allow_auto_download:
            ensure_ahenk_model_files(model_dir)
        else:
            missing_f = ", ".join(status["missing_files"])
            raise RuntimeError(
                f"Ahenk Cep model dosyaları bulunamadı ({missing_f} @ {model_dir}). "
                f"Sunucuda şu komutu çalıştırın: {status['install_command']}"
            )

    import torch

    threads = max(1, min(8, int(max_cpu_threads or 2)))
    try:
        torch.set_num_threads(threads)
    except Exception:
        pass

    with _MODEL_LOCK:
        tts = _CACHED_TTS if (_CACHED_TTS is not None and _CACHED_MODEL_DIR == model_dir) else None
        if tts is None:
            mod = _load_ahenk_module(model_dir)
            student_pt = os.path.join(model_dir, "student.pt")
            decoder_pt = os.path.join(model_dir, "decoder.pt")
            tts = mod.AhenkCep(student_pt, decoder_pt, device="cpu")
            if not auto_unload_ram:
                _CACHED_TTS = tts
                _CACHED_MODEL_DIR = model_dir

        try:
            audio, sr = tts.say(
                text,
                style=style,
                steps=16,
                cfg=2.0,
                speed=max(0.7, min(1.4, float(speed or 1.0))),
                seed=0,
            )
            wav_bytes = _pcm_float_to_wav_bytes(audio, int(sr or 48000))
        finally:
            if auto_unload_ram:
                _CACHED_TTS = None
                _CACHED_MODEL_DIR = ""
                del tts
                gc.collect()

    return wav_bytes


async def synthesize_ahenk_wav_bytes_async(
    text: str,
    voice_or_model: str = "ahenk-cep-neutral",
    tone: str = "normal",
    speaking_rate: float = 1.0,
    max_cpu_threads: int = 2,
    auto_unload_ram: bool = True,
    allow_auto_download: bool = False,
) -> bytes:
    """Async CPU-safe wrapper that generates 48 kHz RIFF WAV bytes via Ahenk Cep."""
    clean_text = re.sub(r"\s+", " ", str(text or "").strip())
    if not clean_text:
        return b""

    style = resolve_ahenk_style(voice_or_model, tone)
    async with _ASYNC_LOCK:
        return await asyncio.to_thread(
            _synthesize_ahenk_sync,
            clean_text,
            style,
            float(speaking_rate or 1.0),
            int(max_cpu_threads or 2),
            bool(auto_unload_ram),
            bool(allow_auto_download),
        )
