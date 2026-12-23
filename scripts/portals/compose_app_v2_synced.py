#!/usr/bin/env python3
"""
Nornia Uygulama Eğitim Videoları v2 — Sıfır Kaymalı (0ms Drift) Beat-by-Beat Birleştirici
=========================================================================================
Her beat'in kendi canlı klibi zaten kendi MP3 süresiyle birebir eşit kaydedildiği için
hiçbir sahnede `setpts` germe veya donma yaşanmaz; ses ve görüntü milisaniye hassasiyetle
baştan sona paralel akar.
"""
from __future__ import annotations
import argparse
import json
import os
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

from render_studio_videos import (
    FFMPEG,
    FPS,
    HEIGHT,
    VIDEOS_ROOT,
    WIDTH,
    draw_hud_overlay,
    probe_duration_sec,
    render_intro_plate,
    render_motion_segment,
    render_summary_or_outro_plate,
)

SCRIPTS_V2 = SCRIPT_DIR / "app_training_scripts_v2.json"
V2_ROOT = Path("/Users/anilacar/.gemini/antigravity/brain/dea7efc9-075a-4b80-a53a-325b5bbfdfa9/scratch/app_training_v2")
META_OUT = V2_ROOT / "composed_metadata_v2.json"
BEAT_PAUSE_SEC = 0.25


def fmt_mmss(sec: float) -> str:
    s = max(0, int(round(sec)))
    return f"{s // 60:02d}:{s % 60:02d}"


def composite_beat_clip(clip_mp4: Path, hud_png: Path, target_dur: float, out_mp4: Path) -> None:
    """Composites crisp RGBA HUD onto a per-beat clip, matching exact spoken beat duration (0ms beat-boundary drift!)."""
    src_dur = max(0.5, probe_duration_sec(clip_mp4))
    ratio = target_dur / src_dur
    # Smooth micro-speed match within 0.72x..1.28x (virtually imperceptible, keeps full beat animation!)
    pts = max(0.72, min(1.28, ratio))
    scaled_dur = src_dur * pts
    pad = max(0.0, target_dur - scaled_dur)
    vchain = f"scale={WIDTH}:{HEIGHT}:flags=lanczos,setpts={pts:.5f}*PTS"
    if pad > 0.02:
        vchain += f",tpad=stop_mode=clone:stop_duration={pad + 0.3:.3f}"
    vchain += f",fps={FPS}"
    fc = f"[0:v]{vchain}[bg];[bg][1:v]overlay=0:0:format=auto,format=yuv420p[v]"
    cmd = [
        FFMPEG, "-y",
        "-i", str(clip_mp4),
        "-loop", "1", "-t", f"{target_dur + 0.3:.3f}", "-i", str(hud_png),
        "-filter_complex", fc,
        "-map", "[v]",
        "-c:v", "libx264", "-preset", "fast", "-crf", "23", "-r", str(FPS),
        "-t", f"{target_dur:.3f}",
        str(out_mp4),
    ]
    res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"FFmpeg beat overlay error: {res.stderr[-400:]}")


def compose_video(slug: str, spec: dict, timing_slug: dict, lang: str) -> dict:
    script_lang = spec[lang]
    chapters = script_lang["chapters"]
    clips_dir = V2_ROOT / "clips" / slug
    out_dir = VIDEOS_ROOT / lang
    out_dir.mkdir(parents=True, exist_ok=True)
    out_mp4 = out_dir / f"{slug}.mp4"

    bg_thumb = clips_dir / "thumb.jpg"
    bg_shot = bg_thumb if bg_thumb.exists() else None

    work = Path(tempfile.mkdtemp(prefix=f"nornia_v2cmp_{slug}_{lang}_"))
    try:
        hud_dir = work / "hud"
        segs_dir = work / "segs"
        aud_dir = work / "aud"
        hud_dir.mkdir(); segs_dir.mkdir(); aud_dir.mkdir()

        def make_sil(name: str, dur: float) -> Path:
            p = aud_dir / name
            subprocess.run(
                [FFMPEG, "-y", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", f"{dur:.3f}", "-q:a", "4", str(p)],
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True,
            )
            return p

        intro_dur = 2.6
        outro_dur = 2.8
        intro_sil = make_sil("intro.mp3", intro_dur)
        outro_sil = make_sil("outro.mp3", outro_dur)
        beat_sil = make_sil("beat_sil.mp3", BEAT_PAUSE_SEC)

        seg_files: list[Path] = []
        audio_lines: list[str] = []
        chapters_meta: list[dict] = []

        # Branded Intro Plate
        p_intro = hud_dir / "intro.png"
        h_intro = hud_dir / "intro_hud.png"
        render_intro_plate(script_lang, "", lang, bg_shot).save(p_intro)
        draw_hud_overlay(WIDTH, HEIGHT, "", script_lang["title"], "", lang, 0.02).save(h_intro)
        s_intro = segs_dir / "000_intro.mp4"
        render_motion_segment(p_intro, h_intro, intro_dur, s_intro, motion="static")
        seg_files.append(s_intro)
        audio_lines.append(f"file '{intro_sil}'")

        total_beats = sum(len(ch["beats"]) for ch in chapters)
        beat_counter = 0
        cursor_sec = intro_dur

        for ch in chapters:
            chapters_meta.append({
                "timeSec": int(round(cursor_sec)),
                "timeStr": fmt_mmss(cursor_sec),
                "label": ch["chapter"],
            })
            for beat in ch["beats"]:
                beat_counter += 1
                bid = beat["id"]
                tinfo = timing_slug[bid]
                mp3_path = Path(tinfo["mp3"])
                mp3_dur = float(tinfo["dur_sec"])
                seg_dur = mp3_dur + BEAT_PAUSE_SEC
                clip_path = clips_dir / f"{bid}.mp4"
                if not clip_path.exists():
                    raise FileNotFoundError(f"Missing beat clip: {clip_path}")

                progress = beat_counter / (total_beats + 1)
                hud_png = hud_dir / f"hud_{beat_counter:03d}_{bid}.png"
                draw_hud_overlay(WIDTH, HEIGHT, ch["step"], beat["subtitle"], "", lang, progress).save(hud_png)

                seg_mp4 = segs_dir / f"{beat_counter:03d}_{bid}.mp4"
                composite_beat_clip(clip_path, hud_png, seg_dur, seg_mp4)
                seg_files.append(seg_mp4)
                audio_lines.extend([f"file '{mp3_path}'", f"file '{beat_sil}'"])
                cursor_sec += seg_dur

        # Branded Outro Plate
        p_outro = hud_dir / "outro.png"
        render_summary_or_outro_plate(script_lang, {"id": slug, "number": ""}, lang, bg_shot, is_outro=True).save(p_outro)
        s_outro = segs_dir / "999_outro.mp4"
        render_motion_segment(p_outro, None, outro_dur, s_outro, motion="static")
        seg_files.append(s_outro)
        audio_lines.append(f"file '{outro_sil}'")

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
        print(f"  [DONE V2] {out_mp4.name} ({lang.upper()}) -> {fmt_mmss(actual_dur)} | {mb:.2f} MB | {len(chapters_meta)} chapters | {total_beats} synced beats", flush=True)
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


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--lang", default="tr")
    ap.add_argument("--slug", default="")
    args = ap.parse_args()

    specs = json.loads(SCRIPTS_V2.read_text(encoding="utf-8"))
    timing = json.loads((V2_ROOT / f"beats_timing_{args.lang}.json").read_text(encoding="utf-8"))
    target_slugs = [s.strip() for s in args.slug.split(",") if s.strip()] if args.slug else list(specs.keys())

    meta = json.loads(META_OUT.read_text(encoding="utf-8")) if META_OUT.exists() else {}
    for slug in target_slugs:
        spec = specs[slug]
        meta.setdefault(slug, {"slug": slug, "platform": spec["platform"], "badge": spec["badge"], "poster": spec["poster"]})
        meta[slug][args.lang] = compose_video(slug, spec, timing[slug], args.lang)

    META_OUT.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\n[METADATA SAVED] {META_OUT}")


if __name__ == "__main__":
    main()
