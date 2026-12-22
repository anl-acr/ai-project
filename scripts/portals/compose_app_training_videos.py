#!/usr/bin/env python3
"""
Nornia Uygulama Eğitim Videoları — Çok Sahnelli Stüdyo Birleştirici (TR & EN)
=============================================================================
`record_app_training_videos.mjs` tarafından kaydedilen canlı klipleri alır,
`app_training_scripts.json` içindeki tüm sahneler için:
  - Türkçe: tr-TR-EmelNeural (+4%), KVKK -> "Ka Ve Kaa Kaa" + teknik telaffuz sözlüğü
  - İngilizce: en-US-JennyNeural (+2%)
seslendirmesini üretir, her canlı sahneyi ses süresiyle birebir senkronize eder,
üst adım rozeti + alt sinema altyazısı + ilerleme çubuğu + açılış/kapanış kartı ekler,
`docs/videos/<lang>/<slug>.mp4` dosyasını ve tıklanabilir bölüm zaman damgalarını
(`chapters`) JSON olarak dışa aktarır.

Kullanım:
  backend/venv/bin/python3 scripts/portals/compose_app_training_videos.py --lang tr
"""

from __future__ import annotations
import argparse
import asyncio
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

SCRATCH_PYDEPS = "/Users/anilacar/.gemini/antigravity/brain/dea7efc9-075a-4b80-a53a-325b5bbfdfa9/scratch/video_demo/pydeps"
if os.path.isdir(SCRATCH_PYDEPS) and SCRATCH_PYDEPS not in sys.path:
    sys.path.insert(0, SCRATCH_PYDEPS)

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

import edge_tts

from render_studio_videos import (
    CONFIG,
    FFMPEG,
    FPS,
    HEIGHT,
    SCENE_PAUSE_SEC,
    VIDEOS_ROOT,
    WIDTH,
    draw_hud_overlay,
    probe_duration_sec,
    render_intro_plate,
    render_motion_segment,
    render_summary_or_outro_plate,
)
from compose_live_bilingual import overlay_live_clip

SCRIPTS_PATH = SCRIPT_DIR / "app_training_scripts.json"
LIVE_OUT_ROOT = Path("/Users/anilacar/.gemini/antigravity/brain/dea7efc9-075a-4b80-a53a-325b5bbfdfa9/scratch/app_training_live")
META_OUT_PATH = LIVE_OUT_ROOT / "composed_metadata.json"

# Strict pronunciation rules (preserving user-approved KVKK -> "Ka Ve Kaa Kaa")
TR_EXTRA_PRONUNCIATION = {
    "KVKK": "Ka Ve Kaa Kaa",
    "2FA": "iki adımlı doğrulama",
    "SIP": "Sip",
    "WebRTC": "Web R T C",
    "WebHID": "Web H I D",
    "DTMF": "D T M F",
    "ACW": "A C W",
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
    "JSON": "Ceyson",
    "AI": "yapay zeka",
    "Wallboard": "Volbord",
    "Magic Link": "Kolay Giriş Linki",
    "Sleep/Wake": "uyku ve uyanma",
}


def apply_app_pronunciation(text: str, lang: str) -> str:
    out = str(text or "")
    if lang == "tr":
        # Multi-word phrases first, then single tokens
        for term, spoken in TR_EXTRA_PRONUNCIATION.items():
            if " " in term or "/" in term:
                out = re.sub(re.escape(term), spoken, out)
            else:
                out = re.sub(rf"\b{re.escape(term)}\b", spoken, out)
    else:
        out = re.sub(r"\bKVKK\b", "K V K K", out)
    return out


async def synth_all_scenes(scenes: list[dict], lang: str, audio_dir: Path) -> list[tuple[Path, float]]:
    cfg_lang = (CONFIG.get("languages") or {}).get(lang) or {}
    voice = cfg_lang.get("voice") or ("tr-TR-EmelNeural" if lang == "tr" else "en-US-JennyNeural")
    rate = cfg_lang.get("rate") or ("+4%" if lang == "tr" else "+2%")

    sem = asyncio.Semaphore(4)

    async def _one(idx: int, sc: dict) -> tuple[int, Path, float]:
        mp3 = audio_dir / f"sc_{idx:02d}_{sc['id']}.mp3"
        spoken = apply_app_pronunciation(sc["narration"], lang)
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
        return idx, mp3, dur

    results = await asyncio.gather(*[_one(i, sc) for i, sc in enumerate(scenes)])
    results.sort(key=lambda x: x[0])
    return [(mp3, dur) for _, mp3, dur in results]


def fmt_mmss(sec: float) -> str:
    s = max(0, int(round(sec)))
    return f"{s // 60:02d}:{s % 60:02d}"


def compose_app_video(slug: str, spec: dict, lang: str) -> dict:
    script_lang = spec[lang]
    scenes = script_lang["scenes"]
    live_dir = LIVE_OUT_ROOT / slug
    out_dir = VIDEOS_ROOT / lang
    out_dir.mkdir(parents=True, exist_ok=True)
    out_mp4 = out_dir / f"{slug}.mp4"

    bg_thumb = live_dir / "thumb.jpg"
    bg_shot = bg_thumb if bg_thumb.exists() else None

    work = Path(tempfile.mkdtemp(prefix=f"nornia_appcmp_{slug}_{lang}_"))
    try:
        audio_dir = work / "audio"
        hud_dir = work / "hud"
        segs_dir = work / "segs"
        audio_dir.mkdir()
        hud_dir.mkdir()
        segs_dir.mkdir()

        print(f"  [TTS] {slug} ({lang.upper()}) -> {len(scenes)} sahne seslendiriliyor...", flush=True)
        audio_info = asyncio.run(synth_all_scenes(scenes, lang, audio_dir))

        silence_mp3 = audio_dir / "silence.mp3"
        subprocess.run(
            [FFMPEG, "-y", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", f"{SCENE_PAUSE_SEC:.2f}", "-q:a", "4", str(silence_mp3)],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True,
        )

        # Standalone 2.8s branded intro silence so scene 1 starts cleanly with full live video
        intro_dur = 2.8
        intro_sil = audio_dir / "intro_sil.mp3"
        subprocess.run(
            [FFMPEG, "-y", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", f"{intro_dur:.2f}", "-q:a", "4", str(intro_sil)],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True,
        )

        outro_dur = 3.0
        outro_sil = audio_dir / "outro_sil.mp3"
        subprocess.run(
            [FFMPEG, "-y", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", f"{outro_dur:.2f}", "-q:a", "4", str(outro_sil)],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True,
        )

        seg_files: list[Path] = []
        audio_lines: list[str] = []
        chapters_meta: list[dict] = []

        # Intro Plate
        p_intro = hud_dir / "intro.png"
        h_intro = hud_dir / "intro_hud.png"
        render_intro_plate(script_lang, "", lang, bg_shot).save(p_intro)
        draw_hud_overlay(WIDTH, HEIGHT, "", script_lang["title"], "", lang, 0.02).save(h_intro)
        s_intro = segs_dir / "00_intro.mp4"
        render_motion_segment(p_intro, h_intro, intro_dur, s_intro, motion="static")
        seg_files.append(s_intro)
        audio_lines.append(f"file '{intro_sil}'")

        cursor_sec = intro_dur
        total_scenes = len(scenes)

        for idx, (sc, (mp3_path, mp3_dur)) in enumerate(zip(scenes, audio_info)):
            clip_path = live_dir / f"{sc['id']}.mp4"
            if not clip_path.exists():
                raise FileNotFoundError(f"Missing live clip: {clip_path}")

            chapters_meta.append({
                "timeSec": int(round(cursor_sec)),
                "timeStr": fmt_mmss(cursor_sec),
                "label": sc["chapter"],
            })

            seg_dur = mp3_dur + SCENE_PAUSE_SEC
            progress = (idx + 1) / (total_scenes + 1)
            hud_png = hud_dir / f"hud_{idx:02d}.png"
            draw_hud_overlay(WIDTH, HEIGHT, sc["step"], sc["subtitle"], "", lang, progress).save(hud_png)

            seg_mp4 = segs_dir / f"seg_{idx:02d}_{sc['id']}.mp4"
            overlay_live_clip(clip_path, hud_png, seg_dur, seg_mp4)
            seg_files.append(seg_mp4)
            audio_lines.extend([f"file '{mp3_path}'", f"file '{silence_mp3}'"])
            cursor_sec += seg_dur

        # Outro Plate
        p_outro = hud_dir / "outro.png"
        render_summary_or_outro_plate(script_lang, {"id": slug, "number": ""}, lang, bg_shot, is_outro=True).save(p_outro)
        s_outro = segs_dir / "99_outro.mp4"
        render_motion_segment(p_outro, None, outro_dur, s_outro, motion="static")
        seg_files.append(s_outro)
        audio_lines.append(f"file '{outro_sil}'")
        cursor_sec += outro_dur

        # Final concat + AAC mux with faststart
        vlist = work / "vlist.txt"
        vlist.write_text("\n".join(f"file '{f}'" for f in seg_files) + "\n", encoding="utf-8")
        alist = work / "alist.txt"
        alist.write_text("\n".join(audio_lines) + "\n", encoding="utf-8")

        full_audio = work / "full_audio.m4a"
        subprocess.run(
            [FFMPEG, "-y", "-f", "concat", "-safe", "0", "-i", str(alist), "-c:a", "aac", "-b:a", "96k", "-ar", "44100", "-ac", "2", str(full_audio)],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True,
        )

        tmp_mp4 = work / "final.mp4"
        res = subprocess.run(
            [
                FFMPEG, "-y",
                "-f", "concat", "-safe", "0", "-i", str(vlist),
                "-i", str(full_audio),
                "-c:v", "copy", "-c:a", "copy",
                "-movflags", "+faststart",
                str(tmp_mp4),
            ],
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
        )
        if res.returncode != 0:
            raise RuntimeError(f"Final mux error: {res.stderr[-400:]}")

        shutil.move(str(tmp_mp4), str(out_mp4))
        actual_dur = probe_duration_sec(out_mp4)
        mb = out_mp4.stat().st_size / (1024 * 1024)
        print(f"  [DONE] {out_mp4.name} ({lang.upper()}) -> {fmt_mmss(actual_dur)} | {mb:.2f} MB | {len(chapters_meta)} chapters", flush=True)

        return {
            "slug": slug,
            "lang": lang,
            "src": f"/videos/{lang}/{slug}.mp4",
            "downloadName": f"nornia-{slug}-{lang}.mp4",
            "title": script_lang["title"],
            "description": script_lang["description"],
            "duration": fmt_mmss(actual_dur),
            "sizeMb": f"{mb:.1f} MB",
            "chapters": chapters_meta,
        }
    finally:
        shutil.rmtree(work, ignore_errors=True)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--lang", default="tr")
    ap.add_argument("--slug", default="")
    args = ap.parse_args()

    specs = json.loads(SCRIPTS_PATH.read_text(encoding="utf-8"))
    target_slugs = [s.strip() for s in args.slug.split(",") if s.strip()] if args.slug else list(specs.keys())
    langs = [l.strip() for l in args.lang.split(",") if l.strip() in ("tr", "en")]

    meta = {}
    if META_OUT_PATH.exists():
        try:
            meta = json.loads(META_OUT_PATH.read_text(encoding="utf-8"))
        except Exception:
            meta = {}

    for slug in target_slugs:
        spec = specs[slug]
        meta.setdefault(slug, {"slug": slug, "platform": spec["platform"], "badge": spec["badge"], "poster": spec["poster"]})
        for lg in langs:
            if lg not in spec:
                continue
            meta[slug][lg] = compose_app_video(slug, spec, lg)

    META_OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    META_OUT_PATH.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\n[METADATA SAVED] {META_OUT_PATH}")


if __name__ == "__main__":
    main()
