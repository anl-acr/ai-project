#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EXT_DIR="${ROOT_DIR}/chrome-extension"
DIST_DIR="${EXT_DIR}/dist"
PUBLIC_DL="${ROOT_DIR}/frontend/public/downloads"
DOCS_DL="${ROOT_DIR}/portals/docs-portal/public/downloads"

VERSION="$(node -e "console.log(JSON.parse(require('fs').readFileSync('${EXT_DIR}/manifest.json','utf8')).version)")"
ZIP_NAME="nornia-click-to-dial-v${VERSION}.zip"

# Verify all referenced icon files exist
for sz in 16 32 48 128; do
  [[ -f "${EXT_DIR}/icons/icon-${sz}.png" ]] || { echo "[HATA] Eksik ikon: icons/icon-${sz}.png"; exit 1; }
done

mkdir -p "${DIST_DIR}" "${PUBLIC_DL}" "${DOCS_DL}"
rm -f "${DIST_DIR}/${ZIP_NAME}" "${PUBLIC_DL}/nornia-click-to-dial.zip" "${DOCS_DL}/nornia-click-to-dial.zip"

(
  cd "${EXT_DIR}"
  zip -rq "${DIST_DIR}/${ZIP_NAME}" \
    manifest.json \
    icons \
    background \
    content \
    popup
)

cp "${DIST_DIR}/${ZIP_NAME}" "${PUBLIC_DL}/nornia-click-to-dial.zip"
cp "${DIST_DIR}/${ZIP_NAME}" "${DOCS_DL}/nornia-click-to-dial.zip"
(cd "${DOCS_DL}" && shasum -a 256 nornia-click-to-dial.zip > nornia-click-to-dial.zip.sha256)
cp "${DOCS_DL}/nornia-click-to-dial.zip.sha256" "${PUBLIC_DL}/nornia-click-to-dial.zip.sha256"
echo "[OK] Chrome Extension paketlendi:"
echo "  - ${DIST_DIR}/${ZIP_NAME} ($(du -h "${DIST_DIR}/${ZIP_NAME}" | awk '{print $1}'))"
echo "  - ${PUBLIC_DL}/nornia-click-to-dial.zip"
echo "  - ${DOCS_DL}/nornia-click-to-dial.zip"
cat "${DOCS_DL}/nornia-click-to-dial.zip.sha256"
