export const CHAPTERS_YONETIM_B = [
  {
    id: "kanallar-crm-ve-dis-api",
    number: "45",
    groupId: "yonetim",
    category: "Yönetim & Sistem Ayarları",
    title: "Kanallar (WhatsApp/Telegram/Meta/E-Posta), CRM, Hızlı Cevap, Evrensel & Dış API",
    shortTitle: "Kanallar, CRM & Dış API",
    menuPath: "Yönetim & Ayarlar → Sistem Ayarları → Kanallar & Entegrasyon (6 Alt Ekran)",
    pbxRoute: "/?tab=ayarlar&subtab=dis-api-ve-anahtar-yonetimi",
    permissions: ["channels:write", "crm_integrations:write", "canned_responses:write", "universal_api:write", "api_management:write", "email_notifications:write"],
    badge: "Meta Cloud API • CRM Market • API Key & Scope • SMTP",
    readMinutes: 13,
    summary:
      "WhatsApp, Telegram, Instagram, Facebook ve e-posta kanalları, hazır CRM bağlantıları, hızlı cevaplar, webhook sihirbazı, dış REST API anahtarları ve e-posta bildirimlerini yönetir.",
    screenshots: [
      {
        src: "/screenshots/43-settings-api-management.jpg",
        caption: "Kurumsal Dış API & Anahtar (Token) Yönetimi — Scope yetkileri, IP Whitelist, Rate Limit, Webhook ve canlı erişim logları",
        routeHint: "Sistem Ayarları → Kurumsal Dış API & Token Yönetimi"
      }
    ],
    fieldTable: [
      { field: "WhatsApp Çoklu Hat (whatsapp_accounts)", type: "Phone Number ID + Permanent Token + Persona", defaultVal: "Meta Graph v18.0", required: false, description: "Her numara (örn. Satış 0850... / Destek 0850...) için ayrı AI Persona (samimi/satis/destek/kurumsal), 3 butonlu karşılama menüsü ve mesai dışı yanıt tanımlanabilir." },
      { field: "Telegram / Meta Direct / E-Posta (IMAP+SMTP)", type: "Bot Token / Page Token / IMAP 30 sn Poller", defaultVal: "Aktif Edilebilir", required: false, description: "Tüm kanalları Ortak Gelen Kutusu'na bağlar. IMAP poller her 30 saniyede okunmamış e-postaları otomatik sohbete dönüştürür." },
      { field: "Hazır CRM Marketi (crm-integrations)", type: "Zoho / HubSpot / Salesforce / Bitrix24 / Özel CTI", defaultVal: "Tek Tık Bağlayıcı", required: false, description: "Çağrı çaldığında CRM müşteri kartını otomatik açar (Screen Pop) ve görüşme bitince CDR + ses kaydı linkini CRM aktivitesine işler." },
      { field: "Evrensel API Sihirbazı (universal-api)", type: "Dış REST Araç Tanımı", defaultVal: "AI Tool Engine", required: false, description: "Kendi ERP'nizdeki sipariş/kargo/borç sorgulama API'sini kod yazmadan tanımlarsınız; AI Sesli Asistan görüşme sırasında canlı sorgular." },
      { field: "Kurumsal Dış API & Token (api-management)", type: "aida_live_... + Scope + IP Whitelist + Rate Limit", defaultVal: "120 istek/dk", required: false, description: "api.nornia.com.tr üzerinde belgelenen tüm REST v1 uç noktaları için SHA-256 hash'li anahtarlar üretir, IP kısıtlar ve canlı erişim loglarını tutar." },
      { field: "E-Posta & Sistem Bildirimleri (email-notifications)", type: "SMTP SSL/TLS + Olay Matrisi + Sayfalanmış Geçmiş", defaultVal: "Port 587 / 465", required: false, description: "Dış hat kopması, kanal doluluğu, disk/RAM/CPU, lisans ve güvenlik alarmlarının gideceği kurumsal SMTP ayarları. Starter pakette yalnızca E-Posta kanalı ve santral/sunucu olayları gösterilir (WhatsApp ve Yapay Zeka seçenekleri gizlenir); 'Son Gönderilen Bildirim Geçmişi' tablosu sayfalama (pagination) destekler." }
    ],
    sections: [
      {
        heading: "1. WhatsApp Meta Cloud API Webhook Kurulum Adımları",
        body: "Meta Developers Console → WhatsApp → Configuration ekranında şu bilgileri girmeniz yeterlidir:",
        codeBlock: {
          title: "Meta WhatsApp & Instagram Webhook URL Yapısı",
          lang: "text",
          code: `Callback URL : https://<alt-alan-adiniz>.nornia.com.tr/api/webhooks/whatsapp
Verify Token : ai_pbx_whatsapp_verify_token_secure  (veya Kanal Ayarlarındaki özel token)
Webhook Fields: messages`
        }
      },
      {
        heading: "2. Otomatik Sesli Bildirim, Dinamik TTS & DTMF Onay Webhook Olayları",
        body: "Kurumsal Dış API anahtarına `emergency_alerts:read` ve `emergency_alerts:write` yetkileri tanımlandığında harici CRM/ERP sisteminiz Acil Durum Bildirim Merkezi üzerinden otomatik dış arama başlatabilir, istek anında dinamik Türkçe TTS metni (`tts_text`) gönderebilir ve oturum durumunu sorgulayabilir. Anahtardaki `Webhook URL` kutusuna harici adresinizi girdiğinizde çağrı sonuçları (`emergency_alert.attempt_result`) ve DTMF tuş onayları (`emergency_alert.dtmf_ack`) `X-AIDA-Signature: sha256=...` HMAC-SHA256 imzasıyla anlık POST edilir."
      },
      {
        heading: "3. Nornia Chrome Click-to-Dial Tarayıcı Eklentisi (Manifest V3)",
        body: "Temsilcileriniz HubSpot, Salesforce, Zoho CRM, Logo, Mikro, Paraşüt, ElektraWeb veya herhangi bir web sayfasındaki telefon numaralarını kopyalamadan tek tıkla arayabilir. Eklenti **Santral Originate Modu** (`POST /api/v1/calls/originate` — önce dahilinizi çaldırır, açınca müşteriyi arar) ve API anahtarı gerektirmeyen **Hızlı Web Telefon Modu** (`?tab=cagri-merkezi&dial=...`) olmak üzere iki modda çalışır.",
        downloadBox: {
          badge: "CHROME / EDGE / BRAVE • MANIFEST V3 • v1.0.0",
          title: "Nornia Click-to-Dial Chrome Eklentisi",
          description: "CRM ve ERP web ekranlarında tek tıkla arama başlatan resmi Nornia tarayıcı eklentisi. Detaylı mod karşılaştırması için Uygulamalar sayfasına bakabilirsiniz.",
          downloadUrl: "/downloads/nornia-click-to-dial.zip",
          filename: "nornia-click-to-dial-v1.0.0.zip",
          sha256Url: "/downloads/nornia-click-to-dial.zip.sha256",
          buttonLabel: "Chrome Eklentisini İndir (.zip • 44 KB)",
          meta: [
            { label: "Sürüm", value: "v1.0.0 (MV3)" },
            { label: "Gerekli API Scope", value: "calls:write" },
            { label: "Dosya Boyutu", value: "~44 KB" },
            { label: "Alternatif Mod", value: "Web Telefon (API'siz)" }
          ]
        },
        steps: [
          "Yukarıdaki **Chrome Eklentisini İndir (.zip)** butonuyla eklenti paketini indirin ve klasöre çıkarın.",
          "Google Chrome adres çubuğuna `chrome://extensions` yazın, sağ üstten **Geliştirici Modu (Developer Mode)** anahtarını açın ve **Paketlenmemiş Öğe Yükle (Load Unpacked)** ile klasörü seçin.",
          "Eklenti penceresindeki **Ayarlar** sekmesine Nornia sunucu adresinizi, dahili numaranızı ve (Santral Originate modu için `calls:write` yetkili) API anahtarınızı girip **Bağlantıyı Test Et → Kaydet** butonuna basın.",
          "Artık herhangi bir web sayfasındaki telefon numarasının yanındaki Nornia arama simgesine tıklayarak veya numarayı seçip sağ tık → **Nornia ile Ara** diyerek anında çağrı başlatabilirsiniz."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Dış API anahtarı ile istek atınca '403 Forbidden' alıyorum", cause: "Anahtarda o uç noktanın gerekli Scope yetkisi işaretli değil veya sunucu IP'si IP Whitelist listesinde yok.", solution: "Sistem Ayarları → Kurumsal Dış API → Canlı Erişim Günlüğü sekmesinde tam reddedilme gerekçesini okuyup Scope/IP ayarını güncelleyin." }
    ],
    relatedPages: ["acil-durum-bildirim-merkezi", "ortak-gelen-kutusu", "omnichannel-memnuniyet-anketi-csat", "otel-ve-pms-yonetim-merkezi", "ai-temsilcileri"],
    relatedApis: ["GET /api/v1/status", "POST /api/v1/webhooks/subscribe", "GET /api/v1/emergency-alerts/profiles", "POST /api/v1/emergency-alerts/profiles/{profile_id}/trigger", "GET /api/v1/emergency-alerts/runs/{run_id}", "POST /api/v1/emergency-alerts/runs/{run_id}/stop", "POST /api/cti/lookup", "GET /api/webhooks/whatsapp"]
  },
  {
    id: "omnichannel-memnuniyet-anketi-csat",
    number: "46",
    groupId: "yonetim",
    category: "Yönetim & Sistem Ayarları",
    title: "Omnichannel Memnuniyet Anketi (CSAT — WhatsApp, Telegram, Meta & E-Posta)",
    shortTitle: "Omnichannel CSAT",
    menuPath: "Yönetim & Ayarlar → Sistem Ayarları → Kanallar & Entegrasyon → Omnichannel Memnuniyet Anketi (CSAT)",
    pbxRoute: "/?tab=ayarlar&subtab=omnichannel-csat",
    permissions: ["omnichannel_csat:read", "omnichannel_csat:write"],
    badge: "WhatsApp Buton • Telegram Inline • Meta Quick Reply • AI vs İnsan",
    readMinutes: 9,
    summary:
      "Yazılı kanallardaki sohbetler kapatıldığında müşteriye otomatik memnuniyet anketi gönderir; düşük puanlarda süpervizöre uyarı düşürür ve bot ile temsilci puanlarını karşılaştırır.",
    screenshots: [
      { src: "/screenshots/omnichannel-csat.jpg", caption: "Omnichannel Memnuniyet Anketi (CSAT) — Kanal bazlı skorlar, katılım oranı, temsilci karnesi ve son değerlendirmeler", routeHint: "Yönetim & Ayarlar → Sistem Ayarları → Kanallar & Entegrasyon → Omnichannel CSAT" }
    ],
    fieldTable: [
      { field: "Omnichannel CSAT Motoru & Kapanışta Tetikleme", type: "Toggle (enabled / trigger_on_close)", defaultVal: "Aktif", required: false, description: "Ortak Gelen Kutusu'nda bir sohbet 'Çözüldü / Kapat' yapıldığında anketi otomatik gönderir." },
      { field: "Aktif Anket Kanalları", type: "Çoklu Seçim", defaultVal: "WhatsApp, Telegram, Instagram, Facebook, E-Posta", required: false, description: "WhatsApp'ta Interactive Quick Reply butonları, Telegram'da InlineKeyboard, Meta'da Quick Reply ve E-Posta'da tek tık puanlama bağlantısı (/api/omnichannel/csat/rate/{id}) kullanılır." },
      { field: "Soğuma Süresi — Cooldown (Saat)", type: "Integer (0–720)", defaultVal: "24 Saat", required: false, description: "Aynı müşteriye belirtilen süre içinde ikinci kez anket gönderilerek rahatsız edilmesini önler (0 = her kapatmada gönder)." },
      { field: "Süpervizör Alarm Eşiği & Düşük Puan Takip Sorusu", type: "Seçim (≤1 / ≤2 / ≤3) + Metin", defaultVal: "≤ 2 Puan", required: false, description: "Eşik altı puan veren müşteriye 'Yaşadığınız aksaklığı kısaca yazar mısınız?' sorusu gider; yanıtı kaydedilir ve süpervizörlere WebSocket üzerinden anlık uyarı düşer." },
      { field: "Rapor & Skorlar Sekmesi (7 / 30 / 90 Gün)", type: "Canlı KPI & Tablo", defaultVal: "Son 30 Gün", required: false, description: "Ortalama CSAT, katılım oranı, AI Asistan vs. İnsan Temsilci ortalama puan kıyaslaması, kanal bazlı dağılım ve müşteri yorum listesi." }
    ],
    sections: [
      {
        heading: "1. Müşteri Yanıt Yakalama (Yeni AI Bileti Açmadan Puanlama)",
        body: "Müşteri anket butonuna bastığında veya 1–5 arası puan yazdığında, Nornia'nın chat_service katmanı bu yanıtı anket cevabı olarak yakalar, yeni bir AI sohbeti başlatmadan veritabanına (omnichannel_csat_surveys) işler ve teşekkür/takip mesajını iletir. Düşük puanlarda 20 dakika içinde gelen açıklama mesajı da otomatik olarak ilgili anketin yorum alanına eklenir.",
        codeBlock: {
          title: "Omnichannel CSAT REST Uç Noktaları",
          lang: "text",
          code: `GET  /api/settings/omnichannel-csat          # Anket yapılandırmasını getir
POST /api/settings/omnichannel-csat          # Anket yapılandırmasını kaydet
GET  /api/omnichannel/csat/stats?days=30     # Kanal & AI vs İnsan CSAT raporu
POST /api/omnichannel/chats/{id}/send-csat   # Seçili sohbete manuel anket gönder
GET  /api/omnichannel/csat/rate/{survey_id}?score=5  # E-posta tek tık puanlama`
        }
      }
    ],
    troubleshooting: [
      { problem: "Sohbeti kapattım ama WhatsApp'a anket gitmedi", cause: "Aynı numaraya son 24 saat içinde anket gönderilmiş (Cooldown aktif) veya WhatsApp kanalı anket kanalları listesinde seçili değil.", solution: "Ayarlar → Omnichannel Memnuniyet Anketi → Anket Ayarları sekmesinden Cooldown süresini ve aktif kanalları kontrol edin." },
      { problem: "E-posta anketindeki puanlama linkleri açılmıyor", cause: "Genel URL (public_base_url) veya Nornia Connect alt alan adı tanımlı değil.", solution: "Nornia Connect tünelini aktif edin veya CSAT ayarlarında genel erişim adresinizi belirtin." }
    ],
    relatedPages: ["ortak-gelen-kutusu", "kanallar-crm-ve-dis-api", "rapor-anket"],
    relatedApis: ["GET /api/omnichannel/csat/stats", "POST /api/settings/omnichannel-csat", "POST /api/omnichannel/chats/{session_id}/send-csat"]
  },
  {
    id: "otel-ve-pms-yonetim-merkezi",
    number: "47",
    groupId: "yonetim",
    category: "Yönetim & Sistem Ayarları",
    title: "Otel & PMS Yönetim Merkezi (Check-In/Out, AI Uyandırma, Kat Hizmetleri, ElektraWeb & FIAS)",
    shortTitle: "Otel & PMS Merkezi",
    menuPath: "Yönetim & Ayarlar → Sistem Ayarları → Kanallar & Entegrasyon → Otel & PMS Yönetim Merkezi",
    pbxRoute: "/?tab=ayarlar&subtab=otel-pms",
    permissions: ["hotel_pms:read", "hotel_pms:write", "hotel_pms:delete"],
    badge: "Check-In/Out • *71-*74 • AI *55 Uyandırma • ElektraWeb • FIAS OPERA",
    readMinutes: 14,
    summary:
      "Otel ve hastaneler için Check-In/Check-Out hat açma-kapama, *78 kat hizmetleri, çok dilli uyandırma (*55), oda arası kısıtlama ve PMS (ElektraWeb, OPERA, Fidelio) entegrasyonunu yönetir.",
    screenshots: [
      { src: "/screenshots/otel-pms.jpg", caption: "Otel & PMS Yönetim Merkezi — Oda panosu, Check-In/Out, VIP & dil eşleştirme, kat hizmetleri (*71-*74) ve AI uyandırma", routeHint: "Yönetim & Ayarlar → Sistem Ayarları → Kanallar & Entegrasyon → Otel & PMS" }
    ],
    fieldTable: [
      { field: "Sekme 1: Oda Panosu (Check-In / Check-Out)", type: "Oda Kartları + Tek Tık İşlem", defaultVal: "Boş Oda = Dış Arama Kilitli", required: true, description: "Check-In ile odanın dış araması açılır ve misafir adı CallerID'ye yazılır. Check-Out ile dış arama kilitlenir (112 ve Resepsiyon hariç), uyandırmalar ve sesli mesajlar (voicemail) silinir, DND sıfırlanır, oda Kirli işaretlenir ve Folio hesabı çıkarılır." },
      { field: "Kat Hizmetleri (Housekeeping) Telefon Kodları", type: "Asterisk Dialplan (*71–*74)", defaultVal: "*71 Temiz, *72 Kirli, *73 Arıza, *74 Onaylı", required: false, description: "Kat görevlisi oda telefonundan kodu tuşladığında onay bip sesi alır; resepsiyon panosu ve bağlı PMS (ElektraWeb / FIAS) anlık güncellenir." },
      { field: "Sekme 2: AI Çok Dilli Uyandırma (*55 / *56)", type: "edge-tts (TR/EN/DE/RU/AR/FR) + AMI Originate", defaultVal: "2 Tekrar (5 dk) + Resepsiyon Alarmı", required: false, description: "Misafir oda telefonundan *55 + 4 haneli saat (örn. 0730) tuşlayarak veya resepsiyondan uyandırma kurar (*56 iptal eder). Saatinde misafirin kendi dilinde AI sesli uyandırma yapılır; yanıt alınmazsa 5 dk arayla tekrar dener ve hâlâ açılmazsa Resepsiyona kırmızı alarm düşer." },
      { field: "Oda-Arası Arama Kısıtlama & Aile Grubu", type: "ACL Politikası (block_room_to_room)", defaultVal: "Aktif (Aynı Aile Grubu Serbest)", required: false, description: "Misafir odalarının birbirini rahatsız etmesini engeller; aynı Aile/Grup koduna sahip bağlantılı odalar birbirini serbestçe arayabilir." },
      { field: "Sekme 3: Ücretlendirme & Folio (Call Accounting)", type: "Şehir İçi / GSM / Uluslararası + Minibar", defaultVal: "TRY / EUR / USD", required: false, description: "Oda dahililerinden yapılan tüm dış aramalar dakika tarifesine göre otomatik hesaplanıp oda foliosuna işlenir; Check-Out'ta toplam tutar PMS'e gönderilir." },
      { field: "Sekme 4: ElektraWeb / FIAS (OPERA & Fidelio) / Open PMS API", type: "REST Webhook + TCP/IP STX/ETX + X-PMS-API-Key", defaultVal: "FIAS Port 5008 (Sunucu/İstemci)", required: false, description: "ElektraWeb için REST Webhook, Oracle OPERA/Protel/Fidelio için canlı FIAS TCP/IP köprüsü (LS/LA/GI/GO/GC/RE/WR/WA/PS) ve Sedna/HMS/Mod Hotel için Open PMS API." }
    ],
    sections: [
      {
        heading: "1. Oda Telefonu Özellik Kodları (Asterisk Dialplan)",
        body: "Otel modülü aktif edildiğinde tüm oda dahilileri (IP telefon veya analog ATA gateway) aşağıdaki kısa kodları doğrudan tuşlayabilir:",
        codeBlock: {
          title: "Otel Oda Telefonu Kısa Kodları",
          lang: "text",
          code: `*71  -> Kat Hizmetleri: Oda Temiz (Hazır)
*72  -> Kat Hizmetleri: Oda Kirli (Temizlik Bekliyor)
*73  -> Kat Hizmetleri: Oda Arıza / Teknik Bakım Gerekli
*74  -> Kat Hizmetleri: Oda Kontrol Edildi (Onaylı)
*55  -> Uyandırma Kur (Bip sesinden sonra 4 hane saat: örn. 0730)
*56  -> Aktif Oda Uyandırmasını İptal Et`
        }
      },
      {
        heading: "2. FIAS (OPERA / Protel / Fidelio) & Open PMS REST API Örnekleri",
        body: "FIAS köprüsü hem TCP Sunucu (OPERA santrale bağlanır) hem TCP İstemci (santral OPERA IFC'ye bağlanır) modunu destekler. Yerel PMS yazılımları için ise X-PMS-API-Key başlığı ile doğrudan REST entegrasyonu kullanılabilir:",
        codeBlock: {
          title: "Open PMS REST API & FIAS Çerçeve Yapısı",
          lang: "bash",
          code: `# Open PMS REST Check-In (Sedna / HMS / Mod Hotel / Özel PMS)
curl -X POST https://<alt-alan-adiniz>.nornia.com.tr/api/pms/checkin \\
  -H "X-PMS-API-Key: <OPEN_API_KEY>" -H "Content-Type: application/json" \\
  -d '{"room_number":"304","guest_name":"Ahmet Yilmaz","guest_language":"tr","reservation_code":"RES-9921"}'

# Open PMS REST Check-Out & Folio
curl -X POST https://<alt-alan-adiniz>.nornia.com.tr/api/pms/checkout \\
  -H "X-PMS-API-Key: <OPEN_API_KEY>" -H "Content-Type: application/json" \\
  -d '{"room_number":"304"}'

# FIAS TCP/IP Desteklenen Çerçeveler (STX 0x02 ... ETX 0x03)
# GI|RN304|GNAhmet Yilmaz|GLTR|G#9921|   (Check-In)
# GO|RN304|                              (Check-Out)
# RE|RN304|RS2|                          (Kat Hizmetleri: 1=Kirli, 2=Temiz, 4=Onaylı, 5=Arıza)
# WR|RN304|TI0730|                       (Uyandırma Talebi)
# PS|RN304|TA1250|PT1|                   (Folio Ücret Aktarımı - Kuruş)`
        }
      }
    ],
    troubleshooting: [
      { problem: "Check-In yapılan odadan dış arama yapılamıyor", cause: "Check-In formunda 'Dış Arama Açık' kutusu işaretsiz bırakılmış veya santralde genel giden arama kuralı tanımlı değil.", solution: "Oda Panosu'ndan ilgili odanın 'Dış Arama Açık' rozetini kontrol edin; acil durum (112) ve resepsiyon aramaları her zaman serbesttir." },
      { problem: "FIAS bağlantısı 'Dinliyor' görünüyor ama OPERA bağlanmıyor", cause: "Sunucu güvenlik duvarında (UFW) 5008/TCP portu PMS sunucusunun IP adresine açılmamış.", solution: "FIAS TCP portunu (varsayılan 5008/TCP) yalnızca yerel ağdaki OPERA/Protel IFC sunucusunun IP adresine izin vererek açın." }
    ],
    relatedPages: ["kanallar-crm-ve-dis-api", "giden-arama-kurali", "dis-hat-tanimi"],
    relatedApis: ["POST /api/pms/checkin", "POST /api/pms/checkout", "POST /api/pms/housekeeping", "POST /api/pms/wakeup", "GET /api/pms/folio/{room_number}", "POST /api/pms/elektra/webhook"]
  },
  {
    id: "bakim-yedekleme-ve-kayit-saklama",
    number: "46",
    groupId: "yonetim",
    category: "Yönetim & Sistem Ayarları",
    title: "Tarih/Saat, Yedekleme, Geri Yükleme, Kayıt Saklama, UAT, Merkezi Hata Yönetimi & Versiyon",
    shortTitle: "Bakım, Yedek, Hata & Versiyon",
    menuPath: "Yönetim & Ayarlar → Sistem Ayarları → Bakım & Sistem (7 Alt Ekran)",
    pbxRoute: "/?tab=ayarlar&subtab=sistem-versiyonu",
    permissions: ["datetime_settings:write", "backup_restore:write", "restore_points:write", "recording_retention:write", "uat_qa_center:access", "error_center:read", "system_version:read"],
    badge: "NTP • Yedek • Snapshot • NAS/SFTP • UAT • Hata Merkezi",
    readMinutes: 10,
    summary:
      "Tarih/saat (NTP), tam sistem yedekleme ve geri yükleme, anlık geri yükleme noktaları, ses kayıt saklama alanları (Yerel/NFS/SMB/SFTP) ve sürüm günlüğünü içerir.",
    screenshots: [
      {
        src: "/screenshots/44-settings-retention.jpg",
        caption: "Kayıt & Saklama Sistemi — Depolama hedefi (Yerel / NAS / SMB / SFTP), disk doluluğu ve KVKK otomatik imha süresi",
        routeHint: "Sistem Ayarları → Kayıt & Saklama Sistemi"
      },
      {
        src: "/screenshots/tabs/settings/error-center.jpg",
        caption: "Merkezi Hata Yönetimi — Arayüz ve backend istisnalarının tek merkezde izlenmesi, yığın izi inceleme ve çözüm takibi",
        routeHint: "Sistem Ayarları → Merkezi Hata Yönetimi"
      }
    ],
    fieldTable: [
      { field: "Tarih, Saat Dilimi & NTP (datetime-settings)", type: "Timezone + NTP Sunucu", defaultVal: "Europe/Istanbul (UTC+3)", required: true, description: "CDR zaman damgaları, günlük 00:00 performans sıfırlaması ve mesai saatlerinin doğruluğu için kritik." },
      { field: "Sistem Yedekleme (backup-restore)", type: "PostgreSQL + Ayarlar + Asterisk + Anonslar", defaultVal: "İndirilebilir .tar.gz / Zamanlı", required: false, description: "Tek tıkla tam santral yedeği alır veya başka bir Nornia sunucusuna sorunsuz geri yükler." },
      { field: "Geri Yükleme Noktaları (restore-points)", type: "Hızlı Konfigürasyon Snapshot", defaultVal: "Anlık", required: false, description: "Büyük bir CallFlow veya kural değişikliği öncesinde anlık nokta oluşturup saniyeler içinde geri dönmenizi sağlar." },
      { field: "Kayıt & Saklama Sistemi (recording-retention)", type: "mount_path (NFS) / smb (Windows NAS) / sftp", defaultVal: "Yerel Disk + 365 Gün", required: false, description: "Ses kayıtlarını harici sunucuya otomatik senkronlar, disk dolmasını önler ve KVKK saklama süresi dolan kayıtları otomatik temizler." },
      { field: "Kabul Testi & QA Merkezi (uat-qa-center)", type: "Otomatik Doğrulama Paketi", defaultVal: "Canlı Senaryo Testi", required: false, description: "Kurulum sonrası SIP, ses akışı, kuyruk, AI ve izin politikalarının uçtan uca kabul testlerini çalıştırıp raporlar." },
      { field: "Merkezi Hata Yönetimi (error-center)", type: "Frontend + Backend Hata Toplayıcı", defaultVal: "Otomatik Kayıt & Çözüm Takibi", required: false, description: "Kullanıcı tarayıcılarında oluşan çalışma zamanı hatalarını (Error Boundary) ve sunucu API istisnalarını yığın izi, kullanıcı, URL ve tekrar sayısıyla tek tabloda toplar; çözülen kayıtları kapatmanıza olanak tanır." },
      { field: "Sistem Versiyonu & Günlük (version)", type: "Sürüm Kodu + Changelog", defaultVal: "Tek Tık Kopyala", required: false, description: "Yüklü Nornia sürümünü (v3.x.x), sürüm notlarını ve tek tıkla destek ekibiyle paylaşılabilir versiyon kodunu gösterir." }
    ],
    sections: [
      {
        heading: "1. Harici NAS / Windows File Server (SMB) Ses Kaydı Arşivleme",
        body: "Yüksek çağrı hacimli çağrı merkezlerinde yerel SSD'nin dolmaması için Kayıt & Saklama Sistemi'nden SMB veya SFTP seçip şirket NAS bilgilerini girin, 'Depolamayı Test Et' ile yeşil onay alın ve 'Şimdi Eşitle' ile arşivlemeyi başlatın."
      }
    ],
    troubleshooting: [
      { problem: "SMB/NAS bağlantısı testte hata veriyor", cause: "Paylaşım klasöründe yazma izni yok veya firewall 445/TCP portunu engelliyor.", solution: "NAS kullanıcısının hedef paylaşıma Read+Write yetkisi olduğunu ve santralden 445/TCP erişilebildiğini doğrulayın." }
    ],
    relatedPages: ["rapor-ses-kayitlari", "sistem-panosu-ve-saglik", "ai-konfigurasyon-asistani"],
    relatedApis: ["GET /api/version", "GET /api/system/overview"]
  },
  {
    id: "sistem-panosu-ve-saglik",
    number: "47",
    groupId: "yonetim",
    category: "Yönetim & Sistem Ayarları",
    title: "Sistem Panosu & Sağlık İzleme (CPU, RAM, Disk, Servisler & Ağ)",
    shortTitle: "Sistem Panosu & Sağlık",
    menuPath: "Yönetim & Ayarlar → Sistem Panosu & Sağlık",
    pbxRoute: "/?tab=sistem-durumu",
    permissions: ["system_status:access"],
    badge: "Donanım Telemetri • Servis Sağlığı • Uptime",
    readMinutes: 6,
    summary:
      "Sunucunun CPU, RAM, disk ve ağ kullanımını; Asterisk, PostgreSQL, Backend, AudioSocket, Nornia Connect ve Nginx servislerinin çalışma durumunu canlı gösterir.",
    screenshots: [
      {
        src: "/screenshots/01-system-status.jpg",
        caption: "Sistem Panosu & Sağlık — CPU/RAM/Disk metrikleri, LAN/WAN/FQDN özeti ve çekirdek servis durumları",
        routeHint: "Yönetim & Ayarlar → Sistem Panosu & Sağlık"
      }
    ],
    fieldTable: [
      { field: "CPU / RAM / Disk Kullanımı", type: "Canlı % Gösterge", defaultVal: "5 sn yenileme", required: false, description: "Disk %85 üzerine çıktığında sarı, %92 üzerine çıktığında kırmızı uyarı verir (ses kayıtlarını harici NAS'a taşıma sinyali)." },
      { field: "Çekirdek Servis Durumları & Derin Alarmlar", type: "Asterisk (asterisk.ctl) / PostgreSQL / Nginx / Fail2Ban / WireGuard / NTP", defaultVal: "Yeşil Çevrimiçi + Merkezi Panel Alarmı", required: false, description: "Yalnızca systemd process'ini değil gerçek asterisk.ctl soket erişimini ve tüm kritik PBX/ağ servislerini (Nginx, Fail2Ban, WireGuard, Chrony NTP, PostgreSQL) derinlemesine denetler; herhangi bir kesintide Merkezi Panel'e anlık alarm gönderir." },
      { field: "Ağ & FQDN Kimliği", type: "LAN IP / WAN IP / NAT / FQDN", defaultVal: "Canlı", required: false, description: "Santralin yerel IP'sini, dış IP'sini, aktif <ad>.nornia.com.tr adresini ve HW-ID bilgisini tek bakışta verir." }
    ],
    sections: [
      {
        heading: "1. Proaktif Kapasite Planlama Eşikleri",
        body: "Sağlıklı bir üretim santralinde ortalama CPU %60 altında, RAM %75 altında ve Disk kullanımı %80 altında tutulmalıdır. Disk %80'e yaklaşıyorsa Kayıt & Saklama Sistemi'nden otomatik saklama süresi veya harici NAS arşivleme etkinleştirilmelidir."
      },
      {
        heading: "2. Sunucu Yeniden Başlatmalarında Asterisk /run/asterisk Koruması (Self-Heal)",
        body: "Linux sunucularda /run dizini geçici bellek (tmpfs) üzerinde tutulduğu için yeniden başlatma sonrası /run/asterisk dizini kaybolursa Asterisk CLI soketi (asterisk.ctl) oluşmayabilir. Nornia; /etc/tmpfiles.d/asterisk.conf, systemd RuntimeDirectory=asterisk drop-in dosyası ve backend başlangıcındaki otomatik onarım (self-heal) katmanıyla bu sorunu kalıcı olarak engeller."
      }
    ],
    troubleshooting: [
      { problem: "Asterisk AMI veya asterisk.ctl durumu kırmızı görünüyor", cause: "Sunucu reboot sonrası /run/asterisk izinleri eksilmiş veya Asterisk servisi yeniden başlamış olabilir.", solution: "Nornia backend başlangıcında /run/asterisk dizinini otomatik onarır; manuel doğrulama için `systemctl status asterisk` ve `ls -la /run/asterisk/asterisk.ctl` kontrolü yapın." }
    ],
    relatedPages: ["sorun-inceleme-sip-debugger", "bakim-yedekleme-ve-kayit-saklama", "olay-gunlukleri"],
    relatedApis: ["GET /api/system/overview", "GET /api/v1/system/capacity"]
  },
  {
    id: "olay-gunlukleri",
    number: "48",
    groupId: "yonetim",
    category: "Yönetim & Sistem Ayarları",
    title: "Olay Günlükleri & Kurumsal Denetim İzi (Audit & Event Logs)",
    shortTitle: "Olay Günlükleri",
    menuPath: "Yönetim & Ayarlar → Olay Günlükleri",
    pbxRoute: "/?tab=event-logs",
    permissions: ["logs:access"],
    badge: "Kim / Ne Zaman / Hangi IP • Denetim İzi",
    readMinutes: 6,
    summary:
      "Yönetici değişikliklerini, giriş denemelerini, entegrasyon hatalarını ve kritik sistem olaylarını kullanıcı adı, IP adresi ve saat bilgisiyle kayıt altında tutar.",
    screenshots: [
      {
        src: "/screenshots/45-event-logs.jpg",
        caption: "Olay Günlükleri — Seviye/kaynak filtreleri, kullanıcı aksiyonları, gerçek IP adresi ve detay inceleme",
        routeHint: "Yönetim & Ayarlar → Olay Günlükleri"
      },
      {
        src: "/screenshots/tabs/deep/event-log-detail-modal.jpg",
        caption: "Olay Günlüğü Detay Penceresi — Uygulanan rapor filtreleri, Excel/CSV dışa aktarım özeti, ses kaydı dinleme bilgisi ve maskeli önce → sonra ayar farkları",
        routeHint: "Yönetim & Ayarlar → Olay Günlükleri → Detay"
      }
    ],
    fieldTable: [
      { field: "Kaynak & Seviye Filtresi", type: "INFO / WARNING / ERROR / SECURITY / AUDIT", defaultVal: "Tümü", required: false, description: "Yalnızca hata (PROCESS_ERROR) veya güvenlik olaylarını anında süzmenizi sağlar." },
      { field: "Zenginleştirilmiş Detay Modalı (Filtre, Export, Ses Erişimi & Önce → Sonra Diff)", type: "Yapılandırılmış Denetim Kartları", defaultVal: "Otomatik Yakalama", required: false, description: "Herhangi bir satırda 'Detay' butonuna tıklandığında: raporlarda uygulanan tüm filtreler (tarih, kuyruk, dahili, arama metni), dışa aktarılan Excel/CSV dosya adı ve satır sayısı, dinlenen/indirilen ses kaydı bilgisi ve yapılan konfigürasyon değişikliklerinin şifre/anahtarları maskelenmiş 'Önceki Değer → Yeni Değer' fark tablosu gösterilir." },
      { field: "Aktör & İstemci IP Adresi", type: "Kullanıcı + X-Forwarded-For IP", defaultVal: "Otomatik Middleware", required: false, description: "audit_client_ip_middleware sayesinde her değişikliğin hangi kullanıcı ve hangi dış/iç IP'den yapıldığı kayıt altındadır." },
      { field: "Arama & CSV Dışa Aktarım", type: "Metin Arama + Export", defaultVal: "Tarih Filtreli", required: false, description: "ISO 27001 ve KVKK denetimleri için log dökümü alınabilir." }
    ],
    sections: [
      {
        heading: "1. Güvenlik ve Uyumluluk Denetimi",
        body: "Bir ayar beklenmedik şekilde değiştiyse (örn. bir gelen arama kuralı veya kullanıcı yönlendirmesi) Olay Günlükleri ekranında ilgili kullanıcı veya kural adını aratarak değişikliği kimin, hangi saatte ve hangi IP'den yaptığını saniyeler içinde tespit edebilirsiniz."
      }
    ],
    troubleshooting: [
      { problem: "İstemci IP adresi hep 127.0.0.1 görünüyor", cause: "Önündeki özel reverse proxy X-Forwarded-For / X-Real-IP başlığını iletmiyor.", solution: "Standart Nornia Nginx yapılandırması bu başlıkları otomatik iletir; harici proxy kullanıyorsanız proxy_set_header X-Forwarded-For ekleyin." }
    ],
    relatedPages: ["guvenlik-kalkani", "sistem-panosu-ve-saglik", "sorun-inceleme-sip-debugger"],
    relatedApis: ["GET /api/system/overview"]
  },
  {
    id: "sorun-inceleme-sip-debugger",
    number: "49",
    groupId: "yonetim",
    category: "Yönetim & Sistem Ayarları",
    title: "Sorun İnceleme (Web sngrep, Dahili 360° Teşhis, SIP ALG/NAT, PCAP & Ping/Traceroute)",
    shortTitle: "Sorun İnceleme (SIP/Teşhis/PCAP)",
    menuPath: "Yönetim & Ayarlar → Sorun İnceleme",
    pbxRoute: "/?tab=troubleshooting",
    permissions: ["troubleshooting:access"],
    badge: "Ping • Traceroute • SIP Capture • sngrep • ALG/NAT • Dahili 360° Teşhis",
    readMinutes: 13,
    summary:
      "SSH açmadan web arayüzünden Ping, Traceroute, ham SIP paket yakalama (.pcap), Web sngrep akış diyagramı, otomatik SIP ALG / Çift NAT denetimi ve Dahili 360° Teşhis ('Dahili Neden Çalmıyor?' + Zil/Yankı Testi) araçlarıyla tüm ses ve bağlantı sorunlarını tek yerden incelemenizi sağlar.",
    screenshots: [
      { src: "/screenshots/tabs/troubleshooting/01-ping.jpg", caption: "Sekme 1: Ping — SIP Trunk ve uzak hedeflere ICMP gecikme (RTT), jitter (mdev) ve paket kaybı testi", routeHint: "Yönetim & Ayarlar → Sorun İnceleme → Ping" },
      { src: "/screenshots/tabs/troubleshooting/02-traceroute.jpg", caption: "Sekme 2: Traceroute — Operatör SBC veya uzak şubeye giden ağ yönlendirici (hop) rotası ve gecikme analizi", routeHint: "Yönetim & Ayarlar → Sorun İnceleme → Traceroute" },
      { src: "/screenshots/tabs/troubleshooting/03-sip-capture.jpg", caption: "Sekme 3: SIP Capture Yakalama — Canlı ham SIP paket tamponu, anlık görüntü ve Wireshark (.pcap) dışa aktarım", routeHint: "Yönetim & Ayarlar → Sorun İnceleme → SIP Capture Yakalama" },
      { src: "/screenshots/tabs/troubleshooting/04-sngrep.jpg", caption: "Sekme 4: Web sngrep — Canlı SIP diyalogları, çağrı akış diyagramı ve tek tık .PCAP indirme", routeHint: "Yönetim & Ayarlar → Sorun İnceleme → sngrep" },
      { src: "/screenshots/tabs/troubleshooting/05-alg-nat.jpg", caption: "Sekme 5: SIP ALG & NAT — Otomatik SIP ALG, çift NAT (Double-NAT) ve RTP port sağlığı denetimi", routeHint: "Yönetim & Ayarlar → Sorun İnceleme → SIP ALG & NAT" },
      { src: "/screenshots/tabs/troubleshooting/06-ext-diag.jpg", caption: "Sekme 6: Dahili 360° Teşhis — 'Dahili Neden Çalmıyor?' canlı cihaz/kuyruk/DND kontrolü ve Zil/Yankı testi", routeHint: "Yönetim & Ayarlar → Sorun İnceleme → Dahili Teşhis" }
    ],
    fieldTable: [
      { field: "Sekme 1: Ping (RTT, Jitter & Paket Kaybı)", type: "ICMP Kalite Testi", defaultVal: "Kayıtlı Trunklar Hazır", required: false, description: "Tanımlı SIP Trunk SBC'lerine, Nornia Connect Hub'a veya özel IP/alan adlarına 4/6/10 paketlik ping atar; paket kaybı, ortalama RTT, VoIP jitter (mdev) ve ham konsol çıktısını sunar." },
      { field: "Sekme 2: Traceroute (Ağ Rotası & Hop Analizi)", type: "Ağ Geçidi (Hop) İzi", defaultVal: "Maks. 15 Hop", required: false, description: "Santral ile operatör veya uzak şube arasındaki her yönlendiriciyi (hop) gecikme değerleriyle listeler; ICMP filtreli (`* * *`) veya dar boğaz oluşturan noktaları tespit eder." },
      { field: "Sekme 3: SIP Capture Yakalama & PCAP Arşivi", type: "Canlı Packet Sniffer", defaultVal: "Port 5060/5061/5160/8089", required: false, description: "Ham SIP paketlerini IP, port, metot (INVITE/REGISTER/OPTIONS/BYE/4xx-5xx) ve içerik bazında canlı filtreler; yakalanan akışı indirir veya sunucuya `.pcap` kaydı olarak arşivler." },
      { field: "Sekme 4: sngrep (Ladder Diyagram & .PCAP)", type: "Call-ID Bazlı Diyalog", defaultVal: "İstemci ↔ PBX ↔ Operatör", required: false, description: "SIP mesajlarını çağrı oturumlarına gruplar; İstemci, Santral PBX ve Dış Hat arasında görsel ok diyagramı, ham SIP/SDP inceleyici ve tek tık Wireshark/sngrep `.pcap` indirme sunar." },
      { field: "Sekme 5: Otomatik SIP ALG & Çift NAT (Double-NAT / CGNAT) Denetimi", type: "Tek Tık Başlık & Contact Analizi", defaultVal: "/diagnostics/alg-audit", required: false, description: "Yakalanan SIP INVITE/REGISTER başlıklarındaki Via, Contact ve SDP IP'lerini, aktif Asterisk PJSIP uç noktalarını ve sunucu NAT ayarını tarar. Kısmi SIP ALG bozulması, 5060 port yeniden yazma çakışması, CGNAT (100.64.x.x) ve Çift NAT bulgularını marka bazlı çözüm önerileriyle (FortiGate, MikroTik vb.) listeler." },
      { field: "Sekme 6: Dahili 360° Teşhis ('Dahili Neden Çalmıyor?') & Zil / Yankı / Uzaktan Yenileme", type: "Canlı Abone, Donanım & Tarayıcı Denetimi", defaultVal: "/extension-diagnostics", required: false, description: "Seçilen dahilinin hesap aktifliğini, aktif profil ve DND/yönlendirme kurallarını, bağlı tüm WebPhone/Runa Mobil/IP Telefon cihazlarını (IP, port, protokol, RTT ms, User-Agent), WebPhone ses donanımını (fiziksel/USB mikrofon ve hoparlör sayısı, tarayıcı izni, AudioContext, HTTPS), çoklu sekme çakışmasını (BroadcastChannel), PC saat sapmasını (Clock Skew), eski önbellek/çerez durumunu, son 30 dk USB kulaklık kopmalarını, WebRTC ICE/TURN medya yolunu, derin kuyruk analizini (Strateji, Penalty, ACW/Wrap-Up, Bugün RONA), Runa Mobil Push Token & sürümünü ve son 5 çağrının MOS/Jitter + tek tık `.zip` destek paketini tek ekranda özetler. Tek tıkla 'Zil Testi', '2 Yönlü Ses (Yankı) Testi' veya yalnızca Nornia önbelleğini temizleyen 'İstemciyi Uzaktan Yenile' komutu gönderilebilir." }
    ],
    sections: [
      {
        heading: "1. En Yaygın SIP Hata Kodlarını Hızlı Okuma Rehberi",
        body: "Web sngrep ekranında kırmızı görünen SIP hata kodlarının anlamları:",
        codeBlock: {
          title: "SIP Hata Kodları Hızlı Teşhis Tablosu",
          lang: "text",
          code: `401 / 407 Unauthorized   -> SIP şifresi yanlış (veya ilk challenge — 2. paket 200 OK ise normal)
403 Forbidden            -> Operatör CallerID'yi veya IP adresimizi reddetti
404 Not Found            -> Aranan DID veya dahili santralde tanımlı değil
480 / 486 Busy           -> Karşı taraf meşgul veya cihaz kayıtlı değil
488 Not Acceptable Here  -> Kodek uyuşmazlığı (Trunk'ta G.711 A-Law / alaw aktif olmalı)
503 Service Unavailable  -> Operatör hattı dolu veya erişilemiyor (Yedek Trunk devreye girer)`
        }
      },
      {
        heading: "2. Talep Anında (On-Demand) PJSIP Paket İzleme ve Log Koruması",
        body: "Asterisk konsolunda gereksiz OPTIONS/SIP paket akışı ve disk I/O oluşmaması için Nornia `pjsip set logger` özelliğini varsayılan olarak kapalı tutar; yalnızca Sorun İnceleme ekranında canlı yakalama başlatıldığında talep anında (on-demand) etkinleştirir ve yakalama durdurulduğunda otomatik kapatır."
      }
    ],
    troubleshooting: [
      { problem: "Canlı yakalamayı başlattım ama hiç paket görünmüyor", cause: "O esnada yeni SIP trafiği oluşmamış veya filtre kutusunda eski bir numara yazılı kalmış.", solution: "Arama filtresini temizleyin ve test amaçlı bir dahili veya dış arama gerçekleştirin." }
    ],
    relatedPages: ["dis-hat-tanimi", "santral-entegrasyonu-ve-nat", "rapor-voip-kalite-mos"],
    relatedApis: ["GET /api/sip-debugger/calls", "GET /api/sip-debugger/calls/{call_id}/pcap", "POST /api/sip-debugger/diagnostics/ping", "POST /api/sip-debugger/diagnostics/traceroute", "GET /api/sip-debugger/diagnostics/alg-audit", "GET /api/sip-debugger/extension-diagnostics", "POST /api/sip-debugger/extension-test-call", "POST /api/sip-debugger/extension-remote-refresh"]
  },
  {
    id: "guvenlik-kalkani",
    number: "50",
    groupId: "yonetim",
    category: "Yönetim & Sistem Ayarları",
    title: "Güvenlik Kalkanı (SIP Firewall, Fail2Ban, IP Yasaklama & Dolandırıcılık Koruması)",
    shortTitle: "Güvenlik Kalkanı",
    menuPath: "Yönetim & Ayarlar → Güvenlik Kalkanı",
    pbxRoute: "/?tab=security",
    permissions: ["security:read", "security:write", "security:delete"],
    badge: "Fail2Ban • Brute-Force • IP Whitelist • Anti-Fraud",
    readMinutes: 9,
    summary:
      "SIP şifre denemelerine, yetkisiz dış arama girişimlerine, ülke bazlı erişim kurallarına ve API saldırılarına karşı korumayı ve IP kara/beyaz listelerini yönetir.",
    screenshots: [
      {
        src: "/screenshots/47-security.jpg",
        caption: "Güvenlik Kalkanı — Engellenen saldırgan IP'ler, Beyaz Liste (Whitelist), SIP Brute-Force eşikleri ve canlı alarm akışı",
        routeHint: "Yönetim & Ayarlar → Güvenlik Kalkanı"
      }
    ],
    fieldTable: [
      { field: "Engellenen IP Listesi (Banned IPs)", type: "IPv4 + Neden + Süre + Kaldır", defaultVal: "Otomatik Fail2Ban", required: false, description: "Kısa sürede hatalı SIP REGISTER veya API/Web girişi yapan saldırgan IP'leri anında engeller; yanlışlıkla engellenen ofis IP'si tek tıkla açılabilir." },
      { field: "Güvenilir IP Beyaz Listesi (Whitelist)", type: "IPv4 / CIDR", defaultVal: "127.0.0.1 + Yerel LAN", required: false, description: "Merkez ofis, şubeler ve operatör SBC IP'lerini buraya ekleyerek hiçbir koşulda otomatik engellenmemelerini sağlarsınız." },
      { field: "Brute-Force & API Koruma Eşiği", type: "Hatalı Deneme / Dakika", defaultVal: "SIP: 5 deneme | API: 25 deneme/dk", required: false, description: "Eşik aşıldığında IP geçici veya kalıcı bloklanır ve Olay Günlükleri'ne SECURITY kaydı düşer." },
      { field: "Uluslararası Arama & Toll-Fraud Kalkanı", type: "Otomatik Engel", defaultVal: "Aktif", required: false, description: "Yetkisiz yüksek tarifeli (premium) ülke aramalarını anında bloke eder." },
      { field: "Ülke (GeoIP) & User-Agent Filtresi", type: "Politika", defaultVal: "sipvicious / friendly-scanner engelli", required: false, description: "Bilinen SIP saldırı araçlarının imzalarını paket seviyesinde düşürür." }
    ],
    sections: [
      {
        heading: "1. Üretim Santrali Güvenlik Kontrol Listesi",
        body: "Santralinizi canlıya alırken şu 5 güvenlik adımını mutlaka tamamlayın:",
        steps: [
          "Ofisinizin statik dış IP'sini ve SIP Trunk operatör SBC IP'lerini Güvenlik Kalkanı → Beyaz Liste'ye ekleyin.",
          "Dışarıya port açmak yerine Nornia Connect (Sıfır-Port Bulut Köprüsü) kullanarak 5060/8000 portlarını internete tamamen kapatın.",
          "Yönetici hesaplarında Sistem Ayarları / Kullanıcı Kartı üzerinden 2FA (Google Authenticator / E-Posta / WhatsApp OTP) zorunlu yapın.",
          "Abone Gruplarında 'Uluslararası Arama' yetkisini yalnızca gerekli yöneticilere tanımlayın ve PIN koruması ekleyin.",
          "Dış API anahtarlarında mutlaka IP Beyaz Liste (Whitelist) ve sadece gerekli en dar Scope yetkilerini kullanın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Ofisteki tüm IP telefonlar bir anda bağlantıyı kaybetti", cause: "Ofis içinde şifresi yanlış girilmiş tek bir telefon arka arkaya 401 alarak ortak ofis NAT IP'sini Fail2Ban'a düşürmüş olabilir.", solution: "Güvenlik Kalkanı → Engellenen IP'ler listesinden ofis IP'nizin engelini kaldırın, ofis IP'nizi Beyaz Liste'ye ekleyin ve hatalı şifreli cihazı düzeltin." }
    ],
    relatedPages: ["olay-gunlukleri", "sorun-inceleme-sip-debugger", "numara-engelleme", "roller-kvkk-ve-ldap"],
    relatedApis: ["GET /api/reports/enterprise/blacklist-security", "GET /api/v1/blacklist"]
  }
];
