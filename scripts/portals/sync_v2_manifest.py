#!/usr/bin/env python3
"""
Reads `app_training_scripts_v2.json`, `beats_timing_{tr,en}.json`, and the final
`docs/videos/{tr,en}/uygulama-*.mp4` files on disk to deterministically update
`portals/docs-portal/data/videosManifest.js` with bilingual TR + EN metadata,
exact durations, file sizes, and clickable chapter timestamps.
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


def build_lang_entry(slug: str, spec: dict, timing: dict, lang: str) -> dict | None:
    if lang not in spec or slug not in timing:
        return None
    mp4 = VIDEOS_ROOT / lang / f"{slug}.mp4"
    if not mp4.exists():
        return None
    sl = spec[lang]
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
        "lang": lang,
        "src": f"/videos/{lang}/{slug}.mp4",
        "downloadName": f"nornia-{slug}-{lang}.mp4",
        "title": sl["title"],
        "description": sl["description"],
        "duration": fmt_mmss(dur),
        "sizeMb": f"{mb:.1f} MB",
        "chapters": chapters,
    }


def build_item(slug: str, tab_label: str, tab_label_en: str, specs: dict, timings: dict) -> dict:
    spec = specs[slug]
    out = {
        "slug": slug,
        "platform": spec["platform"],
        "badge": spec["badge"],
        "tabLabel": tab_label,
        "tabLabelEn": tab_label_en,
        "poster": spec["poster"],
    }
    for lang in ("tr", "en"):
        if lang in timings:
            ent = build_lang_entry(slug, spec, timings[lang], lang)
            if ent:
                out[lang] = ent
    return out


def main():
    specs = json.loads(SCRIPTS_V2.read_text(encoding="utf-8"))
    timings = {}
    for lang in ("tr", "en"):
        tp = V2_ROOT / f"beats_timing_{lang}.json"
        if tp.exists():
            timings[lang] = json.loads(tp.read_text(encoding="utf-8"))

    item_web = build_item("uygulama-web-telefon-egitimi", "Web Telefon", "Web Phone", specs, timings)
    item_desk = build_item("uygulama-runa-masaustu-egitimi", "RUNA Masaüstü (Win/Mac)", "RUNA Desktop (Win/Mac)", specs, timings)
    item_mob = build_item("uygulama-runa-mobil-egitimi", "RUNA Mobil (iOS/Android)", "RUNA Mobile (iOS/Android)", specs, timings)

    raw = MANIFEST_PATH.read_text(encoding="utf-8")
    prefix = "export const TRAINING_VIDEOS = "
    idx_start = raw.index(prefix) + len(prefix)
    idx_end = raw.index(";\n\nexport function getChapterVideo")
    data = json.loads(raw[idx_start:idx_end])

    def pack(default_item, playlist):
        obj = {
            "slug": default_item["slug"],
            "poster": default_item["poster"],
            "defaultIndex": 0,
            "playlist": playlist,
        }
        for lg in ("tr", "en"):
            if lg in default_item:
                obj[lg] = default_item[lg]
        return obj

    data["masaustu-mobil-ve-webphone"] = pack(item_desk, [item_desk, item_mob, item_web])
    data["cagri-paneli-web-telefon-aktif-cagri"] = pack(item_web, [item_web, item_desk, item_mob])
    data["temsilci-cagri-paneli-kilavuzu"] = pack(item_web, [item_web, item_desk, item_mob])

    new_raw = raw[:idx_start] + json.dumps(data, ensure_ascii=False, indent=2) + raw[idx_end:]
    MANIFEST_PATH.write_text(new_raw, encoding="utf-8")
    for it in (item_web, item_desk, item_mob):
        parts = [f"{lg.upper()}={it[lg]['duration']} ({it[lg]['sizeMb']}, {len(it[lg]['chapters'])}ch)" for lg in ("tr", "en") if lg in it]
        print(f"  [SYNCED] {it['slug']}: " + " | ".join(parts))


if __name__ == "__main__":
    main()
