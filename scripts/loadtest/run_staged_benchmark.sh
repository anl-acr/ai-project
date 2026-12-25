#!/usr/bin/env bash
# ==============================================================================
# Nornia Kademeli Yük & Kapasite Testi Koşucusu (Rapor Üreticili)
# ==============================================================================
# 2 vCPU / 4 GB RAM varsayılan güvenli rampa: 20 -> 40 -> 60 -> 80 -> 100 -> 120
# 8-16 vCPU için: --stages "100,250,500,750,1000"
#
# Kullanım (Yük Üretici Ubuntu Makinede):
#   bash scripts/loadtest/run_staged_benchmark.sh \
#     --target-ip <SANTRAL_IP> \
#     --mode full \
#     --stages "20,40,60,80,100,120" \
#     --call-sec 25
# ==============================================================================
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SCENARIO="${ROOT_DIR}/scripts/loadtest/sipp/uac_rtp_call.xml"

TARGET_IP=""
TARGET_PORT="5060"
MODE="full" # "pure" (999901) | "full" (999902 MixMonitor+CDR)
STAGES="20,40,60,80,100,120"
CALL_SEC=25
CPS="auto"
MAX_FAIL_PCT=5
REPORT_DIR="${ROOT_DIR}/scripts/loadtest/reports"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --target-ip)    TARGET_IP="$2"; shift 2 ;;
    --target-port)  TARGET_PORT="$2"; shift 2 ;;
    --mode)         MODE="$2"; shift 2 ;;
    --stages)       STAGES="$2"; shift 2 ;;
    --call-sec)     CALL_SEC="$2"; shift 2 ;;
    --cps)          CPS="$2"; shift 2 ;;
    --max-fail-pct) MAX_FAIL_PCT="$2"; shift 2 ;;
    *) echo "[HATA] Bilinmeyen parametre: $1"; exit 1 ;;
  esac
done

[[ -n "$TARGET_IP" ]] || { echo "[HATA] --target-ip <SANTRAL_IP> zorunludur."; exit 1; }
command -v sipp >/dev/null 2>&1 || { echo "[HATA] sipp kurulu değil. Önce setup_loadgen_ubuntu.sh çalıştırın."; exit 1; }

SERVICE="999902"
MODE_LABEL="Tam Üretim Profili (SIP + RTP + MixMonitor Ses Kaydı + FastAPI CDR/DB)"
if [[ "$MODE" == "pure" ]]; then
  SERVICE="999901"
  MODE_LABEL="Saf SIP + RTP Medya Profili (Kayıt Kapalı)"
fi

mkdir -p "$REPORT_DIR"
TS="$(date +%Y%m%d_%H%M%S)"
REPORT_FILE="${REPORT_DIR}/nornia_loadtest_${MODE}_${TS}.md"
LOCAL_IP="$(ip route get "$TARGET_IP" 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="src") print $(i+1)}' | head -n1)"
[[ -n "$LOCAL_IP" ]] || LOCAL_IP="$(hostname -I | awk '{print $1}')"

ulimit -n 65535 2>/dev/null || true

cat > "$REPORT_FILE" <<EOF
# Nornia Enterprise IP PBX — Yük & Kapasite Testi Raporu

- **Tarih:** $(date '+%Y-%m-%d %H:%M:%S %Z')
- **Test Profili:** ${MODE_LABEL}
- **Hedef Santral:** \`${TARGET_IP}:${TARGET_PORT}\` (Servis: \`${SERVICE}\`)
- **Yük Üretici (LoadGen):** \`${LOCAL_IP}\` ($(nproc) vCPU / $(free -h | awk '/Mem:/{print $2}') RAM)
- **Çağrı Süresi:** ${CALL_SEC} sn | **Hız (CPS):** ${CPS} çağrı/sn

| Aşama (Hedef) | Gerçek Zirve Eşzamanlı | CPS | Toplam Çağrı | Başarılı | Başarısız | Hata (%) | Durum |
|---:|---:|---:|---:|---:|---:|---:|---|
EOF

echo "========================================================================"
echo "  NORNIA KADEMELİ YÜK TESTİ BAŞLIYOR"
echo "  Hedef : ${TARGET_IP}:${TARGET_PORT} | Profil: ${MODE} (${SERVICE})"
echo "  Rampa : ${STAGES} eşzamanlı çağrı | Süre: ${CALL_SEC} sn | CPS: ${CPS}"
echo "  Rapor : ${REPORT_FILE}"
echo "========================================================================"

IFS=',' read -ra STAGE_ARR <<< "$STAGES"
for CONC in "${STAGE_ARR[@]}"; do
  CONC="$(echo "$CONC" | tr -d ' ')"
  # Little's Law: To truly reach and hold CONC simultaneous calls during CALL_SEC,
  # effective CPS must be >= ceil(CONC / (CALL_SEC * 0.65)).
  if [[ "$CPS" == "auto" ]]; then
    EFF_CPS="$(python3 -c "import math; print(max(10, int(math.ceil(${CONC} / max(5.0, ${CALL_SEC} * 0.65)))))")"
  else
    EFF_CPS="$CPS"
  fi
  TOTAL=$(( CONC + (EFF_CPS * 10) ))
  [[ "$TOTAL" -lt $(( CONC * 2 )) ]] && TOTAL=$(( CONC * 2 ))
  [[ "$TOTAL" -lt 40 ]] && TOTAL=40
  STAGE_TIMEOUT="$(python3 -c "print(int((${TOTAL} / max(1, ${EFF_CPS})) + ${CALL_SEC} + 90))")"
  CSV_STAT="/tmp/sipp_stat_${TS}_${CONC}.csv"
  rm -f "$CSV_STAT"

  echo ""
  echo ">>> Aşama: ${CONC} Eşzamanlı Çağrı (Toplam: ${TOTAL}, CPS: ${EFF_CPS}, Süre: ${CALL_SEC}s, Timeout: ${STAGE_TIMEOUT}s)..."

  set +e
  sipp "${TARGET_IP}:${TARGET_PORT}" \
    -sf "$SCENARIO" \
    -s "$SERVICE" \
    -i "$LOCAL_IP" \
    -mi "$LOCAL_IP" \
    -r "$EFF_CPS" \
    -l "$CONC" \
    -m "$TOTAL" \
    -d "$((CALL_SEC * 1000))" \
    -recv_timeout 15000 \
    -timeout "${STAGE_TIMEOUT}s" \
    -trace_stat \
    -stf "$CSV_STAT" \
    -fd 1 \
    -bg >/dev/null 2>&1

  # Wait for background sipp to finish
  sleep 2
  while pgrep -f "sipp_stat_${TS}_${CONC}.csv" >/dev/null 2>&1; do
    sleep 2
  done
  set -e

  if [[ -f "$CSV_STAT" ]]; then
    SUMMARY="$(python3 - "$CSV_STAT" <<'PY'
import csv, sys
with open(sys.argv[1], "r", encoding="utf-8", errors="ignore") as f:
    rows = list(csv.DictReader(f, delimiter=";"))
if not rows:
    print("0 0 0 100.0 0")
    raise SystemExit(0)
peak = 0
for r in rows:
    try:
        cur = int(r.get("CurrentCall") or 0)
        if cur > peak:
            peak = cur
    except Exception:
        pass
last = rows[-1]
succ = int(last.get("SuccessfulCall(C)") or 0)
fail = int(last.get("FailedCall(C)") or 0)
tot = succ + fail
pct = round((fail / tot) * 100.0, 2) if tot > 0 else 100.0
print(f"{tot} {succ} {fail} {pct} {peak}")
PY
)"
  else
    SUMMARY="0 0 ${TOTAL} 100.0 0"
  fi

  read -r R_TOT R_SUCC R_FAIL R_PCT R_PEAK <<< "$SUMMARY"
  OVER_LIMIT="$(python3 -c "print(1 if float('${R_PCT}') > float('${MAX_FAIL_PCT}') else 0)")"
  STATUS_TXT="BAŞARILI"
  [[ "$OVER_LIMIT" -eq 1 ]] && STATUS_TXT="EŞİK AŞILDI (>%${MAX_FAIL_PCT})"

  echo "    Sonuç: GerçekZirve=${R_PEAK}/${CONC}, Toplam=${R_TOT}, Başarılı=${R_SUCC}, Başarısız=${R_FAIL}, Hata=%${R_PCT} -> ${STATUS_TXT}"
  echo "| ${CONC} | ${R_PEAK} | ${EFF_CPS} | ${R_TOT} | ${R_SUCC} | ${R_FAIL} | %${R_PCT} | ${STATUS_TXT} |" >> "$REPORT_FILE"

  if [[ "$OVER_LIMIT" -eq 1 ]]; then
    echo "[DURDURULDU] Hata oranı (%${R_PCT}) güvenlik eşiğini (%${MAX_FAIL_PCT}) aştı; hedef santrali korumak için rampa durduruldu."
    echo -e "\n> **Not:** Güvenlik eşiği (%${MAX_FAIL_PCT} hata oranı) ${CONC} eşzamanlı çağrıda aşıldığı için test otomatik olarak sonlandırıldı." >> "$REPORT_FILE"
    break
  fi

  # Cooldown 8s between stages so Asterisk/DB settles cleanly
  sleep 8
done

echo ""
echo "========================================================================"
echo "  [TAMAMLANDI] Rapor kaydedildi: ${REPORT_FILE}"
echo "========================================================================"
cat "$REPORT_FILE"
