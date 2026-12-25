export const CHAPTERS_TEKNIK_MIMARI = [
  {
    id: "sistem-mimarisi-ve-servis-haritasi",
    number: "99",
    groupId: "teknik-mimari",
    category: "Teknik Mimari & Sistem Dokümantasyonu",
    title: "Sistem Mimarisi, Çalışan Servisler & Port Haritası",
    shortTitle: "Servisler & Port Haritası",
    menuPath: "Teknik Dokümantasyon → Sistem Mimarisi & Servis Envanteri",
    pbxRoute: "/opt/ai-project",
    permissions: ["Sistem Yöneticisi / BT Mühendisi (SSH: nornia veya root)"],
    badge: "Teknik Mimari • Çekirdek",
    readMinutes: 14,
    summary:
      "Sunucuda çalışan tüm servislerin görevlerini, kullandıkları port ve protokolleri, önemli dosya yollarını ve sağlık kontrol komutlarını teknik ekipler için özetler.",
    architectureDiagram: "core",
    prerequisites: [
      "Nornia Enterprise AI PBX, Ubuntu 24.04 LTS (amd64) işletim sistemi üzerinde `/opt/ai-project` dizininde tek sunuculu tümleşik mimari veya yüksek erişilebilirlikli çoklu düğüm olarak çalışır.",
      "Web ve API süreçleri `PM2` (`pm2-root.service`), altyapı servisleri ise `systemd` (`nginx`, `asterisk`, `postgresql`, `fail2ban`, `chrony`, `nornia-console-banner`) tarafından yönetilir.",
      "Dış dünya yalnızca Nginx (80/443) ve SIP/RTP portlarıyla temas eder; Next.js (`127.0.0.1:3000`), PostgreSQL (`127.0.0.1:5444`), Asterisk AMI (`127.0.0.1:5038`) ve AudioSocket (`9092`) güvenlik gereği yerel arayüze izoledir."
    ],
    screenshots: [
      {
        src: "/screenshots/01-system-status.jpg",
        caption: "Nornia Sistem Panosu — Tüm servislerin çalışma durumu, CPU/RAM, disk ve aktif bağlantılar",
        routeHint: "Yönetim & Ayarlar → Sistem Panosu & Sağlık"
      }
    ],
    fieldTable: [
      {
        field: "nginx (systemd)",
        type: "Reverse Proxy • TCP 80 / 443",
        defaultVal: "0.0.0.0:80, 443",
        required: true,
        description: "Tüm HTTP/HTTPS ve WebSocket trafiğini karşılar, SSL/TLS sonlandırması yapar. `/` isteklerini Next.js (:3000), `/api/` ve `/ws` isteklerini FastAPI (:8000), `/asterisk/ws` WebRTC sinyalleşmesini ise Asterisk WSS (:8089/ws) ucuna aktarır."
      },
      {
        field: "aida-app (PM2 • Next.js 14)",
        type: "Frontend • TCP 3000",
        defaultVal: "127.0.0.1:3000",
        required: true,
        description: "Yönetim arayüzü, Temsilci Çağrı Paneli, WebRTC SIP.js Web Telefonu, Canlı Çeviri arayüzü, 44+ rapor ve İlk Kurulum Sihirbazı (/setup) üretim sunucusudur. Dışarıya doğrudan açılmaz, Nginx arkasında çalışır."
      },
      {
        field: "aida-backend (PM2 • FastAPI/Uvicorn)",
        type: "API & Orkestratör • TCP 8000",
        defaultVal: "0.0.0.0:8000",
        required: true,
        description: "Tüm REST API uç noktalarını, WebSocket canlı olay yayınını, Asterisk AMI yöneticisini, CallFlow değerlendiricisini, Omnichannel (WhatsApp/Meta/Telegram/IMAP) işçilerini, lisans doğrulamasını ve zamanlanmış rapor motorunu çalıştırır."
      },
      {
        field: "AudioSocket TCP Sunucusu (aida-backend içi)",
        type: "AI Ses Köprüsü • TCP 9092",
        defaultVal: "0.0.0.0:9092 (LAN/Local)",
        required: true,
        description: "`aida-backend` açılışında otomatik başlar. Asterisk dialplanındaki `AudioSocket()` çağrılarından gelen ham 8 kHz 16-bit PCM ses akışını gerçek zamanlı olarak yapay zeka sesli asistan sağlayıcılarına (Gemini Live / OpenAI / Yerel LLM) bağlar."
      },
      {
        field: "asterisk (systemd • Asterisk PJSIP)",
        type: "IP Santral Çekirdeği • 5060/5061/5160/8089/5038",
        defaultVal: "SIP + WSS + AMI + RTP",
        required: true,
        description: "SIP Trunk kayıtları, dahili/WebRTC uç noktaları, ACD kuyrukları, IVR/CallFlow yürütmesi, konferans köprüleri, MixMonitor ses kaydı ve 10000–20000/UDP RTP medya iletimini gerçekleştirir."
      },
      {
        field: "postgresql@16-main (systemd)",
        type: "Veritabanı + pgvector • TCP 5444",
        defaultVal: "127.0.0.1:5444 (ai_pbx)",
        required: true,
        description: "Tüm kullanıcılar, roller, kiracılar (multi-tenant), CDR çağrı kayıtları, transkriptler, mola günlükleri, randevular, Omnichannel sohbetleri ve 768 boyutlu RAG bilgi bankası vektörlerini (`pgvector`) saklar."
      },
      {
        field: "nornia-console-banner (systemd)",
        type: "TTY1 Konsol Panosu",
        defaultVal: "15 sn yenileme",
        required: false,
        description: "Fiziksel/VM konsol ekranındaki `/etc/issue` bilgisini 15 saniyede bir güncelleyerek sunucunun IP adresini, HW-ID'sini, servis durumlarını ve `/setup` adresini canlı gösterir."
      },
      {
        field: "ufw + fail2ban + chrony (systemd)",
        type: "Güvenlik & Zaman Senkronizasyonu",
        defaultVal: "Aktif",
        required: true,
        description: "UFW izinli portlar dışındaki tüm gelen trafiği reddeder; Fail2Ban SSH/SIP kaba kuvvet saldırılarını otomatik engeller; Chrony NTP ile CDR, lisans ve TOTP (2FA) saat doğruluğunu garanti eder."
      },
      {
        field: "wg-quick@wg-nornia (opsiyonel)",
        type: "WireGuard SIP Edge Tüneli • UDP 51820",
        defaultVal: "10.200.0.x",
        required: false,
        description: "Nornia Connect etkinleştirildiğinde kurum içi santral ile Merkez Hub arasında şifreli L3 WireGuard tüneli kurarak uzak IP telefonların açık port olmadan 5060/5061 üzerinden bağlanmasını sağlar."
      }
    ],
    sections: [
      {
        heading: "1. Servisler Arası Bağlantı Matrisi (Kim Kime Bağlanır?)",
        body: "Nornia mimarisinde her bileşenin yalnızca sorumlu olduğu katmanla haberleşmesi esas alınır. Bu izolasyon hem güvenliği artırır hem de tek bir servisin yeniden başlatılması sırasında diğer katmanların kesintisiz kalmasını sağlar.",
        steps: [
          "Tarayıcı / Runa Masaüstü / Runa Mobil → HTTPS (443) ile Nginx'e bağlanır. Sayfa HTML/JS'i `127.0.0.1:3000` (aida-app), API/WebSocket verileri `127.0.0.1:8000` (aida-backend), WebRTC SIP sinyali `/asterisk/ws → 127.0.0.1:8089/ws` (Asterisk) ucuna yönlenir.",
          "aida-backend ↔ PostgreSQL: Asenkron (`asyncpg`) ve senkron (`psycopg2`) SQLAlchemy bağlantı havuzlarıyla `127.0.0.1:5444/ai_pbx` veritabanına bağlanır; yapılandırma yedeğini `/opt/ai-project/backend/settings.json` ile senkronize tutar.",
          "aida-backend ↔ Asterisk: İki yönlü çalışır. (1) Backend, `127.0.0.1:5038` AMI soketiyle Asterisk olaylarını dinler ve canlı transfer/fısıldama/park/originate komutlarını gönderir. (2) Asterisk dialplanı gelen çağrıda `http://127.0.0.1:8000/api/calls/register` ve `/api/subscriber/resolve_forwarding` uçlarını çağırarak dinamik yönlendirme kararı alır.",
          "Asterisk ↔ AudioSocket AI Motoru: AI Sesli Asistan çağrısında Asterisk `127.0.0.1:9092` TCP portuna bağlanır; 36 karakterlik UUID ile oturumu açar ve çift yönlü ham PCM ses akışını `backend/audiosocket_server.py` motoruna iletir.",
          "aida-backend → Merkez Lisans & Connect Hub (`panel.nornia.com.tr`): Yalnızca dışa doğru (outbound) HTTPS/WSS/WireGuard bağlantılarıyla çoklu kiracı lisans heartbeat telemetrisi ve sıfır-port ters tünel bağlantısını sürdürür."
        ]
      },
      {
        heading: "2. Kritik Dizin Yapısı ve Yapılandırma Dosyaları",
        body: "Sistem yöneticilerinin bakım, log inceleme ve yedekleme süreçlerinde bilmesi gereken temel dosya yolları aşağıda özetlenmiştir.",
        codeBlock: {
          title: "Nornia Sunucu Dizin & Log Haritası",
          lang: "text",
          code: `/opt/ai-project/
├── backend/                     # FastAPI, AudioSocket, AMI, Omnichannel, Lisans servisleri
│   ├── main.py                  # Ana API uygulaması ve arka plan işçileri
│   ├── audiosocket_server.py    # Port 9092 AI Sesli Asistan TCP ses motoru
│   ├── .env                     # PostgreSQL & AMI bağlantı sırları (chmod 600)
│   ├── settings.json            # Çalışma zamanı ayar önbelleği (DB ile senkron)
│   └── scripts/sync_asterisk.py # Asterisk PJSIP/Dialplan/Queue konfigürasyon üreticisi
├── frontend/                    # Next.js üretim arayüzü (aida-app, :3000)
├── venv/                        # Python 3 sanal ortamı
├── ecosystem.config.js          # PM2 süreç tanımları (aida-app & aida-backend)
├── recordings/ & uploads/       # Medya, anons, RAG belgeleri ve ses dosyaları
└── backups/                     # Otomatik veritabanı ve ayar yedekleri

/etc/asterisk/
├── pjsip_custom.conf            # Nornia tarafından üretilen transport, trunk ve dahililer
├── extensions_custom.conf       # Dinamik gelen/giden/IVR/AI dialplan kuralları
├── queues_custom.conf           # ACD kuyruk tanımları
└── keys/asterisk.pem            # WebRTC WSS (8089) TLS sertifikası (chmod 644)

/etc/nginx/sites-available/nornia   # HTTP/HTTPS/WSS Reverse Proxy yapılandırması
/var/spool/asterisk/monitor/        # MixMonitor çağrı ses kayıtları (WAV/OPUS)
/root/.pm2/logs/                    # aida-app & aida-backend canlı stdout/stderr logları
/var/log/asterisk/full              # Asterisk ayrıntılı SIP/çağrı günlükleri`
        }
      },
      {
        heading: "3. Hızlı Sistem Sağlık & Servis Yönetim Komutları (SSH)",
        body: "Kurulum sonrası veya bakım sırasında tüm katmanların ayakta ve haberleşebilir olduğunu saniyeler içinde doğrulamak için aşağıdaki komut setini kullanabilirsiniz.",
        codeBlock: {
          title: "Tüm Servisleri ve Portları Tek Seferde Doğrulama",
          lang: "bash",
          code: `# 1. PM2 uygulama süreçlerini ve bellek kullanımını gör
PM2_HOME=/root/.pm2 pm2 status

# 2. Altyapı systemd servis durumlarını kontrol et
systemctl is-active nginx postgresql asterisk pm2-root fail2ban chrony

# 3. Açık dinleme portlarını doğrula (80, 443, 3000, 8000, 9092, 5038, 5444, 5060, 8089)
ss -tlnp | grep -E ':80 |:443 |:3000 |:8000 |:9092 |:5038 |:5444 |:8089 '
ss -ulnp | grep -E ':5060 '

# 4. Canlı HTTP ve AMI sağlık doğrulaması
curl -s http://127.0.0.1:8000/api/version && echo ""
asterisk -rx "manager show connected"
asterisk -rx "pjsip show transports"

# 5. Servis yeniden başlatma komutları
PM2_HOME=/root/.pm2 pm2 restart aida-backend
PM2_HOME=/root/.pm2 pm2 restart aida-app
systemctl restart asterisk nginx`
        }
      }
    ],
    tips: [
      "Yalnızca backend veya frontend güncellemesi yaptığınızda Asterisk'i yeniden başlatmanız gerekmez; devam eden telefon görüşmeleri kesintiye uğramadan `pm2 restart aida-backend` veya `pm2 restart aida-app` güvenle çalıştırılabilir.",
      "Asterisk yapılandırmasını manuel düzenlemek yerine daima Nornia arayüzünden değiştirin; arayüz `sync_asterisk.py` ile `*_custom.conf` dosyalarını atomik olarak üretir ve kesintisiz `reload` uygular."
    ],
    warnings: [
      "`/etc/asterisk/keys/asterisk.pem` sertifikası `asterisk` kullanıcısı tarafından okunabilir (`chmod 644`) olmalıdır; izin bozulursa WebRTC WSS (port 8089) açılmaz ve tarayıcı Web Telefonları çevrimdışı kalır."
    ],
    troubleshooting: [
      {
        symptom: "Tarayıcıda 502 Bad Gateway hatası görünüyor",
        cause: "`aida-app` (3000) veya `aida-backend` (8000) yeni yeniden başlatılmış (açılış ~6–10 sn sürer) ya da PM2 altında durmuş olabilir.",
        resolution: "`PM2_HOME=/root/.pm2 pm2 status` ve `pm2 logs --err --lines 30` ile kontrol edin; süreç kapalıysa `systemctl restart pm2-root` çalıştırın."
      },
      {
        symptom: "Backend açılıyor ancak çağrı izleme / transfer çalışmıyor",
        cause: "Asterisk AMI (`127.0.0.1:5038`) bağlantısı kopmuş veya `manager.conf` içindeki `ai_backend_user` şifresi `.env` ile uyuşmuyor olabilir.",
        resolution: "`asterisk -rx 'manager show connected'` çıktısında `ai_backend_user` görünmelidir; görünmüyorsa `systemctl restart asterisk && pm2 restart aida-backend` uygulayın."
      }
    ],
    relatedChapters: [
      "cagri-ve-ses-akisi-mimarisi",
      "yapay-zeka-audiosocket-ve-canli-ceviri-mimarisi",
      "nornia-connect-tunel-ve-merkez-hub-mimarisi"
    ]
  },

  {
    id: "cagri-ve-ses-akisi-mimarisi",
    number: "100",
    groupId: "teknik-mimari",
    category: "Teknik Mimari & Sistem Dokümantasyonu",
    title: "Çağrı, SIP/PJSIP, WebRTC & Ses Akışı (Call Lifecycle)",
    shortTitle: "Çağrı & Ses Akışı",
    menuPath: "Teknik Dokümantasyon → SIP/PJSIP, WebRTC & AMI Akışı",
    pbxRoute: "/etc/asterisk/*",
    permissions: ["Sistem Yöneticisi / VoIP Mühendisi"],
    badge: "VoIP • PJSIP • WebRTC",
    readMinutes: 13,
    summary:
      "Bir aramanın operatörden veya Web Telefon'dan başlayıp kapanana kadar Asterisk, FastAPI CallFlow, AMI ve RTP katmanlarından nasıl geçtiğini adım adım gösterir.",
    prerequisites: [
      "Asterisk PJSIP taşıyıcıları (`transport-udp` 5060, `transport-tcp` 5060, `transport-tls` 5061, `transport-cisco-tcp` 5160, `transport-wss` 8089) `pjsip_custom.conf` içinde tanımlıdır.",
      "NAT arkasındaki sunucularda `external_signaling_address`, `external_media_address` ve `local_net` değerleri Nornia NAT ayarlarından tüm transport bloklarına dinamik olarak enjekte edilir."
    ],
    screenshots: [
      {
        src: "/screenshots/tabs/troubleshooting/04-sngrep.jpg",
        caption: "Dahili Web sngrep / SIP Debugger — Canlı SIP INVITE / 200 OK / BYE akış diyagramı ve PCAP indirici",
        routeHint: "Yönetim & Ayarlar → Sorun İnceleme (SIP Debugger)"
      }
    ],
    fieldTable: [
      {
        field: "SIP UDP / TCP (5060)",
        type: "PJSIP Sinyalleşme",
        defaultVal: "UDP/TCP 5060",
        required: true,
        description: "SIP Trunk operatörleri (Türk Telekom, Superonline, İkon Telekom, Netgsm vb.) ve yerel/uzak IP masa telefonlarının (Yealink, Fanvil, Grandstream) standart sinyalleşme portudur."
      },
      {
        field: "SIP TLS (5061) & Cisco TCP (5160)",
        type: "Şifreli / Kurumsal SIP",
        defaultVal: "TCP 5061 / 5160",
        required: false,
        description: "TLS şifreli SIP oturumları için 5061, Cisco Enterprise IP telefonları (79xx/88xx/89xx özel yama destekli) için ayrılmış 5160 TCP taşıyıcısıdır."
      },
      {
        field: "WebRTC WSS (8089 → Nginx /asterisk/ws)",
        type: "WebSocket Secure SIP",
        defaultVal: "127.0.0.1:8089/ws",
        required: true,
        description: "Tarayıcıdaki SIP.js (0.20.1) Web Telefon, Runa Masaüstü ve Runa Mobil istemcileri HTTPS 443 üzerindeki `/asterisk/ws` yolundan Asterisk'in 8089 WSS ucuna tünellenir."
      },
      {
        field: "RTP Medya Aralığı (10000–20000/UDP)",
        type: "Ses Akışı (DTLS-SRTP / RTP)",
        defaultVal: "UDP 10000–20000",
        required: true,
        description: "Gerçek zamanlı ses paketlerini taşır. Her eşzamanlı çağrı RTP + RTCP için ortalama 2–4 port kullanır; 10.000 portluk aralık 2.500+ eşzamanlı medya bacağını rahatlıkla taşır."
      },
      {
        field: "Asterisk AMI (127.0.0.1:5038)",
        type: "Kontrol & Olay Soketi",
        defaultVal: "TCP 5038 (Localhost)",
        required: true,
        description: "`backend/services/ami_manager.py` üzerinden tüm kanal olaylarını gerçek zamanlı dinler; transfer (`Redirect`), canlı dinleme/fısıldama (`ChanSpy`), park, konferans ve dış arama (`Originate`) komutlarını yürütür."
      }
    ],
    sections: [
      {
        heading: "1. Gelen Çağrının Uçtan Uca Yaşam Döngüsü",
        body: "Dış operatörden gelen bir `SIP INVITE` paketi Nornia'ya ulaştığında, Asterisk ile FastAPI backend senkronize çalışarak milisaniyeler içinde yönlendirme kararını verir.",
        steps: [
          "1. Sinyalleşme & DID Tespiti: SIP Trunk üzerinden gelen çağrı `from-trunk` bağlamına düşer. Dialplan `PJSIP_HEADER(read,To)` ve `CHANNEL(name)` üzerinden gerçek aranan numarayı (`REAL_DID`) çıkarır; böylece `s` gibi sahte DID değerleri engellenir.",
          "2. Backend Kayıt & Kural Değerlendirmesi: Asterisk `CURL(http://127.0.0.1:8000/api/calls/register)` isteğiyle çağrıyı PostgreSQL `calls` tablosuna açar; kara liste, mesai/tatil takvimi ve Görsel Arama Akışı (CallFlow) kurallarını değerlendirir.",
          "3. Hedef Yönlendirme: CallFlow sonucuna göre çağrı ya bir ACD kuyruğuna (`Queue()`), ya bir AI Sesli Asistana (`AudioSocket()`), ya bir IVR anons menüsüne ya da doğrudan bir dahiliye (`webrtc_agents`) yönlenir.",
          "4. 3 Kademeli Abone Yönlendirme Çözümleyici: Dahiliye düşen çağrıda dialplan `/api/subscriber/resolve_forwarding` ucunu sorgular. Kullanıcının Her Zaman, Meşgulde veya Zaman Aşımında (dinamik 15–60 sn) yönlendirme kuralı aktifse veya dahili çevrimdışıysa çağrı otomatik olarak GSM/yedek hedefe (`Operator_Trunk`) aktarılır.",
          "5. Ses Kaydı & Kapanış (CDR + Analitik): Görüşme `MixMonitor` ile `/var/spool/asterisk/monitor/` altına kaydedilir. Çağrı kapandığında `h` uzantısı `/api/calls/end` ucunu tetikler; CDR süresi işlenir, cevapsız çağrıysa WhatsApp otomatik dönüşü gönderilir ve AI transkript/QA/duygu analizi kuyruğa alınır."
        ]
      },
      {
        heading: "2. WebRTC (SIP.js) Kayıt, Presence ve Ses Mühendisliği",
        body: "Tarayıcı tabanlı Web Telefonların kurumsal NAT ve güvenlik duvarı ortamlarında kesintisiz çalışması için Nornia'da özel PJSIP ve SIP.js kuralları uygulanır.",
        steps: [
          "PJSIP WebRTC uç noktalarında `rewrite_contact=no` ayarlıdır; böylece Asterisk `200 OK` yanıtındaki Contact başlığını bozmaz ve SIP.js'in oturumu düşürmesi engellenir.",
          "İstemci açılışta `/api/webrtc/config` ucundan geçerli IPv4 `viaHost` ve WSS URL'ini alır; `ua.transport.onMessage` katmanı `200 OK` REGISTER paketini yakalayarak anlık çevrimiçi durumu garanti eder.",
          "AMI `ContactStatus` olayları ve `/api/webrtc/register_notify` çağrıları `ami_manager.py` içindeki `registered_endpoints` sözlüğünü günceller; kullanıcıların bağlı olduğu istemci IP'si ve canlı durumu tüm temsilcilere WebSocket üzerinden anında yayınlanır.",
          "Çıkış (`handleLogout`) anında `/api/webrtc/unregister_notify` tetiklenir ve dahili anında çevrimdışıya çekilir."
        ]
      },
      {
        heading: "3. Yapılandırma Senkronizasyon Zinciri (UI → Asterisk)",
        body: "Arayüzde bir kullanıcı, SIP Trunk, kuyruk, konferans veya kural değiştirildiğinde değişiklikler kesintisiz olarak Asterisk'e aktarılır.",
        codeBlock: {
          title: "Konfigürasyon Akışı ve Manuel Senkronizasyon",
          lang: "bash",
          code: `# Akış: Web UI (POST /api/...) -> PostgreSQL + settings.json -> sync_asterisk.py -> /etc/asterisk/*_custom.conf -> Asterisk Reload

# Gerekirse SSH üzerinden manuel Asterisk senkronizasyonu:
cd /opt/ai-project
/opt/ai-project/venv/bin/python backend/scripts/sync_asterisk.py

# Canlı kanal, kayıtlı dahili ve kuyruk durumunu izleme:
asterisk -rx "core show channels concise"
asterisk -rx "pjsip show contacts"
asterisk -rx "queue show"`
        }
      }
    ],
    tips: [
      "Tek yönlü ses (one-way audio) veya SIP kayıt hatalarında sunucuda SSH'a girmeden doğrudan Nornia içindeki **Sorun İnceleme (SIP Debugger)** ekranından canlı sngrep diyagramını inceleyip `.pcap` dosyası indirebilirsiniz."
    ],
    troubleshooting: [
      {
        symptom: "Giden çağrıda operatör 'Everyone is busy/congested' hatası veriyor",
        cause: "SIP operatörler genellikle kayıtlı 0850/0212 CallerID numarası dışındaki başlıkları reddeder.",
        resolution: "Dış Hat (SIP Trunk) ayarında operatörün beklediği `CALLERID(num)` formatının (ör. `90850...`) ve giden arama kuralındaki numara öneki dönüşümünün doğru olduğunu doğrulayın."
      },
      {
        symptom: "Çağrı kuruluyor ancak karşı tarafın sesi gelmiyor (tek yönlü ses)",
        cause: "NAT ayarında sunucunun güncel dış IP'si eksik olabilir veya 10000–20000/UDP RTP portları güvenlik duvarında engelleniyordur.",
        resolution: "**Santral & Ağ → NAT Ayarları** ekranında dış IP'yi doğrulayın ya da port açmadan **Nornia Connect + WebRTC TURN** ses rölesini etkinleştirin."
      }
    ],
    relatedChapters: [
      "sistem-mimarisi-ve-servis-haritasi",
      "yapay-zeka-audiosocket-ve-canli-ceviri-mimarisi",
      "sorun-inceleme-sip-debugger"
    ]
  },

  {
    id: "yapay-zeka-audiosocket-ve-canli-ceviri-mimarisi",
    number: "101",
    groupId: "teknik-mimari",
    category: "Teknik Mimari & Sistem Dokümantasyonu",
    title: "Yapay Zeka Motoru: AudioSocket, RAG & Canlı Çağrı Çevirisi",
    shortTitle: "AI, AudioSocket & Canlı Çeviri",
    menuPath: "Teknik Dokümantasyon → AI Ses Motoru, RAG & Simultane Çeviri",
    pbxRoute: "/opt/ai-project/backend/audiosocket_server.py",
    permissions: ["Sistem Yöneticisi / AI & Ses Mühendisi"],
    badge: "AudioSocket • RAG • Live Translate",
    readMinutes: 14,
    summary:
      "AudioSocket (TCP 9092) sesli asistan bağlantısını, vektör bilgi bankasını, canlı araç çağrılarını ve 6 dilli gerçek zamanlı çağrı çevirisi mimarisini anlatır.",
    prerequisites: [
      "Asterisk içinde `app_audiosocket.so` modülü yüklü ve aktif olmalıdır (`asterisk -rx 'module show like audiosocket'`).",
      "Bulut AI sağlayıcısı (Gemini API / OpenAI API) veya kurum içi yerel GPU sunucusu (Ollama + Whisper + TTS) **Yapay Zeka Sağlayıcıları** ekranından tanımlanmış olmalıdır."
    ],
    screenshots: [
      {
        src: "/screenshots/08-ai-agents.jpg",
        caption: "Yapay Zeka Temsilcileri — Görsel senaryo derleyicisi, ses modeli ve araç entegrasyonu",
        routeHint: "Yapay Zeka & Bilgi → AI Temsilcileri"
      }
    ],
    fieldTable: [
      {
        field: "AudioSocket TCP Sunucusu (:9092)",
        type: "Ham PCM Ses Akışı",
        defaultVal: "0.0.0.0:9092",
        required: true,
        description: "Asterisk'ten 3-baytlık çerçeve başlığı (`type + length`) ve 20 ms'lik 8 kHz 16-bit Signed Linear PCM ses paketleri alır. İlk çerçevedeki 16-baytlık UUID ile çağrı ve AI temsilci profilini eşleştirir."
      },
      {
        field: "Barge-in Yankı Bastırma Eşiği",
        type: "DSP Gürültü Filtresi",
        defaultVal: "avg_amplitude < 150",
        required: true,
        description: "AI konuşurken (`model_is_speaking = True`) arka plan yankısının yapay zekanın sesini yarıda kesmemesi için düşük genlikli ortam gürültüsünü filtreler; gerçek insan söz kesmesini anında algılar."
      },
      {
        field: "Asenkron Araç Motoru (Async Tool Engine)",
        type: "Metin Etiketi Tetikleyici",
        defaultVal: "[ACTION: ...]",
        required: true,
        description: "Canlı ses akışı sırasında ikili (binary) tool-call çöküşlerini (WebSocket 1007) önlemek için `[ACTION: TRANSFER:1000]`, `[ACTION: HANGUP]` ve `[ACTION: TOOL_CALL ...]` etiketlerini paralel işler ve sonucu `[SYSTEM TOOL RESULT]` olarak akışa geri besler."
      },
      {
        field: "RAG Vektör Deposu (pgvector)",
        type: "768-Boyutlu Vektör",
        defaultVal: "document_chunks tablosu",
        required: false,
        description: "Yüklenen PDF, DOCX, TXT ve web sitesi sayfalarını parçalara böler, vektörleştirir ve çağrı/sohbet başlangıcında ilgili kurumsal bilgiyi AI sistem istemine enjekte eder."
      },
      {
        field: "LiveTranslatorPanel (6 Dil Simultane)",
        type: "WebAudio Çift Akış + Ducking",
        defaultVal: "EN, DE, RU, AR, FR, ES ↔ TR",
        required: false,
        description: "`webphoneManager.js` üzerinden hem hattaki müşteri sesini (`getActiveRemoteStream`) hem temsilci mikrofonunu (`getActiveLocalStream`) ayrı yakalar; 16 kHz PCM'e dönüştürür, çevirir ve hedef dilde dublajı doğrudan hatta basar."
      }
    ],
    sections: [
      {
        heading: "1. AI Sesli Asistan (AudioSocket) Çalışma Mantığı",
        body: "Bir çağrı AI Temsilcisine yönlendirildiğinde ses akışı geleneksel yavaş `kayıt → bekle → yanıtla` döngüsü yerine tam çift yönlü (full-duplex) akış mimarisiyle işlenir.",
        steps: [
          "1. UUID & Lisans Kontrolü: Asterisk dialplanı MD5 tabanlı RFC 4122 UUID üretir ve `AudioSocket(<uuid>,127.0.0.1:9092)` ile TCP bağlantısı açar. `audiosocket_server.py` önce kiracının donanım imzalı lisans geçerliliğini doğrular.",
          "2. Bağlam & Senaryo Derleme: `prompt_manager.py`, temsilcinin görsel senaryo akışını (`compile_agent_scenario_to_instruction`), RAG bilgi bankası bağlamını ve aktif personel dahili rehberini (`system_users`) tek bir sistem talimatında birleştirir.",
          "3. Çift Yönlü Ses Akışı & DSP: Asterisk'ten gelen 8 kHz PCM ses kalıcı durumlu çeviriciyle 16 kHz'e yükseltilerek AI WebSocket'ine (kayan bağlam penceresi `24k→12k` ile) akar; AI'dan dönen 24 kHz ses 25-tap Blackman-sinc anti-aliasing FIR filtresi (76.9 dB bastırma), +1.6 dB göğüs tınısı sıcaklığı ve yumuşak RMS doygunluk dengeleyici (AGC) ile 8 kHz PCM'e indirilip 20 ms'lik paketlerle Asterisk hattına yazılır.",
          "4. Canlı Aksiyon & İsimle Transfer: AI konuşma sırasında randevu oluşturma, CRM webhook sorgusu veya `[ACTION: TRANSFER:1005]` etiketini ürettiğinde arka planda PostgreSQL/REST çağrısı veya Asterisk AMI `redirect_call_to_human()` komutu kesintisiz yürütülür."
        ]
      },
      {
        heading: "2. AI Real-Time Çağrı Çevirisi (Simultane Tercüman) Nasıl Çalışır?",
        body: "Temsilci Çağrı Paneli'ndeki `Canlı Konuşma & Çeviri` modülü, iki tarafın sesini tarayıcı düzeyinde WebAudio API ile birbirinden ayırarak gerçek zamanlı tercüme gerçekleştirir.",
        steps: [
          "1. Çift Akış Yakalama: `webphoneManager.js`, aktif WebRTC çağrısında uzak tarafın sesini (`getActiveRemoteStream`) ve temsilcinin kendi mikrofonunu (`getActiveLocalStream`) bağımsız kanallarda yakalar.",
          "2. Konuşma Algılama (VAD) & Gönderim: `LiveTranslatorPanel.js` ses parçalarını 16 kHz Int16 WAV/PCM'e çevirerek backend çeviri uç noktasına gönderir; konuşma anlık olarak hem kaynak dilde hem Türkçe altyazı olarak ekrana düşer.",
          "3. Simultaneous Audio Ducking: `Oto. Sesli Çeviri` açıkken müşteri yabancı dilde konuştuğunda `setRemoteAudioDucking()` müşterinin orijinal sesini yumuşakça kısar ve Türkçe sesli çeviriyi temsilcinin kulaklığına verir.",
          "4. Hatta Dublaj & Yazarak Seslendir: Temsilci Türkçe konuştuğunda (veya metin kutusuna yazıp Enter'a bastığında) çevrilen ses `playAudioIntoActiveCallLine()` ile doğrudan aktif WebRTC RTP göndericisine enjekte edilir. 3 çıkış modu (`Sadece Müşteri`, `Müşteri + Ben`, `Sadece Ben`) desteklenir."
        ]
      },
      {
        heading: "3. Görev Bazlı AI Yönlendirici (Bulut + Yerel LLM Hibrit)",
        body: "Nornia'da tüm yapay zeka görevleri tek bir sağlayıcıya bağımlı değildir. **Yapay Zeka Görev Yönlendirme** üzerinden her görev ayrı bir sağlayıcıya atanabilir: örneğin canlı sesli görüşmede Gemini Live, çağrı sonrası transkript/QA özetlemede kurum içi GPU sunucusundaki yerel **Ollama + Whisper**, vektör gömmede yerel embedding modeli kullanılabilir.",
        codeBlock: {
          title: "AudioSocket ve AI Servisi Doğrulama Komutları",
          lang: "bash",
          code: `# Asterisk AudioSocket modülünü kontrol et
asterisk -rx "module show like audiosocket"

# Port 9092 AudioSocket TCP dinlemesini doğrula
ss -tlnp | grep :9092

# Canlı AI çağrı ve araç yürütme loglarını izle
PM2_HOME=/root/.pm2 pm2 logs aida-backend --lines 50 | grep -E "AudioSocket|TOOL_CALL|TRANSFER"`
        }
      }
    ],
    tips: [
      "KVKK gereği ses ve metin verisini kurum dışına çıkarmak istemeyen hastaneler, bankalar ve kamu kurumları tüm STT, LLM ve TTS akışını kendi sunucularındaki yerel Ollama + Whisper düğümüne yönlendirebilir."
    ],
    relatedChapters: [
      "ai-temsilcileri",
      "bilgi-bankasi-rag",
      "cagri-ve-ses-akisi-mimarisi"
    ]
  },

  {
    id: "nornia-connect-tunel-ve-merkez-hub-mimarisi",
    number: "102",
    groupId: "teknik-mimari",
    category: "Teknik Mimari & Sistem Dokümantasyonu",
    title: "Nornia Connect Sıfır-Port Tünel, WireGuard & Merkez Hub Mimarisi",
    shortTitle: "Tünel & Merkez Hub Mimarisi",
    menuPath: "Teknik Dokümantasyon → Nornia Connect & Lisans Merkezi",
    pbxRoute: "/opt/ai-project/license_center/",
    permissions: ["Sistem Yöneticisi / Ağ & Güvenlik Mühendisi"],
    badge: "Zero-Port • WireGuard • SSL",
    readMinutes: 12,
    summary:
      "Santralin güvenlik duvarında port açmadan dış dünyaya nasıl bağlandığını, WireGuard SIP Edge tünelini, TURN medya rölesini ve merkez hub yapısını açıklar.",
    architectureDiagram: "tunnel",
    prerequisites: [
      "Kurum içi santralin yalnızca dışa doğru (outbound) HTTPS (443) ve opsiyonel WireGuard UDP erişimi olması yeterlidir; statik IP veya gelen port yönlendirmesi gerekmez.",
      "Merkez sunucu (`panel.nornia.com.tr`) üzerinde `nornia-connect-hub` (FastAPI, port `8050`), `nornia-license-ui` (Next.js, port `3050`) ve Nginx (80/443) çalışır."
    ],
    screenshots: [
      {
        src: "/screenshots/tabs/settings/03-nornia-connect.jpg",
        caption: "Nornia Connect — Tünel durumu, alt alan adı kilidi, WireGuard SIP Edge ve WebRTC TURN ayarları",
        routeHint: "Santral & Ağ → Nornia Connect (Bulut Köprüsü)"
      }
    ],
    fieldTable: [
      {
        field: "HTTPS / WSS Ters Tünel Köprüsü",
        type: "Outbound WebSocket Tüneli",
        defaultVal: "wss://connect.nornia.com.tr",
        required: true,
        description: "Kurum içi santral (`ras_client_service.py`) dışa doğru şifreli tünel açar. Merkez Hub (`connect_hub.py`), `<firma>.nornia.com.tr` adresine gelen tüm Web, REST API ve `/asterisk/ws` WebRTC sinyallerini bu tünelden santrale aktarır."
      },
      {
        field: "Otomatik Let's Encrypt SSL & SAN",
        type: "TLS 1.2 / 1.3 Sertifika",
        defaultVal: "Otomatik Yenileme",
        required: true,
        description: "Yeni bir alt alan adı tescil edildiğinde `ensure_subdomain_ssl_and_nginx()` Nginx yönlendirmesini ve Let's Encrypt sertifikasını otomatik güncelleyerek tarayıcı WebRTC mikrofon izinlerini sorunsuz kılar."
      },
      {
        field: "WireGuard SIP Edge (10.200.0.x)",
        type: "L3 Şifreli VPN Tüneli",
        defaultVal: "SIP 5060/5061 Edge",
        required: false,
        description: "Evden veya uzak şubeden bağlanan Yealink/Cisco/Fanvil masa telefonlarının `firma.nornia.com.tr:5060` (UDP/TCP) veya `5061` (TLS) üzerinden şifreli WireGuard köprüsüyle doğrudan iç santrale kayıt olmasını sağlar."
      },
      {
        field: "WebRTC Ses Rölesi (TURN / RTP Relay)",
        type: "ICE/TURN Medya Köprüsü",
        defaultVal: "Aktif",
        required: false,
        description: "Sıkı kurumsal güvenlik duvarları veya çift CGNAT arkasındaki mobil/tarayıcı kullanıcılarında UDP doğrudan erişemediğinde ses paketlerini şifreli röle üzerinden aktararak tek yönlü sesi tamamen önler."
      },
      {
        field: "Merkezi Tünel SIP & Çağrı Loglayıcı (WSS + SIP Edge)",
        type: "Ladder Diyagram • JSONL Arşiv • PCAP",
        defaultVal: "Hub Panelinde Canlı & Arşivli",
        required: false,
        description: "Merkez Hub üzerinden geçen tüm WSS ve Kamailio SIP Edge sinyal paketlerini müşteri (alt alan adı) bazlı izole günlük JSONL arşivlerinde tutar; Hub arayüzünde canlı SIP akış (ladder) diyagramı ve tek tık Wireshark/sngrep uyumlu .PCAP dışa aktarımı sunar."
      },
      {
        field: "Multi-Tenant Telemetri & Web-SSH",
        type: "Heartbeat + İzinli Terminal",
        defaultVal: "POST /api/v1/telemetry/heartbeat",
        required: true,
        description: "`telemetry_worker.py` sunucudaki tüm kiracıların durumunu merkeze bildirir; uzaktan lisans yenileme veya iptal komutlarını uygular. Web-SSH yalnızca yönetici izni açıkken çalışır."
      }
    ],
    sections: [
      {
        heading: "1. Dış İstek Kurum İçi Santrale Nasıl Ulaşır?",
        body: "Dışarıdaki bir kullanıcı `https://sirketiniz.nornia.com.tr` adresini açtığında trafik hiçbir gelen firewall kuralına ihtiyaç duymadan 4 adımda santrale ulaşır.",
        steps: [
          "1. DNS & TLS Sonlandırma: İstek Merkez Hub'daki Nginx (:443) sunucusuna gelir ve geçerli SSL sertifikasıyla sonlandırılır.",
          "2. Alt Alan Adı Eşleştirme: Nginx isteği `127.0.0.1:8050` (`connect_hub.py`) uygulamasına iletir. Hub, `Host` başlığındaki `sirketiniz` alt alan adını donanım kimliğine (`HW-ID`) kilitli aktif tünel oturumuyla eşleştirir.",
          "3. Tünel Üzerinden İletim: HTTP/WebSocket isteği şifreli outbound tünel içinden kurum içi santraldeki `ras_client_service.py` istemcisine aktarılır.",
          "4. Yerel Yönlendirme & Yanıt: İstemci isteği yerel `127.0.0.1:3000` (UI), `127.0.0.1:8000` (API) veya `127.0.0.1:8089` (Asterisk WSS) servisine iletir ve yanıtı aynı şifreli kanaldan kullanıcıya geri döndürür."
        ]
      },
      {
        heading: "2. Merkez Sunucudaki Statik Portallar (0 MB Ek RAM Mimarisi)",
        body: "`panel.nornia.com.tr` sunucusu yalnızca Connect Hub ve Lisans Panelini değil, aynı zamanda kurumsal web sitesini (`www.nornia.com.tr`), kullanım kılavuzunu (`dokuman.nornia.com.tr`) ve API portalını (`api.nornia.com.tr`) doğrudan Nginx statik dosyaları olarak (`/var/www/nornia-*`) sıfır ek RAM tüketimiyle sunar.",
        codeBlock: {
          title: "Santral Üzerinde Tünel ve WireGuard Tanı Komutları",
          lang: "bash",
          code: `# 1. Nornia Connect tünel canlı durumunu ve gecikmesini sorgula
curl -s http://127.0.0.1:8000/api/settings/ras/status | python3 -m json.tool

# 2. WireGuard SIP Edge arayüz ve el sıkışma (handshake) kontrolü
wg show wg-nornia 2>/dev/null || echo "WireGuard SIP Edge kapalı"

# 3. Merkez Hub'a dış bağlantı (outbound 443) testi
curl -I --connect-timeout 5 https://connect.nornia.com.tr`
        }
      }
    ],
    tips: [
      "Her santralin alt alan adı Merkez Lisans Sunucusunda donanım kimliğine (`HW-ID`) kilitlenir; başka bir sunucunun aynı alt alan adını ele geçirmesi veya çakışması mimari olarak engellenir."
    ],
    relatedChapters: [
      "sunucu-ag-ve-nornia-connect",
      "sistem-mimarisi-ve-servis-haritasi",
      "veritabani-coklu-kiraci-ve-guvenlik-mimarisi"
    ]
  },

  {
    id: "veritabani-coklu-kiraci-ve-guvenlik-mimarisi",
    number: "103",
    groupId: "teknik-mimari",
    category: "Teknik Mimari & Sistem Dokümantasyonu",
    title: "Veritabanı (PostgreSQL 16), Multi-Tenant, Omnichannel & Güvenlik",
    shortTitle: "Veritabanı, Multi-Tenant & Güvenlik",
    menuPath: "Teknik Dokümantasyon → Veri Katmanı, Omnichannel & Güvenlik",
    pbxRoute: "PostgreSQL 127.0.0.1:5444 (ai_pbx)",
    permissions: ["Sistem Yöneticisi / Veritabanı & Güvenlik Mühendisi"],
    badge: "PostgreSQL • Multi-Tenant • Güvenlik",
    readMinutes: 13,
    summary:
      "PostgreSQL 16 veri yapısını, çoklu müşteri (Multi-Tenant) izolasyonunu, mesajlaşma servislerini, donanım kilitli lisansı ve güvenlik katmanlarını anlatır.",
    prerequisites: [
      "PostgreSQL 16 `127.0.0.1:5444` portunda `ai_pbx` veritabanı ve `pgvector` eklentisiyle çalışır.",
      "Bağlantı dizesi `/opt/ai-project/backend/.env` içinde (`chmod 600`) saklanır."
    ],
    screenshots: [
      {
        src: "/screenshots/47-security.jpg",
        caption: "Nornia Güvenlik Kalkanı — SIP IPS, GeoIP, Anti-DDoS ve engellenen IP yönetimi",
        routeHint: "Yönetim & Ayarlar → Güvenlik Kalkanı"
      }
    ],
    fieldTable: [
      {
        field: "PostgreSQL 16 (`ai_pbx`)",
        type: "İlişkisel + Vektör DB",
        defaultVal: "127.0.0.1:5444",
        required: true,
        description: "Başlangıçta otomatik DDL göçleri (migration) yürütülür. `system_users`, `pbx_queues`, `trunks`, `calls`, `transcripts`, `appointments`, `chat_sessions`, `chat_messages`, `contacts`, `agent_break_logs`, `document_chunks`, `system_roles`, `event_logs` dahil 15+ temel tabloyu barındırır."
      },
      {
        field: "Multi-Tenant İzolasyon (`tenant_id`)",
        type: "Kiracı Ayrımı",
        defaultVal: "X-Tenant-ID başlığı",
        required: true,
        description: "Her HTTP isteğinde `X-Tenant-ID` / `tenant_id` çözümlenir. Tüm 15 çekirdek tabloda `tenant_id` sütunu zorunludur; yeni kiracılar (örn. `tenant-sube2`) Ana Müşteri verilerini göremez."
      },
      {
        field: "Omnichannel Mesaj Boru Hattı",
        type: "Webhook + IMAP Poller",
        defaultVal: "WhatsApp / Meta / Telegram / Email",
        required: false,
        description: "WhatsApp Cloud API (`phone_number_id` ile çoklu 0850 hat eşleştirme), Instagram/Facebook Direct, Telegram Bot webhook'ları ve 30 sn'lik IMAP e-posta okuyucusu tek `handle_inbound_chat_message()` motorunda birleşir."
      },
      {
        field: "Kriptografik Donanım Lisansı",
        type: "HMAC-SHA256 + HW-ID",
        defaultVal: "AIDA-{KOD}-{TARİH}-{HW8}-{SIG8}",
        required: true,
        description: "Anakart/DMI UUID, `/etc/machine-id`, disk UUID ve birincil NIC MAC adresinden `HW-XXXX-XXXX` parmak izi üretilir. Sanal makine başka sunucuya klonlanırsa imza uyuşmazlığı anında tespit edilir."
      },
      {
        field: "Parola & Gizli Veri Koruması (Encryption-at-Rest)",
        type: "Tek Yönlü Özet + Şifreli Kasa",
        defaultVal: "Varsayılan Aktif",
        required: true,
        description: "Kullanıcı giriş parolaları veritabanında asla düz metin olarak saklanmaz; her kullanıcıya özel benzersiz tuzlama ile tek yönlü ve geri döndürülemez biçimde korunur. AI API anahtarları, kanal tokenları (WhatsApp/Telegram/Meta), SMTP/IMAP/LDAP/CRM/SIP servis şifreleri ve 2FA gizli anahtarları ise veritabanına ve yapılandırma dosyalarına yazılmadan önce güçlü simetrik şifreleme ile şifrelenir; şifreleme anahtarı veritabanından ayrı olarak işletim sistemi düzeyinde kısıtlı izinlerle saklanır."
      },
      {
        field: "Tarayıcı Sır Maskeleme & Uygulama Sertleştirmesi",
        type: "Maskeli API + SSRF + Rate Limit",
        defaultVal: "Her İstek Korumalı",
        required: true,
        description: "Kayıtlı API anahtarları, kanal tokenları ve servis şifreleri tarayıcıya hiçbir zaman açık metin olarak dönülmez; yönetim ekranlarında yalnızca maskeli biçimde sunulur. İmzalı HttpOnly oturum doğrulaması, giriş/API hız sınırlaması, SSRF koruması, üretimde kapalı açık API şeması ve standart HTTP güvenlik başlıkları (X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy) aktiftir."
      },
      {
        field: "Çift SSH Hesap Ayrımı (`nornia` vs `destek`)",
        type: "İşletim Sistemi Güvenliği",
        defaultVal: "ForceCommand + Sudoers",
        required: true,
        description: "`nornia` hesabı tam yetkili sistem yöneticisidir. `destek` hesabı ise SSH `ForceCommand` ile kısıtlı ağ/tanı menüsüne (`/usr/local/bin/nornia-destek-shell`) hapsedilmiştir; `/opt/ai-project/backend` sırlarını okuyamaz ve ham bash açamaz."
      }
    ],
    sections: [
      {
        heading: "1. Veritabanı ve `settings.json` Çift Katmanlı Kalıcılık",
        body: "Nornia, yüksek okuma hızı gerektiren santral yapılandırmaları (yönlendirme, NAT, AI istemleri, kanal hesapları) için bellek + `settings.json` önbelleğini PostgreSQL `system_settings` tablosuyla senkronize kullanır; tüm yüksek hacimli işlemsel veriler (CDR, ses kayıt meta verisi, sohbetler, mola kayıtları, randevular, RAG vektörleri) doğrudan PostgreSQL 16 tablolarında tutulur.",
        codeBlock: {
          title: "PostgreSQL Sağlık, Boyut ve Tablo Satır Kontrolü",
          lang: "bash",
          code: `# 1. Veritabanı boyutu ve aktif bağlantı sayısı
sudo -u postgres psql -p 5444 -d ai_pbx -c "
  SELECT pg_size_pretty(pg_database_size('ai_pbx')) AS db_size,
         count(*) AS active_connections
  FROM pg_stat_activity WHERE datname = 'ai_pbx';
"

# 2. En büyük tabloları ve satır sayılarını listele
sudo -u postgres psql -p 5444 -d ai_pbx -c "
  SELECT relname AS tablo, n_live_tup AS satir_sayisi
  FROM pg_stat_user_tables
  ORDER BY n_live_tup DESC LIMIT 15;
"

# 3. Anlık manuel SQL yedek alma (sıkıştırılmış)
sudo -u postgres pg_dump -p 5444 -Fc ai_pbx > /opt/ai-project/backups/ai_pbx_$(date +%Y%m%d_%H%M).dump`
        }
      },
      {
        heading: "2. Omnichannel Mesajlaşma Akışı (4 Kanal Tek Motor)",
        body: "WhatsApp, Instagram/Facebook, Telegram ve E-posta kanallarından gelen tüm mesajlar `backend/services/chat_service.py` içindeki ortak boru hattından geçer.",
        steps: [
          "1. Kanal Alımı: Meta Cloud API (`POST /api/webhooks/whatsapp`), Instagram/Facebook (`POST /api/webhooks/meta`), Telegram (`POST /api/webhooks/telegram`) webhook'ları veya 30 saniyede bir çalışan `poll_imap_inbox()` işçisi mesajı yakalar.",
          "2. Hat & Rehber Eşleştirme: WhatsApp'ta `metadata.phone_number_id` ile hangi kurumsal 0850 hattına yazıldığı bulunur; `resolve_contact_name_by_phone()` son 10 hane eşleştirmesiyle müşteriyi kurumsal rehberden tanır.",
          "3. AI Persona, Mesai Kontrolü & Etkileşimli Menü: Yeni oturumda 3 butonlu karşılama menüsü (`Fiyat ve Bilgi`, `Randevu Al`, `Canlı Temsilci`) gönderilir; Türkiye UTC+3 mesai saatleri ve seçili AI personası (`samimi`, `satis`, `destek`, `kurumsal`) otomatik uygulanır.",
          "4. Canlı Temsilci Devri: Müşteri `Canlı Temsilci` seçtiğinde `ChatSession.assigned_agent` alanı `human` yapılır ve sohbet anında Ortak Gelen Kutusu'ndaki temsilcilerin ekranına düşer."
        ]
      },
      {
        heading: "3. Katmanlı Güvenlik & KVKK Uyumu",
        body: "Nornia hem işletim sistemi hem uygulama hem de VoIP sinyalleşme katmanında çoklu koruma uygular.",
        steps: [
          "Ağ & VoIP Katmanı: UFW yalnızca gerekli portlara izin verir; Fail2Ban + SIP IPS Guard yetkisiz SIP REGISTER/INVITE taramalarını otomatik kara listeye alır; GeoIP ve Anti-DDoS politikaları doğrudan arayüzden yönetilir.",
          "Kimlik, Oturum & Yetki Katmanı: İmzalı HttpOnly oturum çerezleri, giriş/API hız sınırlaması (rate limiting), TOTP/E-Posta/WhatsApp 2FA, Active Directory/LDAP entegrasyonu, cihaz anahtarı (Device Key) kısıtı ve 90+ yetki kodlu granüler RBAC (`:read`, `:write`, `:delete`, `:access`) uygulanır.",
          "Kriptografi & Sır Yönetimi Katmanı: Kullanıcı parolaları veritabanında asla açık metin saklanmaz, kullanıcıya özel tuzlama ile tek yönlü özetlenir. API anahtarları, mesajlaşma tokenları, SMTP/LDAP/SIP şifreleri ve 2FA gizli anahtarları veritabanında ve yapılandırma dosyalarında şifreli saklanır; şifreleme anahtarı veritabanından ayrı korunur ve hiçbir ham sır tarayıcıya açık metin gönderilmez.",
          "Uygulama & Veri Bütünlüğü Katmanı: Dış URL çağrılarında SSRF koruması (iç ağ ve bulut metadata engeli), üretimde kapalı açık API şeması, standart HTTP güvenlik başlıkları (X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy, HSTS), donanım imzalı lisanslama ve otomatik KVKK kayıt saklama (retention) politikaları birlikte çalışır."
        ]
      }
    ],
    tips: [
      "500+ eşzamanlı web kullanıcısı beklenen yüksek ölçekli kurulumlarda `backend/database/config.py` içindeki SQLAlchemy bağlantı havuzu (`pool_size`, `max_overflow`) ve PostgreSQL `max_connections` değerleri sunucu RAM'ine göre büyütülebilir."
    ],
    relatedChapters: [
      "sistem-mimarisi-ve-servis-haritasi",
      "guvenlik-kalkani",
      "bakim-yedekleme-ve-kayit-saklama"
    ]
  },
  {
    id: "desktop-ve-mobil-sdk-rehberi",
    number: "108",
    groupId: "teknik-mimari",
    category: "Teknik Mimari & Sistem Dokümantasyonu",
    title: "Web, Desktop (Electron / .NET) & Mobil (Flutter / React Native) Softphone SDK Rehberi",
    shortTitle: "Desktop & Mobil SDK Rehberi",
    menuPath: "Teknik Dokümantasyon → Desktop & Mobil Softphone SDK",
    pbxRoute: "/api/v1/sdk/session",
    permissions: ["Yazılım Geliştirici • External API Anahtarı (sdk:webrtc veya calls:write)"],
    badge: "Geliştirici SDK • v1.0",
    readMinutes: 15,
    summary:
      "Nornia'nın arama, cevaplama, aktarma ve gelen çağrı bildirme özelliklerini kendi web, masaüstü veya mobil uygulamanıza entegre etmeniz için adım adım geliştirici rehberi.",
    prerequisites: [
      "Nornia yönetim panelinden `Yönetim → API Yönetimi` menüsüne girip yeni bir API Anahtarı (`aida_live_...`) oluşturun ve **`sdk:webrtc`** (veya `calls:write`) yetkisini işaretleyin.",
      "Bağlanacağınız dahili numaranın (ör. `1001`) `Santral → Kullanıcılar` altında aktif olduğunu doğrulayın.",
      "WebRTC mikrofon erişimi için sayfanızın **`https://`** (veya geliştirme ortamında `http://localhost`) üzerinden açılması ve santralin **8089/TCP (WSS)** portunun açık olması gerekir.",
      "Bu SDK'yı kullanmak için hiçbir SIP/VoIP protokolü bilmenize gerek yoktur; Nornia tüm SIP, WSS, STUN/TURN ve NAT ayarlarını tek bir API çağrısıyla otomatik verir."
    ],
    fieldTable: [
      {
        field: "/api/v1/sdk/nornia-voice-sdk.js",
        type: "Web & Desktop (Electron) • Headless JS SDK",
        defaultVal: "GET (Public)",
        required: true,
        description:
          "Kendi butonlarınızı ve tasarımınızı yaparken arkada tüm WebRTC ses/arama işini yöneten sıfır-kurulumlu JavaScript SDK. Tarayıcı `<script>`, React, Vue, Angular ve Electron ile doğrudan çalışır."
      },
      {
        field: "/api/v1/sdk/nornia-softphone-widget.js",
        type: "Web CRM & Electron • Hazır Mini Telefon Widget",
        defaultVal: "GET (Public)",
        required: false,
        description:
          "Hiç arayüz tasarlamadan 3 satır kodla CRM ekranınızın sağ alt köşesine açılır-kapanır hazır WebRTC telefon (tuş takımı, zil, cevapla, sessize al, transfer, süre sayacı) yerleştirir. Shadow DOM kullandığı için sitenizin CSS'ini bozmaz."
      },
      {
        field: "/api/v1/sdk/nornia-mobile-sdk.dart",
        type: "Mobil (Flutter — iOS & Android)",
        defaultVal: "GET (Public)",
        required: false,
        description:
          "Flutter mobil projenizin `lib/` klasörüne doğrudan kopyalayabileceğiniz tek dosyalık hazır SDK sınıfı (`NorniaMobileSDK`)."
      },
      {
        field: "/api/v1/sdk/nornia-mobile-sdk.js",
        type: "Mobil (React Native — iOS & Android)",
        defaultVal: "GET (Public)",
        required: false,
        description:
          "React Native projenize doğrudan kopyalayabileceğiniz hazır ES Module SDK sınıfı (`NorniaReactNativeSDK`)."
      },
      {
        field: "POST /api/v1/sdk/session",
        type: "REST API • X-API-Key Korumalı",
        defaultVal: "Yetki: sdk:webrtc",
        required: true,
        description:
          "Tek istekte bir dahili için `sip_uri`, `sip_username`, `sip_password`, `wss_url`, `via_host` ve `ice_servers` (STUN/TURN) bilgilerini döner. Tüm SDK dosyaları bu ucu otomatik çağırır."
      }
    ],
    sections: [
      {
        heading: "1. Sistem Nasıl Çalışır? (Tek Bakışta Mimari Şema)",
        body:
          "Geliştirici olarak hiçbir SIP sunucusu, port veya şifre ayarı ezberlemeniz gerekmez. Uygulamanız sadece 2 adımda Nornia santraline bağlanır: (1) REST API ile oturum bilgisini alır, (2) WebRTC WSS üzerinden ses hattını açar.",
        archDiagram: {
          eyebrow: "NORNIA VOICE SDK • GELİŞTİRİCİ MİMARİSİ",
          title: "Kendi Uygulamanızdan Nornia Santraline 2 Adımda Bağlantı",
          badges: ["Zero-Build JS", "Shadow DOM Widget", "Electron Desktop", "Flutter & React Native"],
          tiers: [
            {
              label: "Katman 1 — Sizin Uygulamanız (Müşteri Yazılımı)",
              tone: "sky",
              meta: "5 Satır Kod ile Entegrasyon",
              nodes: [
                { name: "Web CRM / ERP", badge: "Widget veya JS SDK", desc: "Sağ altta hazır telefon veya kendi butonlarınızla arama + Screen Pop" },
                { name: "Desktop (Electron / .NET)", badge: "WebRTC veya CTI", desc: "Masaüstü uygulamasından dahili sesli görüşme veya Click-to-Call" },
                { name: "Mobil (Flutter / RN)", badge: "iOS & Android", desc: "Kurum içi saha uygulaması veya uygulama içi ücretsiz destek araması" }
              ],
              arrowToNext: "Adım 1: POST /api/v1/sdk/session (X-API-Key + extension: '1001')"
            },
            {
              label: "Katman 2 — Nornia API & Oturum Dağıtıcı",
              tone: "indigo",
              meta: "Tenant İzolasyonu • Otomatik IPv4 viaHost & STUN/TURN",
              nodes: [
                { name: "Nornia REST API (:443)", badge: "X-API-Key", desc: "Dahiliyi doğrular; wss_url, sip_uri, sip_password ve ICE sunucularını tek JSON'da döner" },
                { name: "SDK Dosya Sunucusu", badge: "/api/v1/sdk/*", desc: "nornia-voice-sdk.js, widget.js, mobile-sdk.dart/js dosyalarını doğrudan sunar" }
              ],
              arrowToNext: "Adım 2: WebRTC WSS (:8089/ws) + DTLS-SRTP Şifreli Ses"
            },
            {
              label: "Katman 3 — Nornia Ses & Çağrı Çekirdeği",
              tone: "emerald",
              meta: "Tüm Çağrı Kayıtları, AI Asistan ve Raporlar Otomatik Çalışır",
              nodes: [
                { name: "Asterisk / Kamailio WSS", badge: "WSS :8089", desc: "Dış hat (0850), dahili, kuyruk ve AI sesli asistan çağrılarını bağlar" },
                { name: "Kayıt, CDR & AI Analiz", badge: "Otomatik", desc: "SDK ile yapılan her görüşme normal dahili gibi kaydedilir ve raporlanır" }
              ]
            }
          ]
        }
      },
      {
        heading: "2. Adım 0 — API Anahtarı Alma (1 Dakika)",
        body:
          "Kodu çalıştırmadan önce santralinizden bir API anahtarı almanız gerekir. Bu işlem sadece 1 kez yapılır:",
        steps: [
          "Nornia yönetici paneline giriş yapın ve sol menüden `Yönetim → API Yönetimi` ekranını açın.",
          "Sağ üstteki `+` butonuna tıklayıp yeni anahtar oluşturun (Ad: örn. `CRM Softphone SDK`).",
          "Yetki listesinden **`Desktop, Web & Mobil Softphone SDK → sdk:webrtc`** kutucuğunu işaretleyin (Click-to-Call de kullanacaksanız `calls:write` yetkisini ekleyin).",
          "Ekranda bir kez gösterilen `aida_live_...` anahtarını kopyalayıp güvenli bir yere kaydedin. Güvenlik için bu anahtarı üretimde kendi backend'inizde tutmanız veya yalnızca yetkili kurum içi CRM'de kullanmanız önerilir."
        ]
      },
      {
        heading: "3. En Kolay Yol: 3 Satırda Hazır Mini Telefon Widget'ı (Kopyala-Yapıştır Test)",
        body:
          "Hiç arayüz kodu yazmak istemiyorsanız, bilgisayarınızda `test.html` adında boş bir dosya açıp aşağıdaki kodu olduğu gibi yapıştırın. Sadece 3 alanı (`serverUrl`, `apiKey`, `extension`) kendinize göre değiştirip tarayıcıda açın — sağ alt köşede tam çalışan Nornia telefonu anında açılacaktır!",
        codeBlock: {
          title: "test.html — Tek Dosya, Sıfır Kurulum, 3 Satırda Hazır CRM Telefonu",
          code: `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <title>Nornia SDK Test</title>
</head>
<body>
  <h2>Müşteri CRM Ekranım</h2>
  <p id="arayanBilgi">Henüz gelen çağrı yok...</p>

  <!-- 1. Adım: İki SDK dosyasını doğrudan kendi Nornia sunucunuzdan yükleyin -->
  <script src="https://SANTRAL-ADRESINIZ/api/v1/sdk/nornia-voice-sdk.js"></script>
  <script src="https://SANTRAL-ADRESINIZ/api/v1/sdk/nornia-softphone-widget.js"></script>

  <!-- 2. Adım: Telefonu ekrana bağlayın -->
  <script>
    const widget = NorniaSoftphoneWidget.mount({
      serverUrl: "https://SANTRAL-ADRESINIZ",   // Örn: https://pbx.firma.com
      apiKey: "aida_live_BURAYA_ANAHTARINIZ",   // API Yönetimi'nden aldığınız anahtar
      extension: "1001",                        // Bağlanacak dahili numara
      position: "bottom-right",                 // "bottom-right" veya "bottom-left"
      themeColor: "#4f46e5",                    // Kendi kurumsal renginiz

      // Çağrı geldiğinde kendi CRM müşteri kartınızı açın (Screen Pop):
      onIncomingCall: function (call) {
        document.getElementById("arayanBilgi").innerText =
          "GELEN ÇAĞRI: " + call.callerNumber + " (" + call.callerName + ")";
        // Örnek: window.open("/crm/musteri?tel=" + call.callerNumber);
      },
      onEnded: function () {
        document.getElementById("arayanBilgi").innerText = "Görüşme sonlandı.";
      }
    });
  </script>
</body>
</html>`
        }
      },
      {
        heading: "4. Kendi Tasarımını Yapmak İsteyenler İçin: Headless JavaScript SDK (Web & React / Vue)",
        body:
          "Hazır widget yerine kendi CRM butonlarınızla (Ara, Cevapla, Kapat, Sessize Al, Beklet, Aktar) çalışmak isterseniz doğrudan `NorniaVoiceSDK` sınıfını kullanın.",
        table: {
          headers: ["Metot / Olay", "Ne İşe Yarar?", "Örnek Kullanım"],
          rows: [
            ["await phone.connect()", "Santralden oturum alır ve WebRTC'ye kayıt olur", "await phone.connect()"],
            ["await phone.dial(numara)", "Dış numara veya dahili arar", "await phone.dial('05321234567')"],
            ["await phone.answer()", "Çalan gelen çağrıyı açar", "await phone.answer()"],
            ["await phone.reject()", "Gelen çağrıyı reddeder", "await phone.reject()"],
            ["await phone.hangup()", "Aktif çağrıyı kapatır", "await phone.hangup()"],
            ["phone.mute(true/false)", "Mikrofonu sessize alır / açar", "phone.mute(true)"],
            ["phone.hold(true/false)", "Görüşmeyi beklemeye alır / devam ettirir", "await phone.hold(true)"],
            ["phone.sendDtmf('1')", "Karşı IVR menüsüne tuşlama gönderir", "phone.sendDtmf('2')"],
            ["await phone.transfer('1002')", "Aktif çağrıyı başka dahiliye aktarır", "await phone.transfer('1002')"],
            ["await phone.clickToCall(no)", "WebRTC olmadan masa telefonundan aratır", "await phone.clickToCall('0532...')"],
            ["phone.on('incomingCall', fn)", "Çağrı çaldığında tetiklenir (Screen Pop)", "phone.on('incomingCall', c => ...)"],
            ["phone.on('registered', fn)", "Santrale kayıt tamamlandığında tetiklenir", "phone.on('registered', () => ...)"]
          ]
        },
        codeBlock: {
          title: "Headless NorniaVoiceSDK — Kendi Arayüzünüzde Tam Kontrol",
          code: `<script src="https://pbx.firma.com/api/v1/sdk/nornia-voice-sdk.js"></script>
<script>
  const phone = new NorniaVoiceSDK({
    serverUrl: "https://pbx.firma.com",
    apiKey: "aida_live_...",
    extension: "1001",
    debug: true // Geliştirme sırasında tarayıcı konsolunda detay görmek için
  });

  phone.on("registered", () => console.log("Telefon ÇEVRİMİÇİ!"));
  phone.on("incomingCall", (call) => {
    console.log("Arayan Numara:", call.callerNumber);
    // İsterseniz butonla phone.answer() veya phone.reject() çağırın
  });
  phone.on("connected", () => console.log("Ses hattı bağlandı!"));
  phone.on("ended", () => console.log("Görüşme bitti."));

  // Başlatma (Kullanıcı bir butona tıkladıktan sonra çağırın — tarayıcı mikrofon izni için)
  async function baslat() {
    await phone.connect();
  }
</script>`
        }
      },
      {
        heading: "5. Masaüstü Uygulamaları: Electron Desktop & C# / .NET / Python (Click-to-Call)",
        body:
          "Electron tabanlı masaüstü uygulamalarınızda yukarıdaki `nornia-voice-sdk.js` birebir çalışır; yalnızca `main.js` içinde mikrofon iznine onay vermeniz yeterlidir. C# / .NET (WinForms/WPF), Delphi veya Python masaüstü programlarınızda ise hiç WebRTC yazmadan tek bir HTTP POST isteğiyle kullanıcının masa telefonundan veya Runa uygulamasından **Click-to-Call** başlatabilirsiniz.",
        codeBlock: {
          title: "A) Electron main.js (Mikrofon İzni)  &  B) C# .NET Click-to-Call Örneği",
          code: `// --- A) ELECTRON DESKTOP (main.js) — Mikrofon İznini Otomatik Onayla ---
const { session } = require("electron");
app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    if (permission === "media") return callback(true);
    callback(false);
  });
});

// --- B) C# / .NET (WinForms / WPF / ERP) — Tek İstekle Click-to-Call ---
using var http = new HttpClient();
http.DefaultRequestHeaders.Add("X-API-Key", "aida_live_BURAYA_ANAHTARINIZ");
var body = new StringContent(
    "{\"extension\":\"1001\",\"destination\":\"05321234567\"}",
    System.Text.Encoding.UTF8,
    "application/json"
);
var resp = await http.PostAsync("https://pbx.firma.com/api/v1/calls/originate", body);
Console.WriteLine(await resp.Content.ReadAsStringAsync());`
        }
      },
      {
        heading: "6. Mobil Uygulamalar: Flutter (iOS & Android) ve React Native",
        body:
          "Kendi kurumsal mobil uygulamanıza (saha ekibi veya uygulama içi müşteri desteği) sesli arama eklemek için santralinizden hazır mobil SDK dosyasını indirip projenize koymanız yeterlidir.",
        steps: [
          "Flutter için `https://pbx.firma.com/api/v1/sdk/nornia-mobile-sdk.dart` dosyasını indirip projenizdeki `lib/nornia_mobile_sdk.dart` yoluna kaydedin.",
          "`pubspec.yaml` dosyanıza `http: ^1.2.0` ve `sip_ua: ^1.0.0` paketlerini ekleyip `flutter pub get` çalıştırın.",
          "Android için `AndroidManifest.xml` içine `RECORD_AUDIO`, `INTERNET`, `MODIFY_AUDIO_SETTINGS` izinlerini; iOS için `Info.plist` içine `NSMicrophoneUsageDescription` açıklamasını ekleyin.",
          "React Native kullanıyorsanız `https://pbx.firma.com/api/v1/sdk/nornia-mobile-sdk.js` dosyasını projenize kopyalayıp `npm install sip.js@0.20.1 react-native-webrtc` kurun."
        ],
        codeBlock: {
          title: "Flutter (Dart) & React Native — 10 Satırda Çalışan Mobil Arama Örneği",
          code: `// ===================== FLUTTER (lib/main.dart) =====================
import 'nornia_mobile_sdk.dart';

final nornia = NorniaMobileSDK(
  serverUrl: 'https://pbx.firma.com',
  apiKey: 'aida_live_BURAYA_ANAHTARINIZ',
  extension: '1001',
  onRegistrationChanged: (ok) => print('Santral Bağlı: $ok'),
  onIncomingCall: (call, caller) => print('Gelen Arama: $caller'),
);

// Bağlan ve Ara:
await nornia.connect();
await nornia.dial('05321234567');
// Gelen aramayı açmak için: nornia.answer();  Kapatmak için: nornia.hangup();

// ================== REACT NATIVE (App.js) ==================
import { NorniaReactNativeSDK } from "./nornia-mobile-sdk";

const phone = new NorniaReactNativeSDK({
  serverUrl: "https://pbx.firma.com",
  apiKey: "aida_live_BURAYA_ANAHTARINIZ",
  extension: "1001",
  onRegistered: (ok) => console.log("Bağlı:", ok),
  onIncomingCall: ({ callerNumber }) => console.log("Arayan:", callerNumber),
});

await phone.connect();
await phone.dial("05321234567");`
        }
      },
      {
        heading: "7. SDK Oturum API Referansı (`POST /api/v1/sdk/session`)",
        body:
          "Kendi özel dilinizde (Swift, Kotlin, C++, Go vb.) entegrasyon yapıyorsanız doğrudan bu REST ucunu çağırarak tüm WebRTC/SIP parametrelerini alabilirsiniz.",
        codeBlock: {
          title: "cURL Test Komutu ve Örnek JSON Yanıtı",
          code: `# İstek (Terminalden hemen test edebilirsiniz):
curl -X POST "https://pbx.firma.com/api/v1/sdk/session" \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: aida_live_BURAYA_ANAHTARINIZ" \\
  -d '{"extension": "1001", "client_type": "web"}'

# Başarılı Yanıt (HTTP 200 OK):
{
  "status": "success",
  "sdk_version": "1.0.0",
  "extension": "1001",
  "display_name": "Ahmet Yılmaz",
  "sip_domain": "pbx.firma.com",
  "sip_uri": "sip:1001@pbx.firma.com",
  "sip_username": "1001",
  "sip_password": "********",
  "wss_url": "wss://pbx.firma.com:8089/ws",
  "wss_proxy_url": "wss://pbx.firma.com/asterisk/ws",
  "via_host": "203.0.113.10",
  "ice_servers": [
    { "urls": "stun:stun.l.google.com:19302" }
  ],
  "expires_in_seconds": 43200
}`
        },
        callout: {
          type: "warning",
          title: "Güvenlik En İyi Uygulaması (Üretim Ortamı İçin)",
          text: "Tarayıcıda çalışan genel bir web uygulamasında `X-API-Key` anahtarını istemci koduna açık yazmak yerine, kendi backend sunucunuzun `/api/v1/sdk/session` isteğini yapıp dönen JSON'ı yalnızca oturum açmış kendi kullanıcınıza vermesi en güvenli yaklaşımdır."
        }
      }
    ],
    troubleshooting: [
      {
        problem: "HTTP 401 veya 403 Yetki Hatası dönüyor",
        cause: "`X-API-Key` başlığı eksik/hatalı veya anahtarda `sdk:webrtc` / `calls:write` yetkisi işaretlenmemiştir.",
        solution: "`Yönetim → API Yönetimi` ekranında anahtarın aktif olduğunu ve `sdk:webrtc` iznine sahip olduğunu kontrol edin."
      },
      {
        problem: "Tarayıcıda mikrofon izni sormuyor veya ses gitmiyor",
        cause: "Tarayıcılar güvenlik gereği yalnızca `https://` veya `http://localhost` adreslerinde WebRTC mikrofon erişimine izin verir.",
        solution: "Sayfanızı `http://192.168.x.x` yerine `https://` üzerinden veya geliştirme sırasında `http://localhost` üzerinden açın."
      },
      {
        problem: "WSS bağlantısı (`wss://...:8089/ws`) kurulamıyor",
        cause: "Güvenlik duvarında 8089/TCP portu kapalıdır veya santralin SSL sertifikası self-signed olduğu için tarayıcı reddediyordur.",
        solution: "8089/TCP portunu açın ve geçerli bir Let's Encrypt / kurumsal SSL sertifikası kullanın (veya alternatif olarak Nginx üzerinden `wss_proxy_url` olan `wss://pbx.firma.com/asterisk/ws` ucunu deneyin)."
      },
      {
        problem: "CORS hatası alıyorum (`Access-Control-Allow-Origin`)",
        cause: "CRM'inizin alan adı santralin izinli CORS listesinde tanımlı değildir.",
        solution: "Santral sunucusundaki `.env` dosyasında `NORNIA_CORS_ORIGINS=https://crm.firmaniz.com` tanımını ekleyip `pm2 restart aida-backend` çalıştırın."
      }
    ],
    relatedChapters: [
      "masaustu-mobil-ve-webphone",
      "sip-webrtc-ami-cagri-akisi",
      "kanallar-crm-ve-dis-api"
    ]
  },
  {
    id: "performans-yuk-testi-ve-kapasite-raporu",
    number: "109",
    groupId: "teknik-mimari",
    category: "Teknik Mimari & Sistem Dokümantasyonu",
    title: "Resmi Performans, Yük Testi & Kapasite Raporu (SIPp + Grafana k6)",
    shortTitle: "Yük Testi & Kapasite Raporu",
    menuPath: "Teknik Dokümantasyon → Performans, Yük Testi & Kapasite Raporu",
    pbxRoute: "/api/system/ready",
    permissions: ["Sistem Yöneticisi • Teknik Denetim & İhale Dokümanı"],
    badge: "Doğrulanmış Benchmark • 2 vCPU / 4 GB RAM",
    readMinutes: 10,
    showSizingCalculator: true,
    summary:
      "Nornia Enterprise IP PBX & AI Suite platformunun bağımsız donanım üzerinde SIPp (RFC 3261 SIP+RTP + MixMonitor WAV) ve Grafana k6 (Web UI + API + WhatsApp/Omnichannel + Canlı WebSocket + RFC 7118 SIP-over-WSS Web Telefon) araçlarıyla doğrulanmış resmi kapasite ve kırılma sınırı raporu.",
    prerequisites: [
      "Tüm ölçümler **25 Aralık 2026** tarihinde veri merkezi yerel ağında, harici ve bağımsız bir **Yük Üretici (LoadGen: Ubuntu 24.04, 4 vCPU / 8 GB RAM)** sunucusundan hedef Nornia santraline karşı gerçekleştirilmiştir.",
      "Hedef test sunucusu (SUT) en küçük giriş seviyesi profil olan **2 vCPU / 4 GB RAM** (tek düğüm: Asterisk 20 PJSIP + FastAPI + Next.js + PostgreSQL + Redis + Nginx) olarak seçilmiştir.",
      "Tüm testlerde gerçek SIP/RTP medya akışı, gerçek WAV ses kaydı, gerçek PostgreSQL CDR/mesaj yazımı, gerçek TLS/WSS şifreleme ve gerçek MD5 Digest kimlik doğrulaması uygulanmıştır."
    ],
    fieldTable: [
      {
        field: "Saf SIP + RTP Medya (Kayıtsız)",
        type: "SIPp UAC • alaw/ulaw RTP",
        defaultVal: "1.500 Eşzamanlı Çağrı",
        required: true,
        description:
          "2 vCPU / 4 GB RAM üzerinde 93 CPS hızıyla 3.000/3.000 çağrı %0.00 hata ile tamamlandı. Kırılma eşiği: 2.000 eşzamanlı çağrı."
      },
      {
        field: "Tam Üretim Ses + WAV Kayıt + CDR",
        type: "SIPp Full • MixMonitor + PostgreSQL",
        defaultVal: "200–250 Eşzamanlı Çağrı",
        required: true,
        description:
          "Her çağrıda eşzamanlı disk WAV ses kaydı (MixMonitor) ve FastAPI/PostgreSQL CDR kaydı ile 400/400 çağrı %0.00 hata ile geçti. Kırılma eşiği: 350 çağrı."
      },
      {
        field: "5 Katmanlı Tam Sistem Karma BPO",
        type: "Ses + WAV + Web + API + WA + WS",
        defaultVal: "100 Ses + 120 Web/Panel + 500 WA/dk",
        required: true,
        description:
          "Aynı anda 100 kayıtlı çağrı (420/420) + 20 Web UI (p95: 8.47 ms) + 60 Temsilci API + ~500 WhatsApp/dk + 40 Canlı WS (57.451 olay) = 2.997/2.997 kontrol %0.00 hata."
      },
      {
        field: "1.000 Abone × 4 Cihaz Web Telefon",
        type: "RFC 7118 SIP-WSS + Panel WS + ETag 304",
        defaultVal: "4.000 SIP WSS + 2.000 Panel WS",
        required: true,
        description:
          "Toplam 6.000 eşzamanlı canlı WebSocket soketi %99.98 başarı (3.999/4.000 SIP 200 OK) ve 14.0 ms p(95) kayıt süresiyle doğrulandı; 3.000 SIP WSS + 1.500 Panel WS = %100.00 (0 hata)."
      },
      {
        field: "API Hazırlık & Sürüm Stresi",
        type: "Grafana k6 • 150 Eşzamanlı VU",
        defaultVal: "92.7 req/sn • p(95) 31.11 ms",
        required: false,
        description:
          "150 eşzamanlı sanal kullanıcıyla 6.220/6.220 istek (%0.00 hata) ve 31.11 ms p(95) yanıt süresi."
      }
    ],
    sections: [
      {
        heading: "1. Test Topolojisi ve Bağımsız Ölçüm Metodolojisi",
        body: "Gerçek üretim koşullarını bozmamak için yük üretimi hedef santralin dışındaki ayrı bir 4 vCPU / 8 GB RAM sunucudan yapıldı. Tüm testler kademeli rampa (step-load) yöntemiyle koşuldu ve %5 hata eşiği aşıldığında hedef sunucuyu korumak için otomatik durdurma mekanizması kullanıldı.",
        archDiagram: {
          eyebrow: "NORNIA RESMİ KAPASİTE & STRES TESTİ TOPOLOJİSİ",
          title: "Bağımsız Yük Üretici (LoadGen) → Hedef Nornia Santrali (2 vCPU / 4 GB RAM)",
          badges: ["SIPp RFC 3261", "Grafana k6", "RFC 7118 SIP-WSS", "MixMonitor WAV + PG CDR"],
          tiers: [
            {
              label: "Yük Üretici (LoadGen — 4 vCPU / 8 GB RAM • Ubuntu 24.04)",
              tone: "sky",
              meta: "5 Eşzamanlı Trafik Katmanı • İzole DC LAN",
              nodes: [
                { name: "SIPp UAC Medya Motoru", badge: "UDP :5060 + RTP", desc: "Gerçek INVITE/200/ACK/BYE ve alaw/ulaw RTP medya akışı (100–2.000 eşzamanlı çağrı)" },
                { name: "Grafana k6 Web & BPO", badge: "HTTPS :443 + WS", desc: "Next.js UI, kimlik doğrulamalı temsilci API'leri, WhatsApp mesaj yazımı ve /api/ws/omnichannel" },
                { name: "Grafana k6 WebPhone WSS", badge: "WSS :8089 (TLS)", desc: "4.000 eşzamanlı SIP-over-WebSocket REGISTER (401 -> MD5 Digest -> 200 OK) + ETag 304 polling" }
              ],
              arrowToNext: "Aynı anda 5 trafik katmanı + 6.000 eşzamanlı canlı soket"
            },
            {
              label: "Hedef Nornia Santrali (SUT — 2 vCPU / 4 GB RAM • Tek Düğüm)",
              tone: "emerald",
              meta: "Üretim Konfigürasyonu • Sıfır Önbellek Hilesi • Gerçek DB & Disk Yazımı",
              nodes: [
                { name: "Nginx (:443)", badge: "16.384 Bağlantı", desc: "TLS sonlandırma, Next.js + FastAPI reverse proxy ve WebSocket yükseltme" },
                { name: "Asterisk 20 PJSIP", badge: "maxcalls=5000", desc: "WSS sessionlimit=5000, RTP 10000–40000, MixMonitor WAV ses kaydı" },
                { name: "FastAPI + PostgreSQL + Redis", badge: "Pool 20+40 • ETag 304", desc: "CDR kaydı, Omnichannel sohbet yazımı, single-flight önbellek ve canlı WS yayını" }
              ]
            }
          ]
        }
      },
      {
        heading: "2. Ses Kapasitesi — Saf SIP+RTP (1.500 Çağrı) ve Kayıtlı Tam Üretim (200–250 Çağrı)",
        body: "İlk aşamada yalnızca ses/medya çekirdeğinin sınırını görmek için Saf SIP+RTP profili (`999901`), ardından her çağrıda eşzamanlı MixMonitor WAV disk kaydı + FastAPI/PostgreSQL CDR kaydı yapan Tam Üretim profili (`999902`) test edildi.",
        table: {
          headers: ["Profil", "Eşzamanlı Zirve", "Çağrı Hızı (CPS)", "Toplam / Başarılı", "Hata Oranı", "Sonuç"],
          rows: [
            ["Saf SIP + RTP (Kayıtsız)", "300 / 300", "19 CPS", "600 / 600", "%0.00", "BAŞARILI"],
            ["Saf SIP + RTP (Kayıtsız)", "500 / 500", "31 CPS", "1.000 / 1.000", "%0.00", "BAŞARILI"],
            ["Saf SIP + RTP (Kayıtsız)", "1.000 / 1.000", "62 CPS", "2.000 / 2.000", "%0.00", "BAŞARILI"],
            ["Saf SIP + RTP (Kayıtsız)", "1.500 / 1.500", "93 CPS", "3.000 / 3.000", "%0.00", "BAŞARILI (Doğrulanmış Zirve)"],
            ["Saf SIP + RTP (Kayıtsız)", "2.000 / 2.000", "124 CPS", "4.000 / 2.000", "%50.00", "Kırılma Sınırı (2 vCPU)"],
            ["Tam Üretim (WAV Kayıt + PG CDR)", "100 / 100", "5 CPS", "200 / 200", "%0.00", "BAŞARILI"],
            ["Tam Üretim (WAV Kayıt + PG CDR)", "200 / 200", "13 CPS", "400 / 400", "%0.00", "BAŞARILI (Doğrulanmış Zirve)"],
            ["Tam Üretim (WAV Kayıt + PG CDR)", "250 / 250", "8 CPS", "500 / 500", "%0.00", "BAŞARILI (Düşük CPS)"],
            ["Tam Üretim (WAV Kayıt + PG CDR)", "350 / 350", "22 CPS", "700 / —", ">%5", "Kırılma Sınırı (2 vCPU)"]
          ]
        }
      },
      {
        heading: "3. 5 Katmanlı Tam Sistem Karma BPO Testi (Ses + Kayıt + Web + API + WhatsApp + WS)",
        body: "Gerçek bir çağrı merkezinin pik saatini canlandırmak için **aynı 60 saniye içinde** 5 farklı trafik katmanı (kayıtlı ses çağrıları + Next.js web arayüzü + kimlik doğrulamalı temsilci/süpervizör API'leri + PostgreSQL'e yazan WhatsApp mesaj akışı + açık temsilci WebSocket'leri) eşzamanlı çalıştırıldı.",
        table: {
          headers: ["Katman / Metrik", "Test A (Kurumsal Karma — 2 vCPU)", "Test A (Saf Web+API+Omni — 2 vCPU)", "Test B (Pik Saat Stresi — 2 vCPU)"],
          rows: [
            ["Eşzamanlı Kayıtlı Ses (MixMonitor + CDR)", "100/100 zirve • 420/420 (%0.00 hata)", "Devre dışı (API tavan ölçümü)", "150/150 zirve • 600/600 (%0.00 hata)"],
            ["Next.js Web UI (`GET /`)", "20 VU • p(95) 8.47 ms (%0.00 hata)", "20 VU • p(95) 6.44 ms (%0.00 hata)", "30 VU • p(95) 5.55 ms (%0.00 hata)"],
            ["Temsilci & Süpervizör Panel API", "60 VU • 2.465/2.465 (%0.00 hata)", "60 VU • 6.639/6.639 • p(95) 447 ms", "100 VU • 2 vCPU doygunluğu (Kırılma)"],
            ["Omnichannel / WhatsApp Yazımı", "~494 gelen (~988 DB satırı) • %0.00", "600 gelen (1.200 DB satırı) • p(95) 956 ms", "20 msg/sn • 2 vCPU doygunluğu"],
            ["Canlı Panel WebSocket (`/api/ws/omnichannel`)", "40 eşzamanlı • 120 oturum • 57.451 olay (%0)", "40 eşzamanlı • 69.834 olay (887/sn, %0)", "80 eşzamanlı (ses kapalı: 128.553 olay, %0)"],
            ["Genel Sonuç", "2.997 / 2.997 kontrol — %100.00 BAŞARILI", "7.173 / 7.173 kontrol — %100.00 (5/5 Yeşil)", "Ses & Web %0 hata; BPO için 4–8 vCPU önerilir"]
          ]
        }
      },
      {
        heading: "4. 1.000 Abone × 4 Cihaz (4.000 Web Telefon WSS + 2.000 Panel WS = 6.000 Soket) Ölçek Testi",
        body: "1.000 abonelik bir kurumda her kullanıcının aynı anda **Web Telefon + Masaüstü Uygulaması + Mobil Uygulama + Masa Telefonu** (`max_contacts=4`) ile bağlı kalması senaryosu gerçek RFC 7118 SIP-over-WSS (`wss://:8089/ws`) + MD5 Digest kimlik doğrulaması + eşzamanlı `/api/ws/omnichannel` soketleri ve `ETag / 304 Not Modified` panel sorgularıyla ölçüldü.",
        table: {
          headers: ["Eşzamanlı SIP WSS (Web/Desktop/Cihaz)", "Eşzamanlı Panel WS", "Toplam Canlı Soket", "SIP 200 OK", "Başarı (%)", "Kayıt p(95)", "ETag 304 Tasarruf", "Durum"],
          rows: [
            ["100", "50", "150", "100 / 100", "%100.0", "8.0 ms", "%85.0", "BAŞARILI"],
            ["250", "125", "375", "250 / 250", "%100.0", "8.0 ms", "%76.5", "BAŞARILI"],
            ["500", "250", "750", "500 / 500", "%100.0", "8.0 ms", "%78.1", "BAŞARILI"],
            ["1.000 (1.000 abone × 1 Web Tel)", "500", "1.500", "1.000 / 1.000", "%100.0", "10.0 ms", "%77.1", "BAŞARILI"],
            ["1.500", "750", "2.250", "1.500 / 1.500", "%100.0", "9.0 ms", "%67.3", "BAŞARILI"],
            ["2.000 (1.000 Web + 1.000 Desktop)", "1.000", "3.000", "2.000 / 2.000", "%100.0", "10.0 ms", "%82.1", "BAŞARILI"],
            ["3.000 (1.000 abone × 3 cihaz)", "1.500", "4.500", "3.000 / 3.000", "%100.0", "11.0 ms", "%62.0", "BAŞARILI"],
            ["4.000 (1.000 abone × 4 cihaz!)", "2.000", "6.000", "3.999 / 4.000", "%99.98", "14.0 ms", "%75.7", "BAŞARILI"]
          ]
        },
        callout: {
          type: "tip",
          title: "Yük Testi Sırasında Yapılan ve Üretime Kalıcı Eklenen 7 Mimari İyileştirme",
          text: "Bu benchmark yalnızca ölçüm için değil, üretim performansını zirveye taşımak için koşuldu: (1) SQLAlchemy async/sync havuz optimizasyonu (20+40), (2) `/api/settings/version` önbelleği (30.000 ms → 31 ms, 964×), (3) Asterisk `maxcalls=5000` ve `rtp 10000–40000`, (4) Asterisk `http.conf` `sessionlimit=5000`, (5) Nginx `worker_connections=16384` + `worker_rlimit_nofile=65535`, (6) WhatsApp iç içe DB session kilidinin kaldırılması + eşzamanlı WS tek-JSON fan-out (80× daha az CPU), (7) Sıcak panel uç noktalarına single-flight önbellek ve `ETag / 304 Not Modified` (%75–%85 bant genişliği tasarrufu)."
        }
      },
      {
        heading: "5. Önerilen Kurumsal Donanım Boyutlandırma Matrisi",
        body: "Aşağıdaki tablo 2 vCPU / 4 GB RAM gerçek ölçüm baz alınarak WebRTC (DTLS-SRTP + Opus↔G.711 transcoding) ve MixMonitor kayıt yüküne göre güvenli üretim marjı bırakılarak oluşturulmuştur.",
        table: {
          headers: ["Kurulum Profili", "Abone / Kayıtlı Cihaz", "Eşzamanlı Kayıtlı Çağrı (UDP / WebRTC)", "Önerilen Sunucu Kaynağı", "Mimari Öneri"],
          rows: [
            ["Giriş / KOBİ (Test Edilen Baz)", "50–250 abone (4.000 cihaza kadar kayıt)", "100–200 UDP • 50–70 WebRTC + 60 Temsilci Panel", "2 vCPU • 4 GB RAM • 80 GB NVMe", "Tek Sunucu (Nornia Spark / Midgard)"],
            ["Orta Ölçekli Kurumsal / Çağrı Merkezi", "250–600 abone (2.400 cihaz)", "250–400 UDP • 120–180 WebRTC + 150 Temsilci Panel", "4 vCPU • 8 GB RAM • 160 GB NVMe", "Tek Sunucu veya Odin Aktif/Pasif HA"],
            ["Büyük Kurumsal Ofis (1.000 Abone)", "1.000 abone × 4 cihaz (4.000 cihaz)", "400–600 UDP • 200–300 WebRTC + 300 Temsilci Panel", "8 vCPU • 16 GB RAM • 320 GB NVMe", "Nornia Odin HA (Keepalived VIP + PG Streaming)"],
            ["Büyük BPO / 500–1.000+ Koltuk", "1.000–2.500 koltuk (4.000+ cihaz)", "800–1.500+ UDP/WebRTC + Yoğun Omnichannel & AI", "16–32 vCPU • 32–64 GB RAM • NVMe RAID", "Odin HA + Kamailio/RTPEngine Edge (WSS/SRTP)"]
          ]
        }
      },
      {
        heading: "6. Kendi Altyapınızda Tekrarlanabilir Yük Testi Komutları",
        body: "Kurumsal denetim veya kabul testleri (UAT) sırasında aynı testleri kendi veri merkezinizde birebir tekrarlamak için tüm scriptler `scripts/loadtest/` dizininde hazır gelir. Test bittiğinde `--cleanup` tüm geçici uç noktaları, ses dosyalarını ve sahte CDR/WhatsApp kayıtlarını %100 siler.",
        codeBlock: {
          title: "Tekrarlanabilir Nornia Yük Testi (Hedef Santral + Ubuntu LoadGen)",
          code: `# 1. Hedef Santralde İzole Test Endpoint'ini Aç (Sadece LoadGen IP'sine izin verir)
sudo bash scripts/loadtest/sipp/setup_asterisk_loadtest_endpoint.sh --loadgen-ip <LOADGEN_IP>
TOK=$(sudo bash scripts/loadtest/sipp/setup_asterisk_loadtest_endpoint.sh --print-token)

# 2. Ubuntu LoadGen'de Kademeli Ses & 5 Katmanlı Karma BPO Testi Koş
bash scripts/loadtest/run_staged_benchmark.sh --target-ip <SANTRAL_IP> --mode pure --stages "300,500,1000,1500" --call-sec 25 --cps auto
bash scripts/loadtest/run_staged_benchmark.sh --target-ip <SANTRAL_IP> --mode full --stages "50,100,150,200" --call-sec 25 --cps auto
bash scripts/loadtest/run_full_bpo_benchmark.sh --target-ip <SANTRAL_IP> --token "$TOK" --voice-calls 100 --web-vus 20 --agent-vus 60 --wa-rate 10 --ws-vus 40 --duration 60

# 3. 1.000-4.000 Web Telefon (SIP-WSS + Panel WS + ETag 304) Ölçek Testi
sudo bash scripts/loadtest/webphone/setup_webphone_loadtest_endpoints.sh --count 1000 --loadgen-ip <LOADGEN_IP>
bash scripts/loadtest/run_webphone_scale_benchmark.sh --target-ip <SANTRAL_IP> --token "$TOK" --stages "100,500,1000,2000,3000,4000" --hold-sec 25

# 4. Test Bitiminde Hedef Santralde %100 Temizlik
sudo bash scripts/loadtest/webphone/setup_webphone_loadtest_endpoints.sh --cleanup
sudo bash scripts/loadtest/sipp/setup_asterisk_loadtest_endpoint.sh --cleanup
pm2 restart aida-backend`
        }
      }
    ],
    tips: [
      "Yukarıdaki tüm ölçümler en küçük profil olan 2 vCPU / 4 GB RAM sunucu üzerinde alınmıştır; NVMe SSD ve 8+ vCPU kurumsal sunucularda kayıtlı çağrı ve eşzamanlı WebRTC medya kapasitesi doğrusal olarak artar.",
      "Kurumsal ihalelerde bu sayfayı sağ üstteki 'Bölümü PDF İndir' butonuyla doğrudan resmi test raporu eki olarak sunabilirsiniz."
    ],
    relatedChapters: [
      "sistem-mimarisi-ve-servis-haritasi",
      "kurulum-ve-ilk-baslatma",
      "sip-webrtc-ami-cagri-akisi",
      "nornia-odin"
    ]
  }
];
