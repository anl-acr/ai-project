#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TEAMS_DIR="${ROOT_DIR}/teams-app"
DIST_DIR="${TEAMS_DIR}/dist"
PUBLIC_DL="${ROOT_DIR}/frontend/public/downloads"
DOCS_DL="${ROOT_DIR}/portals/docs-portal/public/downloads"

DOMAIN="app.nornia.com.tr"
APP_NAME="Nornia Telefon"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --domain) DOMAIN="$2"; shift 2 ;;
    --name)   APP_NAME="$2"; shift 2 ;;
    *) echo "[HATA] Bilinmeyen parametre: $1"; exit 1 ;;
  esac
done

for img in color.png outline.png; do
  [[ -f "${TEAMS_DIR}/${img}" ]] || { echo "[HATA] Eksik Teams ikonu: teams-app/${img}"; exit 1; }
done

mkdir -p "${DIST_DIR}" "${PUBLIC_DL}" "${DOCS_DL}"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

python3 - "$TEAMS_DIR/manifest.json" "$TMP_DIR/manifest.json" "$DOMAIN" "$APP_NAME" <<'PY'
import json, sys, uuid

src, dst, domain, app_name = sys.argv[1:5]
clean_domain = domain.replace("https://", "").replace("http://", "").strip("/")
data = json.load(open(src, "r", encoding="utf-8"))
data["id"] = str(uuid.uuid5(uuid.NAMESPACE_DNS, f"teams.{clean_domain}"))
data["name"]["short"] = app_name[:30]
for tab in data.get("staticTabs", []):
    tab["contentUrl"] = tab["contentUrl"].replace("app.nornia.com.tr", clean_domain)
    tab["websiteUrl"] = tab["websiteUrl"].replace("app.nornia.com.tr", clean_domain)
valid = [clean_domain]
if clean_domain.endswith(".nornia.com.tr") and "*.nornia.com.tr" not in valid:
    valid.append("*.nornia.com.tr")
data["validDomains"] = valid
with open(dst, "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, indent=2)
PY

cp "${TEAMS_DIR}/color.png" "${TMP_DIR}/color.png"
cp "${TEAMS_DIR}/outline.png" "${TMP_DIR}/outline.png"

VERSION="$(node -e "console.log(JSON.parse(require('fs').readFileSync('${TEAMS_DIR}/manifest.json','utf8')).version)")"
ZIP_NAME="nornia-teams-app-v${VERSION}.zip"
rm -f "${DIST_DIR}/${ZIP_NAME}" "${PUBLIC_DL}/nornia-teams-app.zip" "${DOCS_DL}/nornia-teams-app.zip"

(
  cd "${TMP_DIR}"
  zip -rq "${DIST_DIR}/${ZIP_NAME}" manifest.json color.png outline.png
)

cp "${DIST_DIR}/${ZIP_NAME}" "${PUBLIC_DL}/nornia-teams-app.zip"
cp "${DIST_DIR}/${ZIP_NAME}" "${DOCS_DL}/nornia-teams-app.zip"
(cd "${DOCS_DL}" && shasum -a 256 nornia-teams-app.zip > nornia-teams-app.zip.sha256)
cp "${DOCS_DL}/nornia-teams-app.zip.sha256" "${PUBLIC_DL}/nornia-teams-app.zip.sha256"

echo "[OK] Microsoft Teams Add-On paketlendi (Domain: ${DOMAIN}):"
echo "  - ${DIST_DIR}/${ZIP_NAME} ($(du -h "${DIST_DIR}/${ZIP_NAME}" | awk '{print $1}'))"
echo "  - ${PUBLIC_DL}/nornia-teams-app.zip"
echo "  - ${DOCS_DL}/nornia-teams-app.zip"
cat "${DOCS_DL}/nornia-teams-app.zip.sha256"
