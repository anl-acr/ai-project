export const CHAPTERS_BASLANGIC = [
  {
    id: "kurulum-dokumani",
    number: "01",
    groupId: "baslangic",
    category: "Başlangıç & Kurulum",
    title: "Kurulum Dokümanı — Çevrimdışı ISO, Kaynak Hesaplayıcı & Script Kurulum",
    shortTitle: "Kurulum Dokümanı",
    menuPath: "Kurulum Öncesi → ISO İndir / Kaynak Hesaplayıcı / Ubuntu 24.04 Script",
    pbxRoute: "/kurulum-dokumani",
    permissions: ["Sunucu root / sudo erişimi (Ubuntu 24.04 LTS veya Nornia Çevrimdışı ISO)"],
    badge: "ISO • Hesaplayıcı • Script",
    readMinutes: 14,
    summary:
      "Nornia'yı çevrimdışı ISO imajıyla veya temiz bir Ubuntu 24.04 sunucu üzerinde tek komutla kurabilirsiniz. Kaynak hesaplayıcı, ISO indirme bağlantısı ve kurulum sonrası kontroller bu sayfada yer alır.",
    showIsoDownload: true,
    isoMeta: {
      version: "v3.10.11",
      os: "Ubuntu 24.04 LTS (amd64)",
      size: "4.5 GB",
      filename: "nornia-v3.10.11-ubuntu24.04-amd64.iso",
      downloadUrl: "https://dokuman.nornia.com.tr/downloads/nornia-v3.10.11-ubuntu24.04-amd64.iso",
      sha256Url: "https://dokuman.nornia.com.tr/downloads/nornia-v3.10.11-ubuntu24.04-amd64.iso.sha256",
      sha256: "b38169011e07729818e21231731494efd2c72a5e7b368adec121c7cd35a141be",
      updatedAt: "24 Kasım 2026"
    },
    showSizingCalculator: true,
    prerequisites: [
      "Kurulum öncesi aşağıdaki 'Nornia Sunucu Kaynak Hesaplama Aracı' ile kullanıcı adedi, eşzamanlı çağrı, ses kaydı saklama süresi ve yerel LLM/AI tercihinize göre gerekli vCPU, RAM, NVMe/NAS disk ve bant genişliğini belirleyin.",
      "Kurulum Seçeneği 1 (Çevrimdışı ISO): 64-bit (amd64) fiziksel sunucu veya VMware / Proxmox / Hyper-V sanal makinesine Nornia ISO imajını bağlayın (kurulum sırasında internet gerekmez).",
      "Kurulum Seçeneği 2 (Script ile Çevrimiçi Kurulum): Temiz bir Ubuntu 24.04 LTS (amd64) işletim sistemi ve internet erişimi hazır olmalıdır.",
      "Kurulum tamamlandıktan sonra tarayıcıda açılacak 6 adımlı İlk Kurulum Sihirbazı (/setup) için Merkez Lisans Paneli'nden alınmış AIDA-... lisans anahtarınızı hazır bulundurun."
    ],
    fieldTable: [
      { field: "Tam Çevrimdışı ISO (Air-Gapped)", type: "Önyüklenebilir ISO (4.5 GB)", defaultVal: "nornia-v3.10.11-ubuntu24.04-amd64.iso", required: false, description: "İnternet erişimi olmayan kapalı ağlar ve hızlı appliance kurulumu için Ubuntu 24.04, PostgreSQL 16 + pgvector, Asterisk, Next.js 16.4.6, Fail2Ban ve tüm güvenlik sertleştirmelerini tek imajda içerir." },
      { field: "Çevrimiçi Kurulum Betiği", type: "Bash Script (12 Adım)", defaultVal: "install_nornia_online.sh", required: false, description: "Bulut (VPS/AWS/Hetzner) veya mevcut temiz Ubuntu 24.04 LTS makinelerde tek komutla tüm Nornia servislerini ve güvenlik duvarını kurar." },
      { field: "Minimum Donanım (≤ 25 Kullanıcı)", type: "Sunucu Kaynağı", defaultVal: "4 vCPU / 8 GB RAM / 80 GB NVMe", required: true, description: "Bulut AI (Gemini/OpenAI) ile standart kurumsal santral kurulumları için başlangıç önerisi. Yerel LLM (Ollama) için aşağıdaki hesaplayıcıyı kullanın." },
      { field: "Yönetim & Destek SSH Hesapları", type: "Linux Hesapları", defaultVal: "nornia (sudo) / destek (kısıtlı)", required: true, description: "Yeni çevrimiçi kurulumlarda her sunucu için benzersiz rastgele parolalar üretilir ve yalnızca root'un okuyabildiği /root/nornia-credentials.txt (chmod 0600) dosyasına kaydedilir." },
      { field: "Güvenlik & Sertleştirme Paketi", type: "Yerleşik Koruma", defaultVal: "UFW + Fail2Ban (2 Jail) + HSTS + 401 Auth", required: true, description: "Merkezi imzalı oturum doğrulaması (HttpOnly), tek yönlü tuzlanmış parola koruması, hassas API/servis sırları için şifreli saklama (encryption-at-rest), tarayıcı yanıtlarında sır maskeleme, SSRF & hız sınırlaması, localhost-only DB/Backend/AMI, Fail2Ban [asterisk]+[sshd] ve TLS 1.2/1.3 + HTTP güvenlik başlıkları hazır gelir." }
    ],
    sections: [
      {
        heading: "1. Tam Çevrimdışı (Air-Gapped) Nornia ISO ile Kurulum",
        body: "Yukarıdaki indirme kartından aldığınız Nornia Appliance ISO dosyası tüm işletim sistemi, Asterisk, PostgreSQL 16, Node.js 20 LTS, Python sanal ortamı ve derlenmiş Next.js arayüzünü çevrimdışı paketlenmiş halde içerir. Fiziksel sunucuya USB (Rufus / BalenaEtcher / Ventoy) ile veya VMware ESXi, Proxmox VE, Hyper-V sanallaştırma ortamlarında sanal CD/DVD olarak bağlayarak 10–15 dakika içinde sıfır dokunuşla kurulum yapabilirsiniz.",
        steps: [
          "Yukarıdaki 'Nornia ISO İndir' butonundan nornia-v3.10.11-ubuntu24.04-amd64.iso dosyasını indirin ve SHA-256 özetini doğrulayın.",
          "ISO dosyasını sanal makineye (VMware / Proxmox / Hyper-V) bağlayın veya fiziksel sunucu için USB belleğe yazdırıp UEFI/BIOS üzerinden ISO'dan başlatın.",
          "Açılış (GRUB) menüsünden 'Nornia Otomatik Kurulum' seçeneğini seçin; disk bölümleme, paket kurulumu, servis yapılandırması ve güvenlik duvarı tamamen otomatik tamamlanır.",
          "Sunucu yeniden başladığında TTY1 konsol ekranında görünen yerel IP adresini not edin ve tarayıcıdan http://<sunucu-ip>/setup adresini açarak 'Bölüm 02 — İlk Kurulum Sihirbazı' adımlarına geçin."
        ],
        codeBlock: {
          title: "İndirilen ISO Dosyasının SHA-256 Bütünlük Doğrulaması",
          lang: "bash",
          code: `# macOS üzerinde doğrulama:
shasum -a 256 ~/Downloads/nornia-v3.10.11-ubuntu24.04-amd64.iso

# Linux üzerinde doğrulama:
sha256sum nornia-v3.10.11-ubuntu24.04-amd64.iso

# Beklenen SHA-256 özeti (v3.10.11):
# b38169011e07729818e21231731494efd2c72a5e7b368adec121c7cd35a141be`
        }
      },
      {
        heading: "2. Temiz Ubuntu 24.04 LTS Üzerine Script ile Çevrimiçi (Online) Kurulum",
        body: "ISO bağlama imkanı olmayan bulut sunucularında (VPS, AWS, Hetzner, DigitalOcean) veya halihazırda temiz Ubuntu 24.04 LTS (amd64) kurulu makinelerde resmi çevrimiçi kurulum betiği (install_nornia_online.sh) ile tüm sistem 12 adımda otomatik kurulur. Betik; imzalı NodeSource GPG deposundan Node.js 20 LTS, PostgreSQL 16 (Port 5444 + pgvector), Asterisk PJSIP (legacy chan_sip kapalı), Python sanal ortamı, Next.js 16.4.6 üretim derlemesi, PM2 servisleri (127.0.0.1 kilitli), Nginx HTTPS/WSS + güvenlik başlıkları, UFW ve Fail2Ban (sshd + asterisk jail) katmanlarını ISO ile birebir aynı standartta kurar.",
        steps: [
          "Sunucunuza SSH ile root veya sudo yetkili kullanıcı olarak bağlanın ve işletim sisteminin Ubuntu 24.04 LTS olduğunu doğrulayın (`lsb_release -a`).",
          "`wget https://dokuman.nornia.com.tr/install_nornia_online.sh` komutuyla resmi kurulum betiğini sunucunuza indirin.",
          "Betiği `sudo bash install_nornia_online.sh` ile başlatın (parametre verilmezse etkileşimli olarak paket/erişim adresini sorar; ya da `--bundle-url` / `--asterisk-deb` bayraklarıyla tek satırda çalıştırabilirsiniz).",
          "Düşük bellekli sunucularda (< 6 GB RAM) betik derleme kararlılığı için otomatik 4 GB swap alanı oluşturur; kurulumda üretilen benzersiz rastgele AMI ve SSH parolaları `/root/nornia-credentials.txt` (`chmod 0600`) dosyasına kaydedilir.",
          "Kurulum tamamlandığında ekranda PostgreSQL, Asterisk, Backend (8000) ve Frontend (3000) sağlık doğrulaması ile `http://<sunucu-ip>/setup` adresi yazdırılır; tarayıcıdan 'Bölüm 02 — İlk Kurulum Sihirbazı' ile devam edilir."
        ],
        codeBlock: {
          title: "Ubuntu 24.04 LTS Script ile Çevrimiçi Kurulum Komutları",
          lang: "bash",
          code: `# 1. Resmi Nornia kurulum betiğini indir
wget https://dokuman.nornia.com.tr/install_nornia_online.sh

# 2. Etkileşimli başlatma
sudo bash install_nornia_online.sh

# --- VEYA tek satırda parametreli kurulum ---
sudo bash install_nornia_online.sh \\
  --bundle-url "<NORNIA_KURUMSAL_PAKET_URL>" \\
  --bundle-token "<YETKILI_KURULUM_ANAHTARI>" \\
  --asterisk-deb "<NORNIA_ASTERISK_DEB_URL>"

# Opsiyonel güvenlik ve bulut parametreleri:
#   --sysadmin-pass '<guclu-sifre>'   : 'nornia' SSH hesabı şifresi (verilmezse rastgele üretilir)
#   --destek-pass '<destek-sifre>'    : Kısıtlı 'destek' konsol şifresi (verilmezse rastgele üretilir)
#   --lock-root-ssh                   : Root SSH girişini tamamen kapatır (PermitRootLogin no)
#   --skip-ufw                        : Mevcut harici bulut güvenlik duvarını korur
#   --skip-ahenk-tts                  : Local TTS (Yerel CPU Türkçe TTS, ~34 MB) kurulumunu atlar (varsayılan: kurulur)

# 3. Kurulum günlüğünü canlı izleme & üretilen parolaları görme
tail -f /var/log/nornia-online-install.log
sudo cat /root/nornia-credentials.txt`
        },
        callout: {
          type: "warning",
          title: "Güvenlik & Özel Kaynak Politikası",
          text: "Nornia kaynak kodları kapalı kurumsal lisans altındadır. Kurulum sonrası tüm hassas parolalar (DB, AMI, Oturum Anahtarı, SSH) sunucuya özel rastgele üretilir; backend/.env ve /root/nornia-credentials.txt dosyaları yalnızca root (chmod 0600) erişimine açıktır. Ayrıca /etc/tmpfiles.d/asterisk.conf ve systemd RuntimeDirectory=asterisk drop-in kuralı ile sunucu yeniden başlatmalarında /run/asterisk/asterisk.ctl soketi kalıcı olarak korunur."
        }
      },
      {
        heading: "3. Servis Mimarisi, Port Haritası, Yerel TTS ve Sağlık Doğrulama",
        body: "Nornia tek sunucuda tümleşik kurumsal mimariyle çalışır. PM2 altında çalışan aida-app (Next.js 16.4.6 arayüz — 3D Login↔2FA kart geçişi, tam ekran Nornia logo karşılama ve WCAG 2.2.2 duraklatılabilir arka plan ses dalgaları ile 127.0.0.1:3000) ve aida-backend (FastAPI + AudioSocket AI TCP Motoru + Local TTS Yerel CPU Türkçe Ses Üretici, 127.0.0.1:8000 / 9092), Nginx Reverse Proxy (80/443), PostgreSQL 16 (127.0.0.1:5444, ai_pbx veritabanı) ve Asterisk PJSIP (5060 UDP/TCP, 5061 TLS, 5160 Cisco TCP, 8089 WSS WebRTC, 10000–20000 UDP RTP) eşzamanlı çalışır. Çevrimdışı ISO imajları Local TTS (~34 MB) modelini ve CPU-only wheel paketlerini gömülü olarak içerir; mevcut sunuculara ise tek komutla (`scripts/install_ahenk_tts.sh`) kurulabilir.",
        codeBlock: {
          title: "Kurulum Sonrası Sunucu Sağlık Doğrulama Komutları (SSH)",
          lang: "bash",
          code: `# 1. PM2 servis durumunu kontrol et
pm2 status

# 2. Asterisk PJSIP transport ve kayıtlarını doğrula
asterisk -rx "pjsip show transports"
asterisk -rx "pjsip show endpoints"

# 3. Fail2Ban (sshd + asterisk) ve API sağlık kontrolü
sudo fail2ban-client status
curl -sk https://127.0.0.1/api/version`
        }
      }
    ],
    troubleshooting: [
      { problem: "ISO kurulumunda sanal makine önyükleme (boot) yapmıyor", cause: "VM ayarlarında Secure Boot açık kalmış veya CD/DVD önyükleme sırası diskin gerisinde.", solution: "VMware/Proxmox/Hyper-V ayarlarından Secure Boot'u devre dışı bırakıp ISO/CD-ROM sürücüsünü 1. önyükleme sırasına alın." },
      { problem: "Çevrimiçi kurulumda Next.js derlemesi bellek (OOM) hatası veriyor", cause: "Sunucuda 4 GB'tan az RAM var ve swap alanı kapalı.", solution: "install_nornia_online.sh 6 GB altı RAM'de otomatik 4 GB swap açar; minimum 4 vCPU / 8 GB RAM önerilir." },
      { problem: "Kurulum bitti ama tarayıcıdan http://<ip>/setup açılmıyor", cause: "Yerel güvenlik duvarı veya kurumsal ağ politikası 80/443 portunu engelliyor olabilir.", solution: "Sunucuda `pm2 status` ve `systemctl status nginx` çıktılarının active/online olduğunu ve `ufw status` içinde 80/443 izinlerini doğrulayın." }
    ],
    relatedPages: ["ilk-kurulum-sihirbazi", "sistem-mimarisi-ve-servis-haritasi", "sunucu-ag-ve-nornia-connect"],
    relatedApis: ["GET /api/version", "GET /api/setup/status", "GET /api/system/health"]
  },
  {
    id: "ilk-kurulum-sihirbazi",
    number: "02",
    groupId: "baslangic",
    category: "Başlangıç & Kurulum",
    title: "İlk Kurulum Sihirbazı (/setup)",
    shortTitle: "İlk Kurulum Sihirbazı",
    menuPath: "Tarayıcı → http://<sunucu-ip>/setup",
    pbxRoute: "/setup",
    permissions: ["system_settings:write (İlk kurulum — oturum gerektirmez, tamamlanınca otomatik kilitlenir)"],
    badge: "Sihirbaz • 6 Adım",
    readMinutes: 8,
    summary:
      "Kurulum bittikten sonra tarayıcıda açılan ilk ayar sihirbazında statik IP, NAT, lisans, Nornia Connect alanı, numara planı ve yönetici hesabını sırayla tanımlayabilirsiniz.",
    prerequisites: [
      "Bölüm 01 (Kurulum Dokümanı) adımlarıyla Nornia ISO veya Ubuntu 24.04 çevrimiçi kurulumu tamamlanmış ve sunucu yerel ağdan IP almış olmalıdır.",
      "Merkez Lisans Paneli'nden (panel.nornia.com.tr) bu sunucunun HW-ID'si için üretilmiş imzalı AIDA-... lisans anahtarı hazır olmalıdır.",
      "Kullanılacak kalıcı yerel LAN IP/CIDR, Gateway, DNS bilgileri ve tercih edilecek <firma>.nornia.com.tr alt alan adı belirlenmiş olmalıdır."
    ],
    screenshots: [
      {
        src: "/screenshots/setup-01-network.jpg",
        caption: "Adım 1/6 — Ağ & NAT Ayarları: Algılanan ağ kartları (enp0s3 / wg0), kalıcı statik LAN IP, Gateway, DNS ve PJSIP Dinamik NAT",
        routeHint: "http://<sunucu-ip>/setup → Adım 1: Ağ Ayarları"
      },
      {
        src: "/screenshots/setup-02-license.jpg",
        caption: "Adım 2/6 — Lisans Aktivasyonu & Donanım Kimliği: HW-ID kopyalama ve imzalı AIDA-... anahtar doğrulaması",
        routeHint: "http://<sunucu-ip>/setup → Adım 2: Lisans"
      }
    ],
    fieldTable: [
      { field: "Santral Yerel LAN IP (CIDR)", type: "IPv4/Mask", defaultVal: "DHCP IP /24", required: true, description: "Sunucunun kalıcı yerel IP adresi (örn. 192.168.1.25/24). Adım 6 'Kurulumu Tamamla' butonuna basıldığında Ubuntu Netplan (/etc/netplan/99-nornia-static.yaml) dosyasına yazılır ve 2 saniye sonra canlı uygulanır; çakışan 00-installer-config.yaml otomatik etkisizleştirilir." },
      { field: "Varsayılan Ağ Geçidi (Gateway)", type: "IPv4", defaultVal: "192.168.1.1", required: true, description: "İnternet ve SIP operatör çıkışı için yönlendirici (router) IP adresi." },
      { field: "Birincil / İkincil DNS", type: "IPv4", defaultVal: "8.8.8.8 / 1.1.1.1", required: true, description: "Nornia Connect, Let's Encrypt ve SIP Trunk alan adı çözümlemesi için DNS sunucuları." },
      { field: "PJSIP Dinamik NAT & Dış IP", type: "Boolean + IPv4", defaultVal: "NAT Aktif", required: false, description: "Santral NAT arkasındaysa PJSIP transport'larına (UDP/TCP/WS/WSS) external_signaling_address ve external_media_address enjekte eder." },
      { field: "Yerel Ağ Aralıkları (Local Nets)", type: "CIDR List", defaultVal: "192.168.0.0/16, 10.0.0.0/8, 172.16.0.0/12", required: false, description: "Asterisk'in NAT çevirisi yapmayacağı iç ağ (LAN/VPN) blokları." },
      { field: "Lisans Anahtarı (AIDA-...)", type: "HMAC-SHA256 Token", defaultVal: "Zorunlu", required: true, description: "AIDA-{KOD}-{YYYYMMDD}-{HW8}-{SIG8}[.BASE64_KOTA] biçimindedir. Büyük/küçük harf duyarlı Base64 kota uzantısı (max_users, max_concurrent_calls, allowed_features) otomatik çözülür." },
      { field: "FQDN & Nornia Alt Alan Adı", type: "Bulut / Özel / LAN", defaultVal: "Nornia Bulut FQDN", required: true, description: "<ad>.nornia.com.tr adresini belirler. 'Kontrol Et' butonu Merkez Connect Hub'a HTTPS sorgusu atar; dolu veya rezerve (api, dokuman, panel, connect) ise ilerlemeyi engeller." },
      { field: "Dahili & Numara Planı", type: "4 Hane / 3 Hane", defaultVal: "1000–1099 / 6000–6099 / 8000–8099", required: true, description: "4 Haneli Kurumsal Plan (Dahililer 1000–1099, ACD Kuyruklar 6000–6099, Konferans 8000–8099, *8/**8/*97) ve isteğe bağlı Hızlı İlk Dahili Oluşturucu." },
      { field: "Saat Dilimi, NTP & Dil", type: "Timezone + NTP + TR/EN", defaultVal: "Europe/Istanbul • NTP • Türkçe", required: true, description: "Sistem saat dilimini, otomatik NTP eşitlemesini (pool.ntp.org / tr.pool.ntp.org), tarih/saat biçimini ve varsayılan arayüz dilini ayarlar." },
      { field: "Sistem Yöneticisi (admin) Şifresi", type: "Email + Korumalı Parola", defaultVal: "admin", required: true, description: "Adım 6'da oluşturulan süper yönetici ilk giriş şifresi (veritabanında asla düz metin tutulmaz; kullanıcıya özel tuzlama ile tek yönlü özetlenerek saklanır) ve şifre kurtarma e-posta adresi." }
    ],
    sections: [
      {
        heading: "1. 6 Adımlı Kurulum Sihirbazı Akışı",
        body: "Tarayıcıda http://<sunucu-ip>/setup adresi açıldığında sihirbaz 6 ardışık adımdan geçer. Değişiklikler son adımda 'Ayarları Uygula ve Kurulumu Tamamla' denilene kadar sunucunun mevcut ağ bağlantısını koparmaz; böylece tarayıcı oturumunuz kesilmeden tüm ayarları güvenle tamamlayabilirsiniz.",
        steps: [
          "Adım 1 — Ağ & NAT Ayarları: Algılanan ağ kartlarını (enp0s3/wg0) görün, kalıcı LAN IP/CIDR, Gateway, DNS ve gerekirse PJSIP Dış IP (External IP) girin.",
          "Adım 2 — Lisans Aktivasyonu & Donanım Kimliği: Ekranda gösterilen Donanım Kimliğini (HW-XXXX-XXXX) merkez panele verip aldığınız AIDA-... anahtarını yapıştırın ve 'Anahtarı Doğrula'ya basın.",
          "Adım 3 — FQDN Yapısı & Uzak Erişim: Nornia Bulut FQDN (örn. acme.nornia.com.tr), Özel Kurumsal FQDN veya Sadece Yerel Ağ (LAN) modunu seçin; bulut modunda 'Kontrol Et' ile müsaitliği doğrulayın.",
          "Adım 4 — Dahili Yapısı ve Numara Planı: 4 Haneli Kurumsal Plan (1000–1099) veya 3 Haneli Kompakt Plan seçin, kuyruk/konferans aralıkları ile özellik kodlarını (*8, **8, *97) ayarlayın ve isterseniz ilk dahilileri seri ekleyin.",
          "Adım 5 — Saat, Tarih & Dil: Sistem saat dilimini (İstanbul / Türkiye TRT), Otomatik NTP (veya kapalı ağlar için Manuel Tarih/Saat), tarih-saat formatını ve varsayılan dili (Türkçe / English) belirleyin.",
          "Adım 6 — Özet, Yönetici (admin) Hesabı & Uygula: 5 adımın özetini kontrol edin, zorunlu admin ilk giriş şifresini belirleyin ve 'Ayarları Uygula ve Kurulumu Tamamla' butonuna tıklayın."
        ],
        callout: {
          type: "info",
          title: "Statik IP Değişikliği Ne Zaman Uygulanır?",
          text: "Adım 1'de yazdığınız yeni statik LAN IP (örn. 192.168.1.25/24) hemen uygulanmaz; Adım 6'da kurulum tamamlandıktan 2 saniye sonra Linux Netplan ile devreye alınır. Bu sayede sihirbaz ortasında bağlantı kopması yaşanmaz."
        }
      },
      {
        heading: "2. Sihirbaz Tamamlandıktan Sonra Otomatik Kilitlenme",
        body: "Adım 6 başarıyla tamamlandığında sistem `setup_wizard.completed = true` olarak işaretlenir ve `/setup` rotası ile tüm `/api/setup/*` uç noktaları güvenlik gereği otomatik olarak kilitlenir (HTTP 403). Kurulum sonrası ağ, lisans, alt alan adı veya yönetici ayarlarında değişiklik yapmak için yönetim paneline giriş yaparak ilgili Yönetim & Sistem Ayarları menülerini kullanabilirsiniz.",
        callout: {
          type: "success",
          title: "Sonraki Adım",
          text: "Sihirbaz tamamlandıktan sonra yeni sekmede açılan https://<alt-alan-adiniz>.nornia.com.tr adresinde oluşturduğunuz yönetici hesabıyla oturum açın ve 'Bölüm 03 — Uygulamalar' rehberiyle RUNA Masaüstü ve Mobil uygulamalarını kurun."
        }
      }
    ],
    troubleshooting: [
      { problem: "Adım 2'de 'Lisans bu donanıma ait değildir' hatası veriyor", cause: "Lisans anahtarı farklı bir sunucu/VM HW-ID'si için üretilmiş veya VM klonlanmış.", solution: "Kurulum ekranındaki HW-XXXX-XXXX kodunu kopyalayıp Merkez Lisans Panelinden yeni donanım için lisans yenileyin." },
      { problem: "Adım 3'te alt alan adı dolu görünüyor veya 'Kontrol Et' başarısız", cause: "Subdomain başka bir aktif santrale kilitli veya sunucunun DNS/HTTPS çıkışı yok.", solution: "DNS ayarlarında 8.8.8.8 / 1.1.1.1 tanımlı olduğundan emin olun; domain başka santraldeyse farklı benzersiz bir ad seçin." },
      { problem: "Kurulum sonrası eski IP'den erişim kesildi", cause: "Adım 1'de tanımlanan yeni statik IP başarıyla uygulandı.", solution: "Tarayıcıda yeni statik IP'yi veya doğrudan https://<alt-alan-adiniz>.nornia.com.tr adresini açın." }
    ],
    relatedPages: ["kurulum-dokumani", "sunucu-ag-ve-nornia-connect", "musteri-ve-lisans-yonetimi"],
    relatedApis: ["GET /api/setup/status", "POST /api/setup/validate-license", "POST /api/setup/complete"]
  },
  {
    id: "masaustu-mobil-ve-webphone",
    number: "03",
    groupId: "baslangic",
    category: "Başlangıç & Kurulum",
    title: "Uygulamalar — RUNA Masaüstü, RUNA Mobil, Chrome & Microsoft Teams Eklentileri",
    shortTitle: "Uygulamalar",
    menuPath: "Sağ Üst Avatar Menüsü → Uygulamalar & İndir (PC / Mobil / Chrome / Teams)",
    pbxRoute: "/ (Avatar → Uygulamalar & İndir)",
    permissions: ["call_panel:tab_webphone", "desktop_enabled (Kullanıcı bazlı Masaüstü izni)", "mobile_enabled (Kullanıcı bazlı Mobil izni)"],
    badge: "Masaüstü • Mobil • Chrome • Teams Add-On",
    readMinutes: 20,
    summary:
      "Windows, macOS, iOS, Android için RUNA uygulamaları, tarayıcıdan tek tıkla arama yapan Chrome Click-to-Dial eklentisi ve sıfır SBC ile Microsoft Teams içinden çalışan Nornia Teams Add-On eklentisinin indirme ve kurulum rehberi.",
    prerequisites: [
      "Kullanıcı kartında veya profil ayarlarında ilgili kullanıcı için Masaüstü (`desktop_enabled`) ve/veya Mobil (`mobile_enabled`) uygulama giriş yetkisi aktif olmalıdır.",
      "Kurulum dosyaları (`.exe`, Apple Silicon `.dmg`, Intel `.dmg`, `.ipa`, `.apk`) ve kişisel Kolay Giriş Linki / QR Kodu santral arayüzündeki 'Avatar → Uygulamalar & İndir' ekranından alınır.",
      "Uygulama girişinde santral adresine HTTPS (443) ve WebRTC/WSS erişimi açık olmalıdır; Nornia Bulut FQDN (`<firma>.nornia.com.tr`) kullanılıyorsa ek port yönlendirmesi gerekmez."
    ],
    screenshots: [
      {
        src: "/screenshots/apps/runa-desktop-overview.jpg",
        caption: "RUNA Masaüstü Uygulaması (macOS & Windows) — Aktif çağrı, tuş takımı, Omnichannel bildirimleri, Sistem Tepsisi ve 3 bağımsız ses donanımı",
        routeHint: "RUNA Masaüstü (Electron • .dmg / .exe)"
      },
      {
        src: "/screenshots/apps/runa-mobile-overview.jpg",
        caption: "RUNA Mobil Uygulaması (iOS & Android — com.runa.mobile v2.9.4) — Otomatik işletim sistemi Koyu/Açık teması, tuş takımı, Daha Fazlası profil/çıkış menüsü ve performans panosu",
        routeHint: "RUNA Mobil (iOS .ipa / Android .apk • v2.9.4)"
      }
    ],
    fieldTable: [
      { field: "RUNA Masaüstü Kurulum Paketleri (CTI, Sleep/Wake & USB WebHID)", type: "Windows .exe / macOS .dmg", defaultVal: "v2.9.5", required: true, description: "Windows Kurulum Sihirbazı (.exe) ve macOS Apple Silicon / Intel (.dmg) doğrudan santralden indirilir. v2.9.5 ile bilgisayar uyku/uyanma (Sleep/Wake) veya ağ değişimi sonrası WebRTC SIP otomatik kesintisiz yeniden bağlanır, Jabra/Poly/Yealink/Sennheiser USB kulaklıklar için WebHID çağrı kontrolü (açma/kapatma/sessize alma/LED senkronizasyonu) sunar; ayrıca CTI Screen-Pop, tel:/callto: Click-to-Call ve AI Ultra (GTCRN 48kHz + RNNoise) çift aşamalı gürültü engelleme içerir." },
      { field: "RUNA Mobil Kurulum Paketleri (com.runa.mobile)", type: "iOS .ipa / Android .apk", defaultVal: "v2.9.4", required: true, description: "iOS (SwiftUI + CallKit + PushKit + PrivacyInfo.xcprivacy) ve Android (Kotlin/Compose + Foreground VoIP Service + ConnectionService + Network Security Config) yerel mobil istemcileri. Her iki platformda ortak com.runa.mobile kimliği ve telefonlar için dikey ekran kilidiyle çalışır." },
      { field: "Kolay Giriş Linki (Magic Link URL)", type: "Süreli Token URL", defaultVal: "24 Saat (1 Gün)", required: false, description: "Masaüstü giriş ekranında sağ üstteki bağlantı ikonuna yapıştırıldığında sunucu adresi ve şifre girmeden doğrudan oturum açar; e-posta ile kullanıcıya gönderilebilir." },
      { field: "QR Kod ile Mobil Eşleştirme", type: "SVG QR + Kamera Tarayıcı", defaultVal: "Tek Taramada Giriş", required: false, description: "RUNA Mobil giriş ekranındaki QR butonuna dokunup santraldeki QR kodu okutarak sunucu, kullanıcı ve oturumu 3 saniyede otomatik yapılandırır." },
      { field: "3 Bağımsız Ses Donanımı (Masaüstü)", type: "Mikrofon / Kulaklık / Zil", defaultVal: "Ayrı Yönlendirme", required: false, description: "Görüşme sesi kulaklıktan giderken gelen çağrı zilinin harici masaüstü hoparlöründen çalmasını ve AI RNNoise mikrofon gürültü engellemeyi sağlar." },
      { field: "Masaüstü Sistem Tepsisi (Tray)", type: "Arka Plan & Hızlı Menü", defaultVal: "Aktif", required: false, description: "Pencere kapatıldığında uygulamayı arka planda açık tutar; tepsi menüsünden Uygun/Uzakta/Toplantıda durum geçişi, ses aygıtı ve otomatik başlatma sunar." },
      { field: "Çağrıda Pencereyi Öne Getir, Uyku/Uyanma Kurtarma & USB Kulaklık (WebHID)", type: "OS Bildirim + PowerSave + WebHID", defaultVal: "Aktif", required: false, description: "Gelen çağrıda simge durumundaki RUNA penceresini öne taşır; powerSaveBlocker ile uygulama uyutulmaz, bilgisayar uykudan uyandığında (Sleep/Wake) SIP oturumu ve ses aygıtları otomatik yenilenir ve destekli USB kulaklıkların (Jabra, Poly, Yealink, Sennheiser) fiziksel çağrı/sessize alma tuşları ile kırmızı/yeşil LED ışıkları anlık senkronize çalışır." },
      { field: "Mobil Kilit Ekranı VoIP Uyandırma & Native Hoparlör", type: "iOS CallKit / Android VoIP", defaultVal: "Tam Ekran Çalma", required: false, description: "Telefon kilitliyken veya uygulama arka plandayken gelen kurumsal çağrıları tam ekran çalar; aktif görüşmede iOS AVAudioSession ve Android AudioManager üzerinden tek dokunuşla Hoparlör/Ahize geçişi, yerinde 3×4 DTMF, 2. Hat, Transfer, tam ekran Canlı AI Çeviri ve yalnızca ağ zayıfladığında beliren yalın bağlantı uyarısı sunar." },
      { field: "Mobil Alt Navigasyon, Profiller & Güvenli Çıkış", type: "4 Ana + 5 Ek Sekme", defaultVal: "Otomatik OS Teması", required: false, description: "Alt çubukta Çağrı Geçmişi, Rehber, Telefon ve Sohbet; 'Daha Fazlası' menüsünde bağlı hesap/dahili başlığı, 5 ek modül (Pano, Temsilciler, Hızlı Arama, Kayıp Çağrı, Sesli Posta), tek dokunuşla profil değiştirici (Müsait/Dışarıda/Toplantı/Diğer) ve onay modallı güvenli Çıkış Yap yer alır. Tema doğrudan iOS/Android sistem ayarından alınır." },
      { field: "Kesinti Koruması (Offline Ekranı)", type: "Otomatik Yeniden Bağlan", defaultVal: "8 sn Geri Sayım", required: false, description: "İnternet veya sunucu erişimi geçici kesildiğinde her 8 saniyede bir otomatik yeniden bağlanmayı dener; istenirse 'Sunucu Değiştir' ile başka santrale geçilir." },
      { field: "Nornia Chrome Click-to-Dial Eklentisi", type: "Chrome / Edge / Brave (Manifest V3)", defaultVal: "v1.0.0 (.zip)", required: false, description: "CRM (HubSpot, Salesforce, Zoho, Bitrix24), ERP (Logo, Mikro, Paraşüt, ElektraWeb), Gmail veya herhangi bir web sayfasındaki telefon numaralarını otomatik algılayarak tek tıkla Nornia üzerinden arar. Hem API Anahtarlı Santral Originate modunu (Masa/Web/Mobil çaldırır) hem de API anahtarı gerektirmeyen Hızlı Web Telefon modunu destekler." },
      { field: "Nornia Microsoft Teams Add-On", type: "Teams Embedded WebRTC App (Manifest v1.17)", defaultVal: "v1.0.0 (.zip)", required: false, description: "Ek Microsoft Teams Phone lisansı veya harici SBC gerektirmeden doğrudan Microsoft Teams sol menüsüne Nornia Telefon sekmesini ekler. /teams özel gömülü rotası, Teams tema uyumu ve kesintisiz WebRTC oturumuyla çalışır; her sunucu kendi alan adına özel paketi GET /api/downloads/teams-app üzerinden dinamik üretir." }
    ],
    sections: [
      {
        heading: "1. RUNA Masaüstü Uygulaması Kurulumu ve İlk Giriş (Windows & macOS)",
        body: "RUNA Masaüstü uygulaması, tarayıcı sekmesine bağımlı kalmadan bilgisayarınızda yerel bir çağrı merkezi istemcisi olarak çalışır. Arka planda tarayıcı uyku moduna girmediği (`disable-renderer-backgrounding` + `powerSaveBlocker`) için uzun vardiyalarda gelen çağrı kaçırma riskini ortadan kaldırır.",
        steps: [
          "Santral arayüzünde sağ üstteki Avatar menüsünden 'Uygulamalar & İndir' ekranını açın.",
          "İşletim sisteminize uygun paketi indirin: Windows için `.exe`, Apple Silicon (M1–M4) Mac için `arm64.dmg` veya Intel Mac için `Intel .dmg`.",
          "Kurulumu tamamlayıp RUNA uygulamasını başlatın. İsterseniz Sunucu Adresi, Kullanıcı Adı/Dahili ve Şifrenizi girin; isterseniz sağ üstteki bağlantı (🔗) ikonuna tıklayıp panelden kopyaladığınız 'Masaüstü Kolay Giriş Linki'ni yapıştırarak şifresiz bağlanın.",
          "Bilgisayar her açıldığında otomatik başlaması için giriş ekranındaki veya sistem tepsisindeki 'Bilgisayar açıldığında başlat' seçeneğini işaretleyin (macOS LaunchAgent / Windows Başlangıç otomatik ayarlanır).",
          "Giriş yaptıktan sonra sistem tepsisinden 'Ses & Çalma Aygıtları...' seçeneğini açarak Mikrofon, Görüşme Kulaklığı ve Harici Çalma Zili Hoparlörünü ayrı ayrı seçin."
        ],
        callout: {
          type: "info",
          title: "Toplu Kurulum İçin Hazır Ayar Dosyası (.json)",
          text: "BT yöneticileri 'Uygulamalar & İndir' kartındaki 'Hazır Ayar Dosyası (.json)' indirme bağlantısıyla sunucu adresi ön tanımlı konfigürasyon dosyasını tüm şirket bilgisayarlarına dağıtabilir."
        }
      },
      {
        heading: "2. RUNA Mobil Uygulaması Kurulumu ve QR Kod ile 3 Saniyede Eşleştirme (iOS & Android)",
        body: "RUNA Mobil uygulaması (iOS & Android), ofis dışındayken veya hibrit çalışırken kurumsal dahili numaranızı cep telefonunuzda taşımanızı sağlar. Kurumsal numaranızla dış arama yapabilir, gelen santral/kuyruk çağrılarını kilit ekranından yanıtlayabilir ve ekip sohbetlerini anlık takip edebilirsiniz.",
        steps: [
          "Santral arayüzünde 'Avatar → Uygulamalar & İndir' ekranındaki 'Mobil Uygulama (Runa)' kartından cihazınıza göre iOS (`.ipa`) veya Android (`.apk`) paketini indirin ve kurun.",
          "Uygulamayı ilk açtığınızda Mikrofon, Bildirim ve (Android'de) Arka Plan Pil İstisnası izinlerini onaylayın.",
          "Giriş ekranının sağ üst köşesindeki QR Kod ikonuna dokunun ve santral ekranınızdaki aktif QR kodu kameraya okutun (sunucu adresi, kullanıcı ve oturum otomatik tanımlanır).",
          "QR kullanmak istemezseniz santral adresini (örn. `firma.nornia.com.tr`), kullanıcı adı/dahili ve şifrenizi girin; 2FA aktifse 6 haneli güvenlik kodunu doğrulayarak giriş yapın.",
          "Alt menüdeki Telefon, Çağrı Geçmişi, Rehber, Sohbet ve 'Daha Fazlası' (Pano, Temsilciler, Hızlı Arama, Kayıp Çağrı, Sesli Posta, Profiller, Güvenli Çıkış) ekranlarını kullanmaya başlayın. Uygulama, telefonunuzun Koyu/Açık işletim sistemi temasını otomatik olarak takip eder."
        ]
      },
      {
        heading: "3. Masaüstü ve Mobil Uygulamalar Arası Çoklu Cihaz & Kesintisiz Geçiş",
        body: "Aynı dahili kullanıcı hem RUNA Masaüstü hem de RUNA Mobil uygulamalarında eşzamanlı oturum açabilir (varsayılan 5 eşzamanlı kayıt). Gelen çağrılar profil tercihlerinize göre her iki uygulamada birden çalar; bir cihazdan yanıtlandığında diğer cihazdaki çalma otomatik durur.",
        steps: [
          "Masaüstü uygulamasında görüşme yaparken ofisten çıkmanız gerekirse, mobil uygulamanın Telefon tuş takımından `*11` (Call Flip) tuşlayarak aktif görüşmeyi kesmeden cep telefonunuza aktarabilirsiniz.",
          "Mobil uygulamada aktif çağrı sırasında başka bir sekmeye (ör. Rehber veya Sohbet) geçtiğinizde ekranın üstünde beliren yeşil 'Arama Ekranına Dön' şeridine dokunarak anında görüşme ekranına geri dönersiniz.",
          "Hızlı profil değişiklikleri için Masaüstü'nde sistem tepsisi sağ tık menüsünü, Mobil'de ise alt çubuktaki 'Daha Fazlası → Profiller' (Müsait / Dışarıda / Toplantı / Diğer) alanını kullanabilir; hesabınızı kapatmak istediğinizde 'Daha Fazlası → Çıkış Yap' ile SIP kaydını ve oturumu güvenle sonlandırabilirsiniz."
        ]
      },
      {
        heading: "4. Nornia Chrome Click-to-Dial Tarayıcı Eklentisi (Manifest V3) — İndir & Kur",
        body: "Nornia Chrome Click-to-Dial eklentisi, Chrome, Microsoft Edge ve Brave tarayıcılarında açık olan herhangi bir CRM, ERP, e-posta veya web sayfasındaki telefon numaralarını kopyala-yapıştır yapmadan tek tıkla aramanızı sağlar. Sayfadaki Türkiye (`05xx`, `0850`, `0212/0312`, `444`) ve uluslararası (`+90`, `+44`...) numaraların yanına hafif bir arama ikonu yerleştirir; ayrıca seçili numaraya sağ tıklayıp **Nornia ile Ara** diyerek anında çağrı başlatabilirsiniz.",
        downloadBox: {
          badge: "CHROME / EDGE / BRAVE • MANIFEST V3 • v1.0.0",
          title: "Nornia Click-to-Dial Tarayıcı Eklentisini İndirin",
          description: "Resmi paketlenmiş Manifest V3 eklenti arşivi (.zip). Herhangi bir CRM, ERP veya web sayfasından tek tıkla arama başlatır; sıfır üçüncü parti takip içerir.",
          downloadUrl: "/downloads/nornia-click-to-dial.zip",
          filename: "nornia-click-to-dial-v1.0.0.zip",
          sha256Url: "/downloads/nornia-click-to-dial.zip.sha256",
          buttonLabel: "Chrome Eklentisini İndir (.zip • 44 KB)",
          meta: [
            { label: "Sürüm", value: "v1.0.0 (MV3)" },
            { label: "Tarayıcılar", value: "Chrome / Edge / Brave" },
            { label: "Dosya Boyutu", value: "~44 KB (.zip)" },
            { label: "Çalışma Modları", value: "API Originate + Web Phone" }
          ]
        },
        table: {
          headers: ["Çalışma Modu", "Gereksinim", "Nasıl Çalışır?", "Önerilen Kullanım"],
          rows: [
            ["Santral Originate Modu (Önerilen)", "Sunucu URL + Dahili + API Anahtarı (`calls:write`)", "`POST /api/v1/calls/originate` çağırır; önce sizin dahilinizi (Masa Telefonu, Web Phone, Runa Masaüstü/Mobil) çaldırır, açtığınızda karşı tarafı arar.", "Masa telefonu veya RUNA Masaüstü kullanan satış/destek ekipleri"],
            ["Hızlı Web Telefon Modu", "Yalnızca Sunucu URL (API Anahtarı Gerekmez)", "Açık Nornia Web Telefon sekmesini öne getirir ve numarayı `?dial=...` ile tuş takımına anında aktarır.", "Doğrudan tarayıcıda Web Telefon kullanan temsilciler"]
          ]
        },
        steps: [
          "Yukarıdaki **Chrome Eklentisini İndir (.zip)** butonuna tıklayıp paketi bilgisayarınıza indirin ve bir klasöre çıkarın.",
          "Chrome / Edge / Brave adres çubuğuna `chrome://extensions` yazın ve sağ üst köşeden **Geliştirici Modu (Developer Mode)** anahtarını açın.",
          "Sol üstten **Paketlenmemiş Öğe Yükle (Load unpacked)** butonuna tıklayın ve ZIP'ten çıkardığınız `chrome-extension` klasörünü seçin.",
          "Tarayıcı araç çubuğunda **Nornia Click-to-Dial** ikonunu sabitleyin, eklenti penceresinde **Ayarlar** sekmesine geçin ve Nornia sunucu adresinizi (örn. `https://app.nornia.com.tr`) girin.",
          "Santral Originate modu için dahili numaranızı ve **Sistem Ayarları → Kurumsal Dış API Yönetimi** ekranından oluşturduğunuz `calls:write` yetkili API anahtarını girin (Web Telefon modunda yalnızca sunucu adresi yeterlidir); **Bağlantıyı Test Et → Kaydet** diyerek kurulumu tamamlayın."
        ],
        callout: {
          type: "info",
          title: "Site Bazlı Kontrol & Gizlilik",
          text: "Eklenti, istemediğiniz sitelerde tek tıkla 'Bu sitede kapat' seçeneği sunar ve Nornia santral panelinin kendi sekmesinde otomatik olarak devre dışı kalır. Hiçbir veri üçüncü parti sunuculara gönderilmez; istekler yalnızca kendi tanımladığınız Nornia sunucunuza gider."
        }
      },
      {
        heading: "5. Microsoft Teams Eklentisi (Nornia Teams Add-On — Sıfır SBC / Sıfır Ek Lisans)",
        body: "Nornia Teams Add-On, kullanıcıların Microsoft Teams uygulamasından çıkmadan sol menüdeki **Nornia Telefon** sekmesi üzerinden gelen/giden kurumsal çağrıları yanıtlamasını, çağrı aktarmasını, kayıp çağrıları ve rehberi yönetmesini sağlar. **Microsoft Teams Phone Standard** lisansı veya harici SBC gerektirmez; en temel Microsoft 365 Business / Teams planıyla bile çalışır.",
        downloadBox: {
          badge: "MICROSOFT TEAMS • MANIFEST v1.17 • SIFIR SBC",
          title: "Nornia Microsoft Teams Add-On Paketini İndirin",
          description: "Teams Admin Center'a doğrudan yüklenebilir resmi uygulama paketi (.zip). Kendi şirket alan adınıza (örn. pbx.firma.com) özel dinamik paket için santralinizdeki /api/downloads/teams-app adresini kullanın.",
          downloadUrl: "/downloads/nornia-teams-app.zip",
          filename: "nornia-teams-app-v1.0.0.zip",
          sha256Url: "/downloads/nornia-teams-app.zip.sha256",
          buttonLabel: "Teams Eklentisini İndir (.zip • 44 KB)",
          meta: [
            { label: "Manifest", value: "Teams v1.17" },
            { label: "Gömülü Rota", value: "/teams (CSP Korumalı)" },
            { label: "Ek MS Lisansı", value: "Gerekmez (0 TL)" },
            { label: "Dinamik Paket API", value: "/api/downloads/teams-app" }
          ]
        },
        steps: [
          "Bulut Nornia (`app.nornia.com.tr`) için yukarıdaki **Teams Eklentisini İndir (.zip)** butonuna tıklayın. Özel alan adlı (on-premise) santraliniz için tarayıcıda `https://<santral-adresiniz>/api/downloads/teams-app` adresini açarak alan adınıza özel dinamik `.zip` paketini indirin.",
          "Microsoft Teams Admin Center (`admin.teams.microsoft.com`) → **Teams apps → Manage apps → Upload new app** yolunu izleyerek indirdiğiniz `.zip` paketini kurumunuza yükleyin (veya test için Teams uygulamasında **Uygulamalar → Özel uygulama yükle** seçeneğini kullanın).",
          "Teams sol menüsünde beliren **Nornia Telefon** simgesine tıklayın; açılan gömülü Nornia ekranında e-posta/dahili ve şifrenizle oturum açın.",
          "İlk aramada tarayıcı/Teams mikrofon iznini onaylayın. Artık **Web Telefon**, **Kayıp Çağrı**, **Çağrı Geçmişi** ve **Rehber** sekmelerini aktif görüşmeniz kesilmeden doğrudan Teams içinde kullanabilirsiniz."
        ],
        callout: {
          type: "info",
          title: "Güvenlik & Tema Uyumu",
          text: "Yalnızca `/teams` rotası Microsoft Teams alan adlarına (`teams.microsoft.com`, `teams.cloud.microsoft`) özel `Content-Security-Policy: frame-ancestors` ve mikrofon delegasyonu açar; santralin diğer tüm yönetici sayfaları `X-Frame-Options: SAMEORIGIN` ile tam korumalı kalır. Teams Açık/Koyu teması otomatik algılanır."
        }
      }
    ],
    troubleshooting: [
      { problem: "Masaüstü uygulaması simge durumundayken gelen çağrı çalmıyor veya öne gelmiyor", cause: "Sistem tepsisi / 'Çağrıda Pencereyi Öne Getir' kapalı olabilir veya işletim sistemi bildirimleri kısıtlanmıştır.", solution: "Uygulamalar & İndir ayarlarından 'Çağrıda Pencereyi Öne Getir' ve 'Sistem Tepsisinde Çalıştır' kutucuklarını aktif edip kaydedin; Windows/macOS bildirim izinlerinde Runa'ya izin verin." },
      { problem: "Masaüstü uygulamasında görüşme sesi kulaklıktan geliyor ama zil sesi duyulmuyor", cause: "İkincil Zil Sesi Hoparlörü seçilmemiş veya sessize alınmış.", solution: "Sistem tepsisi → 'Ses & Çalma Aygıtları...' ekranından Görüşme Kulaklığı için USB/Bluetooth kulaklığınızı, Çalma Zili Hoparlörü için bilgisayar hoparlörünü seçip test edin." },
      { problem: "Mobil uygulamada QR kod okutulduğunda 'Geçersiz veya süresi dolmuş bağlantı' hatası veriyor", cause: "Kolay Giriş Linki / QR kodunun geçerlilik süresi (varsayılan 24 saat) dolmuş veya iptal edilmiş.", solution: "Santral panelinde 'Uygulamalar & İndir' ekranında 'QR Kodu Yenile' butonuna basıp yeni QR kodu okutun." },
      { problem: "Android veya iOS ekran kilitliyken gelen çağrılar gecikmeli düşüyor", cause: "Android pil optimizasyonu arka plan VoIP servisini kısıtlıyor veya iOS bildirim/mikrofon izni eksik.", solution: "Android'de Uygulama Bilgisi → Pil ayarını 'Kısıtlanmamış' yapın ve Runa arka plan bildirimine izin verin; iOS'ta Ayarlar → Runa altında Mikrofon ve Bildirim izinlerini açın." },
      { problem: "Chrome Click-to-Dial eklentisinde 'Bağlantı başarısız' veya '403 Yetkisiz' hatası alıyorum", cause: "API anahtarında `calls:write` (ve test için `calls:read`) izni işaretli değildir veya özel alan adı için tarayıcı erişim izni reddedilmiştir.", solution: "Sistem Ayarları → Kurumsal Dış API Yönetimi'nden anahtarın Scope izinlerine `calls:write` ve `calls:read` ekleyin; eklenti Ayarlar ekranında Kaydet'e bastığınızda çıkan tarayıcı alan adı erişim onayını kabul edin." },
      { problem: "Microsoft Teams içindeki Nornia sekmesinde mikrofon çalışmıyor veya sayfa açılmıyor", cause: "Teams paketindeki `validDomains` santral alan adınızla eşleşmiyordur veya reverse proxy (Nginx) `X-Frame-Options: SAMEORIGIN` başlığını `/teams` rotasında zorla eziyordur.", solution: "Paketi doğrudan `https://<santral-adresiniz>/api/downloads/teams-app` üzerinden indirip yeniden yükleyin ve Nginx yapılandırmasında `/teams` için `X-Frame-Options` başlığının eklenmediğinden emin olun." }
    ],
    relatedPages: ["kisisel-profil-ve-ust-cubuk", "temsilci-cagri-paneli", "kullanicilar"],
    relatedApis: ["GET /api/downloads/mobile/ios", "GET /api/downloads/mobile/android", "GET /api/downloads/teams-app", "POST /api/auth/login"]
  },
  {
    id: "kisisel-profil-ve-ust-cubuk",
    number: "03",
    groupId: "baslangic",
    category: "Başlangıç & Kurulum",
    title: "Üst Çubuk, Global Arama (Ctrl+K) & Kişisel Profil Ayarları (Avatar Menüsü)",
    shortTitle: "Profil & Avatar Ayarları",
    menuPath: "Sağ Üst Avatar Menüsü → Profil Ayarları (11 Kişisel Sekme)",
    pbxRoute: "/ (Sağ Üst Avatar Menüsü)",
    permissions: ["profile_settings:access", "profile_settings:profile .. profile_settings:wallboard (11 sekmenin her biri Rol & Yetkiler'den ayrı ayrı açılıp kapatılabilir)"],
    badge: "Avatar • 11 Kişisel Sekme • Rol Bazlı Sekme Kontrolü",
    readMinutes: 14,
    summary:
      "Üst bardaki arama çubuğu, tema ve bildirim ayarları ile temsilcilerin kendi profil, yönlendirme ve şifre tercihlerini yönettiği kişisel ayar ekranlarını anlatır.",
    prerequisites: [
      "Herhangi bir yetki rolüyle (Temsilci, Süpervizör veya Admin) Nornia web veya RUNA masaüstü uygulamasına giriş yapılmış olmalıdır.",
      "Donanım ses testi ve AI Gürültü Engelleme için tarayıcı mikrofon izni verilmiş olmalıdır."
    ],
    screenshots: [
      {
        src: "/screenshots/tabs/profile/00-avatar-dropdown.jpg",
        caption: "Sağ üst Avatar menüsü — Aktif Profil Seçimi (Müsait / Dışarıda / Toplantı / Diğer), Profil Ayarları, Uygulamalar & İndir ve Çıkış Yap",
        routeHint: "Üst Bar → Sağ Üst Kullanıcı Avatarı"
      }
    ],
    fieldTable: [
      { field: "Global Arama & Sesli Komut (Ctrl+K / ⌘K)", type: "Anlık Komut Paleti + Mikrofon", defaultVal: "Ctrl+K", required: false, description: "Menü, ayar, kullanıcı, dahili numarası, rapor veya işlemi klavyeden ya da sesli dikte ile 1 saniyede açar." },
      { field: "Hızlı Profil Seçici (Avatar Menüsü)", type: "Müsait / Dışarıda / Toplantı / Diğer", defaultVal: "Müsait", required: false, description: "Tek tıkla aktif profilinizi değiştirir; o profile tanımlı çalacak cihazları (Web/Mobil/Masa) ve yönlendirme kurallarını anında devreye alır." },
      { field: "Profil Ayarları (11 Sekme — Rol Kontrollü)", type: "Kişisel Tercih Modalı (profile_settings:*)", defaultVal: "Rol Yetkisine Göre", required: false, description: "Avatar & Tema, Başlangıç Ekranı, Profiller & Yönlendirme, Donanım (3 Saniyelik Görüşme Hazırlık Testi, AI RNNoise & Gürültü Kapısı dB Kalibrasyonu), Klavye Kısayolları, Ortak Masa Telefonu, Güvenlik (2FA), Uygulamalar & İndir, Çağrı Paneli, Üst Bar Özelleştirme ve Canlı İzleme Paneli sekmelerini içerir. Sistem Ayarları → Roller ekranından her sekme ayrı ayrı açılıp kapatılabilir; tüm sekmeler kapatıldığında 'Profil Ayarları' menüsü kullanıcıdan tamamen gizlenir." },
      { field: "3 Saniyelik Görüşme Hazırlık Testi (Donanım Sekmesi)", type: "Pre-Call Readiness", defaultVal: "Tek Tık Kontrol", required: false, description: "Profil Ayarları → Donanım sekmesinin en üstünde yer alır. Tek tıkla SIP/WebRTC kaydını, canlı Ağ RTT/Jitter/MOS puanını, Nornia Connect Tünel (wg0) gecikmesini ve mikrofon/hoparlör erişimini 3 saniyede ölçerek 'Görüşmeye Hazırsınız' veya 'Ağ Dalgalı — Kablo Önerilir' özetini verir." },
      { field: "Sistem, Ağ ve Lisans Bilgileri (Sağ Üst Bilgi Çekmecesi)", type: "Arayüz Bazlı Canlı Jitter", defaultVal: "Otomatik 5 sn Yenileme", required: false, description: "Profilinizin hemen yanındaki bilgi butonundan açılır. Sunucu üzerindeki her aktif ağ kartının (ens192, ens224, VLAN, wg0) canlı Jitter, RTT, Paket Kaybı ve MOS grafiğini ayrı ayrı incelemenizi sağlar." },
      { field: "Uygulamalar & İndir (PC / Mobil)", type: "Doğrudan Kısayol", defaultVal: "RUNA Desktop & Mobile", required: false, description: "Bilgisayar ve telefon uygulamalarını indirme, tek tıkla Magic Link ve QR kodla parolasız giriş ekranını doğrudan açar." },
      { field: "Çıkış Yap (Güvenli Logout)", type: "Oturum + WebRTC Unregister", defaultVal: "Anlık", required: false, description: "Oturumu kapatırken /api/webrtc/unregister_notify ile WebPhone SIP kaydını da temizleyip kullanıcıyı çevrimdışı durumuna geçirir." }
    ],
    sections: [
      {
        heading: "1. Üst Çubuk (Topbar) Araçları & Global Arama (Ctrl+K)",
        body: "Nornia'nın her ekranında sabit kalan üst çubuk; solda Nornia Akıllı Merkez kısayolu, ortada klavye (Ctrl+K / ⌘K) ve mikrofon destekli Global Arama kutusu, sağda ise TR/EN dil değiştirici, canlı bildirim zili, karanlık/aydınlık mod anahtarı, sürüm bilgisi ikonu ve kullanıcı avatar menüsünden oluşur. Sağ alt köşedeki yüzen 'Web Telefon (Dahili)' kısayolu, Web Telefon sekmesi dışındaki herhangi bir ekrandayken otomatik belirerek gelen çağrıyı tek tıkla yanıtlamanızı sağlar; zaten Web Telefon sekmesindeyken ekranı sade tutmak için otomatik gizlenir.",
        steps: [
          "Herhangi bir ekrandayken Ctrl+K (macOS'ta ⌘K) tuşuna basın veya üst arama kutusuna tıklayın.",
          "Bir dahili numarası (örn. 1001), rapor adı (örn. MOS veya Puantaj) ya da ayar başlığı yazıp Enter'a basarak doğrudan o ekrana atlayın.",
          "Sağ üstteki avatarınıza tıklayıp toplantıya girerken profilinizi 'Toplantı' moduna alın; çağrılarınız o profil için tanımladığınız sekretere veya sesli postaya otomatik yönlenir.",
          "Özellikle uzaktan veya Wi-Fi üzerinden çalışıyorsanız mesai başında Profil Ayarları → Donanım sekmesinden '3 Saniyelik Görüşme Hazırlık Testi'ni çalıştırıp internet jitter değerinizin ve kulaklığınızın hazır olduğundan emin olun."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Donanım sekmesinde mikrofon veya kulaklık listesi boş görünüyor", cause: "Tarayıcı bu alan adı için mikrofon iznine henüz sahip değil.", solution: "Adres çubuğunun solundaki kilit ikonundan Mikrofon iznini açıp 'Aygıtları Tara' butonuna tıklayın." },
      { problem: "Profili 'Dışarıda' yaptığım halde çağrılar cep telefonuma yönlenmiyor", cause: "'Dışarıda' profilinde Çağrı Yönlendirme kuralı veya GSM numarası henüz tanımlanmamış.", solution: "Avatar → Profil Ayarları → Profiller & Yönlendirme sekmesinden 'Dışarıda' profilini seçip yönlendirme hedefini girerek 'Ayarları Kaydet' butonuna basın." }
    ],
    relatedPages: ["temsilci-cagri-paneli", "masaustu-mobil-ve-webphone", "kullanicilar"],
    relatedApis: ["GET /api/auth/me", "POST /api/webrtc/unregister_notify", "POST /api/agent/status"]
  }
];
