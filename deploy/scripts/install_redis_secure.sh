#!/usr/bin/env bash
# ==============================================================================
# Nornia Enterprise PBX — Tek Komutla Güvenli Redis Kurulum Scripti
# ==============================================================================
# Kullanım (root olarak sunucuda):
#   bash /opt/ai-project/deploy/scripts/install_redis_secure.sh
#
# Ne yapar?
#   1. Redis Server kurar (Ubuntu/Debian apt)
#   2. Sadece 127.0.0.1 dinleyecek şekilde + güçlü rastgele parola ile sertleştirir
#   3. Bellek sınırını (256MB, allkeys-lru) ayarlar (sunucuyu asla şişirmez)
#   4. Python venv içine `redis` paketini kurar
#   5. /opt/ai-project/.env içine REDIS_URL satırını yazar ve aida-backend'i yeniler
# ==============================================================================
set -euo pipefail

APP_DIR="/opt/ai-project"
ENV_FILE="${APP_DIR}/.env"
REDIS_CONF="/etc/redis/redis.conf"

if [[ "$(id -u)" -ne 0 ]]; then
  echo "HATA: Bu script root olarak çalıştırılmalıdır (sudo bash $0)."
  exit 1
fi

echo "[1/5] Redis Server kuruluyor..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq redis-server

REDIS_PASS=$(openssl rand -hex 24)
echo "[2/5] Redis 127.0.0.1 + parola + 256MB LRU politikası ile sertleştiriliyor..."
cp -n "${REDIS_CONF}" "${REDIS_CONF}.bak.$(date +%Y%m%d%H%M%S)" || true

sed -i 's/^supervised .*/supervised systemd/' "${REDIS_CONF}" || true
sed -i 's/^bind .*/bind 127.0.0.1 ::1/' "${REDIS_CONF}" || true
sed -i 's/^protected-mode .*/protected-mode yes/' "${REDIS_CONF}" || true
sed -i '/^requirepass /d' "${REDIS_CONF}"
sed -i '/^maxmemory /d' "${REDIS_CONF}"
sed -i '/^maxmemory-policy /d' "${REDIS_CONF}"

cat >> "${REDIS_CONF}" <<EOF

# --- Nornia PBX Hardening ---
requirepass ${REDIS_PASS}
maxmemory 256mb
maxmemory-policy allkeys-lru
EOF

systemctl enable redis-server
systemctl restart redis-server

echo "[3/5] Redis bağlantısı doğrulanıyor..."
redis-cli -a "${REDIS_PASS}" --no-auth-warning ping | grep -q "PONG"
echo "  -> Redis PONG alındı."

echo "[4/5] Python venv içine redis paketi kuruluyor..."
if [[ -x "${APP_DIR}/venv/bin/pip" ]]; then
  "${APP_DIR}/venv/bin/pip" install -q "redis>=5.0.0"
elif [[ -x "${APP_DIR}/backend/venv/bin/pip" ]]; then
  "${APP_DIR}/backend/venv/bin/pip" install -q "redis>=5.0.0"
else
  pip3 install -q "redis>=5.0.0"
fi

echo "[5/5] ${ENV_FILE} ve ${APP_DIR}/backend/.env içine REDIS_URL yazılıyor..."
for target_env in "${ENV_FILE}" "${APP_DIR}/backend/.env"; do
  touch "${target_env}"
  chmod 600 "${target_env}"
  sed -i '/^REDIS_URL=/d' "${target_env}"
  echo "REDIS_URL=redis://:${REDIS_PASS}@127.0.0.1:6379/0" >> "${target_env}"
done

echo ""
echo "======================================================================"
echo "KURULUM TAMAMLANDI!"
echo "Redis URL: redis://:***@127.0.0.1:6379/0 (${ENV_FILE} içine yazıldı)"
echo "PM2 yeniden başlatılıyor (aida-backend)..."
echo "======================================================================"
pm2 restart aida-backend --update-env || true
