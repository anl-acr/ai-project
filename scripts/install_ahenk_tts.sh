#!/usr/bin/env bash
# ==============================================================================
# Nornia Santral - Ahenk Cep (Yerel CPU Türkçe TTS) Sunucu Kurulum Betiği
# ==============================================================================
# Model  : ozgurguler/ahenk-cep-tr (~34 MB, 8.6M parametre, 48 kHz kadın sesi)
# Lisans : CC-BY-4.0 (Özgür Güler / Ahenk projesi - ticari kullanıma uygun)
# Kullanım:
#   cd /opt/ai-project && sudo bash scripts/install_ahenk_tts.sh
# ==============================================================================

set -euo pipefail

PROJECT_DIR="${NORNIA_PROJECT_DIR:-/opt/ai-project}"
MODEL_DIR="${AHENK_MODEL_DIR:-${PROJECT_DIR}/models/ahenk-cep-tr}"
HF_BASE="https://huggingface.co/ozgurguler/ahenk-cep-tr/resolve/main"

echo "=================================================================="
echo " Nornia - Ahenk Cep (Yerel CPU Türkçe TTS) Kurulumu Başlatılıyor"
echo "=================================================================="

# 1. Python Virtual Environment tespiti
VENV_DIRS=()
if [ -x "${PROJECT_DIR}/venv/bin/pip" ]; then
  VENV_DIRS+=("${PROJECT_DIR}/venv")
fi
if [ -x "${PROJECT_DIR}/backend/venv/bin/pip" ]; then
  VENV_DIRS+=("${PROJECT_DIR}/backend/venv")
fi

if [ "${#VENV_DIRS[@]}" -eq 0 ]; then
  echo "[HATA] Python venv bulunamadı (${PROJECT_DIR}/venv veya ${PROJECT_DIR}/backend/venv)."
  exit 1
fi

# 2. CPU-only PyTorch + ema-lightning + trnorm (ahenk-turkish-tts) kurulumu
for VENV in "${VENV_DIRS[@]}"; do
  echo "[1/3] Paketler kuruluyor -> ${VENV}"
  "${VENV}/bin/pip" install --upgrade pip >/dev/null 2>&1 || true

  # CPU-only PyTorch (~180 MB, 2.5 GB CUDA paketini indirmeden)
  if ! "${VENV}/bin/python" -c "import torch" >/dev/null 2>&1; then
    echo "      -> PyTorch (CPU-only) indiriliyor..."
    "${VENV}/bin/pip" install --index-url https://download.pytorch.org/whl/cpu torch
  else
    echo "      -> PyTorch zaten kurulu."
  fi

  echo "      -> ema-lightning==1.1.2, numpy ve trnorm (ahenk-turkish-tts) kuruluyor..."
  "${VENV}/bin/pip" install --extra-index-url https://download.pytorch.org/whl/cpu numpy ema-lightning==1.1.2
  "${VENV}/bin/pip" install --extra-index-url https://download.pytorch.org/whl/cpu "git+https://github.com/ozguradmin/ahenk-turkish-tts"
done

# 3. Ahenk Cep ağırlıklarını (~34 MB) indir
echo "[2/3] Ahenk Cep Türkçe model dosyaları indiriliyor -> ${MODEL_DIR}"
mkdir -p "${MODEL_DIR}"

for FNAME in ahenk_cep.py config.json student.pt decoder.pt; do
  TARGET="${MODEL_DIR}/${FNAME}"
  if [ -s "${TARGET}" ]; then
    echo "      -> ${FNAME} zaten mevcut ($(du -h "${TARGET}" | cut -f1))."
  else
    echo "      -> İndiriliyor: ${FNAME} ..."
    curl -fL --retry 3 --retry-delay 2 -o "${TARGET}.part" "${HF_BASE}/${FNAME}"
    mv "${TARGET}.part" "${TARGET}"
    echo "      -> Tamamlandı: ${FNAME} ($(du -h "${TARGET}" | cut -f1))"
  fi
done
chmod -R a+rX "${MODEL_DIR}"

# 4. Canlı CPU Sentez Doğrulama Testi
PRIMARY_PY="${VENV_DIRS[0]}/bin/python"
echo "[3/3] CPU üzerinde örnek Türkçe karşılama anonsu test ediliyor..."
AHENK_MODEL_DIR="${MODEL_DIR}" PYTHONPATH="${PROJECT_DIR}" "${PRIMARY_PY}" - <<'PYEOF'
import time
import asyncio
from backend.services.ahenk_tts_service import get_ahenk_tts_status, synthesize_ahenk_wav_bytes_async

st = get_ahenk_tts_status()
assert st["installed"], f"Eksik bileşen: {st}"

t0 = time.time()
wav = asyncio.run(
    synthesize_ahenk_wav_bytes_async(
        "Merhaba, Nornia santral yerel Türkçe seslendirme testi başarılı.",
        voice_or_model="ahenk-cep-neutral",
        max_cpu_threads=2,
        auto_unload_ram=True,
    )
)
dt = round(time.time() - t0, 2)
assert wav[:4] == b"RIFF" and len(wav) > 2000, "Geçersiz WAV çıktısı"
print(f"      ✓ Test BAŞARILI! Süre: {dt} sn | Boyut: {round(len(wav)/1024, 1)} KB (48 kHz WAV)")
PYEOF

echo "=================================================================="
echo " ✓ Ahenk Cep Yerel Türkçe TTS Kurulumu Tamamlandı!"
echo " Model Dizini : ${MODEL_DIR}"
echo " Sonraki Adım : pm2 restart aida-backend"
echo "=================================================================="
