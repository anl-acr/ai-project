#!/usr/bin/env bash
# ==============================================================================
# Nornia Hedef Santral — 1.000-4.000 Web Telefon & Çoklu Cihaz Test Hazırlığı
# ==============================================================================
# İzole geçici WebRTC PJSIP uç noktaları (lt_wp_0001..lt_wp_N, her biri max_contacts=4)
# oluşturur, Asterisk http.conf (sessionlimit=5000), rtp.conf (10000-40000) ve
# Nginx (worker_connections=16384, worker_rlimit_nofile=65535) ayarlarını uygular.
#
# Kullanım (Hedef Nornia Santralinde — root@aida):
#   Kurulum : sudo bash scripts/loadtest/webphone/setup_webphone_loadtest_endpoints.sh --count 1000 --loadgen-ip 172.20.5.253
#   Temizlik: sudo bash scripts/loadtest/webphone/setup_webphone_loadtest_endpoints.sh --cleanup
# ==============================================================================
set -euo pipefail

COUNT=1000
LOADGEN_IP=""
CLEANUP=0
WP_PASS="NorniaLoadTestWp2026!"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --count)      COUNT="$2"; shift 2 ;;
    --loadgen-ip) LOADGEN_IP="$2"; shift 2 ;;
    --cleanup)    CLEANUP=1; shift ;;
    *) echo "[HATA] Bilinmeyen parametre: $1"; exit 1 ;;
  esac
done

WPTEST_FILE="/etc/asterisk/pjsip_nornia_wptest.conf"
F2B_FILE="/etc/fail2ban/jail.d/99-nornia-wptest-whitelist.conf"

if [[ "$CLEANUP" -eq 1 ]]; then
  echo "=== Nornia Web Telefon Yük Testi Temizliği Başlatılıyor ==="
  rm -f "$WPTEST_FILE" "$F2B_FILE"
  sed -i '/pjsip_nornia_wptest.conf/d' /etc/asterisk/pjsip.conf 2>/dev/null || true
  asterisk -rx "pjsip reload" >/dev/null 2>&1 || true
  asterisk -rx "module reload res_pjsip.so" >/dev/null 2>&1 || true
  systemctl reload fail2ban >/dev/null 2>&1 || true

  PY_BIN="/opt/ai-project/venv/bin/python3"
  [[ -x "/opt/ai-project/backend/venv/bin/python3" ]] && PY_BIN="/opt/ai-project/backend/venv/bin/python3"
  if [[ -x "$PY_BIN" ]]; then
    "$PY_BIN" - <<'PY' || true
import json, os
marker = "/tmp/.nornia_wptest_rl_ip"
spath = "/opt/ai-project/backend/settings.json"
if os.path.exists(marker) and os.path.exists(spath):
    lt_ip = open(marker).read().strip()
    data = json.load(open(spath, "r", encoding="utf-8"))
    rl = data.get("api_rate_limit_config")
    if isinstance(rl, dict) and isinstance(rl.get("whitelist_ips"), list) and lt_ip in rl["whitelist_ips"]:
        rl["whitelist_ips"] = [x for x in rl["whitelist_ips"] if x != lt_ip]
        with open(spath, "w", encoding="utf-8") as wf:
            json.dump(data, wf, ensure_ascii=False, indent=2)
        print(f"  [OK] Rate-Limit geçici WebPhone Test IP beyaz listesi kaldırıldı: {lt_ip}")
    try:
        os.remove(marker)
    except Exception:
        pass
PY
  fi
  echo "[OK] Tüm geçici Web Telefon (lt_wp_*) PJSIP uç noktaları ve test izinleri temizlendi!"
  exit 0
fi

[[ -n "$LOADGEN_IP" ]] || { echo "[HATA] --loadgen-ip <IP> zorunludur."; exit 1; }

echo "=== 1.000-4.000 Web Telefon Ölçek Hazırlığı (Uç Nokta: ${COUNT}, max_contacts=4 -> $((COUNT * 4)) cihaz) ==="

# 1. Tune Nginx for 1,000-4,000 concurrent WebSocket / WSS / HTTPS connections
if [[ -f /etc/nginx/nginx.conf ]]; then
  grep -q "worker_rlimit_nofile" /etc/nginx/nginx.conf || sed -i '1i worker_rlimit_nofile 65535;' /etc/nginx/nginx.conf
  sed -i -E 's/worker_connections[[:space:]]+[0-9]+;/worker_connections 16384;/' /etc/nginx/nginx.conf
  sed -i -E 's/#[[:space:]]*multi_accept on;/multi_accept on;/' /etc/nginx/nginx.conf
  if nginx -t >/dev/null 2>&1; then
    systemctl reload nginx
    echo "  [OK] Nginx yüksek eşzamanlılık ayarı aktif: worker_rlimit_nofile=65535, worker_connections=16384"
  else
    echo "  [UYARI] nginx -t başarısız; Nginx reload atlandı."
  fi
fi

# 2. Tune Linux kernel socket backlog & file descriptors for thousands of WebSockets
sysctl -w net.core.somaxconn=8192 >/dev/null 2>&1 || true
sysctl -w net.ipv4.ip_local_port_range="10240 65000" >/dev/null 2>&1 || true

# 3. Ensure Asterisk http.conf sessionlimit=5000 & rtp.conf 10000-40000
if [[ -f /etc/asterisk/http.conf ]]; then
  if grep -q "^sessionlimit=" /etc/asterisk/http.conf; then
    sed -i -E 's/^sessionlimit=[0-9]+/sessionlimit=5000/' /etc/asterisk/http.conf
  else
    echo "sessionlimit=5000" >> /etc/asterisk/http.conf
  fi
  asterisk -rx "module reload http" >/dev/null 2>&1 || asterisk -rx "core reload" >/dev/null 2>&1 || true
  echo "  [OK] Asterisk /etc/asterisk/http.conf -> sessionlimit=5000"
fi
if [[ -f /etc/asterisk/rtp.conf ]]; then
  sed -i -E 's/^rtpend=[0-9]+/rtpend=40000/' /etc/asterisk/rtp.conf
  asterisk -rx "module reload res_rtp_asterisk.so" >/dev/null 2>&1 || true
  echo "  [OK] Asterisk /etc/asterisk/rtp.conf -> rtpstart=10000, rtpend=40000"
fi

# 4. Generate COUNT isolated WebRTC PJSIP endpoints (each supporting up to 4 concurrent devices)
python3 - "$WPTEST_FILE" "$COUNT" "$WP_PASS" <<'PY'
import sys
out_path, count, pwd = sys.argv[1], int(sys.argv[2]), sys.argv[3]
lines = [
    "; ==========================================================================",
    f"; Nornia Isolated WebPhone Scale LoadTest Endpoints ({count} users x 4 devices)",
    "; Auto-deleted by setup_webphone_loadtest_endpoints.sh --cleanup",
    "; ==========================================================================",
    "",
]
for i in range(1, count + 1):
    u = f"lt_wp_{i:04d}"
    lines.append(f"""[{u}]
type=endpoint
context=webrtc_agents
disallow=all
allow=opus,alaw,ulaw
auth={u}-auth
aors={u}
webrtc=yes
dtls_auto_generate_cert=yes
rewrite_contact=no
rtp_symmetric=yes
force_rport=yes
direct_media=no
use_avpf=yes
media_encryption=dtls

[{u}-auth]
type=auth
auth_type=userpass
username={u}
password={pwd}

[{u}]
type=aor
max_contacts=4
remove_existing=no
qualify_frequency=0
""")
with open(out_path, "w", encoding="utf-8") as f:
    f.write("\n".join(lines))
print(f"  [OK] {count} WebRTC PJSIP uç noktası yazıldı -> {out_path} (maks. {count * 4} eşzamanlı cihaz)")
PY
chmod 644 "$WPTEST_FILE"

grep -q "pjsip_nornia_wptest.conf" /etc/asterisk/pjsip.conf || echo -e "\n#include /etc/asterisk/pjsip_nornia_wptest.conf" >> /etc/asterisk/pjsip.conf

# 5. Temporarily whitelist LoadGen IP in Fail2Ban ([DEFAULT] + [asterisk]) & Rate Limiter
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

PY_BIN="/opt/ai-project/venv/bin/python3"
[[ -x "/opt/ai-project/backend/venv/bin/python3" ]] && PY_BIN="/opt/ai-project/backend/venv/bin/python3"
if [[ -x "$PY_BIN" && -f /opt/ai-project/backend/settings.json ]]; then
  "$PY_BIN" - "$LOADGEN_IP" <<'PY' || true
import json, sys
lt_ip = sys.argv[1].strip()
spath = "/opt/ai-project/backend/settings.json"
data = json.load(open(spath, "r", encoding="utf-8"))
rl = data.setdefault("api_rate_limit_config", {})
wl = rl.setdefault("whitelist_ips", ["127.0.0.1", "::1"])
if lt_ip and lt_ip not in wl:
    wl.append(lt_ip)
    with open(spath, "w", encoding="utf-8") as wf:
        json.dump(data, wf, ensure_ascii=False, indent=2)
    with open("/tmp/.nornia_wptest_rl_ip", "w", encoding="utf-8") as mf:
        mf.write(lt_ip)
    print(f"  [OK] API Rate Limiter geçici beyaz listesine eklendi: {lt_ip}")
PY
fi

asterisk -rx "pjsip reload" >/dev/null 2>&1 || asterisk -rx "module reload res_pjsip.so" >/dev/null 2>&1 || true
LOADED_CNT="$(asterisk -rx "pjsip show endpoints" 2>/dev/null | grep -c "lt_wp_" || true)"
echo "[OK] Asterisk PJSIP yenilendi — aktif yüklenen Web Telefon uç noktası: ${LOADED_CNT}/${COUNT}"
echo "  - WSS Doğrudan Hedef : wss://<SANTRAL_IP>:8089/ws"
echo "  - Test bitince       : sudo bash scripts/loadtest/webphone/setup_webphone_loadtest_endpoints.sh --cleanup && pm2 restart aida-backend"
