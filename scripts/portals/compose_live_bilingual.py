#!/usr/bin/env python3
"""
Nornia Canlı Tarayıcı Kaydı -> Çift Dilli (TR & EN) Stüdyo Birleştirici
=======================================================================
`record_all_live_videos.mjs` tarafından canlı https://app.nornia.com.tr üzerinden
kaydedilen 4 gerçek etkileşim sahnesini (s1_live..s4_live) alır; her dil için:
  - Türkçe: tr-TR-EmelNeural (+4%), KVKK -> "Ka Ve Kaa Kaa"
  - İngilizce: en-US-JennyNeural (+2%), KVKK -> "K V K K"
seslendirmesi, özel açılış/kapanış kartları, üst adım rozeti ve alt sinema
altyazısını canlı videonun üzerine bindirerek docs/videos/{tr,en}/<slug>.mp4 üretir.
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

# Reuse proven studio typography, TTS, pronunciation, and HUD drawing helpers
SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from render_studio_videos import (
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
    synth_chapter_audio,
)


def overlay_live_clip(live_mp4: Path, hud_png: Path, target_dur: float, out_mp4: Path) -> None:
    """Time-matches a recorded live clip smoothly to target_dur and composites crisp RGBA HUD on top."""
    src_dur = max(1.0, probe_duration_sec(live_mp4))
    # Smoothly stretch/compress PTS (clamped to reasonable 0.65x..1.65x; if shorter, freeze last frame)
    ratio = target_dur / src_dur
    clamped = max(0.65, min(1.55, ratio))
    extra_pad = max(0.0, target_dur - (src_dur * clamped))

    vchain = f"scale={WIDTH}:{HEIGHT}:flags=lanczos,setpts={clamped:.5f}*PTS"
    if extra_pad > 0.04:
        vchain += f",tpad=stop_mode=clone:stop_duration={extra_pad + 0.5:.3f}"
    vchain += f",fps={FPS}"

    fc = f"[0:v]{vchain}[bg];[bg][1:v]overlay=0:0:format=auto,format=yuv420p[v]"
    cmd = [
        FFMPEG, "-y",
        "-i", str(live_mp4),
        "-loop", "1", "-t", f"{target_dur + 0.5:.3f}", "-i", str(hud_png),
        "-filter_complex", fc,
        "-map", "[v]",
        "-c:v", "libx264", "-preset", "fast", "-crf", "24", "-r", str(FPS),
        "-t", f"{target_dur:.3f}",
        str(out_mp4),
    ]
    res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"FFmpeg live overlay error: {res.stderr[-400:]}")


def compose_for_language(
    slug: str,
    chapter_meta: dict,
    script_obj: dict,
    lang: str,
    live_dir: Path,
) -> Path:
    script_lang = script_obj[lang]
    scenes = script_lang["scenes"]
    out_dir = VIDEOS_ROOT / lang
    out_dir.mkdir(parents=True, exist_ok=True)
    out_mp4 = out_dir / f"{slug}.mp4"

    # Use first captured live frame as blurred intro/outro backdrop
    bg_thumb = live_dir / "thumb.jpg"
    bg_shot = bg_thumb if bg_thumb.exists() else None

    work = Path(tempfile.mkdtemp(prefix=f"nornia_cmp_{slug}_{lang}_"))
    try:
        audio_dir = work / "audio"
        hud_dir = work / "hud"
        segs_dir = work / "segs"
        audio_dir.mkdir()
        hud_dir.mkdir()
        segs_dir.mkdir()

        # 1. Synthesize all 4 scene MP3s with approved pronunciation map
        audio_info = asyncio.run(synth_chapter_audio(scenes, lang, audio_dir))

        silence_mp3 = audio_dir / "silence.mp3"
        subprocess.run(
            [FFMPEG, "-y", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", f"{SCENE_PAUSE_SEC:.2f}", "-q:a", "4", str(silence_mp3)],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True,
        )

        seg_files = []
        audio_lines = []
        ch_num = str(chapter_meta["number"])

        # Scene 1: Branded Intro Card (first 3.6s) -> Live Menu Reveal (rest of scene 1)
        sc1_mp3, sc1_dur = audio_info[0]
        s1_total = sc1_dur + SCENE_PAUSE_SEC
        intro_card_dur = min(3.8, max(2.8, s1_total * 0.44))
        s1_live_dur = max(2.0, s1_total - intro_card_dur)

        p1_card = hud_dir / "s1_card.png"
        h1_card = hud_dir / "s1_card_hud.png"
        render_intro_plate(script_lang, ch_num, lang, bg_shot).save(p1_card)
        draw_hud_overlay(WIDTH, HEIGHT, "", scenes[0]["subtitle"], ch_num, lang, 0.14).save(h1_card)
        s1a_mp4 = segs_dir / "s1a.mp4"
        render_motion_segment(p1_card, h1_card, intro_card_dur, s1a_mp4, motion="static")
        seg_files.append(s1a_mp4)

        h1_live = hud_dir / "s1_live_hud.png"
        draw_hud_overlay(WIDTH, HEIGHT, scenes[0]["step"], scenes[0]["subtitle"], "", lang, 0.25).save(h1_live)
        s1b_mp4 = segs_dir / "s1b.mp4"
        overlay_live_clip(live_dir / "s1_live.mp4", h1_live, s1_live_dur, s1b_mp4)
        seg_files.append(s1b_mp4)
        audio_lines.extend([f"file '{sc1_mp3}'", f"file '{silence_mp3}'"])

        # Scene 2: Live Overview Walkthrough (cursor touring KPIs + smooth scroll)
        sc2_mp3, sc2_dur = audio_info[1]
        h2 = hud_dir / "s2_hud.png"
        draw_hud_overlay(WIDTH, HEIGHT, scenes[1]["step"], scenes[1]["subtitle"], "", lang, 0.52).save(h2)
        s2_mp4 = segs_dir / "s2.mp4"
        overlay_live_clip(live_dir / "s2_live.mp4", h2, sc2_dur + SCENE_PAUSE_SEC, s2_mp4)
        seg_files.append(s2_mp4)
        audio_lines.extend([f"file '{sc2_mp3}'", f"file '{silence_mp3}'"])

        # Scene 3: Live Interactive Demo (clicking real tabs / charts / filter / edit / add modal)
        sc3_mp3, sc3_dur = audio_info[2]
        h3 = hud_dir / "s3_hud.png"
        draw_hud_overlay(WIDTH, HEIGHT, scenes[2]["step"], scenes[2]["subtitle"], "", lang, 0.78).save(h3)
        s3_mp4 = segs_dir / "s3.mp4"
        overlay_live_clip(live_dir / "s3_live.mp4", h3, sc3_dur + SCENE_PAUSE_SEC, s3_mp4)
        seg_files.append(s3_mp4)
        audio_lines.extend([f"file '{sc3_mp3}'", f"file '{silence_mp3}'"])

        # Scene 4: Live Wrap-Up -> Branded Outro Card (last ~3.2s)
        sc4_mp3, sc4_dur = audio_info[3]
        s4_total = sc4_dur + 0.8
        outro_dur = min(3.4, max(2.4, s4_total * 0.36))
        s4_live_dur = max(2.0, s4_total - outro_dur)

        h4_live = hud_dir / "s4_live_hud.png"
        draw_hud_overlay(WIDTH, HEIGHT, scenes[3]["step"], scenes[3]["subtitle"], "", lang, 0.93).save(h4_live)
        s4a_mp4 = segs_dir / "s4a.mp4"
        overlay_live_clip(live_dir / "s4_live.mp4", h4_live, s4_live_dur, s4a_mp4)
        seg_files.append(s4a_mp4)

        p4_outro = hud_dir / "s4_outro.png"
        render_summary_or_outro_plate(script_lang, chapter_meta, lang, bg_shot, is_outro=True).save(p4_outro)
        s4b_mp4 = segs_dir / "s4b.mp4"
        render_motion_segment(p4_outro, None, outro_dur, s4b_mp4, motion="static")
        seg_files.append(s4b_mp4)
        audio_lines.append(f"file '{sc4_mp3}'")

        # Final lossless concat + AAC mux with faststart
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
            raise RuntimeError(f"Final live mux error: {res.stderr[-400:]}")

        shutil.move(str(tmp_mp4), str(out_mp4))
        return out_mp4
    finally:
        shutil.rmtree(work, ignore_errors=True)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--slug", required=True)
    ap.add_argument("--live-dir", required=True)
    ap.add_argument("--chapters-json", required=True)
    ap.add_argument("--scripts-json", required=True)
    ap.add_argument("--lang", default="tr,en")
    args = ap.parse_args()

    chapters = {c["id"]: c for c in json.loads(Path(args.chapters_json).read_text(encoding="utf-8"))}
    scripts = {s["id"]: s for s in json.loads(Path(args.scripts_json).read_text(encoding="utf-8"))}

    ch = chapters[args.slug]
    sc = scripts[args.slug]
    live_dir = Path(args.live_dir)
    langs = [x.strip() for x in args.lang.split(",") if x.strip() in ("tr", "en")]

    for lg in langs:
        mp4 = compose_for_language(args.slug, ch, sc, lg, live_dir)
        mb = mp4.stat().st_size / (1024 * 1024)
        print(f"  [COMPOSED] {args.slug} ({lg.upper()}) -> {mb:.2f} MB", flush=True)


if __name__ == "__main__":
    main()
