#!/usr/bin/env bash
# ==============================================================================
# Nornia Hedef Santral (SUT) — İzole Yük Testi Hazırlık & Temizlik Scripti
# ==============================================================================
# Yalnızca verilen Yük Üretici IP'den gelen test çağrılarını kabul eden geçici
# PJSIP endpoint + dialplan kurar; test bitince --cleanup ile TÜM izleri,
# sahte CDR kayıtlarını (990001%) ve test ses dosyalarını %100 temizler.
#
# Kullanım (Hedef Nornia Santralinde):
#   Kurulum : sudo bash scripts/loadtest/sipp/setup_asterisk_loadtest_endpoint.sh --loadgen-ip <LOADGEN_IP>
#   Temizlik: sudo bash scripts/loadtest/sipp/setup_asterisk_loadtest_endpoint.sh --cleanup
# ==============================================================================
set -euo pipefail

LOADGEN_IP=""
CLEANUP=0
PRINT_TOKEN=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --loadgen-ip)  LOADGEN_IP="$2"; shift 2 ;;
    --cleanup)     CLEANUP=1; shift ;;
    --print-token) PRINT_TOKEN=1; shift ;;
    *) echo "[HATA] Bilinmeyen parametre: $1"; exit 1 ;;
  esac
done

if [[ "$PRINT_TOKEN" -eq 1 ]]; then
  PY_BIN="/opt/ai-project/venv/bin/python3"
  [[ -x "/opt/ai-project/backend/venv/bin/python3" ]] && PY_BIN="/opt/ai-project/backend/venv/bin/python3"
  cd /opt/ai-project
  "$PY_BIN" -c 'from backend.services.auth_service import create_session_token; print(create_session_token("1", role="admin", tenant_id="tenant-default", is_root=True))'
  exit 0
fi

PJSIP_FILE="/etc/asterisk/pjsip_nornia_loadtest.conf"
EXTEN_FILE="/etc/asterisk/extensions_nornia_loadtest.conf"
F2B_FILE="/etc/fail2ban/jail.d/99-nornia-loadtest-whitelist.conf"

if [[ "$CLEANUP" -eq 1 ]]; then
  echo "=== Nornia Yük Testi Temizliği Başlatılıyor ==="
  rm -f "$PJSIP_FILE" "$EXTEN_FILE" "$F2B_FILE"
  sed -i '/pjsip_nornia_loadtest\.conf/d' /etc/asterisk/pjsip.conf 2>/dev/null || true
  sed -i '/extensions_nornia_loadtest\.conf/d' /etc/asterisk/extensions.conf 2>/dev/null || true
  timeout 8 asterisk -rx "module reload res_pjsip.so" >/dev/null 2>&1 || true
  timeout 8 asterisk -rx "module reload res_pjsip_endpoint_identifier_ip.so" >/dev/null 2>&1 || true
  timeout 8 asterisk -rx "pjsip reload" >/dev/null 2>&1 || true
  timeout 8 asterisk -rx "dialplan reload" >/dev/null 2>&1 || true
  timeout 8 systemctl reload fail2ban >/dev/null 2>&1 || true

  # Remove test audio recordings (loadtest-*.wav)
  find /var/spool/asterisk/monitor -maxdepth 1 -name "loadtest-*.wav" -delete 2>/dev/null || true

  # Purge test CDR rows (caller_number LIKE '990001%') from PostgreSQL and remove temporary Rate-Limit IP whitelist
  PY_BIN="/opt/ai-project/venv/bin/python3"
  [[ -x "/opt/ai-project/backend/venv/bin/python3" ]] && PY_BIN="/opt/ai-project/backend/venv/bin/python3"
  if [[ -x "$PY_BIN" ]]; then
    cd /opt/ai-project
    "$PY_BIN" - <<'PY' || true
import json, os
from sqlalchemy import text
from backend.database.config import SyncSessionLocal
with SyncSessionLocal() as db:
    res = db.execute(text("DELETE FROM calls WHERE caller_number LIKE '990001%' OR id LIKE 'loadtest-%'"))
    res_cm = db.execute(text("DELETE FROM chat_messages WHERE session_id IN (SELECT id FROM chat_sessions WHERE sender_info LIKE 'loadtest-wa-%')"))
    res_cs = db.execute(text("DELETE FROM chat_sessions WHERE sender_info LIKE 'loadtest-wa-%'"))
    db.commit()
    print(f"  [OK] PostgreSQL test CDR kayıtları temizlendi: {res.rowcount} satır")
    print(f"  [OK] PostgreSQL test WhatsApp/Omnichannel temizlendi: {res_cs.rowcount} oturum, {res_cm.rowcount} mesaj")
marker_path = "/tmp/.nornia_loadtest_rl_ip"
settings_path = "/opt/ai-project/backend/settings.json"
if os.path.exists(marker_path) and os.path.exists(settings_path):
    lt_ip = open(marker_path).read().strip()
    data = json.load(open(settings_path, "r", encoding="utf-8"))
    changed = False
    for k in ("api_rate_limit_config", "rate_limit"):
        rl = data.get(k)
        if isinstance(rl, dict) and isinstance(rl.get("whitelist_ips"), list) and lt_ip in rl["whitelist_ips"]:
            rl["whitelist_ips"] = [x for x in rl["whitelist_ips"] if x != lt_ip]
            changed = True
    if "rate_limit" in data and isinstance(data["rate_limit"], dict) and set(data["rate_limit"].keys()) <= {"whitelist_ips"}:
        data.pop("rate_limit", None)
        changed = True
    if changed:
        with open(settings_path, "w", encoding="utf-8") as wf:
            json.dump(data, wf, ensure_ascii=False, indent=2)
        print(f"  [OK] Rate-Limit geçici LoadGen IP beyaz listesi kaldırıldı: {lt_ip}")
    try:
        os.remove(marker_path)
    except Exception:
        pass
PY
  fi
  echo "[OK] Hedef santraldeki tüm yük testi izleri, sahte CDR'lar ve test kayıtları temizlendi!"
  exit 0
fi

[[ -n "$LOADGEN_IP" ]] || { echo "[HATA] --loadgen-ip <IP> zorunludur."; exit 1; }

echo "=== Hedef Santralde İzole Yük Testi Endpoint'i Kuruluyor (Sadece IP: ${LOADGEN_IP}) ==="

# 1. Dedicated IP-restricted PJSIP endpoint (never open to internet)
cat > "$PJSIP_FILE" <<EOF
[nornia_loadtest_ep]
type=endpoint
context=nornia_loadtest_ctx
disallow=all
allow=alaw
allow=ulaw
direct_media=no
rtp_symmetric=yes
force_rport=yes
rewrite_contact=yes

[nornia_loadtest_id]
type=identify
endpoint=nornia_loadtest_ep
match=${LOADGEN_IP}/32
EOF

# 2. Dedicated isolated dialplan with 2 benchmark profiles:
#    999901 -> Pure SIP + RTP media playback (No MixMonitor, No DB)
#    999902 -> Full Production Profile (MixMonitor WAV + FastAPI /api/calls/register & /api/calls/end)
cat > "$EXTEN_FILE" <<'EOF'
[nornia_loadtest_ctx]
; Profil 1: Saf SIP + RTP Medya Kapasitesi (Kayıt Kapalı)
exten => 999901,1,NoOp(Nornia LoadTest PURE-RTP Caller=${CALLERID(num)})
 same => n,Answer()
 same => n,MusicOnHold(default,60)
 same => n,Hangup()

; Profil 2: Gerçek Üretim Profili (MixMonitor Ses Kaydı + FastAPI CDR/DB)
exten => 999902,1,NoOp(Nornia LoadTest FULL-PROD Caller=${CALLERID(num)})
 same => n,Set(LT_CID=loadtest-${UNIQUEID})
 same => n,Set(CURLOPT(conntimeout)=2)
 same => n,Set(CURLOPT(httptimeout)=3)
 same => n,Set(_REG_OUT=${CURL(http://127.0.0.1:8000/api/calls/register?call_id=${LT_CID}&did=9999902&caller=${CALLERID(num)}&asterisk_id=${UNIQUEID}&direction=conference)})
 same => n,Answer()
 same => n,MixMonitor(/var/spool/asterisk/monitor/${LT_CID}.wav,b)
 same => n,MusicOnHold(default,60)
 same => n,Hangup()

exten => h,1,GotoIf($["${LT_CID}" = ""]?done_lt)
 same => n,StopMixMonitor()
 same => n,Set(CURLOPT(conntimeout)=2)
 same => n,Set(CURLOPT(httptimeout)=3)
 same => n,Set(_END_OUT=${CURL(http://127.0.0.1:8000/api/calls/end?call_id=${LT_CID}&dialstatus=ANSWER&hangupcause=16&channel=${URIENCODE(${CHANNEL})})})
 same => n(done_lt),NoOp(LoadTest call ended: ${LT_CID})
EOF

grep -q "pjsip_nornia_loadtest.conf" /etc/asterisk/pjsip.conf || echo -e "\n#include pjsip_nornia_loadtest.conf" >> /etc/asterisk/pjsip.conf
grep -q "extensions_nornia_loadtest.conf" /etc/asterisk/extensions.conf || echo -e "\n#include extensions_nornia_loadtest.conf" >> /etc/asterisk/extensions.conf

# 3. Temporarily whitelist LoadGen IP in Fail2Ban ([DEFAULT] + [asterisk] jail) & unban if previously banned
if [[ -d /etc/fail2ban/jail.d ]]; then
  cat > "$F2B_FILE" <<EOF
[DEFAULT]
ignoreip = 127.0.0.1/8 ::1 ${LOADGEN_IP}

[asterisk]
ignoreip = 127.0.0.1/8 ::1 ${LOADGEN_IP}
EOF
  systemctl reload fail2ban >/dev/null 2>&1 || true
  fail2ban-client set asterisk addignoreip "${LOADGEN_IP}" >/dev/null 2>&1 || true
  fail2ban-client set asterisk unbanip "${LOADGEN_IP}" >/dev/null 2>&1 || true
  fail2ban-client unban "${LOADGEN_IP}" >/dev/null 2>&1 || true
fi

# 3b. Temporarily whitelist LoadGen IP in Nornia API Rate Limiter (single-IP multi-VU k6 stress test)
PY_BIN="/opt/ai-project/venv/bin/python3"
[[ -x "/opt/ai-project/backend/venv/bin/python3" ]] && PY_BIN="/opt/ai-project/backend/venv/bin/python3"
if [[ -x "$PY_BIN" && -f /opt/ai-project/backend/settings.json ]]; then
  "$PY_BIN" - "$LOADGEN_IP" <<'PY' || true
import json, sys
lt_ip = sys.argv[1].strip()
settings_path = "/opt/ai-project/backend/settings.json"
data = json.load(open(settings_path, "r", encoding="utf-8"))
rl = data.setdefault("api_rate_limit_config", {})
wl = rl.setdefault("whitelist_ips", ["127.0.0.1", "::1"])
if lt_ip and lt_ip not in wl:
    wl.append(lt_ip)
if "rate_limit" in data and isinstance(data["rate_limit"], dict) and set(data["rate_limit"].keys()) <= {"whitelist_ips"}:
    data.pop("rate_limit", None)
with open(settings_path, "w", encoding="utf-8") as wf:
    json.dump(data, wf, ensure_ascii=False, indent=2)
with open("/tmp/.nornia_loadtest_rl_ip", "w", encoding="utf-8") as mf:
    mf.write(lt_ip)
print(f"  [OK] API Rate Limiter (api_rate_limit_config) geçici beyaz listesine eklendi: {lt_ip}")
PY
fi

# 4. Raise Asterisk maxcalls/maxload safety limits & reload ALL PJSIP modules (incl. IP identify)
asterisk -rx "core set maxcalls 5000" >/dev/null 2>&1 || true
asterisk -rx "module reload res_pjsip.so"
asterisk -rx "module reload res_pjsip_endpoint_identifier_ip.so" >/dev/null 2>&1 || true
asterisk -rx "pjsip reload" >/dev/null 2>&1 || true
asterisk -rx "dialplan reload"

echo "[OK] İzole Yük Testi hazır!"
echo "  - Saf SIP+RTP Hedefi    : sip:999901@<SANTRAL_IP>:5060"
echo "  - Tam Üretim+CDR Hedefi : sip:999902@<SANTRAL_IP>:5060"
echo "  - Test bitince MUTLAKA  : sudo bash scripts/loadtest/sipp/setup_asterisk_loadtest_endpoint.sh --cleanup"
