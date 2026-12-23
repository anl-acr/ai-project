#!/usr/bin/env bash
# ==============================================================================
# Nornia Pre-Release QA Regression Gate
# ==============================================================================
# Kullanım:
#   bash scripts/run_qa_gate.sh                      # Hızlı kapı (Statik + Offline Servis)
#   bash scripts/run_qa_gate.sh --with-build         # + Next.js Frontend build doğrulaması
#   bash scripts/run_qa_gate.sh --live http://127.0.0.1:8000
#   bash scripts/run_qa_gate.sh --live http://127.0.0.1:8000 --ui https://app.nornia.com.tr --email ... --pass ...
# ==============================================================================
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

WITH_BUILD=0
LIVE_URL=""
UI_URL=""
UI_EMAIL=""
UI_PASS=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --with-build) WITH_BUILD=1; shift ;;
    --live)       LIVE_URL="$2"; shift 2 ;;
    --ui)         UI_URL="$2"; shift 2 ;;
    --email)      UI_EMAIL="$2"; shift 2 ;;
    --pass)       UI_PASS="$2"; shift 2 ;;
    -h|--help)
      sed -n '2,12p' "$0"
      exit 0
      ;;
    *) echo "[HATA] Bilinmeyen parametre: $1"; exit 1 ;;
  esac
done

PY_BIN="python3"
if [[ -x "${ROOT_DIR}/venv/bin/python3" ]]; then
  PY_BIN="${ROOT_DIR}/venv/bin/python3"
elif [[ -x "${ROOT_DIR}/backend/venv/bin/python3" ]]; then
  PY_BIN="${ROOT_DIR}/backend/venv/bin/python3"
fi

echo "========================================================================"
echo "  NORNIA OTOMATİK REGRESYON KAPISI (PRE-RELEASE QA GATE)"
echo "  Python: ${PY_BIN}"
echo "========================================================================"

# Layer 1: Static code, modal prop contract, permission parity, MV3 ext & bash checks
"$PY_BIN" scripts/qa/static_audit.py

# Layer 2: Backend service unit + optional live API smoke tests
if [[ -n "$LIVE_URL" ]]; then
  "$PY_BIN" scripts/qa/api_smoke_tests.py --live-url "$LIVE_URL"
else
  "$PY_BIN" scripts/qa/api_smoke_tests.py
fi

# Optional Layer 2b: Next.js production build check
if [[ "$WITH_BUILD" -eq 1 ]]; then
  echo ""
  echo "[BUILD] Next.js Frontend üretim derlemesi doğrulanıyor..."
  (cd "${ROOT_DIR}/frontend" && npm run build)
fi

# Optional Layer 3: Headless Chrome UI E2E regression check
if [[ -n "$UI_URL" ]]; then
  echo ""
  UI_ARGS=(--url "$UI_URL")
  [[ -n "$UI_EMAIL" ]] && UI_ARGS+=(--email "$UI_EMAIL")
  [[ -n "$UI_PASS" ]] && UI_ARGS+=(--pass "$UI_PASS")
  node scripts/qa/ui_e2e_check.mjs "${UI_ARGS[@]}"
fi

echo ""
echo "========================================================================"
echo "  [ONAYLANDI] Nornia QA Regresyon Kapısı başarıyla geçildi!"
echo "========================================================================"
