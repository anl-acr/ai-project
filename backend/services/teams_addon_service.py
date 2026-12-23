"""
Microsoft Teams Add-On (Embedded WebRTC App) Dynamic Package Service.
Builds a customer-domain-specific nornia-teams-app.zip on the fly so any
on-premise or cloud customer can upload it directly to Microsoft Teams Admin Center.
"""

from __future__ import annotations

import io
import json
import os
import re
import uuid
import zipfile
from pathlib import Path
from typing import Dict, Any

PROJECT_ROOT = Path(__file__).resolve().parents[2]
TEAMS_APP_DIR = PROJECT_ROOT / "teams-app"

_SAFE_DOMAIN_RE = re.compile(r"^[A-Za-z0-9.-]{3,120}(?::\d{1,5})?$")


def sanitize_teams_domain(raw_domain: str) -> str:
    d = str(raw_domain or "").strip()
    d = re.sub(r"^https?://", "", d, flags=re.IGNORECASE).strip("/")
    d = d.split("/")[0].strip()
    if not d or not _SAFE_DOMAIN_RE.match(d):
        return "app.nornia.com.tr"
    return d


def build_teams_manifest(domain: str, app_name: str = "Nornia Telefon") -> Dict[str, Any]:
    clean_domain = sanitize_teams_domain(domain)
    clean_name = (str(app_name or "Nornia Telefon").strip() or "Nornia Telefon")[:30]
    manifest_tpl = TEAMS_APP_DIR / "manifest.json"
    if manifest_tpl.is_file():
        data = json.loads(manifest_tpl.read_text(encoding="utf-8"))
    else:
        data = {
            "$schema": "https://developer.microsoft.com/en-us/json-schemas/teams/v1.17/MicrosoftTeams.schema.json",
            "manifestVersion": "1.17",
            "version": "1.0.0",
            "developer": {
                "name": "Nornia Kurumsal İletişim",
                "websiteUrl": "https://www.nornia.com.tr",
                "privacyUrl": "https://www.nornia.com.tr/gizlilik-politikasi",
                "termsOfUseUrl": "https://dokuman.nornia.com.tr/masaustu-mobil-ve-webphone/",
            },
            "icons": {"color": "color.png", "outline": "outline.png"},
            "name": {"short": clean_name, "full": "Nornia Kurumsal AI Santral & Web Telefon"},
            "description": {
                "short": "Microsoft Teams içinden Nornia santralinizle gelen ve giden çağrılar yapın.",
                "full": "Nornia Telefon eklentisi, ek Microsoft Teams Phone lisansı veya harici SBC gerektirmeden doğrudan Microsoft Teams içinden kurumsal WebRTC telefon, rehber ve kayıp çağrı takibi sunar.",
            },
            "accentColor": "#0EA5E9",
            "staticTabs": [],
            "permissions": ["identity", "messageTeamMembers"],
            "devicePermissions": ["media", "notifications"],
            "showLoadingIndicator": False,
        }

    data["id"] = str(uuid.uuid5(uuid.NAMESPACE_DNS, f"teams.{clean_domain}"))
    data.setdefault("name", {})["short"] = clean_name

    base_https = f"https://{clean_domain}"
    data["staticTabs"] = [
        {
            "entityId": "nornia-webphone",
            "name": "Telefon",
            "contentUrl": f"{base_https}/teams?view=webphone&theme={{theme}}",
            "websiteUrl": f"{base_https}/?tab=cagri-merkezi",
            "scopes": ["personal"],
        },
        {
            "entityId": "nornia-missed",
            "name": "Kayıp & Geçmiş",
            "contentUrl": f"{base_https}/teams?view=missed&theme={{theme}}",
            "websiteUrl": f"{base_https}/?tab=cagri-merkezi",
            "scopes": ["personal"],
        },
        {
            "entityId": "nornia-contacts",
            "name": "Rehber",
            "contentUrl": f"{base_https}/teams?view=contacts&theme={{theme}}",
            "websiteUrl": f"{base_https}/?tab=rehber",
            "scopes": ["personal"],
        },
    ]

    host_only = clean_domain.split(":")[0]
    valid_domains = [host_only]
    if host_only.endswith(".nornia.com.tr") and "*.nornia.com.tr" not in valid_domains:
        valid_domains.append("*.nornia.com.tr")
    data["validDomains"] = valid_domains
    return data


def build_teams_app_zip_bytes(domain: str, app_name: str = "Nornia Telefon") -> tuple[bytes, str]:
    clean_domain = sanitize_teams_domain(domain)
    manifest = build_teams_manifest(clean_domain, app_name=app_name)
    color_path = TEAMS_APP_DIR / "color.png"
    outline_path = TEAMS_APP_DIR / "outline.png"

    if not color_path.is_file() or not outline_path.is_file():
        raise FileNotFoundError("teams-app/color.png veya outline.png bulunamadı.")

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("manifest.json", json.dumps(manifest, ensure_ascii=False, indent=2).encode("utf-8"))
        zf.write(color_path, arcname="color.png")
        zf.write(outline_path, arcname="outline.png")

    safe_slug = re.sub(r"[^a-z0-9.-]+", "-", clean_domain.lower()).strip("-")
    filename = f"nornia-teams-app-{safe_slug}.zip"
    return buf.getvalue(), filename
