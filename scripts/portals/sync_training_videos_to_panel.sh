#!/usr/bin/env bash
# ==============================================================================
# Nornia Eğitim Videoları (TR & EN) — Panel Sunucusuna Senkronizasyon Betiği
# ==============================================================================
# Kullanım (yerel Mac / geliştirme makinesinden):
#   bash scripts/portals/sync_training_videos_to_panel.sh
#   veya özel hedefle:
#   PANEL_HOST=root@panel.nornia.com.tr bash scripts/portals/sync_training_videos_to_panel.sh
#
# MP4 dosyaları Git'e dahil edilmeden doğrudan Nginx statik klasörüne aktarılır:
#   docs/videos/{tr,en}/*.mp4  -->  /var/www/nornia-docs/videos/{tr,en}/*.mp4
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
SRC_DIR="${REPO_ROOT}/docs/videos"
PANEL_HOST="${PANEL_HOST:-root@panel.nornia.com.tr}"
DEST_DIR="/var/www/nornia-docs/videos"

if [[ ! -d "${SRC_DIR}" ]]; then
  echo "HATA: ${SRC_DIR} dizini bulunamadı. Önce videoları üretin."
  exit 1
fi

echo "======================================================================"
echo "  NORNIA EĞİTİM VİDEOLARI SENKRONİZASYONU (TR & EN)"
echo "  Kaynak : ${SRC_DIR}/"
echo "  Hedef  : ${PANEL_HOST}:${DEST_DIR}/"
echo "======================================================================"

ssh "${PANEL_HOST}" "mkdir -p ${DEST_DIR}/tr ${DEST_DIR}/en"
rsync -avz --progress \
  --chmod=Du=rwx,Dg=rx,Do=rx,Fu=rw,Fg=r,Fo=r \
  "${SRC_DIR}/" "${PANEL_HOST}:${DEST_DIR}/"

echo "======================================================================"
echo "  [TAMAMLANDI]"
echo "  Videolar https://dokuman.nornia.com.tr/videos/{tr,en}/ altında yayında."
echo "======================================================================"
