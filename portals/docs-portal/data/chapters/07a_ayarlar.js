export const CHAPTERS_YONETIM_A = [
  {
    id: "santral-entegrasyonu-ve-nat",
    number: "39",
    groupId: "yonetim",
    category: "Yönetim & Sistem Ayarları",
    title: "Santral Entegrasyonu (PJSIP/AMI), NAT & Dış IP ve Numara Planı",
    shortTitle: "Santral, NAT & Numara Planı",
    menuPath: "Yönetim & Ayarlar → Sistem Ayarları → Santral & Ağ (Santral Entegrasyonu / NAT / Numara Planı)",
    pbxRoute: "/?tab=ayarlar&subtab=santral-ayarlari",
    permissions: ["pbx:read", "pbx:write", "nat:read", "nat:write", "numbering_plan:read", "numbering_plan:write"],
    badge: "Asterisk AMI • PJSIP NAT • Özellik Kodları",
    readMinutes: 11,
    summary:
      "Asterisk bağlantısı (AMI), NAT ve dış IP ayarları, dahili/kuyruk numara aralıkları ve santral genelindeki *XX özellik kodlarını buradan düzenlersiniz.",
    screenshots: [
      {
        src: "/screenshots/37-settings-pbx.jpg",
        caption: "Sistem Ayarları → Santral Entegrasyonu, NAT & Dış IP ve Numara Planı yapılandırması",
        routeHint: "Sistem Ayarları → Santral & Ağ"
      }
    ],
    fieldTable: [
      { field: "Asterisk AMI Host / Port / Kullanıcı", type: "127.0.0.1:5038", defaultVal: "ai_backend_user", required: true, description: "Canlı çağrı izleme, Click-to-Call, Transfer, ChanSpy ve Presence olaylarını taşıyan Asterisk Manager Interface bağlantısı." },
      { field: "NAT Aktif & Dış IP (External IP)", type: "Boolean + IPv4", defaultVal: "Otomatik Algılama", required: false, description: "Kaydedildiğinde pjsip_custom.conf içindeki [transport-udp], [transport-tcp], [transport-ws] ve [transport-wss] bölümlerine otomatik yazılır." },
      { field: "Yerel Ağ Aralıkları (Local Nets)", type: "CIDR Listesi", defaultVal: "192.168.0.0/16, 10.0.0.0/8, 172.16.0.0/12", required: false, description: "LAN ve VPN alt ağlarında sesin dış IP yerine doğrudan iç IP'den akmasını sağlar." },
      { field: "Numara Planı Aralıkları", type: "Başlangıç–Bitiş", defaultVal: "Dahili: 1000-1999 | Kuyruk: 2000-2999 | Konferans: 3000-3999", required: true, description: "Yeni kayıt açılırken numara çakışmasını engeller ve dialplan desenlerini üretir." },
      { field: "112 Acil Arama Anlık Alarmı", type: "Numara Listesi + Yetkili Kullanıcı Seçici + Kanallar", defaultVal: "112, 155, 110", required: false, description: "Herhangi bir dahili 112 gibi acil bir numarayı aradığında seçilen yetkili kullanıcılara arayan dahili ve konum bilgisiyle anlık ekran uyarısı, E-Posta (ve lisanslıysa WhatsApp) alarmı gönderilir." },
      { field: "Son Görüştüğü Temsilciye Otomatik Bağlama (Sticky Agent)", type: "Aç/Kapat + Süre Penceresi (Saat/Gün) + Kapsam", defaultVal: "Sistem Ayarları → Santral & Ağ", required: false, description: "Belirlenen süre içinde tekrar arayan müşteriyi, son görüştüğü temsilci müsaitse doğrudan aynı temsilciye bağlar. Gelen Arama Kuralı içinden çıkarılıp 'sticky_routing:read/write' yetkisiyle Sistem Ayarları → Santral & Ağ altında merkezi ekran olarak konumlandırılmıştır." },
      { field: "Asterisk Adaptif / Sabit Jitter Buffer (Ses Tamponu)", type: "Aç/Kapat + Mod (Adaptif/Sabit) + Maks. Tampon (40–600 ms)", defaultVal: "200 ms / 1000 ms Resync", required: false, description: "Dalgalı Wi-Fi veya uzak internet hatlarından santrale gelen düzensiz RTP ses paketlerini gelen, giden ve kuyruk bacaklarında tamponlayıp sıraya koyarak kesintileri yumuşatır; kaydedildiğinde Asterisk dialplanı otomatik yenilenir." },
      { field: "VoIP QoS / DSCP Paket Önceliklendirme", type: "RTP DSCP (EF 46) • SIP DSCP (CS3 24) • 802.1p CoS (5 / 3)", defaultVal: "PJSIP Transport + Endpoint", required: false, description: "Açıldığında tüm PJSIP transport ve uç noktalarına tos_audio=ef, cos_audio=5, tos=cs3 ve cos=3 etiketlerini yazar. Yoğun ofis ağlarında switch ve router'lar ses paketlerine veri trafiği karşısında otomatik öncelik verir." },
      { field: "SIP Trunk Kesinti & Yüksek Gecikme E-Posta Alarmı", type: "30 sn İzleme + Alıcı E-Postalar + RTT Eşiği (ms) + Test Maili", defaultVal: "2 Ardışık Kontrol / 200 ms", required: false, description: "Operatör dış hattı koptuğunda (Unreachable/Rejected) veya qualify gecikmesi eşiği aştığında mevcut SMTP ayarınızdan anında uyarı maili, hat geri geldiğinde ise kesinti süresiyle birlikte düzelme maili gönderir." },
      { field: "Özellik Kodları (Feature Codes)", type: "*97, *9, *70, *74, *75, *76, *11", defaultVal: "Standart Set", required: true, description: "Sesli Posta (*97), Kayıt Duraklat (*9), Profil (*70), Patron-Sekreter (*74 ve BLF kısayol *74<dahili> / Custom:BS_<dahili>), Hot-Desk (*75/*76) ve Call Flip (*11) kodlarını kurumsal alışkanlıklarınıza göre özelleştirebilirsiniz." }
    ],
    sections: [
      {
        heading: "1. WebRTC, SIP NAT & Sıfır Gecikmeli RTP Altın Kuralları",
        body: "Nornia WebRTC endpoint'lerinde rewrite_contact=no standardını ve gerçek IPv4 viaHost çözümlemesini (/api/webrtc/config) otomatik yönetir. rtp.conf dosyasında harici STUN beklemesi kapatıldığı için arama kurulum gecikmesi yaşanmaz; /30 çoklu SBC transport bind IP değişikliklerinde ise Asterisk graceful core restart otomatik tetiklenir."
      }
    ],
    troubleshooting: [
      { problem: "Dışarıdan gelen çağrılarda 32. saniyede çağrı düşüyor", cause: "NAT ayarında eski veya yanlış Dış IP kalmış.", solution: "Sistem Ayarları → NAT ve Dış IP ekranında 'Dış IP'yi Otomatik Algıla' butonuna basıp kaydedin." }
    ],
    relatedPages: ["zil-sesi-profilleri", "sunucu-ag-ve-nornia-connect", "dis-hat-tanimi", "kullanicilar"],
    relatedApis: ["GET /api/system/overview"]
  },
  {
    id: "zil-sesi-profilleri",
    number: "40",
    groupId: "yonetim",
    category: "Yönetim & Sistem Ayarları",
    title: "Zil Sesi Profilleri (Kaynağa Göre Farklı Zil Sesi / Distinctive Ringtone)",
    shortTitle: "Zil Sesi Profilleri",
    menuPath: "Yönetim & Ayarlar → Sistem Ayarları → Santral & Ağ → Zil Sesi Profilleri",
    pbxRoute: "/?tab=ayarlar&subtab=zil-profilleri",
    permissions: ["distinctive_ring:read", "distinctive_ring:write"],
    badge: "Alert-Info • Bellcore • Yealink / Fanvil / Grandstream / Cisco • WebPhone & Runa",
    readMinutes: 9,
    summary:
      "İç arama, dış hat, VIP müşteri, kuyruk veya acil çağrılar için farklı zil sesleri (Alert-Info) tanımlayarak aramanın türünü ekrana bakmadan anlamanızı sağlar.",
    screenshots: [
      {
        src: "/screenshots/distinctive-ring/01-zil-profilleri.jpg",
        caption: "Sistem Ayarları → Santral & Ağ → Zil Sesi Profilleri — Genel otomasyon anahtarları, 5 kurumsal profil ve canlı önizleme",
        routeHint: "Sistem Ayarları → Santral & Ağ → Zil Sesi Profilleri"
      }
    ],
    fieldTable: [
      { field: "Kaynağa Göre Farklı Zil Sesini Etkinleştir", type: "Ana Anahtar (enabled)", defaultVal: "Aktif", required: true, description: "Kapalıysa Asterisk hiçbir çağrıya SIP Alert-Info veya X-Nornia-Ring-Profile başlığı eklemez; tüm cihazlar standart zil sesiyle çalar." },
      { field: "Dahili / Dış Hat Otomatik Ayrımı", type: "Toggle (auto_internal_external)", defaultVal: "Aktif", required: false, description: "Açıkken ofis içi dahili aramalara otomatik 'İç Arama (Dahili)' profili, dış trunk aramalarına ise 'Dış Hat (Genel)' profili atanır." },
      { field: "VIP Rehber Kişilerine Otomatik VIP Zili", type: "Toggle (auto_vip_contacts)", defaultVal: "Aktif", required: false, description: "Rehberde VIP olarak işaretli veya özel kural eşleşen numaralar aradığında otomatik olarak 'VIP / Öncelikli Müşteri' zil profilini tetikler." },
      { field: "5 Kurumsal Zil Profili", type: "internal / external / vip / queue / urgent", defaultVal: "Hazır Kurumsal Set", required: true, description: "Her profil için görünen ad, açıklama, SIP Alert-Info etiketi (nornia-internal, nornia-external, nornia-vip, nornia-queue, nornia-urgent), IP Telefon Zil No (Ring 1–8), Cisco Bellcore kadansı (Bellcore-dr1..dr5) ve WebPhone/Runa ses deseni tanımlanır." },
      { field: "IP Telefon Zil Numarası (Ring 1–8)", type: "1 – 8", defaultVal: "İç: 2 | Dış: 1 | VIP: 3 | Kuyruk: 4 | Acil: 5", required: true, description: "Yealink (Ring1.wav..Ring8.wav), Fanvil (ring1.wav..ring8.wav) ve Grandstream (system ring tone 1..8) cihazlarının oto provizyon şablonlarına otomatik yazılır." },
      { field: "Cisco Bellcore Kadansı", type: "Bellcore-dr1 .. Bellcore-dr5", defaultVal: "dr2 / dr1 / dr3 / dr4 / dr5", required: false, description: "Cisco 78xx/79xx/88xx/89xx/99xx SIP telefonlarda farklı çalma ritmi üreten standart Bellcore-drX tanımlayıcısıdır." },
      { field: "Canlı Zil Sesi Önizleme (Dinle)", type: "Web Audio Sentezleyici", defaultVal: "Anlık Çalma", required: false, description: "Her profil kartındaki Dinle butonuyla WebPhone ve Runa uygulamasının ilgili profilde çalacağı melodiyi (dr_internal, dr_vip, dr_queue, dr_urgent) kaydetmeden test etmenizi sağlar." }
    ],
    sections: [
      {
        heading: "1. Çağrı Öncelik Hiyerarşisi & Asterisk Pre-Dial Enjeksiyonu",
        body: "Gelen her çağrıda Asterisk dialplan'ı [apply-distinctive-ring] pre-dial alt yordamı üzerinden /api/calls/resolve_ring_profile servisini sorgular ve eşleşen profile göre standart PJSIP Alert-Info ve X-Nornia-Ring-Profile başlıklarını ekler. Öncelik sırası şöyledir: 1) Gelen Arama Kuralı, ACD Kuyruk veya Çalma Grubu üzerinde elle seçilmiş Zil Sesi Profili → 2) VIP Rehber / Arayan eşleşmesi → 3) Otomatik Dahili / Dış Hat ayrımı."
      },
      {
        heading: "2. Çoklu Marka IP Telefon, WebPhone & Runa Davranışı",
        body: "Oto Provizyon yeniden derlendiğinde tüm cihazlara profil eşleştirmeleri otomatik basılır — telefon üzerinde elle ayar gerekmez:",
        codeBlock: {
          title: "Üretici Bazlı Distinctive Ringtone (Alert-Info) Eşleştirme Tablosu",
          lang: "text",
          code: `• Yealink (T3x/T4x/T5x) : distinctive_ring_tones.alert_info.1..5.text = nornia-<profil> → Ring<1..8>.wav
• Fanvil (X/V serisi)   : Alert Info 1..5 Text = nornia-<profil> → ring<1..8>.wav
• Grandstream (GXP/GRP) : P1488..P1497 Match Incoming Caller ID / Alert-Info → Ring Tone 1..8
• Cisco SIP (78xx-99xx) : SIP Alert-Info: <http://127.0.0.1>;info=Bellcore-dr1..dr5
• WebPhone & Runa App   : SIP INVITE X-Nornia-Ring-Profile / Alert-Info → dr_internal / dr_vip / dr_queue / dr_urgent`
        }
      },
      {
        heading: "3. Kural, Kuyruk ve Çalma Grubuna Özel Zil Sesi Atama",
        body: "Örneğin 'VIP Destek Hattı' Gelen Arama Kuralında Zil Sesi Profilini 'VIP / Öncelikli Müşteri', 'Çağrı Merkezi Satış' ACD Kuyruğunda 'Kuyruk / Çağrı Merkezi' ve 'Acil Teknik Nöbet' Çalma Grubunda 'Acil / Kritik Hat' seçtiğinizde; aynı masa telefonunu kullanan çalışan hangi hattan arama geldiğini telefona bakmadan ilk çalışta anlar."
      }
    ],
    troubleshooting: [
      { problem: "Yealink / Fanvil / Grandstream telefon farklı zil sesiyle çalmıyor", cause: "Zil Sesi Profilleri kaydedildikten sonra masa telefonu yeni provizyon dosyasını henüz çekmemiş olabilir.", solution: "Oto Provizyon ekranından ilgili cihazlar için 'Yeniden Yükle (Reprovision / Check-Sync)' butonuna basın veya telefonu yeniden başlatın." },
      { problem: "WebPhone / Runa her çağrıda standart zil çalıyor", cause: "Ana 'Kaynağa Göre Farklı Zil Sesini Etkinleştir' anahtarı kapalı veya kullanıcının kendi kişisel zil sesi geçersiz.", solution: "Sistem Ayarları → Zil Sesi Profilleri ekranında ana anahtarın aktif olduğunu doğrulayın ve tarayıcıyı/Runa uygulamasını yenileyin." }
    ],
    relatedPages: ["santral-entegrasyonu-ve-nat", "oto-provizyon", "gelen-arama-kurali", "acd-kuyruk", "calma-gruplari"],
    relatedApis: ["GET /api/settings/distinctive-ring", "POST /api/settings/distinctive-ring", "GET /api/calls/resolve_ring_profile"]
  },
  {
    id: "sunucu-ag-ve-nornia-connect",
    number: "40",
    groupId: "yonetim",
    category: "Yönetim & Sistem Ayarları",
    title: "Sunucu Ağ (Netplan), Sunucu & Servis Yönetimi, Nornia Connect & Web SSH",
    shortTitle: "Ağ, Servisler, Connect & SSH",
    menuPath: "Yönetim & Ayarlar → Sistem Ayarları → Sunucu Ağ / Sunucu & Servis Yönetimi / Nornia Connect / Web SSH",
    pbxRoute: "/?tab=ayarlar&subtab=nornia-connect",
    permissions: ["server_network:read", "server_network:write", "server_control:read", "server_control:write", "server_control:power", "ras_settings:read", "ras_settings:write", "server_ssh:access"],
    badge: "Sıfır-Port Tünel • Netplan Rollback • WireGuard • Web SSH",
    readMinutes: 12,
    summary:
      "Sunucunun ağ kartı, rota ve DNS ayarlarını güvenli geri alma korumasıyla yönetebilir; Nornia Connect tünelini izleyip tarayıcıdan Web SSH ile bağlanabilirsiniz.",
    screenshots: [
      {
        src: "/screenshots/38-settings-ras.jpg",
        caption: "Nornia Connect (Sıfır-Port Bulut Köprüsü) — Kilitli alt alan adı (FQDN), HTTPS/WSS tünel durumu ve WireGuard SIP Edge",
        routeHint: "Sistem Ayarları → Nornia Connect (Bulut Köprüsü)"
      },
      {
        src: "/screenshots/tabs/settings/server-control.jpg",
        caption: "Sunucu & Servis Yönetimi — Asterisk, PM2, PostgreSQL, Nginx servis kontrolü ve yetkili sunucu yeniden başlatma",
        routeHint: "Sistem Ayarları → Sunucu & Servis Yönetimi"
      }
    ],
    fieldTable: [
      { field: "Ağ Arayüzleri (NIC) & 60 sn Onaylı Rollback", type: "Netplan Yönetimi", defaultVal: "Güvenli Mod", required: false, description: "Yanlış IP girilip sunucuya erişim kesilirse 60 saniye içinde onay gelmediği için sunucu otomatik eski çalışan IP'sine geri döner." },
      { field: "Statik Rotalar (SIP / MPLS)", type: "Hedef CIDR + Gateway + NIC", defaultVal: "Kalıcı Netplan", required: false, description: "Türk Telekom Metro Ethernet veya şubeler arası MPLS ağlarına özel statik rota ekler." },
      { field: "Nornia Connect Alt Alan Adı (Subdomain)", type: "<ad>.nornia.com.tr", defaultVal: "Merkez Panel Kilitli", required: true, description: "Santralinize port yönlendirme veya statik dış IP olmadan otomatik SSL'li https://<ad>.nornia.com.tr ve wss://<ad>.nornia.com.tr/ras-sip-ws erişimi sağlar." },
      { field: "WireGuard SIP Edge & TURN Rölesi", type: "Otomatik Şifreli Tünel", defaultVal: "Aktif", required: false, description: "Uzak IP masa telefonlarının (UDP/TCP 5060, Cisco 5160) merkez bulut köprüsü üzerinden şifreli şekilde yerel santrale ulaşmasını sağlar." },
      { field: "Arayüz (Interface) Bazlı Canlı Jitter Monitörü (Ağ Yönetimi + Sistem Bilgisi)", type: "NIC / VLAN / Trunk / wg0 Ayrı Ölçüm", defaultVal: "10 sn + Tek Tık Test", required: false, description: "Birden fazla ağ kartı olan santrallerde her aktif arayüzü (ens192, ens224, VLAN, wg0) kendi kartından çıkış yaparak (ping -I / source-bind) rolüne göre (SIP Trunk Host, Gateway veya 1.1.1.1) ayrı ayrı ölçer. Hem Sistem Bilgisi çekmecesinde arayüz sekmeli canlı grafikle hem de Sunucu Ağ Yönetimi ekranında her ağ kartının altında canlı ±Jitter • RTT • Kayıp • MOS satırı ve tek tık 'Test' butonuyla gösterilir." },
      { field: "Sunucu & Servis Yönetimi (server-control)", type: "Asterisk / PM2 / PostgreSQL / Nginx + Reboot/PowerOff", defaultVal: "3 Kademeli Yetki", required: false, description: "SSH açmadan doğrudan web arayüzünden çekirdek servislerin durumunu izler, tek tıkla yeniden başlatır ve son log satırlarını inceler. server_control:read (izleme), :write (servis kontrolü) ve :power (sunucu reboot/kapatma) yetkileriyle sıkı şekilde ayrıştırılmıştır." },
      { field: "Sunucu Web SSH Terminali", type: "xterm.js", defaultVal: "Yetki: server_ssh:access", required: false, description: "Ek bir SSH istemcisine gerek kalmadan tarayıcı içinden Asterisk CLI, log inceleme ve Linux bakımı yapmanızı sağlar." }
    ],
    sections: [
      {
        heading: "1. Alt Alan Adı Kilidi ve Merkez Panel (panel.nornia.com.tr) Entegrasyonu",
        body: "Bir santral bir alt alan adını (örn. home2.nornia.com.tr) aldığında güvenlik gereği o donanıma kilitlenir; başka bir santral aynı adı alamaz ve Cross-Tenant trafik sızıntısı %100 engellenir. Alt alan adını değiştirmek için önce panel.nornia.com.tr'den 'Kilidi Çöz' butonuna basıp santralde 'Kilidi Sorgula'ya tıklamanız gerekir."
      },
      {
        heading: "2. Sunucu & Servis Yönetimi Güvenlik Politikası",
        body: "Sunucu & Servis Yönetimi ekranında yapılan her servis yeniden başlatma (Asterisk, aida-backend, aida-app, PostgreSQL, Nginx) ve donanım güç işlemi (Reboot / Power Off) aktör kullanıcı adı, istemci IP adresi ve zaman damgasıyla Olay Günlükleri'ne kalıcı denetim kaydı olarak işlenir. Aktif çağrı varken sunucu yeniden başlatma işlemi öncesi onay uyarısı gösterilir."
      }
    ],
    troubleshooting: [
      { problem: "https://<ad>.nornia.com.tr 502/503 döndürüyor", cause: "Nornia Connect tüneli henüz kurulmamış veya santralin internete HTTPS (443) çıkışı engelli.", solution: "Sistem Ayarları → Nornia Connect ekranında 'Tüneli Yeniden Başlat' butonuna basın ve bağlantı loglarını kontrol edin." }
    ],
    relatedPages: ["ilk-kurulum-sihirbazi", "santral-entegrasyonu-ve-nat", "cok-subeli-santral-federation"],
    relatedApis: ["GET /api/settings/ras/status", "POST /api/settings/ras/reconnect", "GET /api/settings/network/status"]
  },
  {
    id: "cok-subeli-santral-federation",
    number: "41",
    groupId: "yonetim",
    category: "Yönetim & Sistem Ayarları",
    title: "Çok-Şubeli Santral (Multi-Site Federation), Oto Provizyon Şablonları & SSL",
    shortTitle: "Çok-Şubeli, Şablonlar & SSL",
    menuPath: "Yönetim & Ayarlar → Sistem Ayarları → Çok-Şubeli Santral / Otoprovizyon Şablonları / SSL Sertifikaları",
    pbxRoute: "/?tab=ayarlar&subtab=cok-subeli-santral",
    permissions: ["federation_multisite:read", "federation_multisite:write", "autoprovision_templates:read", "autoprovision_templates:write", "ssl:read", "ssl:write"],
    badge: "Hub & Edge • SRST Failover • Custom CFG • TLS/WSS",
    readMinutes: 10,
    summary:
      "Merkez ve şube santralleri arasındaki federasyon yapısını, internet kesintisinde yerel aramayı sürdüren SRST ayarlarını, telefon şablonlarını ve SSL sertifikalarını anlatır.",
    screenshots: [
      {
        src: "/screenshots/39-settings-federation.jpg",
        caption: "Çok-Şubeli Santral (Multi-Site Federation) — Standalone / Hub / Edge rol seçimi, şube sağlığı ve SRST Failover",
        routeHint: "Sistem Ayarları → Çok-Şubeli Santral (Multi-Site)"
      }
    ],
    fieldTable: [
      { field: "Sunucu Rolü", type: "Standalone / Hub (Merkez) / Edge (Şube)", defaultVal: "Standalone", required: true, description: "Hub tüm şubeleri merkezi yönetir ve CDR/ses kayıtlarını toplar; Edge şubedeki yerel telefonlara hizmet verir." },
      { field: "Medya & Failover Politikası", type: "active_local (Aktif-Yerel Edge) / srst_failover", defaultVal: "active_local", required: false, description: "active_local: Şube içi görüşme sesi merkeze gitmeden yerel LAN'da kalır. srst_failover: Merkezle WAN koparsa şube santrali otomatik devralır." },
      { field: "Anlık Konfigürasyon İtme (Push Config)", type: "Tek Tık Senkron", defaultVal: "Delta Sync", required: false, description: "Merkezde yapılan dahili/kural değişikliklerini tüm şube santrallerine anında dağıtır." },
      { field: "Otoprovizyon Şablonları", type: "Marka/Model CFG/XML Editörü", defaultVal: "Hazır Şablonlar", required: false, description: "Yealink, Fanvil, Grandstream, Cisco telefonların dil, saat, zil sesi, logo ve NTP parametrelerini özelleştirir." },
      { field: "SSL Sertifikaları & Geçerlilik Takibi (Üst Bar 'i' Dahil)", type: "Aktif Sertifika Envanteri + Let's Encrypt Sync + Manuel Yükleme", defaultVal: "Otomatik asterisk.pem + Kalan Gün Sayacı", required: false, description: "Sunucuda aktif kurulu SSL sertifikalarını (Nginx / Let's Encrypt / Asterisk WSS), alan adı, sağlayıcı ve kalan geçerlilik gün sayısıyla canlı listeler; Let's Encrypt sertifikasını tek tıkla Asterisk'e senkronize eder veya yüklenen yeni .crt/.key çiftini OpenSSL ile doğrulayıp uygular. Kalan SSL günü ayrıca üst çubuktaki Sistem Bilgisi (i) penceresinde de uyarı rozetiyle görünür." }
    ],
    sections: [
      {
        heading: "1. Şube Santralleri Arası Tek Numara Planı ile Ücretsiz Arama",
        body: "Merkez (1000–1999), Ankara Şubesi (2000–2999) ve İzmir Şubesi (3000–3999) şifreli PJSIP trunk ile otomatik bağlanır; Ankara'daki 2005 numaralı telefon, İstanbul'daki 1010'u normal iç dahili gibi ücretsiz ve HD sesle arar."
      }
    ],
    troubleshooting: [
      { problem: "WebRTC 8089 WSS portu özel SSL sonrası açılmıyor", cause: "Özel anahtar (privkey) şifreli (passphrase'li) veya /etc/asterisk/keys/asterisk.pem okuma izni yok.", solution: "Passphrase içermeyen PEM dosyaları yükleyin; Nornia otomatik olarak fullchain+privkey birleştirip 644 izinle Asterisk'i yeniler." }
    ],
    relatedPages: ["oto-provizyon", "sunucu-ag-ve-nornia-connect"],
    relatedApis: ["GET /api/federation/node-config", "GET /api/federation/sites", "POST /api/federation/sites/{site_code}/push-config"]
  },
  {
    id: "roller-kvkk-ve-ldap",
    number: "42",
    groupId: "yonetim",
    category: "Yönetim & Sistem Ayarları",
    title: "Roller (RBAC), KVKK Gizlilik Onayı, Active Directory (LDAP), Lokasyon & Molalar",
    shortTitle: "Roller, KVKK, LDAP & Molalar",
    menuPath: "Yönetim & Ayarlar → Sistem Ayarları → Organizasyon & Lisans",
    pbxRoute: "/?tab=ayarlar&subtab=rol-ve-yetkiler",
    permissions: ["roles:read", "roles:write", "kvkk_consent:read", "kvkk_consent:write", "active_directory:read", "active_directory:write", "locations:read", "breaks:read"],
    badge: "Granüler Yetki • 6698 KVKK • AD/Entra ID SSO",
    readMinutes: 12,
    summary:
      "Modül bazlı kullanıcı rolleri ve yetkileri, KVKK aydınlatma metni ve onay kayıtları, Active Directory / LDAP kullanıcı eşitleme, departmanlar ve mola tanımlarını kapsar.",
    screenshots: [
      {
        src: "/screenshots/40-settings-roles.jpg",
        caption: "Sistem Ayarları → Roller (RBAC) — Modül bazlı granüler okuma/yazma/silme ve Temsilci Paneli alt sekme yetkileri",
        routeHint: "Sistem Ayarları → Roller"
      },
      {
        src: "/screenshots/profile-settings-tabs-role.jpg",
        caption: "Temsilci Profil Ayarları (11 Sekme) — Avatar & Tema'dan Canlı İzleme Paneli'ne kadar tüm kişisel sekmeler Rol & Yetkiler ekranından tek tek açılıp kapatılabilir",
        routeHint: "Sistem Ayarları → Roller → İletişim & Temsilci Paneli → Temsilci Profil Ayarları"
      }
    ],
    fieldTable: [
      { field: "Rol & Yetki Matrisi (roles)", type: ":read / :write / :delete / :access", defaultVal: "Admin / Süpervizör / Temsilci", required: true, description: "Her modül (Canlı Çeviri Motor Ayarları [live_translator_settings], Üst Bar Müşteri Seçici [tenant_switcher:access], CDR Teknik İz & SIP/Core Log [cdr_technical_trace], Yönetici AI Sekreter [ai_concierge], Kişisel AI Sekreter [personal_ai_secretary], Departman & Abone Grubu Raporu, Acil Durum Bildirim Merkezi dahil) ve Temsilci Panelindeki her tekil sekme (Ses Kaydı Dinleme, Transfer, Call Flip, Diğer Agent Süreleri vb.) ayrı ayrı açılıp kapatılabilir; backend API uç noktaları da bu yetkileri zorunlu kılar." },
      { field: "Temsilci Profil Ayarları Sekme Yetkileri (profile_settings:*)", type: "11 Bağımsız Sekme Yetkisi", defaultVal: "Tek Tıkla Tümünü Aç/Kapat", required: false, description: "Avatar & Tema (profile), Başlangıç Ekranı (landing), Profiller & Yönlendirme (profiles), Donanım (hardware), Klavye Kısayolları (shortcuts), Ortak Masa Telefonu (hotdesk), Güvenlik (security), Uygulamalar & İndir (applications), Çağrı Paneli (call_panel), Üst Bar Özelleştirme (topbar) ve Canlı İzleme Paneli (wallboard) sekmeleri rol bazlı açılıp kapatılır. Tüm sekmeler kapatılırsa Profil Ayarları menüsü kullanıcıdan tamamen gizlenir." },
      { field: "KVKK & Gizlilik Onayı (kvkk-consent)", type: "Sürüm + Zorunlu Onay + Hukuki Log", defaultVal: "Sürüm v1.0", required: false, description: "Metin güncellendiğinde tüm kullanıcılar (Admin dahil) oturum açtığında onay ekranını görür; IP, zaman damgası ve metin hash'i değiştirilemez denetim tablosuna kaydedilir." },
      { field: "Active Directory / LDAP (active-directory)", type: "Microsoft AD / Azure Entra / OpenLDAP / FreeIPA", defaultVal: "Opsiyonel", required: false, description: "Kurumsal dizindeki personelleri tek tıkla veya periyodik olarak Nornia'ya aktarır ve şirket şifresiyle giriş (LDAP Auth) sağlar." },
      { field: "Lokasyon ve Departmanlar (locations)", type: "Hiyerarşik Liste", defaultVal: "Merkez / Departmanlar", required: false, description: "Toplu Konfigürasyon, Kullanıcı kartı ve Departman Raporlarında filtreleme ekseni olarak kullanılır." },
      { field: "Mola Tanımları & İnteraktif Renk Paleti (breaks)", type: "Ad + Günlük Limit (dk) + Hazır Renkler & İnteraktif Palet", defaultVal: "Yemek, İhtiyaç, Eğitim, Toplantı", required: false, description: "Temsilcilerin seçebileceği mola türlerini, süre limitlerini ve Wallboard/Kronoloji renklerini belirler; hem yeni ekleme hem satır içi düzenleme formunda hazır renk kartlarının yanı sıra interaktif 'Palet' renk seçici bulunur." },
      { field: "Ekran İzleme & Kayıt Ayarları (screen-monitoring)", type: "Canlı İzleme + Oto WebP + Düşük FPS Video", defaultVal: "Kapalı (İsteğe Bağlı Açılır)", required: false, description: "Süpervizör canlı ekran izleme sistemini, temsilci girişinde tek seferlik vardiya onayını, otomatik periyodik ekran görüntüsü alıp rapora eklemeyi (15/30/60/120 sn WebP), otomatik düşük FPS WebM video kaydını (1–3 FPS, 120–350 kbps), yalnızca aktif çağrı sırasında kayıt kısıtını ve otomatik saklama süresini (7–90 gün) tek ekrandan yönetir. Rol matrisinde 'screen_monitoring' ve 'qa_triage' granüler yetkileriyle (:read / :write / :delete) denetlenir." }
    ],
    sections: [
      {
        heading: "1. En Az Yetki (Least Privilege) & Paket Duyarlı Rol Tasarımı",
        body: "Rol matrisi aktif lisans paketiyle tam uyumludur: Starter pakette kuyruk/temsilci sekmesi yetkileri (call_panel:agents_*) ve yapay zeka transkript yetkileri otomatik gizlenir; kullanıcıların Başlangıç Ekranı ve Zamanlanmış Rapor seçicileri de hem lisans hem rol yetkilerine göre süzülür. Önerilen kurumsal rol hiyerarşisi: (1) Sistem Yöneticisi (Tam Yetki); (2) Çağrı Merkezi Süpervizörü (Canlı İzleme + Listen/Whisper/Barge + Kendi Kuyruk Raporları + Mola Onayı); (3) Kalite Uzmanı (Sadece Ses Kayıtları + Transkript + QA Raporları); (4) Temsilci (Yalnızca Web Telefon / Temsilci Çağrı Paneli)."
      },
      {
        heading: "2. Profil Ayarları Sekme Kısıtlama & Acil Durum Bildirim Yetkileri",
        body: "Kurumsal güvenlik politikası gereği temsilcilerin kendi yönlendirme kurallarını (Profiller & Yönlendirme), 2FA ayarlarını (Güvenlik), masaüstü/mobil indirmelerini (Uygulamalar & İndir) veya üst çubuk düzenini değiştirmesini istemiyorsanız; Sistem Ayarları → Roller → İletişim & Temsilci Paneli altındaki 'Temsilci Profil Ayarları (Sekme Bazlı Erişim)' kartından yalnızca izin verdiğiniz sekmeleri açık bırakabilirsiniz. Kapatılan sekmeler hem modal sol menüsünden hem avatar açılır menüsü, üst bar kısayolları ve klavye '?' kısayolundan otomatik gizlenir. Benzer şekilde 'Acil Durum Bildirim Merkezi' (:read / :write / :delete) ve 'Acil Durum Bildirim & En'ler Raporu' (reports_emergency_alerts:access) yetkileri hem arayüzde hem de API katmanında (HTTP 403) sıkı şekilde denetlenir."
      }
    ],
    troubleshooting: [
      { problem: "Active Directory 'Bağlantı Testi' başarısız oluyor", cause: "Bind DN formatı hatalı veya 389/636 portu firewall'da kapalı.", solution: "Bind DN'i 'CN=svc_pbx,OU=Services,DC=sirket,DC=local' veya 'svc_pbx@sirket.local' formatında girin; LDAPS (636) kullanıyorsanız sertifika doğrulamasını kontrol edin." }
    ],
    relatedPages: ["kullanicilar", "temsilci-cagri-paneli", "rapor-mola-puantaj"],
    relatedApis: ["GET /api/v1/extensions"]
  },
  {
    id: "musteri-ve-lisans-yonetimi",
    number: "43",
    groupId: "yonetim",
    category: "Yönetim & Sistem Ayarları",
    title: "Müşteri (Multi-Tenant) Yönetimi, Donanım Kilidi & Lisans Yenileme",
    shortTitle: "Müşteri & Lisans Yönetimi",
    menuPath: "Yönetim & Ayarlar → Sistem Ayarları → Müşteri (Tenant) Yönetimi / Lisans & Key Yönetimi",
    pbxRoute: "/?tab=ayarlar&subtab=musteri-lisanslari",
    permissions: ["tenants:read", "tenants:write", "tenant_license:read", "tenant_license:write"],
    badge: "Starter • Pro • Enterprise • Multi-Tenant • HW-ID • HMAC-SHA256",
    readMinutes: 12,
    summary:
      "Starter, Professional ve Enterprise lisans paketlerini, aynı sunucuda birbirinden izole çoklu müşteri (Multi-Tenant) yönetimini ve donanım kilitli lisans yenilemeyi anlatır.",
    screenshots: [
      {
        src: "/screenshots/41-settings-license.jpg",
        caption: "Lisans & Key Yönetimi — Paket bazlı sadeleştirilmiş kotalar, 'Paketinizdeki Aktif Modüller & Kapsam' kartı, Donanım Kimliği (HW-ID) ve tek tıkla yenileme",
        routeHint: "Sistem Ayarları → Lisans & Key Yönetimi"
      }
    ],
    fieldTable: [
      { field: "Sunucu Donanım Kimliği (Hardware ID)", type: "HW-XXXX-XXXX (Salt Okunur)", defaultVal: "DMI + Machine-ID + Sabitlenmiş NIC MAC", required: true, description: "Klonlama ve izinsiz kopyalamaya karşı anakart/disk/NIC parmak izinden üretilir. Birincil fiziksel ağ kartı MAC adresi diske sabitlendiği için Default Gateway veya WAN portu değişse dahi HW-ID kaymaz." },
      { field: "Lisans Anahtarı Biçimi", type: "AIDA-{KOD}-{YYYYMMDD}-{HW8}-{SIG8}[.KOTA]", defaultVal: "HMAC-SHA256 İmzalı", required: true, description: "Şirket adı, paket seviyesi, bitiş tarihi, donanım kilidi ve şifreli kota/modül matrisini (max_users, max_concurrent_calls, allowed_features) tek anahtarda taşır." },
      { field: "Paket Bazlı Dinamik Kota & Kapsam Kartı", type: "Abone/Dahili • Eşzamanlı Çağrı (+Tolerans) • Acil Durum Bildirimi • AI / Tenant", defaultVal: "Lisans Paketine Göre", required: false, description: "Starter pakette 'Abone / Dahili Kotası', 'Eş Zamanlı Çağrı Kanalı', lisanslıysa 'Acil Durum Bildirimi' (max_emergency_alerts) ve 'Paketinizdeki Aktif Modüller & Kapsam' rozetleri gösterilir; AI Asistan Slotu, STT/TTS/LLM motorları ve tekil kurulumda Tenant kotası gizlenir." },
      { field: "Acil Durum Bildirim Merkezi Lisans & Adet Kotası", type: "emergency_alerts + max_emergency_alerts", defaultVal: "Varsayılan 10 (999 = Sınırsız)", required: false, description: "Merkezi Lisans Sunucusu'nda (panel.nornia.com.tr) müşteri bazlı Acil Durum Bildirim Merkezi & Raporu modülü açılıp kapatılabilir ve oluşturulabilecek maksimum bildirim profili adedi belirlenir. Kota imzalı lisans anahtarına gömülür, heartbeat ile otomatik uygulanır ve sınır aşıldığında backend HTTP 403 ile korur." },
      { field: "Dinamik Ürün Modeli & Sistem Bilgisi (i)", type: "Starter / Professional / Enterprise", defaultVal: "Pakete Göre Otomatik", required: false, description: "Üst çubuktaki Sistem Bilgisi (i) penceresinde aktif pakete göre 'Nornia Starter IP PBX', 'Nornia Professional PBX' veya 'Nornia Enterprise AI PBX' gösterilir ve AI lisansı yoksa 'AI Ajan' kapasite kutusu gizlenir." },
      { field: "Çoklu Müşteri (Multi-Tenant)", type: "İzole Tenant Kayıtları (Enterprise)", defaultVal: "Tek tenantta gizli switcher", required: false, description: "Sunucuda yalnızca 1 müşteri varsa üstteki 'AKTİF SİSTEM' seçicisi sade görünüm için gizlenir; 2+ müşteri eklendiğinde otomatik görünür." }
    ],
    sections: [
      {
        heading: "1. Modüler Lisans Paket Mimarisi (Starter → Professional → Enterprise)",
        body: "Nornia arayüzü, sol menü grupları, raporlar, rol matrisi, 2FA yöntemleri ve bildirim kanalları aktif lisans paketine göre tek bir kaynak üzerinden otomatik şekillenir:",
        codeBlock: {
          title: "Nornia Paket Kapsam Özeti",
          lang: "text",
          code: `• STARTER (Nornia Starter IP PBX — Kurumsal IP Santral):
  Aboneler, Dış Hatlar, Gelen/Giden Kurallar, Çalma Grupları (Dairesel/Eş Zamanlı), Çağrı Toplama,
  Abone Grupları, Anonslar, Konferans, Acil Durum Bildirim Merkezi (Adet Kotalı), Numara Engelleme,
  Oto Provizyon & Masa Telefonu BLF, Hot-Desking (Cisco SCCP dahil), Patron-Sekreter, Çoklu Cihaz,
  Web Telefon & Dahili Ekip Sohbeti, Canlı Çağrı İzleme (salt-izleme), 19 Santral Raporu (Pano, CDR,
  Ses Kayıtları, Sesli Posta, Çalma Grubu, Acil Durum Bildirim & En'ler, Abone Özeti, Direkt Cevapsız vb.),
  Zamanlanmış Raporlar, E-Mail Sistem Bildirimleri, KVKK & Çok-Şubeli Federation.

• PROFESSIONAL (Nornia Professional PBX — Çağrı Merkezi & Omnichannel):
  Starter + ACD Kuyruklar, Wallboard, Süpervizör (Dinle/Fısılda/Araya Gir), Mola & Puantaj,
  Geri Arama & Otomatik Dış Arama (Dialer), Ortak Gelen Kutusu (WhatsApp/Instagram/Facebook/Telegram/E-Posta),
  Omnichannel CSAT, Müşteri 360° & CTI, Randevu Takvimi, tüm Çağrı Merkezi Raporları (Kaçan Çağrı, Yoğunluk, SLA vb.).

• ENTERPRISE / LİMİTSİZ (Nornia Enterprise AI PBX — Yapay Zeka & Kurumsal Suite):
  Professional + Sesli AI Temsilciler, RAG Bilgi Bankası, Kural Editörü, AI Konfigürasyon Asistanı,
  Canlı Tercüman, Duygu/Kriz Yönetimi, AI Fısıldama, QA Kalite Değerlendirme, Ses Biyometrisi,
  API Bütçe & ROI, CRM / Active Directory (LDAP) / Universal API, Otel & PMS, Çoklu Müşteri (Multi-Tenant).`
        }
      },
      {
        heading: "2. Lisans Yenileme ve Merkez Panel (panel.nornia.com.tr) Senkronizasyonu",
        body: "Lisansınız Merkez Lisans Paneli'nden uzatıldığında veya paket yükseltildiğinde arka plan telemetri servisi (telemetry_worker) yeni anahtarı otomatik çekip kesintisiz uygular; çevrimdışı (air-gapped) ortamlarda ise 'Lisans Anahtarı Yükle / Güncelle' alanından manuel yapıştırabilirsiniz."
      }
    ],
    troubleshooting: [
      { problem: "Sunucuyu yeni sanallaştırma hostuna taşıdım, lisans 'Pasif' oldu", cause: "VM taşıma/klonlama sonrası anakart UUID (HW-ID) değişti ve kriptografik donanım kilidi devreye girdi.", solution: "Lisans ekranındaki yeni HW-XXXX-XXXX kodunu sistem sağlayıcınıza iletip yeni donanım için yenilenmiş anahtarı girin." }
    ],
    relatedPages: ["ilk-kurulum-sihirbazi", "sistem-panosu-ve-saglik"],
    relatedApis: ["GET /api/v1/system/capacity", "GET /api/system/overview"]
  },
  {
    id: "yapay-zeka-ayar-ve-yonlendirme",
    number: "44",
    groupId: "yonetim",
    category: "Yönetim & Sistem Ayarları",
    title: "Yapay Zeka API Sağlayıcıları, Model Yönlendirme, QA, Dil, Duygu, Fısıldama, Biyometri & ROI",
    shortTitle: "Yapay Zeka & Analiz Ayarları",
    menuPath: "Yönetim & Ayarlar → Sistem Ayarları → Yapay Zeka & Analiz (9 Alt Ekran)",
    pbxRoute: "/?tab=ayarlar&subtab=yapay-zeka-saglayicilari",
    permissions: ["ai_providers:write", "ai_task_routing:write", "live_translator_settings:read", "live_translator_settings:write", "qa:write", "lang_detect:write", "emotion_management:write", "ai_whisper:write", "voice_biometrics:write", "roi_settings:write"],
    badge: "9 AI Ayar Ekranı • Realtime Çeviri • Yerel LLM • Biyometri",
    readMinutes: 14,
    summary:
      "Yapay zeka sağlayıcı anahtarlarını, görev bazlı model yönlendirmeyi, Canlı Çeviri Motor Merkezini (Klasik / Realtime WebSocket), kalite değerlendirme kriterlerini, dil/duygu ayarlarını, ses biyometrisini ve ROI parametrelerini yönetir.",
    screenshots: [
      {
        src: "/screenshots/42-settings-ai-providers.jpg",
        caption: "Yapay Zeka API Ayarları — Sağlayıcı anahtarları (maskeli güvenli saklama), bağlantı testi ve model yönlendirme",
        routeHint: "Sistem Ayarları → Yapay Zeka API Ayarları"
      },
      {
        src: "/screenshots/v316/shot_6_realtime.png",
        caption: "Canlı Çeviri Motor & Akış Ayarları — Klasik Mod ile Realtime WebSocket Modu seçimi, canlı WebSocket bağlantı testi ve kelime kelime akan altyazılar",
        routeHint: "Sistem Ayarları → Yapay Zeka → Canlı Çeviri Ayarları"
      },
      {
        src: "/screenshots/v316/shot_4_disclosure.png",
        caption: "Çeviri Bilgilendirme Anonsu Yönetimi — 9 hazır dilde otomatik seslendirilen ve özelleştirilebilen giriş anonsu",
        routeHint: "Sistem Ayarları → Yapay Zeka → Canlı Çeviri Ayarları → Bilgilendirme Anonsu"
      }
    ],
    fieldTable: [
      { field: "Yapay Zeka API Sağlayıcıları", type: "API Key + Bağlantı Testi", defaultVal: "Gemini / OpenAI / ElevenLabs / Deepgram / Groq / Anthropic", required: true, description: "Girilen anahtarlar veritabanında güvenli saklanır; arayüzde maskelenir." },
      { field: "AI Görev & Model Yönlendirme (ai-task-routing)", type: "Görev → Model Eşleşmesi (14 Görev)", defaultVal: "Hibrit Bulut / Yerel AI + Canlı Çeviri STT/TTS", required: false, description: "Transkript (faster-whisper), özetleme, QA puanlama, RAG vektörleme, rapor/konfigürasyon asistanı, Santral Karşılama & IVR Anons Ses Üretici (Local TTS / Edge / Gemini / ElevenLabs) ve Web Telefon Canlı Çeviri STT & TTS (mevcut bir AI Asistanın ElevenLabs/OpenAI/Gemini ses profilini tek tıkla bağlama + çok dilli canlı ses önizleme) görevlerini ayrı ayrı yönetir." },
      { field: "Canlı Çeviri Motor & Akış Ayarları (live-translator-settings)", type: "Klasik Mod ↔ Realtime WebSocket Modu", defaultVal: "ElevenLabs Scribe v2 / Deepgram Nova-3 + Oto. Yedek", required: false, description: "Web Telefon canlı çevirisinde mevcut kararlı cümle bazlı motor (Klasik Mod) ile çift yönlü 16 kHz WebSocket akış motoru (Realtime Canlı Akış) arasında tek tıkla geçiş sağlar. Canlı 'WebSocket Bağlantı Testi', sunucu VAD sessizlik eşiği (0.4–2.0 sn), kelime kelime ara altyazı (Interim Captions), özelleştirilebilir müşteri bilgilendirme anonsu, kurumsal resmi dil koruması ve tereddüt dolgu sesi (eee/uh) temizliği tek ekrandan yönetilir." },
      { field: "Santral Karşılama & IVR Anons Ses Üretici (Local TTS)", type: "Yerel CPU Türkçe TTS • 7 Stil • Test Oynatıcı", defaultVal: "ahenk_tts / edge_tts", required: false, description: "Local TTS (Ahenk Cep tabanlı, ~34 MB, 48 kHz, CC-BY-4.0) seçildiğinde IVR anonsları internet ve API anahtarı olmadan sunucu CPU'sunda sentezlenir; satırdaki 'Test' butonu anında satır içi ses oynatıcısı açar. 4 vCPU / 4 GB RAM koruma kalkanlarına (maksimum çekirdek sınırı, FIFO kilit, işlem sonrası RAM boşaltma) tam uyumludur." },
      { field: "Çağrı Kalite Kontrol (QA)", type: "Soru + Kategori + Ağırlık Puanı", defaultVal: "Toplam 100 Puan", required: false, description: "AI denetçinin her çağrıda kontrol edeceği kurumsal kalite soru havuzu." },
      { field: "Otomatik Dil Algılama & Dinamik Duygu", type: "Eşik & Aksiyon", defaultVal: "TR/EN/DE/AR/RU", required: false, description: "Arayanın konuştuğu dili ilk cümlede algılayıp AI dilini değiştirir; öfke skoru eşiği aşarsa Kriz Alarmı tetikler." },
      { field: "AI Fısıldama Yönetimi (AI Whisper — Enjeksiyon Modu, Şablonlar & Geçmiş)", type: "Öncelik Modu + Hazır Şablonlar + Denetim Geçmişi", defaultVal: "Opsiyonel", required: false, description: "Süpervizörün aktif AI çağrısına anında yönlendirme fısıldamasını yönetir: enjeksiyon öncelik modu (Nazik Öneri / Öncelikli Yönlendirme / Zorunlu Kural), transkript denetim kaydı anahtarı, tek tıkla kullanılabilen hızlı fısıldama şablonları ve canlı fısıldama geçmişi tablosu içerir." },
      { field: "Biyometrik Ses Analizi (Voiceprint — EMB_V1)", type: "WebAudio 48d Akustik Vektör + Anti-Spoofing", defaultVal: "Eşik: %80", required: false, description: "Web Telefon aktif görüşme ekranındaki 'Ses İzi' butonuyla müşterinin 3 saniyelik canlı konuşmasından 48 boyutlu Mel-band akustik konuşmacı vektörü (EMB_V1) kaydeder; sonraki aramalarda Cosine Similarity ile canlı kimlik doğrulama ve sentetik/deepfake ses uyarısı üretir." },
      { field: "ROI Rapor Ayarları", type: "Saatlik Temsilci Maliyeti (TL/$)", defaultVal: "Özelleştirilebilir", required: false, description: "AI vs. İnsan ROI raporundaki aylık tasarruf hesabının finansal baz değerleri." }
    ],
    sections: [
      {
        heading: "1. Yerel LLM (On-Premise Ollama / vLLM) ile KVKK Tam Veri Egemenliği",
        body: "Bankacılık, sağlık ve kamu kurumları, çağrı transkript ve QA analizlerinin yurt dışı bulut API'lere hiç çıkmaması için 'AI Görev & Model Yönlendirme' ekranından yerel sunucuda çalışan Ollama/vLLM uç noktasını (örn. http://192.168.1.90:11434) atayabilir."
      },
      {
        heading: "2. Local TTS (Yerel CPU Türkçe) Kurulumu & Canlı Ses Testi",
        body: "Karşılama ve IVR anonslarını tamamen yerel CPU'da üretmek için mevcut sunucularda tek komutluk kurulum betiği çalıştırılır (yeni çevrimiçi ve ISO kurulumlarında otomatik kurulur). Kurulum sonrası 'Santral Karşılama & IVR Anons Ses Üretici' satırından Local TTS seçilip 'Test' butonuna basıldığında üretilen Türkçe ses doğrudan satır içinde dinlenebilir.",
        codeBlock: {
          title: "Mevcut Sunucuda Local TTS Kurulumu",
          lang: "bash",
          code: `cd /opt/ai-project && sudo bash scripts/install_ahenk_tts.sh && pm2 restart aida-backend`
        }
      },
      {
        heading: "3. Web Telefon Üzerinden Canlı Biyometrik Ses İzi Kaydı & Doğrulama Akışı",
        body: "Bu modül Sistem Ayarları → Biyometrik Ses Analizi ekranından aktif edildiğinde, yetkili temsilcilerin tam ekran Web Telefon (InCall) kontrol şeridinde 'Ses İzi' butonu belirir. Temsilci 'Müşteri Ses İzini Kaydet (3 sn)' butonuna bastığında tarayıcıdaki WebAudio DSP motoru aktif çağrının müşteri ses akışını görüşmeyi kesmeden dinler, sessizlikleri VAD ile eler ve 3 saniyelik gerçek konuşmadan 48 boyutlu L2-normalize Mel-band akustik vektör (EMB_V1) çıkarıp PostgreSQL rehber kaydına (son 10 hane esnek numara eşleşmesiyle) yazar. Sonraki görüşmelerde 'Canlı Ses Doğrula (3 sn)' ile canlı ses vektörü kayıtlı EMB_V1 vektörüyle Cosine Similarity üzerinden karşılaştırılır; sonuç 'Doğrulandı (%)', 'Düşük Eşleşme' veya anti-spoofing eşiği aşılırsa 'Deepfake / Sentetik Risk' olarak anında gösterilir."
      },
      {
        heading: "4. Canlı Çeviri Motor Merkezi — Klasik Mod vs. Realtime WebSocket Akışı",
        body: "Sistem Ayarları → Yapay Zeka → Canlı Çeviri Ayarları ekranı, kurumların mevcut kararlı Klasik (Cümle Bazlı) çeviri motorunu koruyarak istedikleri an Realtime Canlı Akış (WebSocket) moduna geçmesini sağlar. Realtime modda 16 kHz PCM16 ses kanalları doğrudan ElevenLabs Scribe v2 Realtime veya Deepgram Nova-3 Streaming WebSocket sunucusuna akar; konuşma bitmeden ekranda kelime kelime canlı altyazı görünür, cümle tamamlandığında (~0,8–1,2 sn) sesli çeviri iletilir ve olası bağlantı sorununda görüşme kopmadan otomatik Klasik Moda düşülür. Giriş bilgilendirme anonsunun Türkçe metni buradan özelleştirilebilir ve tüm hedef dillere otomatik uyarlanır."
      }
    ],
    troubleshooting: [
      { problem: "AI sağlayıcı testi '401/403' hatası veriyor", cause: "API anahtarı süresi dolmuş, kredi bakiyesi bitmiş veya kopyalanırken başında/sonunda boşluk kalmış.", solution: "Anahtarı sağlayıcı konsolundan teyit edip yeniden yapıştırın ve 'Bağlantıyı Test Et' ile yeşil onay alın." },
      { problem: "Realtime WebSocket testi başarısız oluyor veya Klasik Moda düşüyor", cause: "ElevenLabs veya Deepgram API anahtarı tanımlı değil ya da sunucu dışarıya WSS (443) çıkışı engelli.", solution: "Yapay Zeka API Ayarlarından geçerli bir ElevenLabs veya Deepgram anahtarı girip Canlı Çeviri Ayarları ekranındaki 'WebSocket Bağlantı Testi' butonuyla bağlantıyı doğrulayın." },
      { problem: "Local TTS testi 'henüz kurulu değil' uyarısı veriyor", cause: "Sunucuda CPU-only PyTorch / ema-lightning / trnorm veya /opt/ai-project/models/ahenk-cep-tr ağırlıkları henüz indirilmemiş.", solution: "SSH üzerinden `cd /opt/ai-project && sudo bash scripts/install_ahenk_tts.sh && pm2 restart aida-backend` komutunu çalıştırıp testi tekrarlayın." }
    ],
    relatedPages: ["anons-yonetimi", "ai-temsilcileri", "cagri-paneli-web-telefon-aktif-cagri", "api-butce-ve-tuketim", "rapor-duygu-analizi"],
    relatedApis: ["GET /api/settings/ai-task-routing", "POST /api/settings/ai-task-routing/test", "GET /api/settings/live-translator", "POST /api/settings/live-translator", "POST /api/settings/live-translator/test-ws", "POST /api/live-translator/disclosure-announcement", "WS /api/ws/live-translator", "GET /api/settings/voice-biometrics", "GET /api/contacts/{phone}/voiceprint/status", "POST /api/contacts/{phone}/voiceprint/register", "POST /api/calls/active/biometrics/verify", "GET /api/qa/questions", "POST /api/qa/questions", "POST /api/live-translator/translate-text"]
  }
];
