#!/usr/bin/env python3
"""
Step 1 (Audio-First Lock): Synthesize ALL atomic per-beat TR/EN MP3s FIRST,
measure exact millisecond duration of every single beat, and write `beats_timing.json`
so the live recorder records EACH UI action for the EXACT spoken duration (0ms drift!).
"""
from __future__ import annotations
import argparse
import asyncio
import json
import os
import re
import sys
from pathlib import Path

SCRATCH_PYDEPS = "/Users/anilacar/.gemini/antigravity/brain/dea7efc9-075a-4b80-a53a-325b5bbfdfa9/scratch/video_demo/pydeps"
if os.path.isdir(SCRATCH_PYDEPS) and SCRATCH_PYDEPS not in sys.path:
    sys.path.insert(0, SCRATCH_PYDEPS)

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

import edge_tts
from render_studio_videos import probe_duration_sec

SCRIPTS_V2 = SCRIPT_DIR / "app_training_scripts_v2.json"
V2_ROOT = Path("/Users/anilacar/.gemini/antigravity/brain/dea7efc9-075a-4b80-a53a-325b5bbfdfa9/scratch/app_training_v2")

TR_PRONUNCIATION = {
    "KVKK": "Ka Ve Kaa Kaa",
    "2FA": "iki adımlı doğrulama",
    "SIP": "Sip",
    "WebRTC": "Web R T C",
    "WebHID": "Web H I D",
    "DTMF": "D T M F",
    "ACW": "Ey Ci Vi",
    "CallKit": "Kol Kit",
    "VoIP": "Voip",
    "CRM": "C R M",
    "IVR": "İ V R",
    "PiP": "P i P",
    "QR": "Kü Ar",
    "SOS": "S O S",
    "IP": "Ay Pi",
    "iOS": "Ay O Es",
    "macOS": "Mek O Es",
    "AI": "yapay zeka",
    "Wallboard": "Volbord",
    "Magic Link": "Kolay Giriş Linki",
}


def apply_pron(text: str, lang: str) -> str:
    out = str(text or "")
    if lang == "tr":
        for term, spoken in TR_PRONUNCIATION.items():
            if " " in term:
                out = re.sub(re.escape(term), spoken, out)
            else:
                out = re.sub(rf"\b{re.escape(term)}\b", spoken, out)
    else:
        out = re.sub(r"\bKVKK\b", "K V K K", out)
    return out


async def synth_all(specs: dict, lang: str) -> dict:
    voice = "tr-TR-EmelNeural" if lang == "tr" else "en-US-JennyNeural"
    # Natural calm conversational rate (+1% for TR instead of rushed +4%)
    rate = "+1%" if lang == "tr" else "+0%"
    audio_root = V2_ROOT / "audio" / lang
    audio_root.mkdir(parents=True, exist_ok=True)

    sem = asyncio.Semaphore(5)
    jobs = []
    for slug, spec in specs.items():
        if lang not in spec:
            continue
        for ch in spec[lang]["chapters"]:
            for beat in ch["beats"]:
                jobs.append((slug, ch["id"], beat))

    async def _run(slug: str, ch_id: str, beat: dict):
        slug_dir = audio_root / slug
        slug_dir.mkdir(parents=True, exist_ok=True)
        mp3 = slug_dir / f"{beat['id']}.mp3"
        spoken = apply_pron(beat["narration"], lang)
        async with sem:
            for attempt in range(3):
                try:
                    comm = edge_tts.Communicate(spoken, voice=voice, rate=rate)
                    await comm.save(str(mp3))
                    break
                except Exception:
                    if attempt == 2:
                        raise
                    await asyncio.sleep(1.0 + attempt)
        dur = probe_duration_sec(mp3)
        return slug, ch_id, beat["id"], str(mp3), dur

    results = await asyncio.gather(*[_run(s, c, b) for s, c, b in jobs])
    timing: dict = {}
    for slug, ch_id, bid, mp3_path, dur in results:
        timing.setdefault(slug, {})[bid] = {
            "chapter_id": ch_id,
            "mp3": mp3_path,
            "dur_sec": round(dur, 3),
            "dur_ms": int(round(dur * 1000)),
        }
    return timing


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--lang", default="tr")
    args = ap.parse_args()

    specs = json.loads(SCRIPTS_V2.read_text(encoding="utf-8"))
    timing = asyncio.run(synth_all(specs, args.lang))
    out_json = V2_ROOT / f"beats_timing_{args.lang}.json"
    out_json.parent.mkdir(parents=True, exist_ok=True)
    out_json.write_text(json.dumps(timing, ensure_ascii=False, indent=2), encoding="utf-8")
    for slug, beats in timing.items():
        total_s = sum(b["dur_sec"] + 0.25 for b in beats.values())
        print(f"  [AUDIO READY] {slug} ({args.lang.upper()}): {len(beats)} beats, ~{int(total_s)//60:02d}:{int(total_s)%60:02d}")
    print(f"Saved timing map -> {out_json}")


if __name__ == "__main__":
    main()
