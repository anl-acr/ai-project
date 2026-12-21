#!/usr/bin/env bash
# ==============================================================================
# Nornia Eğitim Videoları (TR & EN) — Panel Sunucusuna Senkronizasyon Betiği
# ==============================================================================
# Kullanım (yerel Mac / geliştirme makinesinden):
#   PANEL_HOST=<kullanici>@panel.nornia.com.tr bash scripts/portals/sync_training_videos_to_panel.sh
#
# Özel SSH anahtarı / port ile:
#   PANEL_HOST=ubuntu@panel.nornia.com.tr SSH_KEY=~/.ssh/id_ed25519 bash scripts/portals/sync_training_videos_to_panel.sh
#
# MP4 dosyaları Git'e dahil edilmeden doğrudan Nginx statik klasörüne aktarılır:
#   docs/videos/{tr,en}/*.mp4  -->  /var/www/nornia-docs/videos/{tr,en}/*.mp4
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
SRC_DIR="${REPO_ROOT}/docs/videos"
PANEL_HOST="${PANEL_HOST:-nornia@panel.nornia.com.tr}"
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

echo "======================================================================"
echo "  NORNIA EĞİTİM VİDEOLARI SENKRONİZASYONU (TR & EN)"
echo "  Kaynak : ${SRC_DIR}/"
echo "  Hedef  : ${PANEL_HOST}:${DEST_DIR}/ (Port: ${SSH_PORT})"
echo "======================================================================"

# Hedef dizin doğrudan yazılabiliyorsa sudo'suz, değilse sudo -n ile çalıştır
RSYNC_EXTRA=()
if ssh "${SSH_OPTS[@]}" "${PANEL_HOST}" "test -w '${DEST_DIR}' && mkdir -p '${DEST_DIR}/tr' '${DEST_DIR}/en'" 2>/dev/null; then
  echo "  [INFO] Hedef dizin doğrudan yazılabilir (sudo gerekmiyor)."
else
  ssh "${SSH_OPTS[@]}" "${PANEL_HOST}" "sudo mkdir -p '${DEST_DIR}/tr' '${DEST_DIR}/en'"
  RSYNC_EXTRA+=(--rsync-path="sudo rsync")
fi

rsync -avz --progress \
  -e "ssh ${SSH_OPTS[*]}" \
  ${RSYNC_EXTRA[@]+"${RSYNC_EXTRA[@]}"} \
  --chmod=Du=rwx,Dg=rx,Do=rx,Fu=rw,Fg=r,Fo=r \
  "${SRC_DIR}/" "${PANEL_HOST}:${DEST_DIR}/"

echo "======================================================================"
echo "  [TAMAMLANDI]"
echo "  Videolar https://dokuman.nornia.com.tr/videos/{tr,en}/ altında yayında."
echo "======================================================================"
