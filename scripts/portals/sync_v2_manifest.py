#!/usr/bin/env python3
"""
Reads `app_training_scripts_v2.json`, `beats_timing_<lang>.json`, and the final
`docs/videos/<lang>/uygulama-*.mp4` files on disk to deterministically update
`portals/docs-portal/data/videosManifest.js` with exact durations, file sizes,
and clickable chapter timestamps (zero race conditions).
"""
from __future__ import annotations
import json
import os
import sys
from pathlib import Path

SCRATCH_PYDEPS = "/Users/anilacar/.gemini/antigravity/brain/dea7efc9-075a-4b80-a53a-325b5bbfdfa9/scratch/video_demo/pydeps"
if os.path.isdir(SCRATCH_PYDEPS) and SCRATCH_PYDEPS not in sys.path:
    sys.path.insert(0, SCRATCH_PYDEPS)

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from render_studio_videos import VIDEOS_ROOT, probe_duration_sec

REPO_ROOT = SCRIPT_DIR.parents[1]
SCRIPTS_V2 = SCRIPT_DIR / "app_training_scripts_v2.json"
V2_ROOT = Path("/Users/anilacar/.gemini/antigravity/brain/dea7efc9-075a-4b80-a53a-325b5bbfdfa9/scratch/app_training_v2")
MANIFEST_PATH = REPO_ROOT / "portals/docs-portal/data/videosManifest.js"
INTRO_SEC = 2.6
BEAT_PAUSE_SEC = 0.25


def fmt_mmss(sec: float) -> str:
    s = max(0, int(round(sec)))
    return f"{s // 60:02d}:{s % 60:02d}"


def build_item(slug: str, tab_label: str, specs: dict, timing: dict, lang: str = "tr") -> dict:
    spec = specs[slug]
    sl = spec[lang]
    mp4 = VIDEOS_ROOT / lang / f"{slug}.mp4"
    dur = probe_duration_sec(mp4)
    mb = mp4.stat().st_size / (1024 * 1024)

    chapters = []
    cur = INTRO_SEC
    for ch in sl["chapters"]:
        chapters.append({
            "timeSec": int(round(cur)),
            "timeStr": fmt_mmss(cur),
            "label": ch["chapter"],
        })
        for beat in ch["beats"]:
            cur += float(timing[slug][beat["id"]]["dur_sec"]) + BEAT_PAUSE_SEC

    return {
        "slug": slug,
        "platform": spec["platform"],
        "badge": spec["badge"],
        "tabLabel": tab_label,
        "poster": spec["poster"],
        lang: {
            "slug": slug,
            "lang": lang,
            "src": f"/videos/{lang}/{slug}.mp4",
            "downloadName": f"nornia-{slug}-{lang}.mp4",
            "title": sl["title"],
            "description": sl["description"],
            "duration": fmt_mmss(dur),
            "sizeMb": f"{mb:.1f} MB",
            "chapters": chapters,
        },
    }


def main():
    specs = json.loads(SCRIPTS_V2.read_text(encoding="utf-8"))
    timing = json.loads((V2_ROOT / "beats_timing_tr.json").read_text(encoding="utf-8"))

    item_web = build_item("uygulama-web-telefon-egitimi", "Web Telefon Eğitimi", specs, timing, "tr")
    item_desk = build_item("uygulama-runa-masaustu-egitimi", "RUNA Masaüstü (Win/Mac)", specs, timing, "tr")
    item_mob = build_item("uygulama-runa-mobil-egitimi", "RUNA Mobil (iOS/Android)", specs, timing, "tr")

    raw = MANIFEST_PATH.read_text(encoding="utf-8")
    prefix = "export const TRAINING_VIDEOS = "
    idx_start = raw.index(prefix) + len(prefix)
    idx_end = raw.index(";\n\nexport function getChapterVideo")
    data = json.loads(raw[idx_start:idx_end])

    data["masaustu-mobil-ve-webphone"] = {
        "slug": "masaustu-mobil-ve-webphone",
        "poster": item_desk["poster"],
        "defaultIndex": 0,
        "playlist": [item_desk, item_mob, item_web],
        "tr": item_desk["tr"],
    }
    data["cagri-paneli-web-telefon-aktif-cagri"] = {
        "slug": "cagri-paneli-web-telefon-aktif-cagri",
        "poster": item_web["poster"],
        "defaultIndex": 0,
        "playlist": [item_web, item_desk, item_mob],
        "tr": item_web["tr"],
    }
    data["temsilci-cagri-paneli-kilavuzu"] = {
        "slug": "temsilci-cagri-paneli-kilavuzu",
        "poster": item_web["poster"],
        "defaultIndex": 0,
        "playlist": [item_web, item_desk, item_mob],
        "tr": item_web["tr"],
    }

    new_raw = raw[:idx_start] + json.dumps(data, ensure_ascii=False, indent=2) + raw[idx_end:]
    MANIFEST_PATH.write_text(new_raw, encoding="utf-8")
    for it in (item_web, item_desk, item_mob):
        t = it["tr"]
        print(f"  [SYNCED] {it['slug']}: {t['duration']} | {t['sizeMb']} | {len(t['chapters'])} chapters")


if __name__ == "__main__":
    main()
