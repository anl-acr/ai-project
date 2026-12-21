#!/usr/bin/env bash
# ==============================================================================
# Nornia Eğitim Videoları (TR & EN) — Panel Sunucusuna Senkronizasyon Betiği
# ==============================================================================
# Kullanım (yerel Mac / geliştirme makinesinden):
#   bash scripts/portals/sync_training_videos_to_panel.sh
#
# Özel kullanıcı / SSH anahtarı / port ile:
#   PANEL_HOST=ubuntu@panel.nornia.com.tr SSH_KEY=~/anahtar.pem bash scripts/portals/sync_training_videos_to_panel.sh
#   PANEL_HOST=root@1.2.3.4 SSH_PORT=2222 bash scripts/portals/sync_training_videos_to_panel.sh
#
# MP4 dosyaları Git'e dahil edilmeden doğrudan Nginx statik klasörüne aktarılır:
#   docs/videos/{tr,en}/*.mp4  -->  /var/www/nornia-docs/videos/{tr,en}/*.mp4
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
SRC_DIR="${REPO_ROOT}/docs/videos"
PANEL_HOST="${PANEL_HOST:-root@panel.nornia.com.tr}"
SSH_PORT="${SSH_PORT:-22}"
SSH_KEY="${SSH_KEY:-}"
DEST_DIR="/var/www/nornia-docs/videos"

if [[ ! -d "${SRC_DIR}" ]]; then
  echo "HATA: ${SRC_DIR} dizini bulunamadı. Önce videoları üretin."
  exit 1
fi

SSH_OPTS=(-p "${SSH_PORT}")
if [[ -n "${SSH_KEY}" ]]; then
  SSH_OPTS+=(-i "${SSH_KEY}")
fi

REMOTE_USER="${PANEL_HOST%@*}"
RSYNC_EXTRA=()
MKDIR_CMD="mkdir -p ${DEST_DIR}/tr ${DEST_DIR}/en"
if [[ "${REMOTE_USER}" != "root" && "${PANEL_HOST}" == *"@"* ]]; then
  MKDIR_CMD="sudo mkdir -p ${DEST_DIR}/tr ${DEST_DIR}/en"
  RSYNC_EXTRA+=(--rsync-path="sudo rsync")
fi

echo "======================================================================"
echo "  NORNIA EĞİTİM VİDEOLARI SENKRONİZASYONU (TR & EN)"
echo "  Kaynak : ${SRC_DIR}/"
echo "  Hedef  : ${PANEL_HOST}:${DEST_DIR}/ (Port: ${SSH_PORT})"
echo "======================================================================"

ssh "${SSH_OPTS[@]}" "${PANEL_HOST}" "${MKDIR_CMD}"
rsync -avz --progress \
  -e "ssh ${SSH_OPTS[*]}" \
  "${RSYNC_EXTRA[@]}" \
  --chmod=Du=rwx,Dg=rx,Do=rx,Fu=rw,Fg=r,Fo=r \
  "${SRC_DIR}/" "${PANEL_HOST}:${DEST_DIR}/"

echo "======================================================================"
echo "  [TAMAMLANDI]"
echo "  Videolar https://dokuman.nornia.com.tr/videos/{tr,en}/ altında yayında."
echo "======================================================================"
