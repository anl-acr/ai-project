#!/usr/bin/env python3
"""
Nornia Pre-Release QA Gate — Layer 1: Static Code, Prop Contract & Rule Auditor
===============================================================================
Catches high-impact regressions in seconds BEFORE building or deploying:
  1. Python syntax compilation across backend/ (excluding venv/__pycache__)
  2. React ConfirmDeleteModal prop contract check (must pass isOpen + onConfirm + onClose/onCancel)
  3. Browser-native confirm()/alert() regression guard in frontend/components/
  4. Granular permission registration parity (SettingsPanel subtabs -> RoleSettings SYSTEM_FEATURES)
  5. Chrome Extension MV3 manifest, icons & JS syntax verification
  6. Shell script syntax verification (scripts/ha/*.sh, scripts/build_chrome_extension.sh)
"""

from __future__ import annotations

import json
import os
import py_compile
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RED = "\033[0;31m"
GREEN = "\033[0;32m"
AMBER = "\033[1;33m"
CYAN = "\033[0;36m"
NC = "\033[0m"

errors: list[str] = []
warnings: list[str] = []


def ok(msg: str) -> None:
    print(f"{GREEN}  [PASS]{NC} {msg}")


def warn(msg: str) -> None:
    warnings.append(msg)
    print(f"{AMBER}  [WARN]{NC} {msg}")


def fail(msg: str) -> None:
    errors.append(msg)
    print(f"{RED}  [FAIL]{NC} {msg}")


def check_python_syntax() -> None:
    print(f"\n{CYAN}[1/6] Backend Python Syntax Kontrolü (py_compile){NC}")
    backend_dir = ROOT / "backend"
    py_files = [
        p
        for p in backend_dir.rglob("*.py")
        if "venv" not in p.parts and "__pycache__" not in p.parts and ".venv" not in p.parts
    ]
    bad = 0
    for pf in sorted(py_files):
        try:
            py_compile.compile(str(pf), doraise=True)
        except py_compile.PyCompileError as exc:
            bad += 1
            fail(f"Python syntax hatası: {pf.relative_to(ROOT)} -> {exc.msg}")
    if bad == 0:
        ok(f"{len(py_files)} Python dosyası hatasız derlendi.")


def check_confirm_delete_modals() -> None:
    print(f"\n{CYAN}[2/6] ConfirmDeleteModal Prop Sözleşmesi Kontrolü{NC}")
    fe_dirs = [ROOT / "frontend" / "components", ROOT / "frontend" / "pages"]
    jsx_tag_re = re.compile(r"<ConfirmDeleteModal\b([\s\S]*?)/>", re.MULTILINE)
    checked = 0
    bad = 0

    for base in fe_dirs:
        if not base.exists():
            continue
        for jf in sorted(base.rglob("*.js")):
            text = jf.read_text(encoding="utf-8", errors="ignore")
            if "<ConfirmDeleteModal" not in text:
                continue
            for m in jsx_tag_re.finditer(text):
                checked += 1
                props_blob = m.group(1)
                line_no = text[: m.start()].count("\n") + 1
                rel = f"{jf.relative_to(ROOT)}:{line_no}"

                has_open = bool(re.search(r"\bisOpen\s*=", props_blob))
                has_confirm = bool(re.search(r"\bonConfirm\s*=", props_blob))
                has_cancel_or_close = bool(re.search(r"\b(onClose|onCancel)\s*=", props_blob))

                if not has_open:
                    bad += 1
                    fail(f"ConfirmDeleteModal eksik 'isOpen' prop -> {rel}")
                if not has_confirm:
                    bad += 1
                    fail(f"ConfirmDeleteModal eksik 'onConfirm' prop -> {rel}")
                if not has_cancel_or_close:
                    bad += 1
                    fail(f"ConfirmDeleteModal eksik 'onClose'/'onCancel' prop (Vazgeç/X çalışmaz!) -> {rel}")

    if bad == 0:
        ok(f"{checked} adet <ConfirmDeleteModal /> kullanımı sözleşmeye tam uyumlu.")


def check_native_confirm_guard() -> None:
    print(f"\n{CYAN}[3/6] Tarayıcı Native confirm() Kullanım Denetimi{NC}")
    fe_dirs = [ROOT / "frontend" / "components", ROOT / "frontend" / "pages"]
    # Matches window.confirm(...) or bare confirm(...) not preceded by word/dot/function def
    native_confirm_re = re.compile(r"(?:window\.confirm\s*\(|(?<![A-Za-z0-9_$.])confirm\s*\()")
    hits = []
    for base in fe_dirs:
        if not base.exists():
            continue
        for jf in sorted(base.rglob("*.js")):
            for lineno, line in enumerate(jf.read_text(encoding="utf-8", errors="ignore").splitlines(), start=1):
                stripped = line.strip()
                if (
                    stripped.startswith("//")
                    or stripped.startswith("*")
                    or stripped.startswith("{/*")
                    or "/*" in stripped
                ):
                    continue
                if "ConfirmDeleteModal" in line or "def confirm" in line or "function confirm" in line:
                    continue
                # Strip quoted strings so documentation/test description text like "tarayıcı confirm()" isn't flagged
                no_strings = re.sub(r'(["\'`])(?:\\.|(?!\1).)*\1', "", line)
                if native_confirm_re.search(no_strings):
                    hits.append(f"{jf.relative_to(ROOT)}:{lineno}: {stripped[:90]}")

    if hits:
        warn(f"{len(hits)} yerde tarayıcı native confirm() tespit edildi (ConfirmDeleteModal kullanılmalı):")
        for h in hits[:8]:
            print(f"       - {h}")
    else:
        ok("Hiçbir bileşende tarayıcı native confirm() kullanımı yok.")


def check_permission_registration_parity() -> None:
    print(f"\n{CYAN}[4/6] Granüler Yetki Kayıt Tutarlılığı (SettingsPanel -> RoleSettings){NC}")
    sp_path = ROOT / "frontend" / "components" / "settings" / "SettingsPanel.js"
    rs_path = ROOT / "frontend" / "components" / "settings" / "RoleSettings.js"
    if not sp_path.exists() or not rs_path.exists():
        warn("SettingsPanel.js veya RoleSettings.js bulunamadı, atlanıyor.")
        return

    sp_txt = sp_path.read_text(encoding="utf-8", errors="ignore")
    rs_txt = rs_path.read_text(encoding="utf-8", errors="ignore")

    m = re.search(r"const\s+subTabToFeatureMap\s*=\s*\{([\s\S]*?)\};", sp_txt)
    if not m:
        warn("subTabToFeatureMap bloğu ayrıştırılamadı.")
        return

    mapped_features = set(re.findall(r":\s*[\"']([a-z0-9_]+)[\"']", m.group(1)))
    registered_ids = set(re.findall(r"\{\s*id:\s*[\"']([a-z0-9_]+)[\"']", rs_txt))

    # Built-in exemptions handled outside SYSTEM_FEATURES (e.g., system_version / restore_points)
    exempt = {"system_version", "restore_points", "tenants", "live_translator", "screen_monitoring"}
    missing = sorted(f for f in mapped_features if f not in registered_ids and f not in exempt)

    if missing:
        for feat in missing:
            fail(f"SettingsPanel özelliği RoleSettings SYSTEM_FEATURES içinde kayıtlı değil: '{feat}'")
    else:
        ok(f"Tüm {len(mapped_features)} Sistem Ayarları özelliği RoleSettings ile senkron.")


def check_chrome_extension() -> None:
    print(f"\n{CYAN}[5/7] Chrome Click-to-Dial Eklentisi (MV3) Doğrulaması{NC}")
    ext_dir = ROOT / "chrome-extension"
    manifest_path = ext_dir / "manifest.json"
    if not manifest_path.exists():
        warn("chrome-extension/manifest.json bulunamadı.")
        return

    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except Exception as exc:
        fail(f"manifest.json geçersiz JSON: {exc}")
        return

    if manifest.get("manifest_version") != 3:
        fail("Chrome eklentisi Manifest V3 olmalıdır.")

    # Verify all icon files exist
    icons = manifest.get("icons") or {}
    for size, rel_path in icons.items():
        icon_file = ext_dir / rel_path
        if not icon_file.exists():
            fail(f"Eksik eklenti ikonu ({size}px): chrome-extension/{rel_path}")

    # Verify popup & service worker exist
    sw = (manifest.get("background") or {}).get("service_worker")
    if sw and not (ext_dir / sw).exists():
        fail(f"Eksik service worker: chrome-extension/{sw}")
    popup = (manifest.get("action") or {}).get("default_popup")
    if popup and not (ext_dir / popup).exists():
        fail(f"Eksik popup HTML: chrome-extension/{popup}")

    # Verify JS syntax with node --check
    js_files = list(ext_dir.rglob("*.js"))
    js_ok = True
    for jf in js_files:
        proc = subprocess.run(["node", "--check", str(jf)], capture_output=True, text=True)
        if proc.returncode != 0:
            js_ok = False
            fail(f"Chrome eklentisi JS syntax hatası ({jf.relative_to(ROOT)}): {proc.stderr.strip()}")

    if js_ok and not any("chrome-extension" in e or "manifest.json" in e for e in errors):
        ok(f"Manifest V3, {len(icons)} ikon ve {len(js_files)} JS dosyası doğrulandı.")


def check_teams_addon() -> None:
    print(f"\n{CYAN}[6/7] Microsoft Teams Add-On Paketi Doğrulaması{NC}")
    teams_dir = ROOT / "teams-app"
    manifest_path = teams_dir / "manifest.json"
    if not manifest_path.exists():
        fail("teams-app/manifest.json bulunamadı.")
        return
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except Exception as exc:
        fail(f"teams-app/manifest.json geçersiz JSON: {exc}")
        return
    if not manifest.get("manifestVersion"):
        fail("teams-app/manifest.json içinde manifestVersion eksik.")
    for img in ("color.png", "outline.png"):
        if not (teams_dir / img).exists():
            fail(f"Eksik Teams ikonu: teams-app/{img}")
    if not (ROOT / "frontend" / "pages" / "teams.js").exists():
        fail("Eksik Teams gömülü sayfa: frontend/pages/teams.js")
    if not any("teams-app" in e or "teams.js" in e for e in errors):
        ok(f"Teams Manifest v{manifest.get('manifestVersion')}, color/outline ikonları ve /teams sayfası doğrulandı.")


def check_shell_scripts() -> None:
    print(f"\n{CYAN}[7/7] HA & Dağıtım Shell Script Syntax Kontrolü (bash -n){NC}")
    scripts = list((ROOT / "scripts" / "ha").glob("*.sh"))
    for extra in (
        ROOT / "scripts" / "build_chrome_extension.sh",
        ROOT / "scripts" / "build_teams_app.sh",
        ROOT / "scripts" / "run_qa_gate.sh",
    ):
        if extra.exists():
            scripts.append(extra)

    bad = 0
    for sc in sorted(scripts):
        proc = subprocess.run(["bash", "-n", str(sc)], capture_output=True, text=True)
        if proc.returncode != 0:
            bad += 1
            fail(f"Bash syntax hatası ({sc.relative_to(ROOT)}): {proc.stderr.strip()}")
    if bad == 0:
        ok(f"{len(scripts)} adet shell script hatasız doğrulandı.")


def main() -> int:
    print("=" * 72)
    print("  NORNIA PRE-RELEASE QA GATE — LAYER 1 (STATİK KOD & SÖZLEŞME DENETİMİ)")
    print("=" * 72)

    check_python_syntax()
    check_confirm_delete_modals()
    check_native_confirm_guard()
    check_permission_registration_parity()
    check_chrome_extension()
    check_teams_addon()
    check_shell_scripts()

    print("\n" + "=" * 72)
    if errors:
        print(f"{RED}  SONUÇ: BAŞARISIZ — {len(errors)} kritik hata, {len(warnings)} uyarı.{NC}")
        print("=" * 72)
        return 1
    print(f"{GREEN}  SONUÇ: BAŞARILI — 0 kritik hata, {len(warnings)} uyarı.{NC}")
    print("=" * 72)
    return 0


if __name__ == "__main__":
    sys.exit(main())
