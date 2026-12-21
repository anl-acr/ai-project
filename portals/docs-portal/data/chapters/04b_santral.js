export const CHAPTERS_SANTRAL_B = [
  {
    id: "toplu-konfigurasyon",
    number: "21",
    groupId: "santral",
    category: "Santral",
    title: "Toplu Konfigürasyon (Bulk Config & Geri Alma)",
    shortTitle: "Toplu Konfigürasyon",
    menuPath: "Santral → Toplu Konfigürasyon",
    pbxRoute: "/?tab=toplu-konfigurasyon",
    permissions: ["bulk_config:read", "bulk_config:write"],
    badge: "Toplu İşlem • Önizleme • Undo",
    readMinutes: 8,
    summary:
      "Çok sayıda kullanıcı, kuyruk veya kuralda tek tek gezinmeden toplu ayar değişikliği yapmanızı sağlar; yapılan her işlem tek tıkla geri alınabilir.",
    screenshots: [
      {
        src: "/screenshots/19-bulk-config.jpg",
        caption: "Toplu Konfigürasyon — Modül seçimi, hedef kapsam filtresi, değişiklik matrisi ve geri alma geçmişi",
        routeHint: "Santral → Toplu Konfigürasyon"
      }
    ],
    fieldTable: [
      { field: "Hedef Modül", type: "users / subscriber_groups / queues / outbound_rules", defaultVal: "users", required: true, description: "Toplu değişikliğin uygulanacağı santral modülü." },
      { field: "Hedef Kapsamı (Target Mode)", type: "all / subscriber_group / pickup_group / role / department / location / range", defaultVal: "all", required: true, description: "Örn. sadece 'İstanbul Merkez' lokasyonundaki veya '1000-1050' dahili aralığındaki kullanıcıları hedefleyebilirsiniz." },
      { field: "Uygulanacak Değişiklikler", type: "Özellik Matrisi", defaultVal: "Seçilen alanlar", required: true, description: "Ses kaydı modu, dış arama CallerID, yönlendirme timeout, kodek, kuyruk stratejisi, wrap-up süresi gibi alanlar." },
      { field: "Canlı Önizleme & Tek Tıkla Geri Al (Undo)", type: "Snapshot", defaultVal: "Her işlemde kayıtlı", required: false, description: "Uygulamadan önce etkilenecek kayıt sayısı gösterilir; hata olursa /api/settings/bulk-config/undo ile saniyeler içinde geri alınır." }
    ],
    sections: [
      {
        heading: "1. Güvenli Toplu Güncelleme Adımları",
        body: "Özellikle 50+ aboneli kurumlarda standartlaştırma için Toplu Konfigürasyon büyük hız kazandırır.",
        steps: [
          "Hedef modülü (örn. Kullanıcılar & Aboneler) ve kapsam filtresini (örn. Departman = Satış) seçin.",
          "Yalnızca değiştirmek istediğiniz alanların kutucuğunu işaretleyip yeni değerlerini girin (işaretlenmeyen alanlara dokunulmaz).",
          "'Etkilenecek Kayıtları Önizle' listesini kontrol edip 'Toplu Uygula'ya basın; sistem Asterisk yapılandırmasını tek seferde yeniler."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Toplu işlem sonrası bazı kullanıcılar etkilenmedi", cause: "Seçilen kapsam filtresinde (örn. Departman veya Lokasyon) o kullanıcıların alanı boş olabilir.", solution: "Önizleme tablosunda etkilenecek kullanıcı listesini kontrol edin veya 'Dahili Numara Aralığı (1000-1099)' filtresini kullanın." }
    ],
    relatedPages: ["kullanicilar", "abone-grubu", "ai-konfigurasyon-asistani"],
    relatedApis: ["POST /api/v1/bulk-config/apply"]
  },
  {
    id: "rehber",
    number: "22",
    groupId: "santral",
    category: "Santral",
    title: "Rehber & Kurumsal Müşteri Kartları (Contacts)",
    shortTitle: "Rehber",
    menuPath: "Santral → Rehber",
    pbxRoute: "/?tab=rehber",
    permissions: ["contacts:read", "contacts:write", "contacts:delete"],
    badge: "CallerID Eşleşme • XML IP Telefon Rehberi • CSV",
    readMinutes: 7,
    summary:
      "Müşteri ve iş ortağı numaralarını merkezi olarak saklar. Gelen aramalarda ve WhatsApp'ta arayan adını otomatik gösterir, masa telefonlarına uzak rehber olarak aktarılır.",
    screenshots: [
      {
        src: "/screenshots/20-contacts.jpg",
        caption: "Rehber — Müşteri kartları, hızlı arama, CSV toplu yükleme ve çoklu rehber defterleri",
        routeHint: "Santral → Rehber"
      },
      {
        src: "/screenshots/tabs/modals/contact-360-modal.jpg",
        caption: "Müşteri 360° Kartı (Merkezi Popup Modal) — Geçmiş çağrılar, Omnichannel yazışmalar, randevular, notlar ve ses izi tek pencerede",
        routeHint: "Santral → Rehber → 360° Kart İkonu"
      }
    ],
    fieldTable: [
      { field: "Ad Soyad / Firma Adı", type: "Metin", defaultVal: "Zorunlu", required: true, description: "Çağrı çalarken WebPhone, masa telefonu ekranı ve CDR raporlarında görünen isim." },
      { field: "Telefon Numarası", type: "Esnek Format", defaultVal: "Son 10 hane eşleşir", required: true, description: "+90, 0 veya boşluk fark etmeksizin resolve_contact_name_by_phone ile otomatik eşleşir." },
      { field: "E-Posta / Notlar / VIP Öncelikli Yönlendirme", type: "Metin + VIP Öncelik & Hedef", defaultVal: "Opsiyonel", required: false, description: "VIP işaretlenen müşteriler aradığında Müşteri 360° kartında vurgulanır; tanımlı VIP öncelikli yönlendirme hedefi varsa doğrudan öncelikli temsilciye, çalma grubuna veya yüksek öncelikli kuyruk sırasına aktarılır." },
      { field: "Rehber Defteri (Phonebook)", type: "Grup Seçimi", defaultVal: "Genel Rehber", required: false, description: "Farklı departmanlara özel rehber defterleri oluşturup IP telefonlara ayrı ayrı dağıtabilirsiniz." },
      { field: "CSV / Excel İçe-Dışa Aktarma", type: "Toplu Yükleme", defaultVal: "UTF-8 CSV", required: false, description: "Binlerce müşteri kaydını ERP/CRM'den tek seferde santral rehberine aktarır." }
    ],
    sections: [
      {
        heading: "1. IP Masa Telefonu Uzak Rehber (XML Phonebook) Senkronizasyonu",
        body: "Oto Provizyon ile kurulan Yealink/Fanvil/Grandstream telefonlar santral rehberini otomatik çeker; yeni bir müşteri rehbere eklendiğinde tüm masa telefonlarında anında aranabilir hale gelir."
      }
    ],
    troubleshooting: [
      { problem: "Rehberde kayıtlı müşteri arayınca adı görünmüyor", cause: "Numara içinde gizli özel karakter veya eksik hane kalmış olabilir.", solution: "Rehber kartındaki telefon numarasının 10 veya 11 haneli geçerli bir numara olduğunu (örn. 05321234567) doğrulayın." }
    ],
    relatedPages: ["temsilci-cagri-paneli", "ortak-gelen-kutusu", "kanallar-crm-ve-dis-api"],
    relatedApis: ["GET /api/v1/contacts", "POST /api/v1/contacts", "DELETE /api/v1/contacts/{contact_id}"]
  },
  {
    id: "dis-hat-tanimi",
    number: "23",
    groupId: "santral",
    category: "Santral",
    title: "Dış Hat Tanımı (SIP Trunk, Dakika Paketi, /30 VLAN & Tünel Trunk Proxy)",
    shortTitle: "Dış Hat Tanımı",
    menuPath: "Santral → Dış Hat Tanımı",
    pbxRoute: "/?tab=dis-hatlar-sip-trunk",
    permissions: ["trunks:read", "trunks:write", "trunks:delete"],
    badge: "PJSIP • Register/IP-Auth • /30 Policy Routing • Zero-Port Tünel Proxy",
    readMinutes: 15,
    summary:
      "VoIP operatörlerinin SIP Trunk bağlantılarını, eş zamanlı kanal limitlerini, dakika paketlerini, özel SIP başlıklarını ve Nornia Connect tünel yönlendirmesini yapılandırır.",
    screenshots: [
      {
        src: "/screenshots/21-trunks.jpg",
        caption: "Dış Hat Tanımı (SIP Trunk) — Operatör kayıt durumu, aktif kanal kullanımı ve 4 sekmeli detaylı trunk ayarları",
        routeHint: "Santral → Dış Hat Tanımı"
      }
    ],
    fieldTable: [
      { field: "Sekme 1: Genel — Trunk Adı & Operatör Host/Port", type: "Metin + IP/FQDN + Port", defaultVal: "Port 5060 (UDP/TCP/TLS)", required: true, description: "Operatör SBC sunucu adresi ve sinyal protokolü." },
      { field: "Kimlik Doğrulama Modu", type: "Registration (User/Pass) / IP-Auth (Static IP)", defaultVal: "Registration (120 sn)", required: true, description: "Sabit IP / Metro Ethernet SIP Trunk'larda IP-Auth, 0850 bulut operatörlerde Registration seçilir. NAT/tünel arkasında soket düşmemesi için kayıt yenileme süresi otomatik 120 sn (expiration=120) olarak ayarlanır." },
      { field: "DID Numarası & Varsayılan CallerID", type: "E.164", defaultVal: "908503607390", required: true, description: "Bu hattan çıkacak aramalarda operatöre bildirilecek resmi şirket numarası." },
      { field: "Eşzamanlı Hat Kapasitesi & Sert Çağrı Limiti (Ayrıştırılmış)", type: "channel_capacity (Rapor) + call_limit (Sert Sınır)", defaultVal: "Kapasite: 30 / Limit: Opsiyonel", required: false, description: "Operatör sözleşmenizdeki toplam kanal kapasitesi (channel_capacity — Hat Kapasite Raporu yüzdesi buna göre hesaplanır) ile santralin yeni çağrıyı engelleyeceği veya yedek Trunk'a taşıracağı sert çağrı limiti (call_limit) bağımsız yönetilir." },
      { field: "Sekme 2: Dakika Paketi (package)", type: "Aylık Dakika + Yenileme Günü", defaultVal: "Opsiyonel", required: false, description: "Örn. aylık 5.000 dakika paket tanımlayıp Operatör Dakika & Paket Raporu'nda anlık kalan dakikayı ve uyarı eşiklerini izlersiniz." },
      { field: "Sekme 3: Gelişmiş — Kodek & DTMF & Keepalive", type: "alaw/ulaw/g722/g729 + rfc4733", defaultVal: "alaw, ulaw + 30 sn qualify", required: false, description: "Operatör uyumluluğu için Türkiye'de birincil kodek olarak mutlaka G.711 A-Law (alaw) ilk sırada olmalıdır." },
      { field: "Sekme 4: Nornia Connect Tünel (SIP Edge) Üzerinden Geçir", type: "Toggle (use_tunnel_proxy)", defaultVal: "Kapalı (Opsiyonel)", required: false, description: "CGNAT veya port açılamayan katı kurumsal firewall arkasındaki lokasyonlarda yalnızca bu dış hattı WireGuard + Kamailio SIP Edge (10.200.0.1:5060) üzerinden geçirir. Aynı operatörde birden fazla müşteri olsa dahi gelen çağrılar RFC 3261 ;line= parametresi ve benzersiz DID tablosu (nornia_did_routes) ile 2 katmanlı olarak çakışmadan ayrıştırılır." },
      { field: "SBC Entegrasyonu (Microsoft Teams / Ribbon SBC)", type: "Trunk Modu + Prefix + Paralel Çaldırma & Dış Arama Vekili", defaultVal: "Opsiyonel", required: false, description: "Dış hat üzerinde 'SBC Entegrasyonu' etkinleştirildiğinde santral gelen çağrıları (direkt dahili, kuyruk ve çalma grupları dahil) hem abonenin kendi cihazlarına hem de tanımlı prefix ile Ribbon SBC / Microsoft Teams ortamına eşzamanlı gönderir. SBC/Teams üzerinden yapılan dış aramalar santral giden kurallarından geçerek ilgili abonenin dahilisi adına başlatılmış gibi CDR'a kaydedilir ve 'Kullanılan Cihaz' alanında SBC/Teams trunk adı görünür." },
      { field: "Sekme 4: SIP Başlıkları & /30 VLAN Policy Routing", type: "PAI / RPID / Diversion + Local Bind IP", defaultVal: "Opsiyonel", required: false, description: "Aynı operatör SBC bloğuna (örn. 10.99.1.0/24) giden birden fazla /30 hattınız varsa Nornia yerel IP'yi ağ kartına ekleyip Linux Policy Routing (Table 201+) ile SIP/RTP paketlerini doğru hattan çıkarır." }
    ],
    sections: [
      {
        heading: "1. PJSIP Özel Konfigürasyon ve NAT Uyumluluğu",
        body: "Dış Hat kaydedildiğinde /etc/asterisk/pjsip_custom.conf dosyasında Registration, Auth, AOR, Endpoint ve Identify bölümleri otomatik oluşturulur. Sistem Ayarları → NAT ve Dış IP ekranında NAT Koruması etkinleştirildiğinde dış IP tüm PJSIP transport'larına işlenir; NAT Pasif yapıldığında ise eski dış IP artık transport'lara yazılmaz ve santral özel IP (RFC1918) bildirerek operatörün otomatik NAT/rport düzeltmesinden faydalanır.",
        codeBlock: {
          title: "Operatör SIP Trunk Sağlık Kontrolü (Asterisk CLI)",
          lang: "bash",
          code: `asterisk -rx "pjsip show registrations"
asterisk -rx "pjsip show aors"
asterisk -rx "pjsip show identify"`
        }
      },
      {
        heading: "2. Nornia Connect Tünel (Zero-Port) Trunk Proxy & Çoklu Müşteri DID Ayrıştırma",
        body: "Tünel üzerinden geçirilen trunk'lar Asterisk'te outbound_proxy=sip:10.200.0.1:5060\\;lr ve line=yes ayarlarıyla Nornia Hub Kamailio sunucusuna çıkar. Santral tünele bağlandığında aktif trunk DID numaralarını Hub'a bildirir (nornia_did_routes.map). Gelen INVITE paketleri Kamailio'da önce ;line= parametresi, ardından Request-URI/To DID numarası ile eşleştirilerek RTPEngine üzerinden ilgili santralin WireGuard IP'sine (10.200.x.y:5060) indirilir.",
        codeBlock: {
          title: "Hub Sunucusunda Canlı Kamailio DID Tablosu Kontrolü",
          lang: "bash",
          code: `cat /etc/kamailio/nornia_did_routes.map
kamcmd htable.dump nornia_did_routes
kamcmd htable.dump nornia_line_routes`
        }
      }
    ],
    troubleshooting: [
      { problem: "Dış hat 'Registered' görünüyor ama dışarıdan arayınca sngrep'te hiçbir paket gelmiyor", cause: "Santral NAT/tünel arkasında ve port 5060 dışarıya kapalı olmasına rağmen NAT & Dış IP ayarında eski/farklı bir Public IP kayıtlı kalmış; operatör INVITE'ı o kapalı IP:5060 adresine atıyor.", solution: "Sistem Ayarları → NAT ve Dış IP ekranında NAT korumasını kapatın (dış port yönlendirmeniz yoksa) veya CGNAT arkasındaysanız trunk üzerinde 'Nornia Connect Tünel Üzerinden Geçir' seçeneğini açın." },
      { problem: "SIP Trunk durumu 'Rejected' veya 'Unregistered'", cause: "Şifre/kullanıcı adı hatalı, operatör IP'mizi whitelist'e almamış veya NAT dış IP eksik.", solution: "Sorun İnceleme (Web sngrep) ekranında REGISTER paketine gelen 401/403 cevabını inceleyin ve operatörle dış IP'nizi teyit edin." },
      { problem: "Çağrı kuruluyor ama 30 saniyede kendiliğinden kopuyor", cause: "SIP ACK paketi NAT nedeniyle santrale dönemiyor.", solution: "Port yönlendirmesi olan sabit IP ağlarda Sistem Ayarları → NAT ve Dış IP ekranında gerçek statik dış IP'nizi tanımlayıp kaydedin." }
    ],
    relatedPages: ["giden-arama-kurali", "gelen-arama-kurali", "santral-entegrasyonu-ve-nat", "sorun-inceleme-sip-debugger"],
    relatedApis: ["GET /api/v1/trunks", "GET /api/reports/trunk-package-usage"]
  },
  {
    id: "konferans",
    number: "24",
    groupId: "santral",
    category: "Santral",
    title: "Konferans Odaları (ConfBridge Sesli Toplantı)",
    shortTitle: "Konferans",
    menuPath: "Santral → Konferans",
    pbxRoute: "/?tab=konferans-odalari",
    permissions: ["conferences:read", "conferences:write", "conferences:delete"],
    badge: "PIN Korumalı • Moderatör • Ses Kaydı",
    readMinutes: 7,
    summary:
      "Şirket içi ve dışarıdan katılımcıların birlikte görüşebileceği, PIN korumalı, konuşan göstergeli ve kayıt destekli sesli konferans odalarını yönetir.",
    screenshots: [
      {
        src: "/screenshots/22-conferences.jpg",
        caption: "Konferans Odaları — Oda numaraları, PIN ayarları, canlı katılımcı listesi ve moderatör kontrolleri",
        routeHint: "Santral → Konferans"
      }
    ],
    fieldTable: [
      { field: "Oda Adı & Numarası", type: "Metin + Dahili (3000+)", defaultVal: "3000", required: true, description: "İçeriden veya IVR/Gelen Arama Kuralından aranan konferans oda numarası." },
      { field: "Katılımcı PIN & Yönetici (Moderatör) PIN", type: "4-8 Hane Sayı", defaultVal: "Opsiyonel", required: false, description: "Yönetici PIN'i ile giren moderatör gelene kadar diğer katılımcılar bekleme müziği dinleyebilir." },
      { field: "Maksimum Katılımcı & Ses Kaydı", type: "Integer + Toggle", defaultVal: "25 kişi / Kayıt Açık", required: false, description: "Toplantının tamamını WAV olarak kaydedip Konferans Kullanım Raporu'ndan dinleyebilirsiniz." },
      { field: "Canlı Katılımcı Yönetimi", type: "Sessize Al / Odadan Çıkar / Kilitle", defaultVal: "Canlı", required: false, description: "Toplantı sürerken gürültü yapan katılımcıyı sessize alabilir veya odayı yeni girişlere kilitleyebilirsiniz." }
    ],
    sections: [
      {
        heading: "1. Dış Katılımcıları Konferansa Bağlama",
        body: "Bir DID numarasını veya IVR tuşunu (örn. 'Toplantı odası için 8'i tuşlayın') doğrudan konferans oda numarasına yönlendirerek şehir/yurt dışındaki müşterilerin PIN girerek toplantıya katılmasını sağlayabilirsiniz."
      }
    ],
    troubleshooting: [
      { problem: "Katılımcılar odaya giriyor ama birbirini duyamıyor, sadece müzik çalıyor", cause: "'Moderatör Bekle' seçeneği açık ve henüz yönetici PIN'i ile kimse bağlanmamış.", solution: "Moderatör PIN ile odaya girin veya oda ayarından 'Moderatörü Bekle' seçeneğini kapatın." }
    ],
    relatedPages: ["rapor-voip-kalite-mos", "gelen-arama-kurali", "acil-durum-bildirim-merkezi"],
    relatedApis: ["GET /api/v1/conferences", "POST /api/v1/conferences"]
  },
  {
    id: "acil-durum-bildirim-merkezi",
    number: "25",
    groupId: "santral",
    category: "Santral",
    title: "Acil Durum Bildirim Merkezi",
    shortTitle: "Acil Durum Bildirim Merkezi",
    menuPath: "IP Santral (PBX) → Acil Durum Bildirim",
    pbxRoute: "/?tab=acil-durum-bildirim-merkezi",
    permissions: ["emergency_alerts:read", "emergency_alerts:write", "emergency_alerts:delete"],
    badge: "Eşzamanlı Toplu Arama • Başlatıcı Anonsu • Whitelist & Çift Tetikleme Koruması • DTMF",
    readMinutes: 12,
    summary:
      "Acil durum veya kritik duyurularda tek numarayla tanımlı tüm dahili ve cep telefonlarını aynı anda arar, anons dinletir, tuşlama onayı toplar ve sonucu canlı takip eder.",
    screenshots: [
      {
        src: "/screenshots/emergency-alerts/01-live-dashboard.jpg",
        caption: "Acil Durum Bildirim Merkezi — Canlı Dashboard: Hızlı Başlat, anlık KPI kartları, Canlı Tuşlama (DTMF) Dağılımı ve dahili/GSM alıcı durum tablosu",
        routeHint: "IP Santral (PBX) → Acil Durum Bildirim → Canlı Dashboard"
      },
      {
        src: "/screenshots/emergency-alerts/02-profiles-list.jpg",
        caption: "Tanımlı Bildirimler — Tam genişlikli tablo görünümü, lisans kota göstergesi (2/10), anons/başlatıcı anonsu, tekrar/DTMF, PIN/Yetkili/Kilit/Limit rozetleri ve Tetikle/Düzenle/Sil işlemleri",
        routeHint: "IP Santral (PBX) → Acil Durum Bildirim → Tanımlı Bildirimler"
      }
    ],
    fieldTable: [
      { field: "Bildirim Numarası (Dahili / DID)", type: "Benzersiz Sayısal Kod (örn. 9000)", defaultVal: "9000+", required: true, description: "Kuyruk veya konferans odası gibi Web Phone, Runa ve tüm IP masa telefonlarından doğrudan aranabilir (canlı PostgreSQL çoklu-tenant çözümlemeli); ayrıca Santral → Gelen Arama Kuralı (DID) ekranından dış hat hedefi olarak bağlanabilir." },
      { field: "Okunacak Anons (Kayıtlı WAV / Türkçe TTS)", type: "Anons Dosyası veya Metin", defaultVal: "Kayıtlı Anons / TTS", required: true, description: "Çağrıyı açan hedeflere otomatik 8 kHz PCM formatında hazırlanan acil anons veya Türkçe TTS metni okunur; anons tekrar sayısı ve bekleme süresi ayarlanabilir." },
      { field: "Başlatıcıya (Arayana) Çalınacak Onay Anonsu", type: "Yok (Çift Onay Tonu) / Kayıtlı Anons / Türkçe TTS", defaultVal: "Yok (Çift Onay Tonu)", required: false, description: "Bildirim numarasını (örn. 9000) Web Phone, masa telefonu veya dış hattan arayıp acil durumu başlatan kişiye dinletilecek onay anonsudur. Kaydedildiğinde önceden 8 kHz WAV olarak hazırlanır; kapalıyken çift onay bip sesi çalınır." },
      { field: "Tuş Seçenekleri (DTMF), Onay Anonsu & Aksiyon", type: "0-9, *, # + Onay WAV/TTS + Yönlendirme", defaultVal: "Varsayılan Raporlama Aktif", required: false, description: "Her tuşun numarası ve ismi kalem ikonuyla düzenlenebilir. Tuşlama sonrası özel onay anonsu (kayıtlı veya TTS) okunabilir ve istenen tuş doğrudan bir Dahiliye, ACD Kuyruğa veya Çalma Grubuna bağlanabilir." },
      { field: "Aranacak Numaralar (Dahili & Rehber GSM)", type: "Çift Listeli Seçici + Manuel GSM", defaultVal: "Sınırsız Hedef", required: true, description: "Sistemdeki tüm sayısal dahililer, Telefon Rehberi'ndeki GSM kayıtları ('Tümünü Ekle' destekli) ve harici manuel cep telefonları aynı bildirime eklenebilir." },
      { field: "Tekrar Arama (Retry) Politikası", type: "Çaldırma sn / Tekrar Adedi / Aralık sn", defaultVal: "30sn • 3 tekrar • 45sn", required: true, description: "Çağrıyı açmayan, meşgul olan veya isteğe bağlı olarak açıp tuşlama yapmadan kapatan kullanıcılar her bildirim profili için ayrı yönetilen politikayla otomatik tekrar aranır. Açıp tuşlama yapan kişi tekrar aranmaz." },
      { field: "PIN Koruması (Aç / Kapat)", type: "Toggle + Sayısal PIN", defaultVal: "Opsiyonel", required: false, description: "Açık olduğunda bildirim numarası dahili/DID'den arandığında tanımlı hane uzunluğu kadar anında PIN doğrulaması, web panelinden tetiklendiğinde ise PIN onay penceresi istenir." },
      { field: "Yetkili Arayan Kısıtlaması (Whitelist)", type: "Toggle + Dahili Aboneler + Rehber / Manuel Dış Numara", defaultVal: "Kapalı (Herkes Arayabilir)", required: false, description: "Açıkken yalnızca yetkili listedeki dahili ve dış numaralar bu kodu tetikleyebilir. Dış numaralarda +90/90/0 önekleri normalize edilerek son 10 hane eşleşmesi yapılır. Liste dışındaki tüm aramalar 'yetkisiz arama' anonsuyla reddedilir (Hangup 21), sistem başlatılmaz ve Sistem Günlükleri'ne (EMERGENCY_ALERT_UNAUTHORIZED_CALL) kaydedilir." },
      { field: "Çift Tetikleme Koruması (Aktif Oturum Kilidi & Cooldown)", type: "Toggle + Bekleme Süresi (0–3600 sn)", defaultVal: "Açık (60 sn)", required: false, description: "Profil halihazırda çalışır (running) durumdayken veya tamamlandıktan sonraki bekleme süresi dolmadan ikinci kez tetiklenirse mükerrer arama gönderilmez; arayana 'Bu acil durum bildirimi zaten aktiftir' anonsu dinletilir, Web Panelde HTTP 409 uyarısı verilir ve Sistem Günlükleri'ne (EMERGENCY_ALERT_DUPLICATE_BLOCKED) işlenir. Manuel 'Durdur' yapıldığında bekleme süresi sıfırlanır." },
      { field: "Eşzamanlı Arama Limiti (Kayan Kanal Penceresi)", type: "Toggle + Maks. Eşzamanlı Kanal", defaultVal: "Kapalı (Tümü Aynı Anda)", required: false, description: "Kapalıyken tüm hedefler aynı anda aranır. Açıkken en fazla belirtilen sayıda dış hat kanalı kullanılır; çağrıyı açıp tuşlama yapan veya kapanan kanal anında boşaltılarak sıradaki numarayı arar." },
      { field: "Lisans Kotası & Rol Yetkileri", type: "max_emergency_alerts + CRUD + Rapor Erişimi", defaultVal: "Merkezi Lisans Kontrollü", required: false, description: "Merkezi Lisans Sunucusu'ndan müşteri bazlı 'Acil Durum Bildirim Merkezi' modül açma/kapatma ve maksimum bildirim adedi kotası (max_emergency_alerts; 999 = sınırsız) tanımlanır. Roller ekranında Görüntüleme (:read), Düzenleme/Tetikleme (:write), Silme (:delete) ve Rapor Erişimi (reports_emergency_alerts:access) ayrı ayrı yetkilendirilir." }
    ],
    sections: [
      {
        heading: "1. Canlı Dashboard & Otomatik Sıfırlama",
        body: "Canlı Dashboard sekmesi aktif bir acil bildirim başladığı anda otomatik olarak sıfırlanır ve 2 saniyelik aralıklarla gerçek zamanlı güncellenir. Toplam Hedef, Çalıyor/Aranıyor, Açanlar, Tuşlama Yapanlar, Tekrar Bekleyenler, Cevapsız/Hata sayaçları ile Canlı Tuşlama (DTMF) Dağılımı çubukları ve her alıcının anlık durumu (Çalıyor / Açtı / Tuşlama Yaptı / Tekrar Bekliyor) tek ekranda izlenir. Yetkili kullanıcılar üst çubuktaki Hızlı Başlat menüsünden bildirimi başlatabilir veya aktif yayını anında durdurabilir."
      },
      {
        heading: "2. Tanımlı Bildirimler & 5 Sekmeli Profil Yönetimi",
        body: "Tanımlı Bildirimler sekmesi tüm bildirim profillerini tam genişlikli kurumsal tablo düzeninde (Numara, Bildirim Adı, Hedefler, Anons + Başlatıcı Anonsu, Arama & Tekrar, Tuşlar, Güvenlik/Kilit/Limit rozetleri ve Tetikle/Düzenle/Sil) listeler. Sağ üstteki kırmızı '+' butonuyla açılan sol sekmeli yapılandırma penceresinde 5 ayrı sekme yer alır:",
        steps: [
          "Genel: Bildirim numarası (örn. 9000), bildirim adı, açıklama ve GSM aramaları için dış hat (Trunk) seçimi.",
          "Anons & Tuşlama: Hedeflere okunacak kayıtlı WAV anonsu veya Türkçe TTS metni, anons tekrar sayısı, bekleme süresi, bildirim numarasını arayan başlatıcıya özel onay anonsu (Yok / Kayıtlı Anons / TTS) ve her tuş için numara değiştirme, onay anonsu ve dahili/kuyruk/çalma grubu aktarma aksiyonu.",
          "Aranacak Numaralar: Dahili aboneler, Telefon Rehberi GSM kayıtları ('Tümünü Ekle' / 'Tümünü Kaldır') ve manuel GSM ekleme.",
          "Tekrar Arama: Profil bazlı çaldırma süresi (sn), açmazsa tekrar arama adedi, tekrar aralığı (sn) ve 'Tuşlama yapmadan kapatanları tekrar ara' anahtarı.",
          "Güvenlik & Limit: PIN koruması, Yetkili Arayan Kısıtlaması (Whitelist — dahili aboneler + rehber ve manuel dış numaralar), Çift Tetikleme Koruması (Aktif Oturum Kilidi & 0–3600 sn Cooldown) ve Eşzamanlı Arama Limiti."
        ]
      },
      {
        heading: "3. Telefon, Web Phone, DID ve Web Panelinden Tetikleme & Başlatıcı Onay Anonsu",
        body: "Bir bildirim numarası tanımlandığı anda ek santral yeniden başlatmasına gerek kalmadan üç yoldan tetiklenebilir: (1) Herhangi bir iç dahili telefondan (Web Phone, Runa veya IP masa telefonu) 9000 tuşlanarak (WebRTC medya el sıkışması tamamlandıktan sonra PIN varsa anında doğrulanır, başlatıcıya tanımlı onay anonsu veya çift onay bip sesi dinletilir ve 2 sn sonra tüm hedefler çalmaya başlar), (2) Santral → Gelen Arama Kuralı ekranından belirli bir 0850/0212 DID numarası doğrudan 'Acil Durum Bildirim Merkezi' hedefine yönlendirilerek, (3) Canlı Dashboard veya Tanımlı Bildirimler ekranındaki 'Şimdi Tetikle / Tetikle' butonuna basılarak. Her tetikleme Raporlar → Santral Raporları → Acil Durum Bildirim ekranına ayrı bir çağrı oturumu olarak kaydedilir."
      },
      {
        heading: "4. Çok Katmanlı Güvenlik: Whitelist, PIN & Çift Tetikleme Koruması",
        body: "Acil durum kodlarının yetkisiz veya panik anında mükerrer tetiklenmesini önlemek için üç bağımsız koruma katmanı birlikte çalışır: (1) Yetkili Arayan Kısıtlaması (Whitelist) açıkken yalnızca listedeki dahili ve dış numaralar (son 10 hane eşleşmesiyle) kodu arayabilir; yetkisiz tüm aramalar hem erken dialplan aşamasında hem iç tetikleme kapısında 'yetkisiz arama' anonsuyla reddedilir ve Sistem Günlükleri'ne (EMERGENCY_ALERT_UNAUTHORIZED_CALL) kaydedilir. (2) PIN Koruması aktifse doğru sayısal PIN girilmeden yayın başlamaz. (3) Çift Tetikleme Koruması aktifken devam eden bir oturum sürerken veya tamamlandıktan sonraki Cooldown süresi dolmadan gelen ikinci tetiklemeler atomik kilit ile engellenir; arayana 'Bu acil durum bildirimi zaten aktiftir. Tekrar başlatılmadı.' anonsu dinletilir ve Sistem Günlükleri'ne (EMERGENCY_ALERT_DUPLICATE_BLOCKED) işlenir."
      },
      {
        heading: "5. Lisans Adet Kotası (max_emergency_alerts) & Granüler Rol Koruması",
        body: "Merkezi Lisans Sunucusu'nda (panel.nornia.com.tr) müşteri lisansına tanımlanan 'Acil Durum Bildirim Merkezi' modül izni ve bildirim adedi kotası (max_emergency_alerts), hem 'Tanımlı Bildirimler (mevcut/kota)' göstergesinde hem de Sistem Ayarları → Lisans & Key Yönetimi ekranında canlı olarak izlenir. Kota dolduğunda yeni bildirim eklenmesi sunucu tarafından (HTTP 403) engellenir. Roller & Yetkiler ekranında ise sadece izleme yapacak kullanıcıya 'emergency_alerts:read', profil oluşturup tetikleyebilecek kullanıcıya 'emergency_alerts:write', silme yapacak yöneticiye 'emergency_alerts:delete' ve raporları görecek kullanıcıya 'reports_emergency_alerts:access' yetkisi atanabilir."
      },
      {
        heading: "6. Kurumsal Dış API v1 ile Harici Tetikleme, Dinamik Türkçe TTS & DTMF Webhook",
        body: "Harici CRM, ERP veya alarm sistemleri, Sistem Ayarları → Kurumsal Dış API & Anahtar Yönetimi ekranından oluşturulan X-API-Key (IP beyaz listeli) ile acil durum bildirimlerini otomatik başlatabilir. Tetikleme isteğinde opsiyonel `tts_text` verilirse kayıtlı profil bozulmadan yalnızca o arama için gönderilen Türkçe metin sese çevrilip okunur; `targets` verilirse hedef numaralar istek anında belirlenebilir; `external_ref` webhook ve durum sorgusunda aynen geri döner. Arama sonuçları ve DTMF tuş onayları (ör. 1 tuşu) hem `GET /api/v1/emergency-alerts/runs/{run_id}` ile sorgulanabilir hem de API anahtarındaki Webhook URL adresine HMAC-SHA256 imzalı (`X-AIDA-Signature`) `emergency_alert.started`, `emergency_alert.attempt_result`, `emergency_alert.dtmf_ack` ve `emergency_alert.completed` olayları olarak anlık iletilir.",
        codeBlock: {
          title: "Harici CRM / Sistemden Dinamik TTS ile Sesli Bildirim Tetikleme (cURL)",
          lang: "bash",
          code: `curl -X POST "https://<santral-adresiniz>/api/v1/emergency-alerts/profiles/5/trigger" \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: aida_live_..." \\
  -d '{
    "tts_text": "Dikkat! CRM kaydı #1042 için acil onay bekleniyor. Onaylamak için 1 tuşuna basınız.",
    "targets": [{"number": "05321234567", "name": "Nöbetçi Personel"}],
    "external_ref": "CRM-1042"
  }'`
        }
      }
    ],
    troubleshooting: [
      { problem: "Bildirim numarasını aradığımda PIN istiyor", cause: "Profil ayarlarındaki 'Güvenlik & Limit → PIN Koruması' anahtarı aktif bırakılmıştır.", solution: "Doğru sayısal PIN kodunu tuşlayın (tanımlı hane sayısı tamamlandığı anda otomatik onaylanır) veya PIN doğrulaması istemiyorsanız profilin 'Güvenlik & Limit' sekmesinden PIN Korumasını kapatın." },
      { problem: "9000 numarasını aradığımda 'yetkisiz arama' anonsu duyuyorum ve sistem başlamıyor", cause: "Profilin 'Güvenlik & Limit → Yetkili Arayan Kısıtlaması (Whitelist)' özelliği açıktır ve arayan dahili/dış numara yetkili listede değildir.", solution: "Profili düzenleyip Güvenlik sekmesinden ilgili dahili aboneyi veya dış/GSM numarasını Yetkili Numaralar listesine ekleyin. Engellenen tüm denemeler Sistem Günlükleri'nde görüntülenebilir." },
      { problem: "Aynı acil durum numarasını tekrar aradığımda 'bu acil durum bildirimi zaten aktiftir' anonsu duyuyorum", cause: "Çift Tetikleme Koruması aktiftir; ilgili profil için bir oturum halen devam ediyordur veya tamamlandıktan sonraki Cooldown bekleme süresi henüz dolmamıştır.", solution: "Mevcut oturumun tamamlanmasını ve Cooldown süresinin dolmasını bekleyin; acilen yeniden başlatmanız gerekiyorsa Canlı Dashboard'dan mevcut oturumu 'Durdur' butonuyla sonlandırıp hemen tekrar tetikleyebilirsiniz." },
      { problem: "GSM numaraları aranırken dış hat meşgul kalıyor", cause: "Operatör dış hat kanal sayısından daha fazla GSM hedefi aynı anda aranıyor olabilir.", solution: "Profilin 'Güvenlik & Limit' sekmesinde 'Eşzamanlı Arama Limiti'ni açıp operatör kanal sayınıza uygun bir limit (örn. 5 veya 10) belirleyin; kapanan kanal anında sıradaki numarayı arayacaktır." }
    ],
    relatedPages: ["rapor-acil-durum-bildirim", "kanallar-crm-ve-dis-api", "gelen-arama-kurali", "anons-yonetimi", "rehber"],
    relatedApis: ["GET /api/v1/emergency-alerts/profiles", "POST /api/v1/emergency-alerts/profiles/{profile_id}/trigger", "GET /api/v1/emergency-alerts/runs/{run_id}", "POST /api/v1/emergency-alerts/runs/{run_id}/stop", "POST /api/v1/webhooks/subscribe", "GET /api/emergency-alerts/live", "GET /api/emergency-alerts/reports"]
  },
  {
    id: "hizli-arama",
    number: "25",
    groupId: "santral",
    category: "Santral",
    title: "Hızlı Arama (Speed Dial Kısa Kodları)",
    shortTitle: "Hızlı Arama",
    menuPath: "Santral → Hızlı Arama",
    pbxRoute: "/?tab=hizli-arama",
    permissions: ["speed_dials:read", "speed_dials:write", "speed_dials:delete"],
    badge: "Kısa Kod • Global / Kişisel",
    readMinutes: 5,
    summary:
      "Sık aranan firma, şube veya destek hatlarına kısa kodlar (*01, *02 gibi) tanımlayarak tüm telefonlardan hızla aranmasını sağlar.",
    screenshots: [
      {
        src: "/screenshots/23-speed-dial.jpg",
        caption: "Hızlı Arama — Kısa kod tanımları, hedef numaralar ve kategori etiketleri",
        routeHint: "Santral → Hızlı Arama"
      }
    ],
    fieldTable: [
      { field: "Kısa Kod (Code)", type: "Örn. *01, *02, 801", defaultVal: "Benzersiz", required: true, description: "Telefon tuş takımından çevrildiğinde hedef numarayı otomatik arayan kısa kod." },
      { field: "Hedef Numara & Açıklama", type: "Telefon + Metin", defaultVal: "Zorunlu", required: true, description: "Aranacak dış numara veya uzak şube dahili numarası." },
      { field: "Kapsam (Genel / Departman)", type: "Seçim", defaultVal: "Tüm Kullanıcılar", required: false, description: "Temsilci Çağrı Paneli'ndeki 'Hızlı Arama' sekmesinde de tek tıkla arama kartı olarak listelenir." }
    ],
    sections: [
      {
        heading: "1. WebPhone ve IP Telefon Entegrasyonu",
        body: "Burada tanımlanan her hızlı arama kodu hem Asterisk dialplanına anında işlenir (masa telefonundan tuşlanabilir) hem de Temsilci Çağrı Paneli'nin Hızlı Arama sekmesinde tıklanabilir buton olarak görünür."
      }
    ],
    troubleshooting: [
      { problem: "Kısa kodu çevirince çağrı çıkmıyor", cause: "Hedef dış numara, kullanıcının Abone Grubundaki giden arama kurallarıyla eşleşmiyor.", solution: "Hedef numaranın giden arama kuralı önekine (örn. 05..., 0212...) uygun yazıldığını doğrulayın." }
    ],
    relatedPages: ["temsilci-cagri-paneli", "giden-arama-kurali"],
    relatedApis: ["GET /api/v1/speed-dials"]
  },
  {
    id: "numara-engelleme",
    number: "26",
    groupId: "santral",
    category: "Santral",
    title: "Numara Engelleme (Kara Liste / Blacklist)",
    shortTitle: "Numara Engelleme",
    menuPath: "Santral → Numara Engelleme",
    pbxRoute: "/?tab=karaliste",
    permissions: ["blacklist:read", "blacklist:write", "blacklist:delete"],
    badge: "Spam Koruması • Gelen & Giden Engel",
    readMinutes: 6,
    summary:
      "İstenmeyen reklam, spam veya yetkisiz numaraları numara ya da önek bazında engeller; meşgul tonu, sessiz reddetme veya özel anonsla çağrıyı kapatır.",
    screenshots: [
      {
        src: "/screenshots/24-blacklist.jpg",
        caption: "Numara Engelleme (Kara Liste) — Engellenen numaralar, engelleme nedeni ve yön filtresi",
        routeHint: "Santral → Numara Engelleme"
      }
    ],
    fieldTable: [
      { field: "Telefon Numarası / Desen", type: "Numara veya Prefix", defaultVal: "Zorunlu", required: true, description: "Tekil numara (05320001122) veya önek eşleşmesi. +90/0 normalizasyonu otomatik yapılır." },
      { field: "Engelleme Yönü", type: "Gelen / Giden / Her İkisi", defaultVal: "Gelen (Inbound)", required: true, description: "Gelen spam aramaları veya personelin araması yasak olan özel servis/ücretli hatları (0900 vb.) engelleyebilirsiniz." },
      { field: "Engelleme Gerekçesi", type: "Metin", defaultVal: "Spam / Taciz", required: false, description: "Engellenen Çağrı & İhlal Raporu'nda denetim kaydı olarak görünür." },
      { field: "Engelleme Aksiyonu", type: "Kapat / Meşgul / Anons", defaultVal: "Anında Kapat", required: false, description: "Engelli numara aradığında çağrı kuyruğa ve temsilcilere hiç ulaşmadan santral girişinde sonlandırılır." }
    ],
    sections: [
      {
        heading: "1. Gerçek Zamanlı Engelleme ve İhlal Raporlaması",
        body: "Kara listeye eklenen bir numara saniyeler içinde veritabanına ve dialplan kontrolüne yansır; yeniden başlatma gerektirmez. Engellenen her deneme 'Engellenen Çağrı & İhlal Raporu'nda tarih/saat ve hedef DID bilgisiyle kayıt altına alınır."
      }
    ],
    troubleshooting: [
      { problem: "Kara listeye eklediğim numara tekrar ulaşabildi", cause: "Operatör numarayı farklı önek (örn. 90532... yerine +90532...) ile göndermiş olabilir.", solution: "Numarayı son 10 hane (5321234567) veya 05321234567 biçiminde kaydedin; CDR ekranından operatörün gönderdiği ham CallerID'yi kontrol edin." }
    ],
    relatedPages: ["gelen-arama-kurali", "guvenlik-kalkani", "rapor-voip-kalite-mos"],
    relatedApis: ["GET /api/v1/blacklist", "POST /api/v1/blacklist"]
  },
  {
    id: "zamanlanmis-raporlar",
    number: "27",
    groupId: "santral",
    category: "Santral",
    title: "Zamanlanmış Raporlar (Otomatik E-Posta Rapor Gönderimi)",
    shortTitle: "Zamanlanmış Raporlar",
    menuPath: "Santral → Zamanlanmış Raporlar",
    pbxRoute: "/?tab=zamanlanmis-raporlar",
    permissions: ["scheduled_reports:read", "scheduled_reports:write", "scheduled_reports:delete"],
    badge: "Günlük / Haftalık / Aylık • PDF & Excel",
    readMinutes: 6,
    summary:
      "CDR, kuyruk, kaçan çağrı veya performans raporlarının belirlediğiniz gün ve saatte PDF/Excel ekiyle otomatik olarak e-posta adreslerinize gönderilmesini sağlar.",
    screenshots: [
      {
        src: "/screenshots/25-scheduled-reports.jpg",
        caption: "Zamanlanmış Raporlar — Periyodik görev listesi, alıcı e-postaları ve 'Şimdi Çalıştır' test butonu",
        routeHint: "Santral → Zamanlanmış Raporlar"
      }
    ],
    fieldTable: [
      { field: "Rapor Türü", type: "Lisans & Rol Filtreli Rapor Seçimi", defaultVal: "Pakete Göre", required: true, description: "Starter pakette CDR, Abone Çağrı Özeti & Pasif Dahililer, Direkt Cevapsız Çağrılar, Çalma Grubu Performansı; Pro/Ent paketlerde ek olarak Kuyruk SLA, Kaçan Çağrı, Temsilci KPI, CEO Özet ve Özel Raporlar seçilebilir." },
      { field: "Sıklık & Saat", type: "Günlük / Haftalık / Aylık + HH:MM", defaultVal: "Her gün 08:30", required: true, description: "Santralin saat dilimine (Europe/Istanbul) göre otomatik tetiklenir." },
      { field: "Alıcı E-Posta Listesi", type: "Virgülle ayrılmış Email", defaultVal: "Zorunlu", required: true, description: "Birden fazla yöneticiye aynı anda gönderilebilir." },
      { field: "Dosya Biçimi & Şimdi Çalıştır", type: "PDF / CSV / XLSX + Test Butonu", defaultVal: "PDF + CSV", required: false, description: "'Şimdi Çalıştır' butonu (/api/settings/scheduled-reports/{id}/run-now) zamanı beklemeden anlık test maili gönderir." }
    ],
    sections: [
      {
        heading: "1. SMTP Ön Koşulu",
        body: "Zamanlanmış raporların iletilebilmesi için Sistem Ayarları → E-Mail Bildirimleri (SMTP) yapılandırmasının tamamlanmış ve test mailinin başarıyla geçmiş olması gerekir."
      }
    ],
    troubleshooting: [
      { problem: "Zamanlanmış rapor maili gelmiyor", cause: "SMTP sunucu bilgileri eksik/hatalı veya mail spam klasörüne düşmüş.", solution: "Sistem Ayarları → E-Mail Bildirimleri ekranından SMTP test maili gönderip bağlantıyı doğrulayın; ardından raporda 'Şimdi Çalıştır'a basın." }
    ],
    relatedPages: ["ozel-rapor-tasarimcisi", "kanallar-crm-ve-dis-api", "rapor-cdr"],
    relatedApis: ["GET /api/settings/scheduled-reports", "POST /api/settings/scheduled-reports", "POST /api/settings/scheduled-reports/{schedule_id}/run-now"]
  }
];
