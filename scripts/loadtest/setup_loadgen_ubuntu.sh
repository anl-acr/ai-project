#!/usr/bin/env bash
# ==============================================================================
# Nornia Load Generator Kurulum Scripti (Ubuntu 24.04 LTS — 4 vCPU / 8 GB RAM+)
# ==============================================================================
# Kurulan araçlar: SIPp (SIP+RTP medya), Grafana k6 (API/HTTP yük), sysstat, jq
# Kullanım: sudo bash scripts/loadtest/setup_loadgen_ubuntu.sh
# ==============================================================================
set -euo pipefail

[[ $EUID -eq 0 ]] || { echo "[HATA] Root yetkisiyle (sudo) çalıştırın."; exit 1; }

echo "=== [1/4] Sistem paketleri ve SIPp kuruluyor ==="
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq \
  sip-tester \
  curl \
  gnupg \
  ca-certificates \
  jq \
  python3 \
  sysstat \
  tcpdump \
  net-tools \
  iproute2

echo "=== [2/4] Grafana k6 kuruluyor ==="
if ! command -v k6 >/dev/null 2>&1; then
  mkdir -p /etc/apt/keyrings
  curl -fsSL https://dl.k6.io/key.gpg | gpg --dearmor -o /etc/apt/keyrings/k6-archive-keyring.gpg
  echo "deb [signed-by=/etc/apt/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" \
    > /etc/apt/sources.list.d/k6.list
  apt-get update -qq
  apt-get install -y -qq k6
fi

echo "=== [3/4] Linux çekirdek & socket limitleri (1.000+ eşzamanlı RTP için) ==="
cat > /etc/sysctl.d/99-nornia-loadgen.conf <<'EOF'
fs.file-max = 262144
net.core.rmem_max = 16777216
net.core.wmem_max = 16777216
net.core.netdev_max_backlog = 16384
net.ipv4.ip_local_port_range = 10000 65000
net.ipv4.tcp_tw_reuse = 1
EOF
sysctl --system >/dev/null

cat > /etc/security/limits.d/99-nornia-loadgen.conf <<'EOF'
* soft nofile 65535
* hard nofile 65535
root soft nofile 65535
root hard nofile 65535
EOF

echo "=== [4/4] Doğrulama ==="
echo "  SIPp : $(sipp -v 2>&1 | head -n 2 | tr '\n' ' ')"
echo "  k6   : $(k6 version)"
echo "  CPU  : $(nproc) vCPU | RAM: $(free -h | awk '/Mem:/{print $2}')"
echo "  IP   : $(hostname -I)"
echo "[OK] Yük üretici makine (Load Generator) hazır!"
