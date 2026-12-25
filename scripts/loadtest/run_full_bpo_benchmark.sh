#!/usr/bin/env bash
# ==============================================================================
# Nornia Tam Sistem Karma BPO Yük Testi (Ses + Kayıt + Web + API + WhatsApp + WS)
# ==============================================================================
# AYNI ANDA çalıştırır:
#   1. SIPp FULL   : Gerçek SIP + RTP + MixMonitor WAV Ses Kaydı + FastAPI/PG CDR
#   2. k6 FULL BPO : Next.js Web + Kimlik Doğrulamalı Temsilci/Wallboard/CDR/CX API
#                    + WhatsApp/Omnichannel Mesaj Yazımı + Canlı Agent WebSocketleri
#
# Kullanım (Ubuntu LoadGen 172.20.5.253):
#   bash scripts/loadtest/run_full_bpo_benchmark.sh \
#     --target-ip 172.20.5.252 \
#     --token "<ADMIN_BEARER_TOKEN>" \
#     --voice-calls 100 \
#     --web-vus 20 \
#     --agent-vus 60 \
#     --wa-rate 10 \
#     --ws-vus 40 \
#     --duration 60
# ==============================================================================
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SCENARIO="${ROOT_DIR}/scripts/loadtest/sipp/uac_rtp_call.xml"
K6_SCRIPT="${ROOT_DIR}/scripts/loadtest/k6/nornia_full_bpo_stress.js"
REPORT_DIR="${ROOT_DIR}/scripts/loadtest/reports"

TARGET_IP=""
TARGET_PORT="5060"
BASE_URL=""
AUTH_TOKEN=""
VOICE_CALLS=100
WEB_VUS=20
AGENT_VUS=60
WA_RATE=10
WS_VUS=40
DURATION=60
CALL_SEC=25

while [[ $# -gt 0 ]]; do
  case "$1" in
    --target-ip)   TARGET_IP="$2"; shift 2 ;;
    --target-port) TARGET_PORT="$2"; shift 2 ;;
    --base-url)    BASE_URL="$2"; shift 2 ;;
    --token)       AUTH_TOKEN="$2"; shift 2 ;;
    --voice-calls) VOICE_CALLS="$2"; shift 2 ;;
    --web-vus)     WEB_VUS="$2"; shift 2 ;;
    --agent-vus)   AGENT_VUS="$2"; shift 2 ;;
    --wa-rate)     WA_RATE="$2"; shift 2 ;;
    --ws-vus)      WS_VUS="$2"; shift 2 ;;
    --duration)    DURATION="$2"; shift 2 ;;
    --call-sec)    CALL_SEC="$2"; shift 2 ;;
    *) echo "[HATA] Bilinmeyen parametre: $1"; exit 1 ;;
  esac
done

[[ -n "$TARGET_IP" ]] || { echo "[HATA] --target-ip <SANTRAL_IP> zorunludur."; exit 1; }
[[ -n "$AUTH_TOKEN" ]] || { echo "[HATA] --token <BEARER> zorunludur. Santralde --print-token ile alın."; exit 1; }
[[ -n "$BASE_URL" ]] || BASE_URL="https://${TARGET_IP}"

command -v sipp >/dev/null 2>&1 || { echo "[HATA] sipp kurulu değil."; exit 1; }
command -v k6 >/dev/null 2>&1 || { echo "[HATA] k6 kurulu değil."; exit 1; }

mkdir -p "$REPORT_DIR"
TS="$(date +%Y%m%d_%H%M%S)"
REPORT_FILE="${REPORT_DIR}/nornia_full_bpo_${TS}.md"
CSV_STAT="/tmp/sipp_bpo_${TS}.csv"
ERR_LOG="/tmp/sipp_bpo_${TS}.err"
K6_LOG="/tmp/k6_bpo_${TS}.log"
rm -f "$CSV_STAT" "$ERR_LOG" "$K6_LOG"

LOCAL_IP="$(ip route get "$TARGET_IP" 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="src") print $(i+1)}' | head -n1)"
[[ -n "$LOCAL_IP" ]] || LOCAL_IP="$(hostname -I | awk '{print $1}')"
ulimit -n 65535 2>/dev/null || true

EFF_CPS="$(python3 -c "import math; print(max(6, int(math.ceil(${VOICE_CALLS} / max(5.0, ${CALL_SEC} * 0.65)))))")"
TOTAL_VOICE="$(python3 -c "print(max(${VOICE_CALLS} * 2, int(${EFF_CPS} * ${DURATION})))")"
SIPP_TIMEOUT=$(( DURATION + CALL_SEC + 60 ))

echo "========================================================================"
echo "  NORNIA TAM SİSTEM KARMA BPO YÜK TESTİ BAŞLIYOR (EŞZAMANLI 5 KATMAN)"
echo "  Hedef Santral       : ${TARGET_IP} (${BASE_URL})"
echo "  1) Ses + Kayıt + DB : ${VOICE_CALLS} eşzamanlı kayıtlı çağrı (CPS: ${EFF_CPS}, Toplam: ${TOTAL_VOICE})"
echo "  2) Next.js Web UI   : ${WEB_VUS} eşzamanlı kullanıcı"
echo "  3) Temsilci/Panel   : ${AGENT_VUS} kimlik doğrulamalı VU (Aktif/CDR/Wallboard/CX/Inbox)"
echo "  4) WhatsApp / Omni  : ${WA_RATE} mesaj/sn (PostgreSQL + Canlı WS Yayını)"
echo "  5) Canlı WebSocket  : ${WS_VUS} açık /ws/omnichannel temsilci bağlantısı"
echo "  Süre                : ${DURATION} sn"
echo "========================================================================"

# Start SIPp FULL voice+recording+CDR load in background
set +e
sipp "${TARGET_IP}:${TARGET_PORT}" \
  -sf "$SCENARIO" \
  -s "999902" \
  -i "$LOCAL_IP" \
  -mi "$LOCAL_IP" \
  -r "$EFF_CPS" \
  -l "$VOICE_CALLS" \
  -m "$TOTAL_VOICE" \
  -d "$((CALL_SEC * 1000))" \
  -recv_timeout 15000 \
  -timeout "${SIPP_TIMEOUT}s" \
  -trace_stat \
  -stf "$CSV_STAT" \
  -trace_err \
  -error_file "$ERR_LOG" \
  -fd 1 \
  -bg >/dev/null 2>&1

sleep 3

# Run k6 full-stack BPO stress simultaneously in foreground
k6 run \
  -e "BASE_URL=${BASE_URL}" \
  -e "AUTH_TOKEN=${AUTH_TOKEN}" \
  -e "WEB_VUS=${WEB_VUS}" \
  -e "AGENT_VUS=${AGENT_VUS}" \
  -e "WA_RATE=${WA_RATE}" \
  -e "WS_VUS=${WS_VUS}" \
  -e "DURATION=${DURATION}s" \
  "$K6_SCRIPT" | tee "$K6_LOG"
K6_RC=${PIPESTATUS[0]}

echo ""
echo ">>> k6 tamamlandı; kalan SIPp çağrılarının temiz kapanması bekleniyor..."
WAIT_SEC=0
while pgrep -f "sipp_bpo_${TS}.csv" >/dev/null 2>&1; do
  sleep 2
  WAIT_SEC=$((WAIT_SEC + 2))
  [[ "$WAIT_SEC" -ge 90 ]] && { pkill -f "sipp_bpo_${TS}.csv" 2>/dev/null || true; break; }
done
set -e

if [[ -f "$CSV_STAT" ]]; then
  VOICE_SUMMARY="$(python3 - "$CSV_STAT" <<'PY'
import csv, sys
with open(sys.argv[1], "r", encoding="utf-8", errors="ignore") as f:
    rows = list(csv.DictReader(f, delimiter=";"))
if not rows:
    print("0 0 0 100.0 0")
    raise SystemExit(0)
peak = max((int(r.get("CurrentCall") or 0) for r in rows), default=0)
last = rows[-1]
succ = int(last.get("SuccessfulCall(C)") or 0)
fail = int(last.get("FailedCall(C)") or 0)
tot = succ + fail
pct = round((fail / tot) * 100.0, 2) if tot > 0 else 100.0
print(f"{tot} {succ} {fail} {pct} {peak}")
PY
)"
else
  VOICE_SUMMARY="0 0 ${TOTAL_VOICE} 100.0 0"
fi

read -r V_TOT V_SUCC V_FAIL V_PCT V_PEAK <<< "$VOICE_SUMMARY"

cat > "$REPORT_FILE" <<EOF
# Nornia Enterprise IP PBX — Tam Sistem Karma BPO Yük Testi Raporu

- **Tarih:** $(date '+%Y-%m-%d %H:%M:%S %Z')
- **Hedef Santral:** \`${TARGET_IP}\` (\`${BASE_URL}\`)
- **Yük Üretici:** \`${LOCAL_IP}\` ($(nproc) vCPU / $(free -h | awk '/Mem:/{print $2}') RAM)
- **Test Süresi:** ${DURATION} sn (5 katman eşzamanlı)

## 1. Ses + MixMonitor WAV Kaydı + FastAPI/PostgreSQL CDR (SIPp Full)
- **Hedef / Gerçek Zirve Eşzamanlı Çağrı:** ${VOICE_CALLS} / **${V_PEAK}**
- **Toplam Çağrı:** ${V_TOT} | **Başarılı:** ${V_SUCC} | **Başarısız:** ${V_FAIL} | **Hata Oranı:** %${V_PCT}
$(if [[ "${V_FAIL}" -gt 0 && -s "$ERR_LOG" ]]; then echo ""; echo "**SIPp Hata Özeti:**"; echo '```'; head -n 8 "$ERR_LOG"; echo '```'; fi)

## 2. Web + Kimlik Doğrulamalı Panel API + WhatsApp/Omnichannel + Canlı WebSocket (k6)
- **Parametreler:** Web=${WEB_VUS} VU • Temsilci Panel=${AGENT_VUS} VU • WhatsApp=${WA_RATE} msg/sn • WebSocket=${WS_VUS} canlı bağlantı
- **k6 Çıkış Kodu:** ${K6_RC}

\`\`\`
$(grep -E "checks_total|checks_succeeded|checks_failed|http_reqs|http_req_failed|http_req_duration|nornia_web_ms|nornia_agent_api_ms|nornia_wallboard_ms|nornia_cdr_ms|nornia_whatsapp_write_ms|nornia_ws_events_received|nornia_ws_error_rate|nornia_fullstack_error_rate|data_received|    ✓ |    ✗ " "$K6_LOG" | grep -vE "\[[= ]+[0-9]+%\]|VUs[ ]+[0-9]+m" || true)
\`\`\`
EOF

echo ""
echo "========================================================================"
echo "  [TAMAMLANDI] Karma BPO Raporu: ${REPORT_FILE}"
echo "========================================================================"
cat "$REPORT_FILE"
