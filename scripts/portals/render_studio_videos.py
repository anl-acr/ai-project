#!/usr/bin/env python3
"""
Nornia Stüdyo Hareketli Eğitim Videosu Üreticisi (TR & EN — 119 Bölüm = 238 Video)
===================================================================================
- Her bölüm için gerçek (0506***0102 maskeli) ekran görüntülerini, menü yolunu,
  temel özellikleri ve özel TR/EN senaryoları kullanarak 1280x800 HD 24fps MP4 üretir.
- Türkçe seslendirme: tr-TR-EmelNeural (+4%), zorunlu telaffuz: KVKK -> "Ka Ve Kaa Kaa"
- İngilizce seslendirme: en-US-JennyNeural (+2%), KVKK -> "K V K K"
- Onaylı canlı tıklamalı pilot video (rapor-ses-kaydi-erisim) varsayılan olarak korunur.
- Tüm videolar üretildikten sonra portals/docs-portal/data/videosManifest.js güncellenir.
"""

from __future__ import annotations
import argparse
import asyncio
import concurrent.futures
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

# Allow scratch pydeps (Pillow, imageio_ffmpeg) without modifying system venv
SCRATCH_PYDEPS = "/Users/anilacar/.gemini/antigravity/brain/dea7efc9-075a-4b80-a53a-325b5bbfdfa9/scratch/video_demo/pydeps"
if os.path.isdir(SCRATCH_PYDEPS) and SCRATCH_PYDEPS not in sys.path:
    sys.path.insert(0, SCRATCH_PYDEPS)

import edge_tts
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path(__file__).resolve().parents[2]
CONFIG_PATH = REPO_ROOT / "scripts/portals/training_video_config.json"
MANIFEST_JS_PATH = REPO_ROOT / "portals/docs-portal/data/videosManifest.js"
PUBLIC_DIR = REPO_ROOT / "portals/docs-portal/public"
VIDEOS_ROOT = REPO_ROOT / "docs/videos"

CONFIG = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))

WIDTH = 1280
HEIGHT = 800
FPS = 24
SCENE_PAUSE_SEC = 0.30

# Approved live-click walkthrough videos that should not be overwritten by studio renders
PRESERVE_LIVE_SLUGS = {"rapor-ses-kaydi-erisim"}


def resolve_ffmpeg() -> str:
    candidates = [
        os.environ.get("FFMPEG_BIN", ""),
        "/Users/anilacar/.gemini/antigravity/brain/dea7efc9-075a-4b80-a53a-325b5bbfdfa9/scratch/video_demo/pydeps/imageio_ffmpeg/binaries/ffmpeg-macos-aarch64-v7.1",
        "/opt/homebrew/bin/ffmpeg",
        "/usr/local/bin/ffmpeg",
        "/usr/bin/ffmpeg",
    ]
    for c in candidates:
        if c and os.path.exists(c):
            return c
    found = shutil.which("ffmpeg")
    if found:
        return found
    raise RuntimeError("ffmpeg binary not found!")


FFMPEG = resolve_ffmpeg()


def load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    paths = (
        [
            "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
            "/System/Library/Fonts/HelveticaNeue.ttc",
            "/System/Library/Fonts/SFNS.ttf",
        ]
        if bold
        else [
            "/System/Library/Fonts/Supplemental/Arial.ttf",
            "/System/Library/Fonts/HelveticaNeue.ttc",
            "/System/Library/Fonts/SFNS.ttf",
        ]
    )
    for fp in paths:
        if os.path.exists(fp):
            try:
                return ImageFont.truetype(fp, size)
            except Exception:
                continue
    return ImageFont.load_default()


def tr_upper(text: str, lang: str) -> str:
    if lang == "tr":
        return text.replace("i", "İ").replace("ı", "I").upper()
    return text.upper()


def apply_pronunciation_map(text: str, lang: str) -> str:
    cfg_lang = (CONFIG.get("languages") or {}).get(lang) or {}
    pmap = cfg_lang.get("tts_pronunciation_map") or (CONFIG.get("tts_pronunciation_map") if lang == "tr" else {})
    out = str(text or "")
    for term, spoken in (pmap or {}).items():
        out = re.sub(rf"\b{re.escape(term)}\b", spoken, out)
    return out


def wrap_text(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont, max_w: int, max_lines: int = 3) -> list[str]:
    words = str(text or "").split()
    if not words:
        return []
    lines = []
    cur = words[0]
    for w in words[1:]:
        test = f"{cur} {w}"
        bbox = draw.textbbox((0, 0), test, font=font)
        if bbox[2] - bbox[0] <= max_w:
            cur = test
        else:
            lines.append(cur)
            cur = w
            if len(lines) >= max_lines - 1:
                break
    remaining_idx = sum(len(l.split()) for l in lines)
    rest = " ".join(words[remaining_idx:])
    if rest:
        # Truncate last line gracefully if too wide
        while len(rest) > 10:
            bbox = draw.textbbox((0, 0), rest, font=font)
            if bbox[2] - bbox[0] <= max_w:
                break
            rest = rest[:-4].rstrip() + "..."
        lines.append(rest)
    return lines[:max_lines]


def make_gradient_bg(w: int, h: int, bg_shot: Path | None = None) -> Image.Image:
    # Deep emerald -> slate -> deep teal studio gradient
    grad = Image.new("RGB", (w, h), (15, 23, 42))
    px = grad.load()
    for y in range(h):
        ty = y / max(1, h - 1)
        for x in range(0, w, 4):
            tx = x / max(1, w - 1)
            # Blend #064e3b (6,78,59) top-left -> #0f172a (15,23,42) center -> #065f46 (6,95,70) bottom-right
            d_tl = max(0.0, 1.0 - math.hypot(tx, ty) * 0.9)
            d_br = max(0.0, 1.0 - math.hypot(1.0 - tx, 1.0 - ty) * 0.9)
            r = int(15 * (1 - d_tl - d_br * 0.6) + 6 * d_tl + 6 * d_br * 0.6)
            g = int(23 * (1 - d_tl - d_br * 0.6) + 78 * d_tl + 95 * d_br * 0.6)
            b = int(42 * (1 - d_tl - d_br * 0.6) + 59 * d_tl + 70 * d_br * 0.6)
            col = (max(0, min(255, r)), max(0, min(255, g)), max(0, min(255, b)))
            for dx in range(4):
                if x + dx < w:
                    px[x + dx, y] = col

    if bg_shot and bg_shot.exists():
        try:
            im = Image.open(bg_shot).convert("RGB")
            im = fit_cover(im, w, h).filter(ImageFilter.GaussianBlur(radius=14))
            grad = Image.blend(grad, im, 0.13)
        except Exception:
            pass
    return grad


def fit_cover(im: Image.Image, w: int, h: int) -> Image.Image:
    iw, ih = im.size
    scale = max(w / iw, h / ih)
    nw, nh = int(iw * scale), int(ih * scale)
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    left = (nw - w) // 2
    top = (nh - h) // 2
    return im.crop((left, top, left + w, top + h))


def fit_contain_studio(im: Image.Image, w: int, h: int, pad_x: int = 44, pad_top: int = 62, pad_bot: int = 104) -> Image.Image:
    """Places a real UI screenshot cleanly inside a dark studio frame with rounded border."""
    canvas = Image.new("RGB", (w, h), (15, 23, 42))
    # Subtle top glow
    draw = ImageDraw.Draw(canvas, "RGBA")
    draw.rectangle([0, 0, w, 4], fill=(16, 185, 129, 255))

    avail_w = w - pad_x * 2
    avail_h = h - pad_top - pad_bot
    iw, ih = im.size
    scale = min(avail_w / iw, avail_h / ih)
    nw, nh = max(1, int(iw * scale)), max(1, int(ih * scale))
    resized = im.resize((nw, nh), Image.Resampling.LANCZOS).convert("RGB")

    ox = (w - nw) // 2
    oy = pad_top + (avail_h - nh) // 2

    # Soft shadow + crisp border
    draw.rounded_rectangle([ox - 4, oy - 4, ox + nw + 4, oy + nh + 4], radius=16, fill=(2, 6, 23, 180), outline=(51, 65, 85, 220), width=2)
    mask = Image.new("L", (nw, nh), 0)
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle([0, 0, nw, nh], radius=12, fill=255)
    canvas.paste(resized, (ox, oy), mask)
    return canvas


def draw_hud_overlay(
    w: int,
    h: int,
    step_text: str,
    subtitle_text: str,
    chapter_num: str,
    lang: str,
    progress_frac: float,
    highlights: list[str] | None = None,
) -> Image.Image:
    """Creates transparent RGBA HUD overlay: top step pill, chapter badge, optional highlights card, cinema subtitle, progress bar."""
    ov = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(ov, "RGBA")

    f_step = load_font(15, bold=True)
    f_badge = load_font(13, bold=True)
    f_sub = load_font(19, bold=True)
    f_hl_title = load_font(14, bold=True)
    f_hl = load_font(15, bold=False)

    # Top Step Pill (centered)
    if step_text:
        tb = draw.textbbox((0, 0), step_text, font=f_step)
        tw = tb[2] - tb[0]
        pill_w = min(w - 220, tw + 52)
        px0 = (w - pill_w) // 2
        py0 = 14
        draw.rounded_rectangle(
            [px0, py0, px0 + pill_w, py0 + 36],
            radius=18,
            fill=(15, 23, 42, 232),
            outline=(16, 185, 129, 145),
            width=1,
        )
        draw.ellipse([px0 + 16, py0 + 14, px0 + 24, py0 + 22], fill=(16, 185, 129, 255))
        draw.text((px0 + 34, py0 + 9), step_text, font=f_step, fill=(248, 250, 252, 255))

    # Top-Right Chapter Badge
    if chapter_num:
        btxt = f"{'CHAPTER' if lang == 'en' else 'BÖLÜM'} {chapter_num}"
        bb = draw.textbbox((0, 0), btxt, font=f_badge)
        bw = bb[2] - bb[0] + 24
        bx0 = w - bw - 20
        draw.rounded_rectangle(
            [bx0, 16, bx0 + bw, 46],
            radius=12,
            fill=(15, 23, 42, 220),
            outline=(99, 102, 241, 150),
            width=1,
        )
        draw.text((bx0 + 12, 23), btxt, font=f_badge, fill=(199, 210, 254, 255))

    # Optional Right-Side Floating Highlights Glass Card (used on Scene 3 when single screenshot)
    if highlights:
        card_w = 390
        card_h = 62 + len(highlights[:3]) * 52
        cx0 = w - card_w - 28
        cy0 = 82
        draw.rounded_rectangle(
            [cx0, cy0, cx0 + card_w, cy0 + card_h],
            radius=18,
            fill=(15, 23, 42, 232),
            outline=(16, 185, 129, 165),
            width=2,
        )
        hdr = "KEY HIGHLIGHTS" if lang == "en" else "ÖNE ÇIKAN ÖZELLİKLER"
        draw.text((cx0 + 20, cy0 + 16), hdr, font=f_hl_title, fill=(52, 211, 153, 255))
        draw.line([cx0 + 20, cy0 + 40, cx0 + card_w - 20, cy0 + 40], fill=(255, 255, 255, 30), width=1)
        y_cur = cy0 + 52
        for item in highlights[:3]:
            draw.ellipse([cx0 + 20, y_cur + 6, cx0 + 28, y_cur + 14], fill=(16, 185, 129, 255))
            lines = wrap_text(draw, item, f_hl, card_w - 58, max_lines=2)
            for li, ln in enumerate(lines):
                draw.text((cx0 + 38, y_cur + li * 20), ln, font=f_hl, fill=(241, 245, 249, 255))
            y_cur += 52

    # Bottom Cinema Subtitle Box
    if subtitle_text:
        lines = wrap_text(draw, subtitle_text, f_sub, w - 220, max_lines=2)
        if lines:
            line_h = 28
            box_h = 26 + len(lines) * line_h
            max_lw = max(draw.textbbox((0, 0), ln, font=f_sub)[2] for ln in lines)
            box_w = min(w - 140, max(560, max_lw + 64))
            sx0 = (w - box_w) // 2
            sy0 = h - box_h - 22
            draw.rounded_rectangle(
                [sx0, sy0, sx0 + box_w, sy0 + box_h],
                radius=16,
                fill=(15, 23, 42, 234),
                outline=(255, 255, 255, 38),
                width=1,
            )
            # Left emerald accent bar
            draw.rounded_rectangle([sx0, sy0 + 4, sx0 + 5, sy0 + box_h - 4], radius=3, fill=(16, 185, 129, 255))
            for idx, ln in enumerate(lines):
                lb = draw.textbbox((0, 0), ln, font=f_sub)
                lw = lb[2] - lb[0]
                draw.text(((w - lw) // 2, sy0 + 13 + idx * line_h), ln, font=f_sub, fill=(255, 255, 255, 255))

    # Thin Bottom Progress Bar
    draw.rectangle([0, h - 5, w, h], fill=(15, 23, 42, 180))
    bar_w = int(w * max(0.02, min(1.0, progress_frac)))
    draw.rectangle([0, h - 5, bar_w, h], fill=(16, 185, 129, 255))

    return ov


def render_intro_plate(script_lang: dict, chapter_num: str, lang: str, bg_shot: Path | None) -> Image.Image:
    im = make_gradient_bg(WIDTH, HEIGHT, bg_shot)
    draw = ImageDraw.Draw(im, "RGBA")

    f_pill = load_font(15, bold=True)
    f_title = load_font(44, bold=True)
    f_desc = load_font(21, bold=False)
    f_path = load_font(15, bold=True)
    f_foot = load_font(15, bold=True)

    # Top pill
    pill_txt = tr_upper(script_lang.get("categoryPill") or ("Nornia Training Series" if lang == "en" else "Nornia Eğitim Serisi"), lang)
    pb = draw.textbbox((0, 0), pill_txt, font=f_pill)
    pw = pb[2] - pb[0] + 40
    px0 = (WIDTH - pw) // 2
    py0 = 175
    draw.rounded_rectangle(
        [px0, py0, px0 + pw, py0 + 38],
        radius=19,
        fill=(16, 185, 129, 44),
        outline=(52, 211, 153, 130),
        width=1,
    )
    draw.text((px0 + 20, py0 + 10), pill_txt, font=f_pill, fill=(110, 231, 183, 255))

    # Title (1-2 lines centered)
    title_lines = wrap_text(draw, script_lang["title"], f_title, WIDTH - 200, max_lines=2)
    y = 242
    for ln in title_lines:
        tb = draw.textbbox((0, 0), ln, font=f_title)
        draw.text(((WIDTH - (tb[2] - tb[0])) // 2, y), ln, font=f_title, fill=(255, 255, 255, 255))
        y += 58

    # Description
    desc_lines = wrap_text(draw, script_lang["description"], f_desc, WIDTH - 280, max_lines=3)
    y += 14
    for ln in desc_lines:
        db = draw.textbbox((0, 0), ln, font=f_desc)
        draw.text(((WIDTH - (db[2] - db[0])) // 2, y), ln, font=f_desc, fill=(203, 213, 225, 255))
        y += 32

    # Menu Path Pill
    mpath = script_lang.get("menuPath") or ""
    if mpath:
        y += 22
        mp_txt = f"{'Menu Path' if lang == 'en' else 'Menü Yolu'}: {mpath}"
        mp_lines = wrap_text(draw, mp_txt, f_path, WIDTH - 240, max_lines=1)
        if mp_lines:
            mb = draw.textbbox((0, 0), mp_lines[0], font=f_path)
            mw = mb[2] - mb[0] + 34
            mx0 = (WIDTH - mw) // 2
            draw.rounded_rectangle(
                [mx0, y, mx0 + mw, y + 34],
                radius=12,
                fill=(15, 23, 42, 195),
                outline=(148, 163, 184, 90),
                width=1,
            )
            draw.text((mx0 + 17, y + 8), mp_lines[0], font=f_path, fill=(226, 232, 240, 255))

    # Footer
    footer_txt = ((CONFIG.get("languages") or {}).get(lang) or {}).get("footer") or "dokuman.nornia.com.tr • Nornia"
    fb = draw.textbbox((0, 0), footer_txt, font=f_foot)
    draw.text(((WIDTH - (fb[2] - fb[0])) // 2, HEIGHT - 140), footer_txt, font=f_foot, fill=(52, 211, 153, 255))
    return im


def render_summary_or_outro_plate(script_lang: dict, chapter_meta: dict, lang: str, bg_shot: Path | None, is_outro: bool = False) -> Image.Image:
    im = make_gradient_bg(WIDTH, HEIGHT, bg_shot)
    draw = ImageDraw.Draw(im, "RGBA")
    cfg_lang = (CONFIG.get("languages") or {}).get(lang) or {}

    if is_outro:
        f_pill = load_font(15, bold=True)
        f_title = load_font(46, bold=True)
        f_desc = load_font(21, bold=False)
        f_foot = load_font(16, bold=True)

        pill_txt = tr_upper(cfg_lang.get("series_pill") or ("Nornia Training Series" if lang == "en" else "Nornia Eğitim Serisi"), lang)
        pb = draw.textbbox((0, 0), pill_txt, font=f_pill)
        pw = pb[2] - pb[0] + 40
        px0 = (WIDTH - pw) // 2
        draw.rounded_rectangle([px0, 215, px0 + pw, 253], radius=19, fill=(16, 185, 129, 44), outline=(52, 211, 153, 130), width=1)
        draw.text((px0 + 20, 225), pill_txt, font=f_pill, fill=(110, 231, 183, 255))

        otitle = cfg_lang.get("outro_title") or ("Thank You for Watching" if lang == "en" else "İzlediğiniz İçin Teşekkürler")
        tb = draw.textbbox((0, 0), otitle, font=f_title)
        draw.text(((WIDTH - (tb[2] - tb[0])) // 2, 286), otitle, font=f_title, fill=(255, 255, 255, 255))

        odesc = cfg_lang.get("outro_desc") or ""
        y = 362
        for ln in wrap_text(draw, odesc, f_desc, WIDTH - 260, max_lines=2):
            db = draw.textbbox((0, 0), ln, font=f_desc)
            draw.text(((WIDTH - (db[2] - db[0])) // 2, y), ln, font=f_desc, fill=(203, 213, 225, 255))
            y += 32

        ftxt = cfg_lang.get("footer") or "dokuman.nornia.com.tr"
        fb = draw.textbbox((0, 0), ftxt, font=f_foot)
        draw.text(((WIDTH - (fb[2] - fb[0])) // 2, 468), ftxt, font=f_foot, fill=(52, 211, 153, 255))
        return im

    # Executive Summary / Highlights Plate (used for screenshot-less chapters & Scene 4 lead-in)
    f_hdr = load_font(28, bold=True)
    f_sub = load_font(16, bold=True)
    f_item = load_font(20, bold=False)
    f_rbac = load_font(14, bold=True)

    card_x0, card_y0, card_x1, card_y1 = 110, 96, WIDTH - 110, HEIGHT - 135
    draw.rounded_rectangle(
        [card_x0, card_y0, card_x1, card_y1],
        radius=26,
        fill=(15, 23, 42, 222),
        outline=(52, 211, 153, 120),
        width=2,
    )

    draw.text((card_x0 + 42, card_y0 + 34), script_lang["title"][:62], font=f_hdr, fill=(255, 255, 255, 255))
    mpath = script_lang.get("menuPath") or ""
    if mpath:
        draw.text((card_x0 + 42, card_y0 + 76), mpath[:88], font=f_sub, fill=(110, 231, 183, 255))

    draw.line([card_x0 + 42, card_y0 + 112, card_x1 - 42, card_y0 + 112], fill=(255, 255, 255, 32), width=1)

    y = card_y0 + 140
    for idx, hl in enumerate((script_lang.get("highlights") or [])[:3], start=1):
        draw.rounded_rectangle([card_x0 + 42, y, card_x1 - 42, y + 72], radius=16, fill=(30, 41, 59, 200), outline=(16, 185, 129, 85), width=1)
        draw.ellipse([card_x0 + 62, y + 20, card_x0 + 94, y + 52], fill=(16, 185, 129, 255))
        draw.text((card_x0 + 72, y + 24), str(idx), font=load_font(19, bold=True), fill=(255, 255, 255, 255))
        lines = wrap_text(draw, hl, f_item, (card_x1 - card_x0) - 180, max_lines=2)
        for li, ln in enumerate(lines):
            draw.text((card_x0 + 112, y + 14 + li * 24), ln, font=f_item, fill=(241, 245, 249, 255))
        y += 92

    perms = (chapter_meta.get("permissions") or [])[:4]
    if perms:
        px = card_x0 + 42
        py = card_y1 - 54
        lbl = "RBAC:" if lang == "en" else "Yetki Kodları:"
        draw.text((px, py + 6), lbl, font=f_rbac, fill=(148, 163, 184, 255))
        px += draw.textbbox((0, 0), lbl, font=f_rbac)[2] + 14
        for p in perms:
            pb = draw.textbbox((0, 0), p, font=f_rbac)
            pw = pb[2] - pb[0] + 18
            if px + pw > card_x1 - 42:
                break
            draw.rounded_rectangle([px, py, px + pw, py + 28], radius=8, fill=(16, 185, 129, 36), outline=(52, 211, 153, 95), width=1)
            draw.text((px + 9, py + 6), p, font=f_rbac, fill=(167, 243, 208, 255))
            px += pw + 8

    return im


def probe_duration_sec(file_path: Path) -> float:
    p = subprocess.run([FFMPEG, "-i", str(file_path)], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    m = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", p.stderr or "")
    if not m:
        return 0.0
    return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))


def format_duration_label(sec: float, lang: str) -> str:
    total = max(1, round(sec))
    m, s = divmod(total, 60)
    if lang == "en":
        return f"{m} min {s} sec" if m > 0 else f"{s} sec"
    return f"{m} dk {s} sn" if m > 0 else f"{s} sn"


async def synth_one_tts(text: str, voice: str, rate: str, out_mp3: Path) -> None:
    last_err = None
    for attempt in range(4):
        try:
            comm = edge_tts.Communicate(text, voice=voice, rate=rate)
            await comm.save(str(out_mp3))
            if out_mp3.exists() and out_mp3.stat().st_size > 1000:
                return
        except Exception as e:
            last_err = e
            await asyncio.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"TTS failed after retries: {last_err}")


async def synth_chapter_audio(scenes: list[dict], lang: str, audio_dir: Path) -> list[tuple[Path, float]]:
    cfg_lang = (CONFIG.get("languages") or {}).get(lang) or {}
    voice = cfg_lang.get("voice") or CONFIG["voice"]
    rate = cfg_lang.get("rate") or CONFIG["rate"]
    results = []
    for sc in scenes:
        mp3 = audio_dir / f"{sc['id']}.mp3"
        spoken = apply_pronunciation_map(sc["text"], lang)
        await synth_one_tts(spoken, voice, rate, mp3)
        dur = probe_duration_sec(mp3)
        results.append((mp3, max(2.5, dur)))
    return results


def render_motion_segment(
    bg_png: Path,
    hud_png: Path | None,
    duration_sec: float,
    out_mp4: Path,
    motion: str = "zoom_in",
) -> None:
    frames = max(12, int(round(duration_sec * FPS)))
    # Smooth subtle Ken Burns motion on the 1280x800 plate (1.5x supersampled for silky subpixel smoothness)
    if motion == "zoom_in":
        zp = f"scale=1920:1200,zoompan=z='min(1.07,1+0.0005*on)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={frames}:s={WIDTH}x{HEIGHT}:fps={FPS}"
    elif motion == "pan_focus":
        zp = f"scale=1920:1200,zoompan=z='min(1.10,1.03+0.0004*on)':x='iw/2-(iw/zoom/2)+on*0.14':y='ih/2-(ih/zoom/2)+on*0.06':d={frames}:s={WIDTH}x{HEIGHT}:fps={FPS}"
    else:
        zp = f"scale={WIDTH}:{HEIGHT},fps={FPS}"

    if hud_png and hud_png.exists():
        fc = f"[0:v]{zp}[bg];[bg][1:v]overlay=0:0:format=auto,format=yuv420p[v]"
        cmd = [
            FFMPEG, "-y",
            "-loop", "1", "-t", f"{duration_sec:.3f}", "-i", str(bg_png),
            "-loop", "1", "-t", f"{duration_sec:.3f}", "-i", str(hud_png),
            "-filter_complex", fc,
            "-map", "[v]",
            "-c:v", "libx264", "-preset", "fast", "-crf", "25", "-r", str(FPS),
            "-t", f"{duration_sec:.3f}",
            str(out_mp4),
        ]
    else:
        cmd = [
            FFMPEG, "-y",
            "-loop", "1", "-t", f"{duration_sec:.3f}", "-i", str(bg_png),
            "-vf", f"{zp},format=yuv420p",
            "-c:v", "libx264", "-preset", "fast", "-crf", "25", "-r", str(FPS),
            "-t", f"{duration_sec:.3f}",
            str(out_mp4),
        ]
    res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"FFmpeg segment error: {res.stderr[-400:]}")


def render_single_video(chapter_meta: dict, script_obj: dict, lang: str, force: bool = False) -> dict:
    slug = chapter_meta["id"]
    out_dir = VIDEOS_ROOT / lang
    out_dir.mkdir(parents=True, exist_ok=True)
    out_mp4 = out_dir / f"{slug}.mp4"

    if not force and slug in PRESERVE_LIVE_SLUGS and out_mp4.exists() and out_mp4.stat().st_size > 500_000:
        return {"slug": slug, "lang": lang, "status": "preserved_live", "size": out_mp4.stat().st_size}

    if not force and out_mp4.exists() and out_mp4.stat().st_size > 200_000:
        return {"slug": slug, "lang": lang, "status": "skipped_existing", "size": out_mp4.stat().st_size}

    script_lang = script_obj[lang]
    scenes = script_lang["scenes"]
    shot_paths = [
        PUBLIC_DIR / s["src"].lstrip("/")
        for s in (chapter_meta.get("screenshots") or [])
        if (PUBLIC_DIR / s["src"].lstrip("/")).exists()
    ]
    primary_shot = shot_paths[0] if len(shot_paths) >= 1 else None
    secondary_shot = shot_paths[1] if len(shot_paths) >= 2 else None

    work_dir = Path(tempfile.mkdtemp(prefix=f"nornia_sv_{slug}_{lang}_"))
    try:
        audio_dir = work_dir / "audio"
        plates_dir = work_dir / "plates"
        segs_dir = work_dir / "segs"
        audio_dir.mkdir()
        plates_dir.mkdir()
        segs_dir.mkdir()

        # 1. Synthesize all 4 scene MP3s
        audio_info = asyncio.run(synth_chapter_audio(scenes, lang, audio_dir))

        # 2. Build studio plates & HUD overlays + motion video segments
        seg_files = []
        audio_concat_lines = []

        silence_mp3 = audio_dir / "silence.mp3"
        subprocess.run(
            [FFMPEG, "-y", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", f"{SCENE_PAUSE_SEC:.2f}", "-q:a", "4", str(silence_mp3)],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True,
        )

        # Scene 1: Intro Card
        sc1_mp3, sc1_dur = audio_info[0]
        p1 = plates_dir / "s1_bg.png"
        h1 = plates_dir / "s1_hud.png"
        render_intro_plate(script_lang, str(chapter_meta["number"]), lang, primary_shot).save(p1)
        draw_hud_overlay(WIDTH, HEIGHT, "", scenes[0]["subtitle"], str(chapter_meta["number"]), lang, 0.22).save(h1)
        s1_mp4 = segs_dir / "s1.mp4"
        render_motion_segment(p1, h1, sc1_dur + SCENE_PAUSE_SEC, s1_mp4, motion="static")
        seg_files.append(s1_mp4)
        audio_concat_lines.extend([f"file '{sc1_mp3}'", f"file '{silence_mp3}'"])

        # Scene 2: Primary Live Screenshot Overview (zoom-in)
        sc2_mp3, sc2_dur = audio_info[1]
        p2 = plates_dir / "s2_bg.png"
        h2 = plates_dir / "s2_hud.png"
        if primary_shot:
            fit_contain_studio(Image.open(primary_shot), WIDTH, HEIGHT).save(p2)
        else:
            render_summary_or_outro_plate(script_lang, chapter_meta, lang, None, is_outro=False).save(p2)
        draw_hud_overlay(WIDTH, HEIGHT, scenes[1]["step"], scenes[1]["subtitle"], str(chapter_meta["number"]), lang, 0.50).save(h2)
        s2_mp4 = segs_dir / "s2.mp4"
        render_motion_segment(p2, h2, sc2_dur + SCENE_PAUSE_SEC, s2_mp4, motion="zoom_in" if primary_shot else "static")
        seg_files.append(s2_mp4)
        audio_concat_lines.extend([f"file '{sc2_mp3}'", f"file '{silence_mp3}'"])

        # Scene 3: Secondary Screenshot OR Primary Pan + Key Highlights Card
        sc3_mp3, sc3_dur = audio_info[2]
        p3 = plates_dir / "s3_bg.png"
        h3 = plates_dir / "s3_hud.png"
        if secondary_shot:
            fit_contain_studio(Image.open(secondary_shot), WIDTH, HEIGHT).save(p3)
            draw_hud_overlay(WIDTH, HEIGHT, scenes[2]["step"], scenes[2]["subtitle"], str(chapter_meta["number"]), lang, 0.78).save(h3)
            m3 = "zoom_in"
        elif primary_shot:
            fit_contain_studio(Image.open(primary_shot), WIDTH, HEIGHT).save(p3)
            draw_hud_overlay(
                WIDTH, HEIGHT, scenes[2]["step"], scenes[2]["subtitle"], str(chapter_meta["number"]), lang, 0.78,
                highlights=script_lang.get("highlights") or [],
            ).save(h3)
            m3 = "pan_focus"
        else:
            render_summary_or_outro_plate(script_lang, chapter_meta, lang, None, is_outro=False).save(p3)
            draw_hud_overlay(WIDTH, HEIGHT, scenes[2]["step"], scenes[2]["subtitle"], str(chapter_meta["number"]), lang, 0.78).save(h3)
            m3 = "static"
        s3_mp4 = segs_dir / "s3.mp4"
        render_motion_segment(p3, h3, sc3_dur + SCENE_PAUSE_SEC, s3_mp4, motion=m3)
        seg_files.append(s3_mp4)
        audio_concat_lines.extend([f"file '{sc3_mp3}'", f"file '{silence_mp3}'"])

        # Scene 4: Executive Summary Highlights (first ~65%) + Branded Outro Card (last ~35% + 1.0s tail)
        sc4_mp3, sc4_dur = audio_info[3]
        outro_tail = min(3.4, max(2.2, sc4_dur * 0.35)) + 0.9
        lead_dur = max(2.0, sc4_dur + 0.9 - outro_tail)

        p4a = plates_dir / "s4a_bg.png"
        h4a = plates_dir / "s4a_hud.png"
        render_summary_or_outro_plate(script_lang, chapter_meta, lang, primary_shot, is_outro=False).save(p4a)
        draw_hud_overlay(WIDTH, HEIGHT, scenes[3]["step"], scenes[3]["subtitle"], str(chapter_meta["number"]), lang, 0.92).save(h4a)
        s4a_mp4 = segs_dir / "s4a.mp4"
        render_motion_segment(p4a, h4a, lead_dur, s4a_mp4, motion="static")
        seg_files.append(s4a_mp4)

        p4b = plates_dir / "s4b_bg.png"
        render_summary_or_outro_plate(script_lang, chapter_meta, lang, primary_shot, is_outro=True).save(p4b)
        s4b_mp4 = segs_dir / "s4b.mp4"
        render_motion_segment(p4b, None, outro_tail, s4b_mp4, motion="static")
        seg_files.append(s4b_mp4)

        audio_concat_lines.append(f"file '{sc4_mp3}'")

        # 3. Concat video & audio -> final web-optimized MP4
        vlist = work_dir / "vlist.txt"
        vlist.write_text("\n".join(f"file '{f}'" for f in seg_files) + "\n", encoding="utf-8")

        alist = work_dir / "alist.txt"
        alist.write_text("\n".join(audio_concat_lines) + "\n", encoding="utf-8")

        full_audio = work_dir / "full_audio.m4a"
        subprocess.run(
            [FFMPEG, "-y", "-f", "concat", "-safe", "0", "-i", str(alist), "-c:a", "aac", "-b:a", "96k", "-ar", "44100", "-ac", "2", str(full_audio)],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True,
        )

        tmp_mp4 = work_dir / "final.mp4"
        res = subprocess.run(
            [
                FFMPEG, "-y",
                "-f", "concat", "-safe", "0", "-i", str(vlist),
                "-i", str(full_audio),
                "-c:v", "copy",
                "-c:a", "copy",
                "-movflags", "+faststart",
                str(tmp_mp4),
            ],
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
        )
        if res.returncode != 0:
            raise RuntimeError(f"Final mux error: {res.stderr[-400:]}")

        shutil.move(str(tmp_mp4), str(out_mp4))
        return {"slug": slug, "lang": lang, "status": "rendered", "size": out_mp4.stat().st_size}
    finally:
        shutil.rmtree(work_dir, ignore_errors=True)


def rebuild_videos_manifest(chapters_list: list[dict], scripts_by_id: dict) -> None:
    catalog = {}
    for ch in chapters_list:
        slug = ch["id"]
        sc = scripts_by_id.get(slug)
        if not sc:
            continue
        poster = (ch.get("screenshots") or [{}])[0].get("src") or f"/screenshots/{slug}.png"
        entry = {"slug": slug, "poster": poster}
        has_any = False
        for lang in ("tr", "en"):
            mp4 = VIDEOS_ROOT / lang / f"{slug}.mp4"
            if mp4.exists() and mp4.stat().st_size > 100_000:
                has_any = True
                dur_sec = probe_duration_sec(mp4)
                size_mb = f"{mp4.stat().st_size / (1024 * 1024):.1f} MB"
                cfg_lang = (CONFIG.get("languages") or {}).get(lang) or {}
                sl = sc[lang]
                entry[lang] = {
                    "src": f"/videos/{lang}/{slug}.mp4",
                    "downloadName": f"nornia-{slug}-{lang}.mp4",
                    "title": sl["title"],
                    "description": sl["description"],
                    "duration": format_duration_label(dur_sec, lang),
                    "sizeMb": size_mb,
                    "voice": cfg_lang.get("voice") or CONFIG["voice"],
                }
        if has_any:
            catalog[slug] = entry

    js = f"""/**
 * Nornia Dokümantasyon Portalı — Eğitim Videoları Kataloğu (TR & EN)
 * -------------------------------------------------------------------
 * MP4 dosyaları Git'e dahil edilmez; panel sunucusunda
 * `/var/www/nornia-docs/videos/{{tr,en}}/<slug>.mp4` dizininden statik olarak sunulur.
 * `scripts/portals/render_studio_videos.py` tarafından otomatik güncellenir.
 */

export const TRAINING_VIDEOS = {json.dumps(catalog, ensure_ascii=False, indent=2)};

export function getChapterVideo(chapterId) {{
  if (!chapterId) return null;
  const entry = TRAINING_VIDEOS[chapterId];
  if (!entry) return null;
  if (entry.aliasOf) {{
    return TRAINING_VIDEOS[entry.aliasOf] || null;
  }}
  return entry;
}}

export function hasChapterVideo(chapterId) {{
  return Boolean(getChapterVideo(chapterId));
}}
"""
    MANIFEST_JS_PATH.write_text(js, encoding="utf-8")
    print(f"[MANIFEST] {len(catalog)} bölüm kaydedildi -> {MANIFEST_JS_PATH}")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--chapters-json", required=True)
    ap.add_argument("--scripts-json", required=True)
    ap.add_argument("--slug", default="", help="Comma-separated slugs to render (default: all)")
    ap.add_argument("--lang", default="tr,en")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--manifest-only", action="store_true")
    args = ap.parse_args()

    chapters = json.loads(Path(args.chapters_json).read_text(encoding="utf-8"))
    scripts_list = json.loads(Path(args.scripts_json).read_text(encoding="utf-8"))
    scripts_by_id = {s["id"]: s for s in scripts_list}

    if args.manifest_only:
        rebuild_videos_manifest(chapters, scripts_by_id)
        return

    langs = [x.strip() for x in args.lang.split(",") if x.strip() in ("tr", "en")]
    only_slugs = {x.strip() for x in args.slug.split(",") if x.strip()} if args.slug else None

    jobs = []
    for ch in chapters:
        if only_slugs and ch["id"] not in only_slugs:
            continue
        if ch["id"] not in scripts_by_id:
            print(f"[WARN] Script eksik: {ch['id']}")
            continue
        for lang in langs:
            jobs.append((ch, scripts_by_id[ch["id"]], lang))

    t0 = time.time()
    print(f"[START] Toplam {len(jobs)} video görevi ({args.workers} paralel işçi)...")
    done = 0
    failed = []

    with concurrent.futures.ProcessPoolExecutor(max_workers=args.workers) as pool:
        futs = {pool.submit(render_single_video, ch, sc, lg, args.force): (ch["id"], lg) for ch, sc, lg in jobs}
        for fut in concurrent.futures.as_completed(futs):
            slug, lg = futs[fut]
            done += 1
            try:
                r = fut.result()
                mb = r["size"] / (1024 * 1024)
                if done % 10 == 0 or done == len(jobs) or r["status"] == "rendered":
                    print(f"  [{done}/{len(jobs)}] {slug} ({lg.upper()}) -> {r['status']} ({mb:.2f} MB)", flush=True)
            except Exception as e:
                failed.append((slug, lg, str(e)))
                print(f"  [ERR] {slug} ({lg.upper()}): {e}", flush=True)

    elapsed = time.time() - t0
    print(f"[DONE] {done - len(failed)}/{len(jobs)} başarılı, {len(failed)} hata ({elapsed:.1f}s)")
    rebuild_videos_manifest(chapters, scripts_by_id)

    if failed:
        print("FAILED ITEMS:", json.dumps(failed, ensure_ascii=False, indent=2))
        sys.exit(1)


if __name__ == "__main__":
    main()
