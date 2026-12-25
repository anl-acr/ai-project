#!/usr/bin/env bash
# ==============================================================================
# Nornia 1.000-4.000 Web Telefon & Çoklu Cihaz Kademeli Ölçek Testi
# ==============================================================================
# Her aşamada belirtilen sayıda GERÇEK RFC 7118 SIP-over-WSS Web Telefon kaydı
# (REGISTER -> 401 -> MD5 Auth -> 200 OK) + eşzamanlı Panel WebSocket + ETag
# polling başlatır, soketleri canlı tutar ve kırılma sınırını raporlar.
#
# Kullanım (Ubuntu LoadGen — 172.20.5.253):
#   bash scripts/loadtest/run_webphone_scale_benchmark.sh \
#     --target-ip 172.20.5.252 \
#     --token "<BEARER>" \
#     --stages "100,250,500,1000,1500,2000" \
#     --hold-sec 30
# ==============================================================================
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
K6_SCRIPT="${ROOT_DIR}/scripts/loadtest/k6/nornia_webphone_scale_stress.js"
REPORT_DIR="${ROOT_DIR}/scripts/loadtest/reports"

TARGET_IP=""
AUTH_TOKEN=""
STAGES="100,250,500,1000,1500,2000"
HOLD_SEC=30
RAMP_SEC=15
USER_POOL=1000
WITH_PANEL_RATIO=50  # Panel WS = SIP_VUS'un %50'si (örn. 1000 SIP WSS + 500 Panel WS)
WITH_POLL_VUS=50     # Arka planda ETag polling yapan aktif sekme sayısı
SIP_WSS_URL=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --target-ip)   TARGET_IP="$2"; shift 2 ;;
    --token)       AUTH_TOKEN="$2"; shift 2 ;;
    --stages)      STAGES="$2"; shift 2 ;;
    --hold-sec)    HOLD_SEC="$2"; shift 2 ;;
    --ramp-sec)    RAMP_SEC="$2"; shift 2 ;;
    --user-pool)   USER_POOL="$2"; shift 2 ;;
    --panel-ratio) WITH_PANEL_RATIO="$2"; shift 2 ;;
    --poll-vus)    WITH_POLL_VUS="$2"; shift 2 ;;
    --sip-wss-url) SIP_WSS_URL="$2"; shift 2 ;;
    *) echo "[HATA] Bilinmeyen parametre: $1"; exit 1 ;;
  esac
done

[[ -n "$TARGET_IP" ]] || { echo "[HATA] --target-ip <SANTRAL_IP> zorunludur."; exit 1; }
[[ -n "$SIP_WSS_URL" ]] || SIP_WSS_URL="wss://${TARGET_IP}:8089/ws"
command -v k6 >/dev/null 2>&1 || { echo "[HATA] k6 kurulu değil."; exit 1; }

mkdir -p "$REPORT_DIR"
TS="$(date +%Y%m%d_%H%M%S)"
REPORT_FILE="${REPORT_DIR}/nornia_webphone_scale_${TS}.md"
ulimit -n 65535 2>/dev/null || true

cat > "$REPORT_FILE" <<EOF
# Nornia Enterprise IP PBX — Web Telefon & Çoklu Cihaz (WSS) Ölçek Testi Raporu

- **Tarih:** $(date '+%Y-%m-%d %H:%M:%S %Z')
- **Hedef Santral:** \`${TARGET_IP}\` (SIP WSS: \`${SIP_WSS_URL}\`)
- **Yük Üretici:** $(hostname -I | awk '{print $1}') ($(nproc) vCPU / $(free -h | awk '/Mem:/{print $2}') RAM)
- **Canlı Tutma Süresi:** ${HOLD_SEC} sn | **Rampa:** ${RAMP_SEC} sn | **Abone Havuzu:** ${USER_POOL} (max 4 cihaz/abone = $((USER_POOL * 4)))

| Eşzamanlı SIP WSS (Web/Desktop) | Eşzamanlı Panel WS | Toplam Canlı Soket | SIP 200 OK | Başarısız | Başarı (%) | SIP Kayıt p(95) | ETag 304 Oranı | Durum |
|---:|---:|---:|---:|---:|---:|---:|---:|---|
EOF

echo "========================================================================"
echo "  NORNIA WEB TELEFON & ÇOKLU CİHAZ (WSS) ÖLÇEK TESTİ BAŞLIYOR"
echo "  Hedef : ${SIP_WSS_URL} | Rampa Aşamaları: ${STAGES}"
echo "  Rapor : ${REPORT_FILE}"
echo "========================================================================"

IFS=',' read -r -a STAGE_ARR <<< "$STAGES"
for SIP_VUS in "${STAGE_ARR[@]}"; do
  SIP_VUS="$(echo "$SIP_VUS" | tr -d ' ')"
  [[ -n "$SIP_VUS" ]] || continue
  PANEL_WS=$(( (SIP_VUS * WITH_PANEL_RATIO) / 100 ))
  [[ -n "$AUTH_TOKEN" ]] || PANEL_WS=0
  POLL_NOW=$WITH_POLL_VUS
  [[ -n "$AUTH_TOKEN" ]] || POLL_NOW=0
  TOT_SOCK=$(( SIP_VUS + PANEL_WS ))
  EFF_RAMP="$RAMP_SEC"
  if [[ "$SIP_VUS" -ge 1000 ]]; then EFF_RAMP=25; fi
  if [[ "$SIP_VUS" -ge 1500 ]]; then EFF_RAMP=35; fi

  SUM_JSON="/tmp/k6_wp_summary_${TS}_${SIP_VUS}.json"
  rm -f "$SUM_JSON"

  echo ""
  echo ">>> Aşama: ${SIP_VUS} SIP WSS + ${PANEL_WS} Panel WS (= ${TOT_SOCK} eşzamanlı canlı soket) + ${POLL_NOW} ETag Poll..."
  set +e
  k6 run \
    --summary-export="$SUM_JSON" \
    -e "TARGET_IP=${TARGET_IP}" \
    -e "SIP_WSS_URL=${SIP_WSS_URL}" \
    -e "AUTH_TOKEN=${AUTH_TOKEN}" \
    -e "SIP_VUS=${SIP_VUS}" \
    -e "PANEL_WS_VUS=${PANEL_WS}" \
    -e "POLL_VUS=${POLL_NOW}" \
    -e "USER_POOL=${USER_POOL}" \
    -e "HOLD_SEC=${HOLD_SEC}" \
    -e "RAMP_SEC=${EFF_RAMP}" \
    "$K6_SCRIPT" >/tmp/k6_wp_out_${SIP_VUS}.log 2>&1
  set -e

  PARSED="$(python3 - "$SUM_JSON" "$SIP_VUS" <<'PY'
import json, os, sys
fp, sip_vus = sys.argv[1], int(sys.argv[2])
if not os.path.isfile(fp):
    print(f"0 {sip_vus} 0.0 0ms 0.0%")
    raise SystemExit(0)
d = json.load(open(fp, "r", encoding="utf-8"))
m = d.get("metrics") or {}
ok_cnt = int((m.get("nornia_sip_wss_200_ok") or {}).get("count") or 0)
fail_cnt = int((m.get("nornia_sip_wss_fail") or {}).get("count") or 0)
tot = ok_cnt + fail_cnt
pct = round((ok_cnt / tot) * 100.0, 2) if tot > 0 else 0.0
p95_ms = float((m.get("nornia_sip_wss_register_ms") or {}).get("p(95)") or 0.0)
etag_rate = float((m.get("nornia_etag_304_hit_rate") or {}).get("value") or 0.0) * 100.0
print(f"{ok_cnt} {fail_cnt} {pct} {round(p95_ms,1)}ms {round(etag_rate,1)}%")
PY
)"
  read -r OK_CNT FAIL_CNT OK_PCT P95_STR ETAG_STR <<< "$PARSED"

  IS_FAIL="$(python3 -c "print(1 if float('${OK_PCT}') < 95.0 else 0)")"
  STATUS="BAŞARILI"
  [[ "$IS_FAIL" -eq 1 ]] && STATUS="EŞİK AŞILDI (<%95)"

  echo "    Sonuç: SIP 200 OK=${OK_CNT}/${SIP_VUS} (%${OK_PCT}), Kayıt p(95)=${P95_STR}, ETag 304=${ETAG_STR} -> ${STATUS}"
  echo "| ${SIP_VUS} | ${PANEL_WS} | ${TOT_SOCK} | ${OK_CNT} | ${FAIL_CNT} | %${OK_PCT} | ${P95_STR} | ${ETAG_STR} | ${STATUS} |" >> "$REPORT_FILE"

  if [[ "$IS_FAIL" -eq 1 ]]; then
    echo "[DURDURULDU] SIP WSS başarı oranı (%${OK_PCT}) güvenlik eşiğinin (%95) altına düştü; rampa durduruldu."
    echo "" >> "$REPORT_FILE"
    echo "> **Not:** ${SIP_VUS} eşzamanlı SIP WSS bağlantısında başarı oranı %${OK_PCT} olduğu için test otomatik olarak durduruldu." >> "$REPORT_FILE"
    break
  fi
  sleep 6
done

echo ""
echo "========================================================================"
echo "  [TAMAMLANDI] Web Telefon Ölçek Raporu: ${REPORT_FILE}"
echo "========================================================================"
cat "$REPORT_FILE"
