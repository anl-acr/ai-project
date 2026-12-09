#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
export PBX_URL="${PBX_URL:-https://app.nornia.com.tr}"
export PBX_USER="${PBX_USER:-anl.acr@gmail.com}"
export PBX_PASS="${PBX_PASS:-test}"
export NORNIA_SHARED_PROFILE="/tmp/nornia-docs-live-shared-$$"

cleanup() {
  rm -rf "${NORNIA_SHARED_PROFILE}" 2>/dev/null || true
}
trap cleanup EXIT

mkdir -p "${NORNIA_SHARED_PROFILE}"

SCRIPTS=(
  "scripts/portals/capture_pbx_screenshots.mjs"
  "scripts/portals/capture_docs_new_screens_live.mjs"
  "scripts/portals/capture_edit_modals.mjs"
  "scripts/portals/capture_all_tabs.mjs"
  "scripts/portals/capture_profile_and_callcenter.mjs"
  "scripts/portals/capture_level3_modals.mjs"
  "scripts/portals/capture_deskphone_4tabs.mjs"
  "scripts/portals/capture_toggled_features.mjs"
  "scripts/portals/capture_all_44_reports.mjs"
  "scripts/portals/capture_webphone_active_screens.mjs"
)

cd "${REPO_ROOT}"
TOTAL="${#SCRIPTS[@]}"
IDX=0
FAILED=()

for s in "${SCRIPTS[@]}"; do
  IDX=$((IDX + 1))
  echo ""
  echo "======================================================================"
  echo "  [${IDX}/${TOTAL}] ${s}"
  echo "======================================================================"
  if ! node "${s}"; then
    echo "  [WARN] ${s} hata ile sonlandı, sonraki script'e geçiliyor..."
    FAILED+=("${s}")
  fi
  sleep 1
done

echo ""
echo "======================================================================"
echo "  CANLI ÇEKİM TAMAMLANDI (${TOTAL} betik, hata: ${#FAILED[@]})"
if [[ "${#FAILED[@]}" -gt 0 ]]; then
  printf '  Hatalı betikler: %s\n' "${FAILED[*]}"
fi
echo "======================================================================"
