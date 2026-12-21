// Temsilci Çağrı Paneli (Agent Workspace) — Son Kullanıcı & Temsilci Rehberi (Tek Eğitim Kılavuzu + 11 Ayrı Sayfa)
export const CHAPTERS_TEMSILCI_PANELI = [
  {
    id: "temsilci-cagri-paneli-kilavuzu",
    number: "05",
    groupId: "temsilci-paneli",
    category: "Temsilci Çağrı Paneli (Kullanıcı Rehberi)",
    title: "Temsilci Çağrı Paneli & Profil Ayarları (Standart Kullanıcı Eğitim Kılavuzu)",
    shortTitle: "Temsilci Çağrı Paneli",
    menuPath: "Sağ Üst Avatar Menüsü (Profil Ayarları) + Temsilci Çağrı Paneli (10 Sekme)",
    pbxRoute: "/?tab=cagri-merkezi",
    permissions: ["call_panel:access", "Tüm standart kullanıcı & temsilci yetkileri"],
    badge: "Tek PDF Eğitim Kılavuzu • 12 Bölüm",
    readMinutes: 65,
    isCompositeGuide: true,
    compositePdfFilename: "nornia-temsilci-cagri-paneli-egitim-kilavuzu.pdf",
    compositeChapterIds: [
      "kisisel-profil-ve-ust-cubuk",
      "temsilci-cagri-paneli",
      "cagri-paneli-pano",
      "cagri-paneli-web-telefon-aktif-cagri",
      "cagri-paneli-temsilciler",
      "cagri-paneli-hizli-arama",
      "cagri-paneli-kayip-cagri",
      "cagri-paneli-rehber",
      "cagri-paneli-cagri-gecmisi",
      "cagri-paneli-sesli-posta",
      "cagri-paneli-sohbet",
      "cagri-paneli-masa-telefonum"
    ],
    summary:
      "Çağrı merkezi temsilcileri ve ofis çalışanları için hazırlanmış tek parça kullanım rehberi. Profil ayarları, oturum/mola kullanımı ve çağrı panelindeki tüm sekmeleri tek PDF olarak indirilebilir.",
    prerequisites: [
      "Bu kılavuz yeni işe başlayan tüm temsilciler ve standart santral kullanıcılarına tek PDF dosyası olarak dağıtılabilir.",
      "İçindeki 12 bölümün her biri gerçek canlı santral ekran görüntüleri, tüm aktif görüşme/transfer/konferans ekranları ve adım adım kullanım yönergeleriyle eksiksiz birleştirilmiştir."
    ],
    screenshots: [],
    fieldTable: [],
    sections: [],
    troubleshooting: [],
    relatedPages: ["masaustu-mobil-ve-webphone", "kisisel-profil-ve-ust-cubuk", "temsilci-cagri-paneli"],
    relatedApis: ["GET /api/auth/me", "POST /api/agent/status", "POST /api/v1/calls/originate"]
  },
  {
    id: "temsilci-cagri-paneli",
    number: "04",
    groupId: "temsilci-paneli",
    category: "Temsilci Çağrı Paneli",
    title: "Temsilci Çağrı Paneli: Genel Bakış, Oturum Giriş/Çıkış & Mola Yönetimi",
    shortTitle: "Oturum & Mola Yönetimi",
    menuPath: "Temsilci Çağrı Paneli → Sol Alt 'Temsilci Oturumu' Kartı",
    pbxRoute: "/?tab=cagri-merkezi",
    permissions: ["call_panel:access", "call_panel:tab_dashboard", "call_panel:tab_webphone"],
    badge: "Temsilci Rehberi 1/11 • Login • Mola & Onay",
    readMinutes: 9,
    summary:
      "Temsilcilerin gün boyu kullandığı çalışma ekranına giriş rehberi. Kuyruk oturumu açma, müsait/mola geçişleri, mola sayacı ve süpervizör mola onayı adımlarını açıklar.",
    prerequisites: [
      "Kullanıcı hesabınıza bir dahili numara atanmış ve rolünüzde 'call_panel:access' yetkisi aktif olmalıdır.",
      "Tarayıcıda mikrofon izni verilmiş ve Web Telefon sekmesindeki 'WEB TELEFON HAZIR' durumunun (veya başka bir ekrandayken sağ alttaki 'Web Telefon (Dahili)' kısayolunun) yeşil (Çevrimiçi) olduğu doğrulanmış olmalıdır."
    ],
    screenshots: [
      {
        src: "/screenshots/tabs/call-panel/active/01-session-mola-dropdown.jpg",
        caption: "Temsilci Çağrı Paneli — Sol menü 10 sekme ve 'Temsilci Oturumu' kartında Mola Durumları (Yemek, İhtiyaç, Eğitim, Toplantı) açılır menüsü",
        routeHint: "Temsilci Çağrı Paneli → Temsilci Oturumu → Mola Durumları"
      }
    ],
    fieldTable: [
      { field: "Sistem Girişi Yap / Çıkış Yap (Kuyruk Login/Logout)", type: "Tek Tık Oturum Anahtarı", defaultVal: "Kuyruğa Atanmış Kullanıcılar", required: true, description: "Mesai başlangıcında 'Sistem Girişi Yap' butonuna basıldığında temsilci üye olduğu ACD kuyruklarına dahil olur ve çağrı almaya başlar. Starter paketinde veya hiçbir ACD kuyruğuna atanmamış standart ofis abonelerinde bu oturum/mola çubuğu otomatik gizlenir ve ekran sade 'Web Telefon' adıyla açılır." },
      { field: "Müsait (Available) Durumu", type: "Yeşil Durum Rozeti", defaultVal: "Kuyruk Aktif", required: false, description: "Kuyruk çağrılarının otomatik olarak bu temsilciye yönlendirildiği aktif çalışma durumudur." },
      { field: "Mola Durumları (Yemek / İhtiyaç / Eğitim / Toplantı)", type: "Açılır Menü + Canlı Kronometre", defaultVal: "agent_break_logs", required: false, description: "Mola seçildiğinde kuyruk çağrıları anında duraklatılır (Queue Pause), canlı mola sayacı başlar ve süre saniye hassasiyetinde puantaja işlenir." },
      { field: "Kuyruk Eşzamanlı Mola Limiti & Süpervizör Onay Talebi", type: "Otomatik Kota + İstek Modalı", defaultVal: "Kuyruk Bazlı", required: false, description: "Kuyrukta izin verilen maksimum kişi sayısı halihazırda moladaysa sistem molayı engeller; temsilci açıklama yazarak 'Süpervizörden Mola Onayı İste' talebi gönderebilir." },
      { field: "Çağrı Sonrası İşlem (ACW) Geri Sayımı", type: "Otomatik Wrap-Up", defaultVal: "Kuyruk ACW Süresi (Birebir)", required: false, description: "Kuyruk çağrısı bittiğinde temsilciyi kuyrukta tanımlı tam ACW süresi boyunca (örn. 5 sn, 15 sn, 30 sn) meşgul tutarak çok satırlı not ve sonuç kodu girmesine imkan tanır; süre bitince otomatik Müsait'e döner." },
      { field: "Çağrı Kaçırıldığında Otomatik Mola (RONA Auto-Pause)", type: "Otomatik Kuyruk Koruması", defaultVal: "Kuyruk Ayarlı", required: false, description: "Kuyrukta 'Çağrı kaçırıldığında otomatik molaya geç' aktifse, temsilci çalan kuyruk çağrısını yanıtlamadığında veya reddettiğinde (PJSIP ve Local kanal dahil) sistem temsilciyi otomatik tanımlı mola durumuna geçirir ve süpervizörü bilgilendirir." }
    ],
    editFormSections: [
      {
        level: 3,
        tabTitle: "Molada Görünümü: Canlı Mola Kronometresi & 'Molayı Bitir (Müsait)'",
        badge: "Temsilci Oturumu → Molada",
        screenshot: { src: "/screenshots/tabs/call-panel/active/01b-session-molada-sayac.jpg", caption: "Temsilci Oturumu — Aktif mola (Yemek Molası) canlı geçen süre sayacı ve tek tıkla Müsait'e dönüş butonu", routeHint: "Temsilci Çağrı Paneli → Temsilci Oturumu (Molada)" },
        description: "Mola seçildiğinde sol alttaki Temsilci Oturumu kartı mola rengine döner, geçen süreyi saniye saniye sayar ve günlük mola limiti aşılırsa uyarı gösterir.",
        fields: [
          { name: "Canlı Mola Kronometresi & 'Müsait Durumuna Dön'", type: "MM:SS Sayaç + Tek Tık", defaultVal: "Canlı", required: false, effect: "Butona basıldığında mola oturumu kapatılır, süre PostgreSQL agent_break_logs tablosuna kaydedilir ve kuyruk çağrıları yeniden başlar." },
          { name: "10 Sekmeli Çalışma Alanı Hızlı Haritası", type: "Pano • Web Telefon • Temsilciler • Hızlı Arama • Kayıp Çağrı • Rehber • Çağrı Geçmişi • Sesli Posta • Sohbet • Masa Telefonum", defaultVal: "Granüler Rol Yetkili", required: false, effect: "Sol menüdeki her sekme bu kılavuzda kendine ait ayrı bir sayfada en ince detayına kadar anlatılmıştır." }
        ]
      }
    ],
    sections: [
      {
        heading: "1. Bir Temsilcinin Örnek Günlük Çalışma Akışı",
        body: "Sabah oturum açmaktan akşam çıkış yapmaya kadar tüm adımlar tek ekranda ilerler:",
        steps: [
          "Sisteme giriş yapın, Web Telefon durumunun yeşil ('WEB TELEFON HAZIR') olduğunu doğrulayın ve sol alttan 'Sistem Girişi Yap' butonuna tıklayın (giriş anında ve mola dönüşünde SIP/WebRTC kaydı otomatik tazelenir).",
          "Gelen çağrıları 'Web Telefon' sekmesindeki ortalı Yanıtla/Reddet ekranından yanıtlayın; başka bir ekrandaysanız sağ altta otomatik beliren yüzen Web Telefon kısayolundan tek tıkla cevaplayın.",
          "Çağrı bitiminde ACW süresinde tam yükseklik çok satırlı not alanı ve sonuç kodunu kaydedin.",
          "Molaya çıkarken 'Mola Durumları' menüsünden uygun mola nedenini (Yemek, İhtiyaç vb.) seçin; dönüşte 'Müsait'e geçin.",
          "Kayıp Çağrı ve Sesli Posta sekmelerindeki kırmızı bildirim rozetlerini kontrol edip bekleyen müşterilere geri dönüş yapın.",
          "Mesai bitiminde 'Çıkış Yap' ile kuyruk oturumunu (Asterisk QueuePause senkronlu) kapatın ve sağ üst Avatar menüsünden güvenli çıkış yapın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Mola seçtiğimde 'Kuyruk mola kotası dolu' uyarısı çıkıyor", cause: "Bağlı olduğunuz kuyrukta aynı anda molada olabilecek maksimum kişi sayısına ulaşılmış.", solution: "Açılan kutucuğa kısa mazeretinizi yazıp 'Süpervizörden Onay İste' butonuna basın; süpervizör onayladığında molanız otomatik başlar." },
      { problem: "Sol menüde bazı sekmeler (örn. Masa Telefonum veya Temsilciler) görünmüyor", cause: "Rol ayarınızda ilgili call_panel:tab_* yetkisi kapalı.", solution: "Sistem yöneticinizden Sistem Ayarları → Roller ekranından ilgili sekme yetkisini açmasını isteyin." }
    ],
    relatedPages: [
      "cagri-paneli-pano",
      "cagri-paneli-web-telefon-aktif-cagri",
      "cagri-paneli-temsilciler",
      "cagri-paneli-hizli-arama",
      "cagri-paneli-kayip-cagri",
      "cagri-paneli-rehber",
      "cagri-paneli-cagri-gecmisi",
      "cagri-paneli-sesli-posta",
      "cagri-paneli-sohbet",
      "cagri-paneli-masa-telefonum",
      "kisisel-profil-ve-ust-cubuk"
    ],
    relatedApis: ["POST /api/agent/status", "GET /api/agent/stats", "POST /api/v1/extensions/{extension}/status"]
  },
  {
    id: "cagri-paneli-pano",
    number: "05",
    groupId: "temsilci-paneli",
    category: "Temsilci Çağrı Paneli",
    title: "Çağrı Paneli — Sekme 1: Pano (Günlük Performans & Mola Sayaçları)",
    shortTitle: "1. Pano (Performans)",
    menuPath: "Temsilci Çağrı Paneli → Pano",
    pbxRoute: "/?tab=cagri-merkezi",
    permissions: ["call_panel:tab_dashboard"],
    badge: "Temsilci Rehberi 2/11 • 00:00 Sıfırlama",
    readMinutes: 5,
    summary:
      "Temsilcinin gün içindeki gelen, giden ve cevapsız çağrı sayılarını, yön dağılımını ve kullandığı mola sürelerini saatlik olarak takip ettiği kişisel özet ekranı.",
    screenshots: [
      {
        src: "/screenshots/tabs/call-panel/01-pano.jpg",
        caption: "Temsilci Çağrı Paneli → Sekme 1: Pano — Bugünkü çağrı dağılımı, mola süreleri ve gün içi mola hareketleri",
        routeHint: "Temsilci Çağrı Paneli → Pano"
      }
    ],
    fieldTable: [
      { field: "Günlük Çağrı Sayaçları (Gelen / Giden / Cevapsız)", type: "Canlı KPI Kartları", defaultVal: "00:00 UTC+3 Sıfırlama", required: false, description: "Her gece Türkiye saati 00:00:00 itibarıyla otomatik sıfırlanarak yalnızca bugünkü kişisel trafiğinizi gösterir." },
      { field: "Çağrı Dağılımı Grafiği", type: "Gelen / Giden / Kaçan %", defaultVal: "Canlı", required: false, description: "Gün içinde cevapladığınız ve kaçırdığınız çağrı dengesini görselleştirir." },
      { field: "Mola Dağılımı & Süreler", type: "Yemek / İhtiyaç / Eğitim / Toplantı (dk)", defaultVal: "agent_break_logs", required: false, description: "Her mola türünde bugün toplam kaç dakika harcadığınızı ve günlük limite ne kadar yaklaştığınızı gösterir." },
      { field: "Bugünkü Mola Hareketleri", type: "Başlangıç / Bitiş / Süre Listesi", defaultVal: "Kronolojik", required: false, description: "Gün içinde hangi saatte hangi molaya çıkıp döndüğünüzü şeffaf biçimde listeler." }
    ],
    sections: [
      {
        heading: "1. Günlük Hedef ve Mola Bütçesi Takibi",
        body: "Temsilciler süpervizöre sormadan gün içinde kaç çağrı karşıladıklarını ve ne kadar mola hakları kaldığını bu sekmeden anlık olarak takip edebilir.",
        steps: [
          "Sol menüden 'Pano' sekmesine tıklayın.",
          "Mola Dağılımı kartından Yemek ve İhtiyaç molası toplam sürenizi kontrol edin."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Dünkü çağrı sayıları hala görünüyor mu?", cause: "Hayır — sayaçlar her gece 00:00 Türkiye saatinde (UTC+3) otomatik sıfırlanır.", solution: "Geçmiş günlerin dökümü için 'Çağrı Geçmişi' sekmesini kullanın." }
    ],
    relatedPages: ["temsilci-cagri-paneli", "cagri-paneli-cagri-gecmisi", "rapor-mola-puantaj"],
    relatedApis: ["GET /api/agent/stats"]
  },
  {
    id: "cagri-paneli-web-telefon-aktif-cagri",
    number: "06",
    groupId: "temsilci-paneli",
    category: "Temsilci Çağrı Paneli",
    title: "Çağrı Paneli — Sekme 2: Web Telefon & Tüm Aktif Çağrı Ekranları",
    shortTitle: "2. Web Telefon & Aktif Çağrı",
    menuPath: "Temsilci Çağrı Paneli → Web Telefon",
    pbxRoute: "/?tab=cagri-merkezi",
    permissions: [
      "call_panel:tab_webphone",
      "call_panel:webphone_transfer",
      "call_panel:webphone_conference",
      "call_panel:webphone_reject",
      "call_panel:call_flip",
      "call_panel:cti_screen_pop",
      "call_panel:live_translation",
      "call_panel:ai_note_assistant",
      "voice_biometrics:read",
      "voice_biometrics:write"
    ],
    badge: "Temsilci Rehberi 3/11 • Gelen • Aktif • Ses İzi • Dinamik ACW",
    readMinutes: 18,
    summary:
      "Tarayıcı üzerinden arama yapma, çağrı karşılama, bekletme, aktarma, 3'lü konferans, DTMF tuşlama, canlı çeviri, ses biyometrisi ve görüşme sonrası not (ACW) kullanımını anlatır.",
    screenshots: [
      {
        src: "/screenshots/tabs/call-panel/02-webphone.jpg",
        caption: "Web Telefon Boşta (Idle) Görünümü — Tuş takımı, Web Telefon Hazır durumu, Son Görüşmeler ve Hızlı Rehber & Dahililer",
        routeHint: "Temsilci Çağrı Paneli → Web Telefon (Boşta)"
      }
    ],
    fieldTable: [
      { field: "1. Tuş Takımı (Dialpad), Son Görüşmeler & Hızlı Rehber (Yalnızca Boşta / Idle Modda)", type: "Klavye + Fare + Otomatik Temizleme", defaultVal: "Saf Bekleme Görünümü", required: false, description: "Sol Tuş Takımı ile sağdaki 'Son Görüşmeler' (konuşma süresi tek satır rozetinde '1 dk 9 sn' formatında) ve 'Hızlı Rehber & Dahililer' yalnızca Web Telefon boşta (Idle) modundayken gösterilir. Gelen çağrı (Ringing) ve aktif görüşme (InCall) başladığında sol tuş takımı da otomatik gizlenerek çalışma alanına tam genişlik kazandırılır; çağrı sonlandığında (siz veya karşı taraf kapatsın) arama kutusundaki numara/tuşlar otomatik temizlenir." },
      { field: "2. Arayan Kimliği, Kuyruk Rozeti & Hızlı Aksiyonlar (Rehbere Ekle • 360° Kart Alt+C • CRM Aç)", type: "Tekil Kuyruk Rozeti + Aksiyonlar", defaultVal: "Otomatik Eşleşme", required: false, description: "Kuyruktan gelen çağrılarda kuyruk adı üst rozette tek sefer ('Kuyruk: <ad>') gösterilir. Numara rehberde yoksa 'Rehbere Ekle', kayıtlıysa '360° Kart (Alt+C)' ve CTI tanımlıysa 'Müşteri CRM Aç (2. Sekme)' butonları numaranın yanında sunulur." },
      { field: "3. Canlı Süre Sayacı, Birincil 'Sonlandır' & Etiketli Kontrol Kutuları", type: "İkon + Türkçe Etiketli Aksiyonlar", defaultVal: "Aktif Çağrı Başlığı", required: false, description: "Aktif görüşmede üst başlıkta belirgin canlı süre sayacı (MM:SS) ve kırmızı 'Sonlandır' butonu yer alır. Altındaki şeritte her biri tema uyumlu ikon + kısa Türkçe etiketli kutularla Sessiz, Beklet, AI Gürültü, KVKK, Cihaz Değiş, Transfer, Konferans, Tuşlar (DTMF), 2. Hat, Çeviri/Not ve (santralde açıksa) Ses İzi kontrolleri sunulur." },
      { field: "4. Sessize Al (Sessiz) & Beklemeye Al (Beklet / MOH)", type: "Kontrol Kutusu 1 & 2", defaultVal: "Tek Tık", required: false, description: "Sessiz yalnızca kendi mikrofonunuzu kapatır (kırmızı olur); Beklet müşteriye santralin kurumsal bekleme müziğini (MOH) dinletir (sarı olur)." },
      { field: "5. Canlı AI Gürültü Engelleme (AI Gürültü — Sparkles)", type: "Kontrol Kutusu 3", defaultVal: "Yapay Zeka (RNNoise)", required: false, description: "Görüşmeyi kesmeden tek tıkla 'AI Ultra → AI Dengeli (RNNoise) → Standart → Filtre Yok' modları arasında canlı geçiş yapar." },
      { field: "6. KVKK & Kredi Kartı Ses Kaydı Duraklat (*9 — KVKK)", type: "Kontrol Kutusu 4", defaultVal: "call_panel:pause_recording", required: false, description: "Müşteri kredi kartı numarası, CVV veya gizli şifre paylaşırken Asterisk MixMonitor ses kaydını duraklatır (sarı yanıp söner); bilgi bitince tekrar basılarak kayıt sürdürülür." },
      { field: "7. Cihaz Değiştir / Call Flip (*11 — Cihaz Değiş)", type: "Kontrol Kutusu 5", defaultVal: "call_panel:call_flip", required: false, description: "Aktif görüşmeyi kapatmadan aynı kullanıcıya kayıtlı tüm diğer cihazları (IP masa telefonu, RUNA masaüstü, mobil uygulama) çaldırır; hangisinden açarsanız görüşme kesintisiz oraya geçer. Dahili bilgisi hem kullanıcı profilinden hem de aktif WebPhone oturumundan otomatik çözümlenir." },
      { field: "8. Tema Uyumlu Transfer (Kör & Danışmalı), 3'lü Konferans & 2. Hat", type: "Kontrol Kutusu 6, 7 & 9", defaultVal: "Dinamik Tema + Çoklu Hat", required: false, description: "Kör Transfer, Danışmalı Transfer, 3'lü Konferans ve 2. Hat butonları ile açılır panelleri seçili kurumsal tema rengine otomatik uyar." },
      { field: "9. Kompakt Açılır 'Tuşlar' (DTMF / IVR) & Çift Taraflı Duyulabilir DTMF", type: "Kontrol Kutusu 8 • Popover", defaultVal: "RFC 4733 + SIP INFO + Inband", required: false, description: "Aktif görüşmede sol dialpad yerine üst şeritteki kompakt 'Tuşlar' açılır tuş takımı kullanılır. Her tuşlamada temsilciye lokal tuş tonu çalınır; karşı tarafa RFC 4733 + SIP INFO (dtmf_mode=auto) + AI gürültü filtresi sonrası akustik DTMF tonu eşzamanlı gönderilir. Tuşlanan rakamlar arama kutusuna eklenmez ve çağrı bitince temizlenir." },
      { field: "10. Geniş Canlı Çeviri Popup Penceresi, − / + Punto, Oto Çeviri, Ayar Çarkı & KVKK Şeridi", type: "92vh Geniş Popup + 9 Dil + Realtime WS", defaultVal: "EN/DE/RU/AR/FR/ES/IT/NL ↔ TR", required: false, description: "Aktif görüşmede 'Çeviri' butonuna basıldığında dar alt kutu yerine ekranı kaplayan geniş Canlı Çeviri popup penceresi açılır. En üst şeritte ekrandan çıkmadan Sessiz, Beklet, KVKK (Ses Kaydını Duraklat/Devam Ettir) ve Kapat butonları; tek satırlı sade başlıkta canlı durum, 'Oto Çeviri' aç/kapa, 5–24 px arası '− / +' metin boyutu ve tüm detaylı ayarları (Dil, Müşteri Sesi, Çıkış Hedefi, Konuşma Ritmi, Yazarak Seslendir, Temizle) toplayan Çark (⚙) menüsü yer alır. Yukarı kaydırıp okurken yeni mesajlarla ekranın kaçmasını engelleyen akıllı kaydırma kilidi bulunur." },
      { field: "10b. Otomatik Müşteri Dili Bilgilendirme Anonsu & 3 Modlu Türkçe Sesli Dinleme", type: "9 Dil Anons + Orijinal / +TR / Sadece TR", defaultVal: "Full-Duplex + Yankı Kilidi", required: false, description: "Temsilci çeviriyi açtığında sistem arayanın konuştuğu dilde 'Bu çağrıda yapay zeka destekli canlı çeviri yapılmaktadır. Anlayışınız için teşekkür ederiz.' anonsunu çağrı başına bir kez otomatik seslendirir (sohbet akışında onay kartı ve 'Tekrar Oku' butonu oluşur). Temsilci ⚙ Çeviri Ayarları içinden yabancı dildeki müşteriyi kulaklığında 'Orijinal' (yalnızca metin), 'Orijinal + TR' (yabancı ses %25 kısık + Türkçe sesli çeviri) veya 'Sadece TR' (yabancı ses susturulur, yalnızca Türkçe sesli çeviri) modlarından biriyle dinleyebilir; tüm modlarda yazılı akış devam eder ve her müşteri balonunda 'TR Dinle' butonu bulunur." },
      { field: "10c. Realtime WebSocket Kelime Kelime Canlı Akış & Otomatik Klasik Mod Yedeği", type: "16 kHz PCM16 WebSocket Streaming", defaultVal: "ElevenLabs Scribe v2 / Deepgram Nova-3", required: false, description: "Sistem Ayarları → Canlı Çeviri Ayarları ekranından 'Realtime Canlı Akış (WebSocket)' seçildiğinde hem müşteri hem temsilci konuşmaları cümle bitmesini beklemeden ekranda kelime kelime canlı taslak balonu olarak akar ve cümle tamamlandığı an (~0,8–1,2 sn) sesli çeviri karşı tarafa iletilir. Olası bağlantı kesintisinde görüşme kopmadan sistem otomatik olarak Klasik (Cümle Bazlı) Moda geçer." },
      { field: "11. Biyometrik Ses İzi Kayıt & Canlı Akustik Doğrulama ('Ses İzi' Butonu)", type: "Kontrol Kutusu 11 • 3 sn WebAudio DSP", defaultVal: "voice_biometrics:read/write", required: false, description: "Santralde Biyometrik Ses Analizi açık olduğunda aktif görüşmede görünür. Müşterinin canlı WebRTC ses akışından görüşmeyi kesmeden 3 saniyelik konuşma örneği (VAD ile sessizlikler elenerek) alır, 48 boyutlu Mel-band akustik konuşmacı vektörü (EMB_V1) kaydeder veya kayıtlı ses iziyle Cosine Similarity + sentetik/deepfake risk analizi yaparak anlık 'Doğrulandı %' / 'Düşük Eşleşme' / 'Risk!' sonucu gösterir." },
      { field: "12. Dinamik / Akıllı ACW, Zorunlu Sonuç Kodu & Hızlı Geri Arama Planlama", type: "Kullanıcı Etkileşimli ACW Kilidi", defaultVal: "12 sn Hareketsizlik / 90 sn Tavan", required: false, description: "Çağrı Sonrası İşlem (ACW) yalnızca ana Web Telefon ekranında gösterilir (sol oturum kartı altında mükerrer kutu açılmaz). Temsilci hiçbir şeye tıklamazsa sayaç normal geri sayıp otomatik Müsait duruma geçer; yalnızca not kutusuna tıklandığında/yazıldığında, sonuç kodu seçildiğinde, geri arama planlandığında, sesli dikte veya manuel 'AI Not Çıkar' tetiklendiğinde Akıllı ACW bekletmesi devreye girer." },
      { field: "13. Süpervizör Sessiz 'Yardım İste' (Raise Hand / SOS)", type: "Aktif Çağrı Kontrolü • Canlı Alarm", defaultVal: "Tek Tık Dinle / Sufle / Devral", required: false, description: "Temsilci zorlu, gergin veya yetki onayı gerektiren bir görüşmede müşteriye belli etmeden üst şeritteki 'Yardım İste' butonuna basar. Süpervizör ve yöneticilerin ekranında sesli/görsel anlık alarm açılır; tek tıkla Dinle (Listen), yalnızca temsilciye fısıldama (Sufle/Whisper), görüşmeye katılma (Devral/Barge) veya 'Çözüldü' yapılabilir." },
      { field: "14. Google Meet Tarzı Her Zaman Üstte (Document PiP) Yüzen Mini Web Telefon", type: "Always-on-Top PiP + Dikey Genişleyen Çeviri", defaultVal: "Farklı Sekme / Uygulamada Otomatik", required: false, description: "Temsilci aktif görüşmedeyken başka bir tarayıcı sekmesine veya CRM/ERP/Excel gibi farklı bir masaüstü uygulamasına geçtiğinde mini Web Telefon tüm pencerelerin üstünde sabit pencere (Document Picture-in-Picture) olarak otomatik açılır; ana sekmeye dönüldüğünde kendiliğinden kapanır. İçinde Arayan, canlı süre, Sessiz, Beklet, KVKK (Ses Kaydı), Tuşlar (DTMF), Çeviri, Kapat ve 'Ana Sekme' kontrolleri bulunur; 'Çeviri' butonuna basıldığında pencere yukarı doğru dikey genişleyerek (400×680) canlı çeviri metin akışını gösterir." },
      { field: "15. Uyku/Uyanma (Sleep/Wake) Otomatik Kurtarma & USB Kulaklık Çağrı Kontrolü (WebHID)", type: "Otomatik SIP Reconnect + Jabra / Poly / Yealink / Sennheiser", defaultVal: "WebPhone & RUNA Masaüstü", required: false, description: "Bilgisayar uykudan uyandığında veya ağ bağlantısı değiştiğinde Web Telefon SIP kaydını ve ses akışını kullanıcı müdahalesi olmadan otomatik yeniler. Profil Ayarları → Donanım üzerinden destekli USB kulaklık eşleştirildiğinde kulaklıktaki fiziksel açma/kapatma ve sessize alma tuşları ile meşgul/çalma LED ışıkları Web Telefon ile anlık senkronize çalışır." }
    ],
    editFormSections: [
      {
        level: 3,
        tabTitle: "Ekran 1: Gelen Çağrı Çalarken (Incoming Call Ringing — Ortalı Odak Ekranı, Yanıtla & Reddet)",
        badge: "Aktif Çağrı 1/6 • Gelen Çağrı",
        screenshot: { src: "/screenshots/tabs/call-panel/active/02-gelen-cagri-calarken.jpg", caption: "Gelen Çağrı Çalarken (Ringing) — Sağ paneli tam dolduran ortalı odak tasarımı, tekil Kuyruk rozeti, arayan kimliği, 360° Kart ve ortalanmış Yanıtla / Reddet butonları", routeHint: "Web Telefon → Gelen Çağrı (Ringing)" },
        description: "Telefon çaldığında Web Telefon otomatik öne gelir, masaüstü bildirimi çıkar ve kulaklık + tanımlıysa ikincil zil hoparlörü çalar. Sağ panelde Son Görüşmeler ve Hızlı Rehber gizlenerek tamamen ortalanmış, dikkat dağıtmayan bir Gelen Çağrı odak ekranı açılır; sonuç kodu ve not alanları çağrı yanıtlanmadan önce gösterilmez.",
        fields: [
          { name: "Ortalı Arayan Kimliği, Tekil Kuyruk Rozeti, 'Rehbere Ekle' & '360° Kart (Alt+C)'", type: "Örn. Kuyruk: test • VIP Müşteri • Kayıtlı Kişi", defaultVal: "Otomatik Eşleşme", required: false, effect: "Büyük animasyonlu çalma ikonu altında kuyruk bilgisi üst rozette tek sefer gösterilir; arayan adı ve numarası merkezde net okunur. Gereksiz tekrar eden CRM şeridi kaldırılmış olup Alt+C (360° Kart) ile tüm müşteri geçmişi anında açılır." },
          { name: "Ortalanmış Büyük 'Yanıtla' (Yeşil) & 'Reddet' (Kırmızı) Butonları", type: "48px Ergonomik Hedef / Kısayol", defaultVal: "call_panel:webphone_reject", required: false, effect: "Merkezde yan yana konumlanan belirgin Yanıtla ve Reddet butonlarıyla hata yapmadan tek tıkla işlem yapılır. Yanıtla görüşmeyi başlatır; Reddet yetkisi açıksa çağrıyı düşürür ve kuyrukta RONA otomatik mola açıksa temsilciyi otomatik molaya alır." }
        ]
      },
      {
        level: 3,
        tabTitle: "Ekran 2: Aktif Görüşme (InCall) — Tam Genişlik Kart, Kompakt Tuşlar, Çeviri↔Not & Biyometrik Ses İzi",
        badge: "Aktif Çağrı 2/6 • Tüm Aktif İşlemler",
        screenshot: { src: "/screenshots/tabs/call-panel/active/03-aktif-gorusme.jpg", caption: "Aktif Görüşme (InCall) — Sol tuş takımı gizlenerek tam genişliğe yayılan görüşme çalışma alanı, Türkçe etiketli kontrol kutuları, Mikrofon/Hoparlör VU barları ve çok satırlı Sonuç Kodu / AI Not / Sesli Dikte / Canlı Çeviri alanı", routeHint: "Web Telefon → Aktif Görüşme (InCall)" },
        description: "Görüşme yanıtlandığında sol tuş takımı (Dialpad), Son Görüşmeler ve Hızlı Rehber otomatik gizlenerek tüm ekran genişliği aktif görüşme çalışma alanına ayrılır. Üst şeritte canlı süre sayacı ve kırmızı 'Sonlandır' butonu; ortada tema uyumlu etiketli kontrol kutuları (Sessiz, Beklet, AI Gürültü, KVKK, Cihaz Değiş, Transfer, Konferans, kompakt Tuşlar, 2. Hat, Çeviri/Not ve Ses İzi) ile Mikrofon/Hoparlör VU barları yer alır. 'Çeviri' butonuna basıldığında alt not alanının yerine tam yükseklikli Canlı Çeviri paneli yerleşir ve buton 'Not'a dönüşür.",
        fields: [
          { name: "Üst Başlık: Canlı Süre Sayacı (MM:SS) & Birincil 'Sonlandır' Butonu", type: "Görüşme Başlığı", defaultVal: "Canlı Sayaç + Hangup", required: false, effect: "Görüşme süresi yeşil canlı sayaç rozetinde anlık takip edilir; sağındaki kırmızı 'Sonlandır' butonuyla görüşme bitirilip (kuyruk çağrısıysa) ACW ekranına geçilir." },
          { name: "Etiketli Kontrol Kutuları: Sessiz • Beklet • AI Gürültü • KVKK (*9) • Cihaz Değiş (*11)", type: "İkon + Kısa Etiket", defaultVal: "Tek Tık", required: false, effect: "Sessiz mikrofonu kapatır, Beklet müşteriyi MOH müziğine alır, AI Gürültü canlı RNNoise/AI Ultra geçişi yapar, KVKK (*9) hassas bilgi sırasında ses kaydını duraklatır, Cihaz Değiş (*11) görüşmeyi diğer kayıtlı cihazlarınıza kesintisiz aktarır." },
          { name: "Tema Uyumlu Transfer (→) • Konferans • Kompakt 'Tuşlar' (DTMF) • 2. Hat • Çeviri ↔ Not", type: "Yönlendirme, DTMF & 6 Dil", defaultVal: "Yetki Bazlı", required: false, effect: "Kompakt 'Tuşlar' açılır penceresi hem lokal tuş sesi hem de karşı tarafta duyulan DTMF (RFC 4733 + SIP INFO + in-band akustik ton) gönderir. 'Çeviri' butonu not alanı yerine tam yükseklikte Canlı Çeviri açar ve 'Not' butonuna dönüşür." },
          { name: "Süpervizör Sessiz 'Yardım İste' (Raise Hand / SOS) Butonu", type: "Müşteri Gergin / Teknik Destek / Yetki Onayı", defaultVal: "Anlık Süpervizör Alarmı", required: false, effect: "Müşteriye hiç belli etmeden süpervizör ekranına sesli ve görsel canlı yardım alarmı düşürür; süpervizör bildirim kartından tek tıkla Dinle, Sufle (Whisper) veya Devral (Barge) başlatabilir." },
          { name: "Biyometrik 'Ses İzi' Butonu (3 sn Akustik Kayıt & Canlı Doğrulama)", type: "WebAudio 48d Mel-Vektör (EMB_V1)", defaultVal: "Santral Ayarı Açıksa", required: false, effect: "Tıklandığında açılan pencerede müşterinin 3 saniyelik konuşması canlı dinlenir (sessizlikler VAD ile elenir); kayıtlı ses izi yoksa 'Müşteri Ses İzini Kaydet (3 sn)' ile akustik vektör rehbere kaydedilir, kayıtlıysa 'Canlı Ses Doğrula (3 sn)' ile ses benzerlik yüzdesi ve sentetik/deepfake risk skoru anlık gösterilir." },
          { name: "Tam Yükseklik Sonuç Kodu, 'AI Not Çıkar', Çok Satırlı Not (textarea) & 'Sesle Dikte Et'", type: "AI Özet + Türkçe Dikte + Ctrl+Enter", defaultVal: "Yalnızca InCall & ACW", required: false, effect: "Görüşme açıldıktan sonra aktifleşir; tek tıkla sonuç kodu seçer, 'AI Not Çıkar' ile konuşmadan otomatik özet üretir, geniş çok satırlı not alanına yazıp veya 'Sesle Dikte Et' ile sesli dikte edip 'Notu Kaydet' (veya Ctrl+Enter) ile anında kaydedersiniz." }
        ],
        tips: [
          "Karşı tarafın IVR menüsünde tuşlama gerektiğinde üst şeritteki kompakt 'Tuşlar' butonunu açıp rakamlara basabilirsiniz; tuşlanan DTMF rakamları arama kutusuna yapışmaz ve çağrı bitince otomatik temizlenir.",
          "Biyometrik 'Ses İzi' kaydı için müşteri rehberde kayıtlı değilse açılır penceredeki 'Önce Rehbere Ekle' kısayolu ile anında kişi oluşturup ardından 3 saniyelik akustik ses izi kaydını alabilirsiniz."
        ]
      },
      {
        level: 3,
        tabTitle: "Ekran 3: Aktif Görüşmede Çağrı Transferi (Kontrolsüz/Kör & Kontrollü/Danışmalı Transfer)",
        badge: "Aktif Çağrı 3/6 • Transfer",
        screenshot: { src: "/screenshots/tabs/call-panel/active/04-aktif-gorusme-transfer.jpg", caption: "Aktif Görüşme → Çağrı Transferi Paneli: Hedef dahili/kuyruk/dış numara arama, Kontrolsüz (Kör) Transfer ve Kontrollü (Danışmalı) Transfer seçimi", routeHint: "Web Telefon → Aktif Görüşme → Çağrı Transferi" },
        description: "Aktif görüşme sırasında 'Çağrı Transferi (→)' butonuna basıldığında açılan hedef seçim ve aktarım penceresidir. Dahili numara (örn. 1001), kuyruk numarası (örn. 2000) veya dış GSM/sabit numara yazabilirsiniz.",
        fields: [
          { name: "Kontrolsüz Transfer (Kör / Blind Transfer)", type: "Mor Buton • Tek Adım", defaultVal: "Anında Aktar", required: false, effect: "Hedef numarayı yazıp 'Kontrolsüz Transfer'e bastığınızda görüşme sizin ekranınızdan anında çıkar ve doğrudan hedef dahiliyi/kuyruğu çaldırır." },
          { name: "Kontrollü Transfer (Danışmalı / Attended Transfer)", type: "İndigo Buton • 2 Adım", defaultVal: "Önce Konuş, Sonra Birleştir", required: false, effect: "1) Mevcut müşteriyi otomatik bekleme müziğine (Hold) alır. 2) Hedef ekip arkadaşınızı 2. hattan arar. 3) Arkadaşınız açtığında ön bilgi verirsiniz ve 'Transferi Tamamla' diyerek ikisini birbirine bağlayıp hattan çıkarsınız; arkadaşınız meşgulse 2. hattı kapatıp müşteriye geri dönersiniz." }
        ]
      },
      {
        level: 3,
        tabTitle: "Ekran 4: Aktif Görüşmede 3'lü Konferans (Ara & Konferansa Ekle)",
        badge: "Aktif Çağrı 4/6 • 3'lü Konferans",
        screenshot: { src: "/screenshots/tabs/call-panel/active/05-aktif-gorusme-konferans.jpg", caption: "Aktif Görüşme → Konferans Yönetimi Paneli: Görüşmeye 3. dahili veya dış telefon katılımcısı ekleme", routeHint: "Web Telefon → Aktif Görüşme → Konferans" },
        description: "Mevcut müşteri görüşmesine teknik uzman, süpervizör veya harici bir tedarikçiyi anında 3. katılımcı olarak dahil etmenizi sağlar.",
        fields: [
          { name: "Katılımcı Dahili / No & 'Ara & Konferansa Ekle'", type: "Dahili veya Dış Numara", defaultVal: "WebRTC Audio Mix", required: false, effect: "Hedef kişi aramayı yanıtladığında tüm taraflar aynı anda birbirini kristal netliğinde duyar. İhtiyaç bittiğinde tek katılımcıyı çıkarabilir veya görüşmeyi tamamen sonlandırabilirsiniz." }
        ]
      },
      {
        level: 3,
        tabTitle: "Ekran 5: Çift Hat Yönetimi, Bekletme & Hatlar Arası Geçiş (Multi-Line Swap & Merge)",
        badge: "Aktif Çağrı 5/6 • Çift Hat & Bekletme",
        screenshot: { src: "/screenshots/tabs/call-panel/active/06-cift-hat-danismali-bekletme.jpg", caption: "Çift Hat Aktif Görünümü — Hat 1 (Ahmet Yılmaz — Beklemede) ve Hat 2 (Murat BATTAL — Dahili Danışma Aktif) arasında tek tık geçiş", routeHint: "Web Telefon → Çift Hat / Danışmalı Görüşme" },
        description: "Aktif bir müşteri görüşmesi sürerken 'Yeni Hat Ara' veya Kontrollü Transfer ile 2. bir hat açıldığında üstte her iki hattı canlı kartlar halinde yönetmenizi sağlar.",
        fields: [
          { name: "Hat 1 / Hat 2 Kartları (Beklemede ↔ Aktif Geçiş / Swap)", type: "Çoklu Hat Çubuğu", defaultVal: "Tek Tık Swap", required: false, effect: "Hangi hat kartına tıklarsanız o hat aktif konuşmaya geçer, diğer hat otomatik bekleme müziğine (Hold) alınır. Her hattın kendi süre sayacı ve kapatma butonu vardır." },
          { name: "Transferi Tamamla (İki Hattı Birleştir) veya 3'lü Konferansa Çevir", type: "İki Hattı Bağla", defaultVal: "Tek Tık", required: false, effect: "2. hattaki ekip arkadaşınızla konuştuktan sonra tek tıkla müşteriyi ona bağlayabilir veya üçlü konferansa dönüştürebilirsiniz." }
        ]
      },
      {
        level: 3,
        tabTitle: "Ekran 6: Dinamik / Akıllı ACW (Not & Dikte Korumalı Çağrı Sonrası İşlem), AI Not & Sonuç Kodu",
        badge: "Aktif Çağrı 6/6 • Dinamik ACW & AI Not",
        screenshot: { src: "/screenshots/tabs/call-panel/active/07-cagri-sonrasi-acw-not.jpg", caption: "Çağrı Sonrası İşlem (ACW) — Tam yükseklik ACW kartı, kuyrukta tanımlı ACW geri sayımı, Akıllı Not/Dikte koruması, sonuç kodu seçici, AI Not Çıkar ve çok satırlı görüşme notu kaydetme", routeHint: "Web Telefon → Çağrı Sonrası İşlem (ACW)" },
        description: "Kuyruk çağrısı sonlandığında (yalnızca kuyruğa login durumdaki temsilciler için; logout durumdaki temsilcileri otomatik login etmez) devreye giren tam yükseklik toparlanma ekranıdır. Akıllı ACW sayesinde temsilci not kutusuna yazmaya başladığında, 'Sesle Dikte Et' açıkken veya 'AI Not Çıkar' çalışırken ACW sayacı otomatik tutulur ve yeni kuyruk çağrısı bağlanmaz.",
        fields: [
          { name: "Dinamik / Akıllı ACW Koruması ('Not Yazılıyor • Çağrı Bekletiliyor' / 'Dikte Aktif')", type: "Hareketsizlik (12 sn) + Tavan (90 sn)", defaultVal: "Kuyruk Bazlı Aktif", required: false, effect: "Temsilci not yazarken veya sesle dikte ederken ACW süresi bitip yeni çağrı düşmesi engellenir; süpervizör canlı ekranında 'ACW • Not Yazıyor' / 'ACW • Dikte Ediyor' görünür. Yazma/dikte durduktan 12 sn sonra veya maksimum uzatma tavanı (90 sn) dolunca sayaç normal akışına devam eder." },
          { name: "Zorunlu Sonuç Kodu Kilidi & ACW İçi 'Geri Arama Planla'", type: "Zorunlu Rozet + +30 dk / +1s / Yarın 10:00-14:00 + Bana/Kuyruğa Ata", defaultVal: "Kuyruk Bazlı + Otomatik Hatırlatma", required: false, effect: "Kuyrukta Zorunlu Sonuç Kodu açıksa kod seçilmeden 'ACW Kapat' veya 'Notu Kaydet' kapatılmaz. 'Tekrar Aranacak' seçildiğinde açılan planlama kartından tarih/saat seçilip geri arama oluşturulduğunda vakti gelince temsilcinin (veya ekibin) ekranında tek tıkla arama hatırlatması çıkar." },
          { name: "Sonuç Kodu (Disposition) Seçimi, 'AI Not Çıkar', Çok Satırlı Not & 'Sesle Dikte Et'", type: "Satış Yapıldı / Bilgi Verildi / Teklif İletildi / Teknik Destek...", defaultVal: "Kuyruk Kodları", required: false, effect: "Görüşmenin sonucunu işaretleyip AI'ın konuşma dökümünden ürettiği özeti veya çok satırlı görüşme notunuzu (Ctrl+Enter ile) kaydedersiniz; tüm veriler Çağrı Sonuç Kodları ve Temsilci Notları raporuna işlenir." },
          { name: "'Notu Kaydet' (Anında Müsait) / 'ACW Kapat (Not Yazmadan Müsaite Geç)'", type: "Erken ACW Bitirme", defaultVal: "QueueUnpause", required: false, effect: "Notu kaydettiğinizde veya 'ACW Kapat'a bastığınızda beklemeden hemen Asterisk QueueUnpause ile Müsait durumuna geçip yeni çağrı almaya başlayabilirsiniz." }
        ]
      },
      {
        level: 3,
        tabTitle: "Ekran 7: Google Meet Tarzı Her Zaman Üstte (Document PiP) Mini Web Telefon & Dikey Genişleyen Çeviri",
        badge: "Yeni • Document PiP (Always-on-Top)",
        screenshot: { src: "/screenshots/v316/shot_1_pip.png", caption: "Google Meet Tarzı Her Zaman Üstte (Document PiP) Mini Web Telefon — Sol: Farklı uygulama/CRM üstünde kompakt kontrol penceresi; Sağ: Çeviri butonuna basıldığında yukarı doğru genişleyen (400×680) canlı çeviri akışı", routeHint: "Aktif Çağrı → Farklı Sekme / Uygulama Geçişi veya Yüzer Pencere İkonu" },
        description: "Aktif bir çağrı sırasında CRM, ERP, Excel veya başka bir tarayıcı sekmesine geçildiğinde kontrolü kaybetmemeniz için Chrome/Edge'de W3C Document Picture-in-Picture (Firefox/Safari'de bağımsız mini pencere fallback'i) ile tüm uygulamaların üzerinde kalan yüzen Web Telefon açılır.",
        fields: [
          { name: "Otomatik Açılma & Ana Sekmeye Dönüş", type: "MediaSession + Visibility API", defaultVal: "Aktif Çağrıda Otomatik", required: false, effect: "Görüşme sürerken sekme değiştirdiğinizde yüzen telefon otomatik açılır; Nornia sekmesine geri döndüğünüzde (veya 'Ana Sekme' butonuna bastığınızda) kendiliğinden kapanıp ana ekrana odaklanır." },
          { name: "Dikey Genişleyen Canlı Çeviri & Senkron KVKK Kontrolü", type: "400×680 Genişleme + Canlı KVKK", defaultVal: "Sessiz • Beklet • KVKK • Tuşlar • Çeviri • Kapat", required: false, effect: "Yüzen pencerede 'Çeviri'ye basıldığında pencere dikey büyüyerek çağrının canlı çeviri geçmişini gösterir; KVKK ses kaydı duraklatma/devam ettirme durumu ana ekranla anlık senkron çalışır." }
        ]
      },
      {
        level: 3,
        tabTitle: "Ekran 8: Geniş Canlı Çeviri Popup Penceresi, − / + Yazı Boyutu, Oto Çeviri & KVKK Şeridi",
        badge: "Yeni • Geniş Çeviri Popup + KVKK",
        screenshot: { src: "/screenshots/v316/shot_3_popup.png", caption: "Geniş Canlı Çeviri Popup Penceresi — Üstte Sessiz, Beklet, KVKK ve Kapat şeridi; tek satır başlıkta Oto Çeviri, −/+ punto (5–24 px) ve ⚙ Ayarlar menüsü", routeHint: "Web Telefon → Aktif Görüşme → Çeviri Butonu" },
        description: "Web Telefonda 'Çeviri' butonuna tıklandığında ekranın büyük bölümünü (92vh) kaplayan geniş çeviri penceresi açılır. Peş peşe gelen uzun diyaloglar rahatça takip edilir ve temsilci pencereyi kapatmadan tüm çağrı/KVKK işlemlerini gerçekleştirebilir.",
        fields: [
          { name: "Üst Çağrı & KVKK Kontrol Şeridi", type: "Sessiz • Beklet • KVKK • Kapat", defaultVal: "Tek Tık Senkron", required: false, effect: "Hassas kart/kimlik bilgisi alınırken çeviri penceresini kapatmadan doğrudan üst şeritten KVKK ses kaydı duraklatılıp devam ettirilebilir." },
          { name: "Tek Satır Üst Bar, − / + Punto (5–24 px) & Akıllı Kaydırma Kilidi", type: "Oto Çeviri + −/+ + ⚙ Ayarlar", defaultVal: "Tercih Kaydedilir", required: false, effect: "− ve + butonlarıyla metin boyutu 5 px'e kadar küçültülüp 24 px'e kadar büyütülebilir. Kullanıcı yukarı kaydırıp eski mesajı okurken ekran aşağı kaçmaz; altta 'Yeni çeviri geldi' kısayolu belirir." }
        ]
      },
      {
        level: 3,
        tabTitle: "Ekran 9: Müşteri Dilinde Otomatik Bilgilendirme Anonsu & 3 Modlu Türkçe Sesli Dinleme",
        badge: "Yeni • Oto. Anons & TR Sesli Dinleme",
        screenshot: { src: "/screenshots/v316/shot_5_agent_tr_voice.png", caption: "⚙ Çeviri Ayarları Çark Menüsü — Müşteri Sesi (Kulaklığınız) için Orijinal / Orijinal + TR / Sadece TR seçimi ve bağımsız çift yönlü ses akışı", routeHint: "Canlı Çeviri → ⚙ Ayarlar Menüsü" },
        description: "Canlı çeviri açıldığında müşterinin konuştuğu dilde otomatik bilgilendirme anonsu seslendirilir; temsilci ise ⚙ Çeviri Ayarları içinden yabancı dildeki müşteriyi kulaklığında Türkçe sesli olarak dinleyebilir.",
        fields: [
          { name: "Otomatik Bilgilendirme Anonsu (9 Hazır Dil + Özel Metin)", type: "Çağrı Başına 1 Kez + Tekrar Oku", defaultVal: "Sistem Ayarlarından Yönetilir", required: false, effect: "Çeviri açıldığında müşterinin dilinde 'Bu çağrıda yapay zeka destekli canlı çeviri yapılmaktadır. Anlayışınız için teşekkür ederiz.' anonsu doğrudan hatta iletilir ve sohbette onay kartı görünür." },
          { name: "Müşteri Sesi (Kulaklığınız): Orijinal • Orijinal + TR • Sadece TR", type: "Full-Duplex + Yankı Kilidi", defaultVal: "Anlık Değiştirilebilir", required: false, effect: "'Orijinal + TR' yabancı sesi %25'e kısıp Türkçe çeviriyi kulaklığınıza okur; 'Sadece TR' yabancı sesi susturup yalnızca Türkçe sesli çeviriyi verir. Tüm modlarda yazılı çeviri akışı kesintisiz devam eder." }
        ]
      },
      {
        level: 3,
        tabTitle: "Alt Pencere: Web Telefon 6'lı Sistem Kontrolü & Sorun Giderme Ekranı",
        badge: "Web Telefon → Sistem Kontrolü",
        screenshot: { src: "/screenshots/tabs/call-panel/deep/webphone-diagnostics.jpg", caption: "Web Telefon Sistem Kontrolü — İnternet, HTTPS/WebRTC, Mikrofon İzni, Santral WSS/SIP, Web Lock ve Hoparlör 6'lı Tanılama", routeHint: "Web Telefon → 'WEB TELEFON HAZIR' Rozeti" },
        description: "Herhangi bir bağlantı, mikrofon veya donanım sorunu tespit edildiğinde üst barın en solunda temadan bağımsız kırmızı ve kalp atış ritmiyle yanıp sönen ikaz ikonu belirir; tıkladığınızda bu 6 adımlı tanılama penceresi açılır. Sorun giderildiğinde ikaz ikonu ekrandan otomatik olarak kaybolur (dilediğiniz zaman Web Telefon durum rozetinden manuel olarak da açabilirsiniz).",
        fields: [
          { name: "Cihaz Anahtarı (AIDA-DEV-...) & 6 Canlı Kontrol Satırı", type: "İnternet / HTTPS / Mikrofon / WSS-SIP / Web Lock / Hoparlör Testi", defaultVal: "Tekrar Tara + Test Sesi Çal", required: false, effect: "Mikrofon engellendiyse veya tarayıcı sekmeyi uyutuyorsa anında kırmızı uyarı ve tek tıkla çözüm rehberi sunar." },
          { name: "Canlı Hat Kalitesi İkonu (Çift Yönlü Download + Upload + Tünel Ayrımı)", type: "Sade 4 Çubuklu Sinyal İkonu (Hover Detaylı)", defaultVal: "Web + Desktop (2 sn Örnekleme)", required: false, effect: "Aktif görüşme süresinin hemen yanında (yüzen Web Telefon, tam ekran Temsilci Paneli ve RUNA Desktop uygulamasında) göz yormayan sade bir sinyal ikonu görünür. Renk otomatik değişir (Yeşil: İyi, Sarı: Dalgalı, Kırmızı: Zayıf). Fareyle üzerine gelindiğinde açık/koyu tema uyumlu kartta MOS puanı, Gelen (Download) ve Giden (Upload) Jitter/Paket Kaybı, RTT, Kodek ve tünel üzerinden bağlanılıyorsa 'Santral ↔ Tünel (wg0)' ile 'Kullanıcı ↔ Tünel (Fark)' ayrımı canlı gösterilir." }
        ]
      }
    ],
    sections: [
      {
        heading: "1. Aktif Çağrı Sırasında En Sık Kullanılan 5 İş Akışı",
        body: "Gerçek bir çağrı merkezi gününde temsilcilerin en sık uyguladığı uçtan uca adımlar:",
        steps: [
          "Müşteriyi Tanıma: Telefon çaldığında Kuyruk rozeti ve müşteri adını okuyun; `Alt+C` ile Müşteri 360° kartından son görüşme/WhatsApp özetine 2 saniyede göz atın.",
          "Kredi Kartı / Hassas Veri Alma: Kalkan ikonuna (`*9`) basıp ses kaydını duraklatın (buton sarı yanıp söner), kart bilgisini aldıktan sonra tekrar basıp kaydı sürdürün.",
          "Danışmalı Transfer: Transfer (`→`) butonundan arkadaşınızın dahilisini yazıp 'Kontrollü Transfer'e basın; arkadaşınıza ön bilgi verip 'Transferi Tamamla' ile bağlayın.",
          "Yabancı Dil Görüşmesi (Canlı Çeviri Popup, TR Sesli Dinleme & Realtime Akış): Üst şeritteki 'Çeviri' butonuna basın — geniş çeviri penceresi açılır ve müşteriye kendi dilinde otomatik bilgilendirme anonsu iletilir. 'Oto Çeviri' ile konuşmanızı karşı tarafa sesli çevirin, ⚙ Ayarlar menüsünden 'Müşteri Sesi'ni Orijinal / Orijinal + TR / Sadece TR olarak seçin ve −/+ ile yazı boyutunu ayarlayın.",
          "Biyometrik Ses İzi Kayıt / Doğrulama: Santralde Biyometrik Ses Analizi açıkken üst şeritteki 'Ses İzi' butonunu açın; ilk kez arayan kayıtlı müşterinin 3 saniyelik ses izini kaydedin veya kayıtlı müşteriyi tek tıkla 'Canlı Ses Doğrula (3 sn)' ile doğrulayın.",
          "Süpervizör Sessiz Yardım (Raise Hand): Gergin veya yetki gerektiren görüşmede 'Yardım İste'ye basıp sebep seçin; süpervizör anlık alarmdan tek tıkla Sufle (Whisper) ile kulağınıza destek verebilir.",
          "Ekip Kriz Duyurusu & Tek Seferlik Ekran İzleme Onayı: Süpervizör ekibe anlık duyuru yayınladığında panelin en üstünde renkli uyarı şeridi çıkar; talimatı okuyup 'Okudum / Anladım' butonuna basın. Ekran izleme aktifse vardiya başında bir kez 'Tek Seferlik Onayı Başlat' onayı vererek gün boyu kesintisiz devam edebilirsiniz.",
          "Görüşme Kapanışı (Dinamik ACW & Geri Arama Planla): Görüşme kapandığında not yazmaya veya dikteye başladığınızda yeni çağrı gelmesi bekletilir; zorunluysa sonuç kodunu seçip gerekirse 'Tekrar Aranacak' üzerinden tarih/saat planlayın ve 'Notu Kaydet' (Ctrl+Enter) ile Müsait'e dönün."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Karşı taraf sesimi duymuyor", cause: "Mikrofon izni kapalı, yanlış mikrofon seçili veya Mute açık kalmış.", solution: "'WEB TELEFON HAZIR' rozetine tıklayıp 6'lı Sistem Kontrolü'nü çalıştırın ve Avatar → Profil Ayarları → Donanım'dan 3 Saniyelik Görüşme Hazırlık Testi ile mikrofonunuzu ve ağ kalitenizi doğrulayın." },
      { problem: "Ben müşteriyi net duyuyorum ama sesim müşteriye kesik gidiyor", cause: "Temsilcinin gönderme (Upload) hattında Wi-Fi paraziti, upload tıkanıklığı veya paket kaybı yaşanıyor.", solution: "Görüşme süresinin yanındaki hat kalitesi ikonunun üzerine fareyle gelip 'Giden (Upload)' jitter/kayıp değerini ve 'Santral ↔ Tünel (wg0)' farkını kontrol edin; sorun kullanıcı tarafındaysa kablolu Ethernet'e geçin." },
      { problem: "Ses İzi butonu aktif görüşmede görünmüyor", cause: "Sistem Ayarları → Biyometrik Ses Analizi kapalı veya temsilci rolünde 'voice_biometrics:read' yetkisi verilmemiş.", solution: "Sistem Ayarları → Biyometrik Ses Analizi ekranından özelliği aktif edin ve ilgili role okuma/yazma yetkisi tanımlayın." },
      { problem: "ACW sırasında not yazarken yeni çağrı düşüyor", cause: "Kuyruk düzenleme ekranında 'Akıllı ACW — Not / Dikte Koruması' kapatılmış veya belirlenen maksimum uzatma tavanı (varsayılan 90 sn) dolmuş.", solution: "ACD Kuyruk → Düzenle → Genel sekmesinden 'Akıllı ACW — Not / Dikte Koruması' anahtarını açın ve ekip ihtiyacına göre hareketsizlik/tavan sürelerini ayarlayın." }
    ],
    relatedPages: ["temsilci-cagri-paneli", "cagri-paneli-temsilciler", "acd-kuyruk", "yapay-zeka-ayar-ve-yonlendirme"],
    relatedApis: ["POST /api/v1/calls/originate", "POST /api/v1/calls/{call_id}/recording-pause", "POST /api/calls/call-flip/trigger", "POST /api/workspace/callbacks", "POST /api/workspace/help-request", "POST /api/calls/{call_id}/spy", "GET /api/contacts/{phone}/voiceprint/status", "POST /api/contacts/{phone}/voiceprint/register", "POST /api/calls/active/biometrics/verify", "GET /api/workspace/customer-360", "GET /api/settings/live-translator", "POST /api/live-translator/disclosure-announcement", "WS /api/ws/live-translator"]
  },
  {
    id: "cagri-paneli-temsilciler",
    number: "07",
    groupId: "temsilci-paneli",
    category: "Temsilci Çağrı Paneli",
    title: "Çağrı Paneli — Sekme 3: Temsilciler (Ekip Meşguliyet, BLF & Hızlı Transfer)",
    shortTitle: "3. Temsilciler (Ekip BLF)",
    menuPath: "Temsilci Çağrı Paneli → Temsilciler",
    pbxRoute: "/?tab=cagri-merkezi",
    permissions: [
      "call_panel:tab_agents",
      "call_panel:agents_status",
      "call_panel:agents_duration",
      "call_panel:agents_call_counts",
      "call_panel:agents_login_logout"
    ],
    badge: "Temsilci Rehberi 4/11 • Canlı BLF • 4 Yetki",
    readMinutes: 6,
    summary:
      "Aynı kuyrukta veya şirkette çalışan ekip arkadaşlarınızın anlık müsait, görüşmede veya molada olduğunu görüp tek tıkla arayabileceğiniz, çağrı aktarabileceğiniz ekip ekranı.",
    screenshots: [
      {
        src: "/screenshots/tabs/call-panel/03-temsilciler.jpg",
        caption: "Temsilci Çağrı Paneli → Sekme 3: Temsilciler — Kuyruk/durum filtresi, ekip kartları, canlı meşguliyet ve tek tıkla arama/transfer",
        routeHint: "Temsilci Çağrı Paneli → Temsilciler"
      }
    ],
    fieldTable: [
      { field: "Kuyruk Filtresi, Durum Filtresi & İsim/Dahili Arama", type: "Tümü / Müsait / Görüşmede / Molada / Çevrimdışı", defaultVal: "Canlı", required: false, description: "Örn. yalnızca 'Satış Kuyruğu'ndaki 'Müsait' ekip arkadaşlarını 1 saniyede süzmenizi sağlar." },
      { field: "4 Granüler Görünürlük Yetkisi", type: "Durum / Süre / Çağrı Adetleri / Giriş-Çıkış Saatleri", defaultVal: "Rol Bazlı", required: false, description: "Yöneticiniz rol ayarından temsilcilerin birbirlerinin çağrı sayılarını veya mola sürelerini görüp görmeyeceğini hassas biçimde belirler." },
      { field: "Kart Yoğunluğu & Sıralama Tercihi", type: "Kompakt / Standart + Duruma/İsme Göre", defaultVal: "Kişisel Kayıt", required: false, description: "50+ kişilik büyük ekiplerde kompakt görünümle tüm ekibi tek ekranda izlemenizi sağlar." },
      { field: "Tek Tık Aksiyonlar (Ara / Aktif Çağrıyı Transfer Et / İç Sohbet)", type: "Hızlı Butonlar", defaultVal: "Anlık", required: false, description: "Aktif çağrı yokken arkadaşınızı arar; aktif çağrı varken tek tıkla transfer başlatır." }
    ],
    sections: [
      {
        heading: "1. Müsait Ekip Arkadaşına Hızlı Çağrı Aktarma",
        body: "Çağrıyı meşgul bir dahiliye aktarıp müşteriyi bekletmek yerine önce bu sekmeden kimin yeşil (Müsait) olduğunu görüp tek tıkla aktarabilirsiniz.",
        steps: [
          "Durum filtresini 'Müsait' seçin.",
          "Hedef arkadaşınızın kartındaki 'Ara' veya 'Transfer' butonuna tıklayın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Arkadaşlarımın çağrı sayıları görünmüyor", cause: "Rolünüzde 'call_panel:agents_call_counts' yetkisi gizli tutulmuş.", solution: "Bu bir güvenlik/gizlilik tercihidir; yalnızca yöneticiniz rol ayarından açabilir." }
    ],
    relatedPages: ["cagri-paneli-web-telefon-aktif-cagri", "cagri-paneli-sohbet", "canli-izleme-paneli"],
    relatedApis: ["GET /api/v1/extensions"]
  },
  {
    id: "cagri-paneli-hizli-arama",
    number: "08",
    groupId: "temsilci-paneli",
    category: "Temsilci Çağrı Paneli",
    title: "Çağrı Paneli — Sekme 4: Hızlı Arama (Speed Dial Kartları)",
    shortTitle: "4. Hızlı Arama",
    menuPath: "Temsilci Çağrı Paneli → Hızlı Arama",
    pbxRoute: "/?tab=cagri-merkezi",
    permissions: ["call_panel:tab_speeddial"],
    badge: "Temsilci Rehberi 5/11 • Speed Dial • Tek Tık",
    readMinutes: 5,
    summary:
      "Tedarikçi, şube, kargo veya teknik servis gibi sık aranan numaraları kısa kodlu kartlar halinde görüp tek tıkla arayabileceğiniz liste.",
    screenshots: [
      {
        src: "/screenshots/tabs/call-panel/04-hizli-arama.jpg",
        caption: "Temsilci Çağrı Paneli → Sekme 4: Hızlı Arama — Kısa kodlu hızlı arama kartları ve tek tıkla arama",
        routeHint: "Temsilci Çağrı Paneli → Hızlı Arama"
      }
    ],
    fieldTable: [
      { field: "Kısa Kod Kartları (*01, *02...)", type: "Kısa Kod + Açıklama + Hedef Numara", defaultVal: "Santralle Senkron", required: false, description: "Kart üzerine tıklandığında Web Telefon üzerinden anında arama başlatır." },
      { field: "Yeni Hızlı Arama Ekle (+) / Düzenle / Sil", type: "Kişisel & Kurumsal Kayıt", defaultVal: "Yetki Bazlı", required: false, description: "Yeni numara ekleyip kısa kod atamanızı veya mevcut kaydı güncellemenizi sağlar." }
    ],
    editFormSections: [
      {
        level: 3,
        tabTitle: "Alt Pencere: Yeni Hızlı Arama Ekle / Düzenle Modalı",
        badge: "Hızlı Arama → Yeni Ekle (+)",
        screenshot: { src: "/screenshots/tabs/call-panel/deep/speeddial-add-modal.jpg", caption: "Hızlı Arama → '+' Yeni Hızlı Arama Ekle modalı: Kısa kod, hedef numara ve açıklama girişi", routeHint: "Temsilci Çağrı Paneli → Hızlı Arama → +" },
        description: "Sağ üstteki kırmızı '+' butonuna basıldığında açılan ve yeni hızlı arama kartı oluşturan penceredir.",
        fields: [
          { name: "Kısa Kod, Hedef Numara & Açıklama", type: "Örn. *05 • 0212 555 00 00 • Kargo Merkezi", defaultVal: "Zorunlu", required: true, effect: "Kaydedildiği anda kart listesine eklenir ve masa telefonlarından da aynı kısa kodla çevrilebilir." }
        ]
      }
    ],
    sections: [
      {
        heading: "1. Numara Ezberlemeden Tek Tık Arama",
        body: "Gün içinde defalarca aradığınız dış numaraları Hızlı Arama'ya ekleyerek hem zamandan kazanır hem yanlış numara çevirme riskini sıfırlarsınız.",
        steps: [
          "Sağ üstteki '+' butonuna tıklayın, kısa kod, telefon numarası ve açıklamayı girip kaydedin.",
          "Karttaki arama butonuna tıklayarak Web Telefon'dan hemen arayın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Yeni hızlı arama ekleme (+) butonu görünmüyor", cause: "Yöneticiniz hızlı arama listesini yalnızca admin düzenlemesine açık bırakmış.", solution: "Santral → Hızlı Arama ekranından yönetici tarafından eklenen kurumsal kodlar burada otomatik listelenir." }
    ],
    relatedPages: ["hizli-arama", "cagri-paneli-web-telefon-aktif-cagri", "cagri-paneli-rehber"],
    relatedApis: ["GET /api/speed-dials"]
  },
  {
    id: "cagri-paneli-kayip-cagri",
    number: "09",
    groupId: "temsilci-paneli",
    category: "Temsilci Çağrı Paneli",
    title: "Çağrı Paneli — Sekme 5: Kayıp Çağrı (Üzerime Al / Claim & Geri Arama Planlama)",
    shortTitle: "5. Kayıp Çağrı & Hatırlatıcı",
    menuPath: "Temsilci Çağrı Paneli → Kayıp Çağrı",
    pbxRoute: "/?tab=cagri-merkezi",
    permissions: ["call_panel:tab_missed"],
    badge: "Temsilci Rehberi 6/11 • Claim Kilidi • Callback",
    readMinutes: 7,
    summary:
      "Dahilinize veya kuyruğunuza düşüp cevapsız kalan aramaları takip edebileceğiniz, 'Üzerime Al' ile çakışmadan geri dönebileceğiniz ve hatırlatıcı kurabileceğiniz sekme.",
    screenshots: [
      {
        src: "/screenshots/tabs/call-panel/05-kayip-cagri.jpg",
        caption: "Temsilci Çağrı Paneli → Sekme 5: Kayıp Çağrı — Cevapsız çağrı listesi, Üzerime Al (Claim), Müşteri 360° ve geri arama",
        routeHint: "Temsilci Çağrı Paneli → Kayıp Çağrı"
      }
    ],
    fieldTable: [
      { field: "2 Alt Görünüm (Kayıp Çağrılar & Geri Arama Hatırlatıcıları)", type: "Sekme Geçişi", defaultVal: "Kayıp Çağrılar", required: false, description: "Cevapsız aramalar ile ileri saat/tarih için planlanmış müşteri geri arama görevlerini ayrı yönetir." },
      { field: "Üzerime Al (Claim) Kilidi", type: "Ekip Senkron Kilidi", defaultVal: "missed_claims", required: false, description: "Bir temsilci kayıp çağrıyı üzerine aldığında tüm ekip arkadaşlarının ekranında 'X ilgileniyor' etiketi görünür; mükerrer arama önlenir." },
      { field: "Tek Tıkla Geri Ara & Müşteri 360°", type: "Hızlı Aksiyonlar", defaultVal: "WebPhone Bağlı", required: false, description: "Geri aramadan önce müşterinin geçmiş çağrı/WhatsApp özetine bakıp tek tıkla ararsınız." },
      { field: "İleri Tarihli Geri Arama Planla (+)", type: "Tarih/Saat + Öncelik + Not", defaultVal: "Hatırlatıcı Alarmlı", required: false, description: "Müşteri 'beni saat 16:00'da arayın' dediğinde görev oluşturur ve zamanı gelince hatırlatır." }
    ],
    editFormSections: [
      {
        level: 3,
        tabTitle: "Alt Pencere: Yeni Geri Arama Hatırlatıcısı & İleri Tarihli Planlama Modalı",
        badge: "Kayıp Çağrı → Geri Arama Planla",
        screenshot: { src: "/screenshots/tabs/call-panel/deep/missed-callback-modal.jpg", caption: "Kayıp Çağrı → Yeni Geri Arama Hatırlatıcısı Ekle modalı: Müşteri numarası, adı, tarih/saat, öncelik ve hatırlatma notu", routeHint: "Temsilci Çağrı Paneli → Kayıp Çağrı → Yeni Geri Arama Hatırlatıcısı" },
        description: "Belirli bir tarih ve saatte aranması gereken müşteriler için öncelikli geri arama görevi oluşturan penceredir.",
        fields: [
          { name: "Telefon Numarası, Müşteri Adı, Planlanan Tarih/Saat, Öncelik & Not", type: "Normal / Yüksek / Acil", defaultVal: "Zamanı Gelince Bildirim", required: true, effect: "Geri Arama Hatırlatıcıları listesine eklenir; tamamlandığında veya silindiğinde listeden düşer." }
        ]
      }
    ],
    sections: [
      {
        heading: "1. Ekip İçinde Çift Arama Olmadan Kayıp Çağrı Kurtarma",
        body: "Özellikle 10+ kişilik satış/destek ekiplerinde en büyük sorun iki kişinin aynı cevapsız müşteriyi arka arkaya aramasıdır. Claim kilidi bu sorunu tamamen çözer:",
        steps: [
          "Kayıp Çağrı listesinde 'Bekliyor' durumundaki en eski kaydın yanındaki 'Üzerime Al' butonuna tıklayın.",
          "'Müşteriyi Geri Ara' butonuna basarak Web Telefon üzerinden arayın.",
          "Müşteri ulaşılabilir değilse 'İleri Tarihli Geri Arama Planla' ile 2 saat sonraya hatırlatıcı kurun."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Başkasının üzerine aldığı kaydı ben aramak istiyorum", cause: "Diğer temsilci molaya çıkmış veya ilgilenememiş olabilir.", solution: "Süpervizör veya ekip içi koordinasyonla 'Üzerime Al' devrini güncelleyebilirsiniz." }
    ],
    relatedPages: ["rapor-kacan-cagri", "cagri-paneli-web-telefon-aktif-cagri", "cagri-paneli-cagri-gecmisi"],
    relatedApis: ["POST /api/workspace/missed-claims", "GET /api/workspace/customer-360"]
  },
  {
    id: "cagri-paneli-rehber",
    number: "10",
    groupId: "temsilci-paneli",
    category: "Temsilci Çağrı Paneli",
    title: "Çağrı Paneli — Sekme 6: Rehber (Şirket Rehberi, Favoriler & Son Aramalar)",
    shortTitle: "6. Rehber",
    menuPath: "Temsilci Çağrı Paneli → Rehber",
    pbxRoute: "/?tab=cagri-merkezi",
    permissions: ["call_panel:tab_directory"],
    badge: "Temsilci Rehberi 7/11 • Favoriler • 360° Kart",
    readMinutes: 5,
    summary:
      "Şirket içi dahilileri ve kayıtlı müşterileri tek ekranda arayın, sık görüştüğünüz kişileri favorilere ekleyin ve geçmiş görüşmelerine hızla ulaşın.",
    screenshots: [
      {
        src: "/screenshots/tabs/call-panel/06-rehber.jpg",
        caption: "Temsilci Çağrı Paneli → Sekme 6: Rehber — İsim/şirket/numara araması, kurum içi dahililer ve hızlı çağrı başlatma",
        routeHint: "Temsilci Çağrı Paneli → Rehber"
      }
    ],
    fieldTable: [
      { field: "Alt Sekmeler (Tümü / Dahililer / Müşteriler / Favoriler / Son Aramalar)", type: "Hızlı Süzme", defaultVal: "Tümü", required: false, description: "İç personel dahilileri ile dış müşteri kartlarını anında ayırır; yıldızlı favorilere 1 tıkta erişirsiniz." },
      { field: "Esnek Arama (Ad, Soyad, Şirket, Telefon, E-Posta, Dahili)", type: "Anlık Filtre", defaultVal: "Son 10 Hane Uyumlu", required: false, description: "Numaranın başındaki +90 veya 0 fark etmeksizin eşleşen kişiyi anında bulur." },
      { field: "Tek Tık Ara / Aktif Çağrıyı Transfer Et / Müşteri 360°", type: "WebPhone Entegreli", defaultVal: "Anlık", required: false, description: "Aktif görüşme varken transfer butonu otomatik çıkar; boşta iken doğrudan arama başlatır." }
    ],
    sections: [
      {
        heading: "1. Kişisel Favori Rehberinizi Oluşturma",
        body: "Her gün aradığınız ekip arkadaşlarınızı veya VIP müşterilerinizi yıldız ikonuna tıklayarak Favoriler sekmesine sabitleyebilirsiniz.",
        steps: [
          "Üst arama çubuğundan kişiyi bulun.",
          "Yıldız ikonuna tıklayarak Favorilere ekleyin veya 'Ara' ile hemen çağrı başlatın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Yeni eklediğim müşteri rehberde görünmüyor", cause: "Kayıt farklı bir tenant altında eklenmiş veya sayfa yenilenmemiş.", solution: "Web Telefon üzerinden 'Rehbere Kaydet' ile eklenen kişiler anında tüm temsilcilerin Rehber sekmesine yansır." }
    ],
    relatedPages: ["rehber", "cagri-paneli-web-telefon-aktif-cagri", "cagri-paneli-hizli-arama"],
    relatedApis: ["GET /api/v1/contacts"]
  },
  {
    id: "cagri-paneli-cagri-gecmisi",
    number: "11",
    groupId: "temsilci-paneli",
    category: "Temsilci Çağrı Paneli",
    title: "Çağrı Paneli — Sekme 7: Çağrı Geçmişi (Kişisel CDR, Filtreler, Ses Kaydı & Transkript)",
    shortTitle: "7. Çağrı Geçmişi",
    menuPath: "Temsilci Çağrı Paneli → Çağrı Geçmişi",
    pbxRoute: "/?tab=cagri-merkezi",
    permissions: ["call_panel:tab_history", "call_panel:listen_records", "call_panel:view_transcripts"],
    badge: "Temsilci Rehberi 8/11 • Kişisel CDR • Transkript",
    readMinutes: 6,
    summary:
      "Kendi yaptığınız ve aldığınız tüm aramaların listesini sunar. Yetkinize göre ses kaydı dinleyebilir, görüşme dökümünü okuyabilir ve tek tıkla geri arayabilirsiniz.",
    screenshots: [
      {
        src: "/screenshots/tabs/call-panel/07-cagri-gecmisi.jpg",
        caption: "Temsilci Çağrı Paneli → Sekme 7: Çağrı Geçmişi — Kişisel gelen/giden/yanıtsız çağrı tablosu ve ses/transkript butonları",
        routeHint: "Temsilci Çağrı Paneli → Çağrı Geçmişi"
      }
    ],
    fieldTable: [
      { field: "Tarih, Yön & Numara/İsim Arama Filtreleri", type: "Bugün / 7 Gün / 30 Gün + Gelen/Giden/Cevapsız", defaultVal: "Sayfalamalı", required: false, description: "Geçmişte görüştüğünüz bir müşteriyi saniyeler içinde bulmanızı sağlar." },
      { field: "Satır İçi Ses Kaydı Dinleme (call_panel:listen_records)", type: "Oynatıcı", defaultVal: "Rol Yetkili", required: false, description: "Yetki verildiyse temsilci kendi unuttuğu bir adres/sipariş detayını ses kaydından tekrar dinleyebilir." },
      { field: "Çağrı Transkripti Popup'ı (call_panel:view_transcripts)", type: "Konuşmacı Ayrımlı Döküm", defaultVal: "Rol Yetkili", required: false, description: "Görüşmenin metin dökümünü satır içinden açıp kopyalamanızı sağlar." },
      { field: "Tekrar Ara & Doğrudan Yanıtsız Rozeti", type: "Tek Tık WebPhone", defaultVal: "Aktif", required: false, description: "Kuyruktan değil doğrudan dahilinize gelip kaçan çağrıları özel rozetle öne çıkarır." }
    ],
    editFormSections: [
      {
        level: 3,
        tabTitle: "Alt Panel: Çağrı Geçmişi Gelişmiş Filtre Çekmecesi",
        badge: "Çağrı Geçmişi → Filtreler",
        screenshot: { src: "/screenshots/tabs/call-panel/deep/history-filters.jpg", caption: "Çağrı Geçmişi → 'Filtreler' çekmecesi: Tarih aralığı, arama yönü ve numara/isim araması", routeHint: "Temsilci Çağrı Paneli → Çağrı Geçmişi → Filtreler" },
        description: "Sağ üstteki 'Filtreler' butonuna basıldığında açılan ve kişisel çağrı geçmişinizi yön, tarih ve anahtar kelimeye göre daraltan kontrol şerididir.",
        fields: [
          { name: "Tarih Filtresi, Yön Filtresi & Sayfa Başı Kayıt", type: "Gelen / Giden / Cevapsız + 10/25/50", defaultVal: "25 Satır", required: false, effect: "Uzun geçmişte aradığınız spesifik görüşmeye anında ulaşmanızı sağlar." }
        ]
      }
    ],
    sections: [
      {
        heading: "1. Görüşmede Kaçırdığınız Bilgiyi Saniyeler İçinde Doğrulama",
        body: "Müşterinin telefonla söylediği vergi numarası, adres veya kargo kodunu eksik not aldıysanız müşteriyi tekrar rahatsız etmeden transkript veya ses kaydından doğrulayabilirsiniz.",
        steps: [
          "'Filtreler' ile ilgili müşteriyi bulun.",
          "Satır sonundaki Transkript veya Ses Kaydı oynat ikonuna tıklayarak bilgiyi kontrol edin."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Ses kaydı veya transkript ikonları görünmüyor", cause: "Rolünüzde 'call_panel:listen_records' veya 'call_panel:view_transcripts' yetkisi kapalı.", solution: "Yöneticinizden Sistem Ayarları → Roller ekranından ilgili yetkiyi talep edebilirsiniz." }
    ],
    relatedPages: ["rapor-cdr", "cagri-paneli-kayip-cagri", "cagri-paneli-web-telefon-aktif-cagri"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "cagri-paneli-sesli-posta",
    number: "12",
    groupId: "temsilci-paneli",
    category: "Temsilci Çağrı Paneli",
    title: "Çağrı Paneli — Sekme 8: Sesli Posta (Görsel Voicemail Oynatıcı)",
    shortTitle: "8. Sesli Posta",
    menuPath: "Temsilci Çağrı Paneli → Sesli Posta",
    pbxRoute: "/?tab=cagri-merkezi",
    permissions: ["call_panel:tab_voicemail"],
    badge: "Temsilci Rehberi 9/11 • Görsel Voicemail • .WAV",
    readMinutes: 5,
    summary:
      "Telefon menüsü dinlemeden dahilinize bırakılan sesli mesajları ekrandan görüp dinleyebilir, dosya olarak indirebilir ve arayan kişiye doğrudan geri dönebilirsiniz.",
    screenshots: [
      {
        src: "/screenshots/tabs/call-panel/08-sesli-posta.jpg",
        caption: "Temsilci Çağrı Paneli → Sekme 8: Sesli Posta — Okunmamış rozeti, görsel WAV oynatıcı, indirme ve geri arama kontrolleri",
        routeHint: "Temsilci Çağrı Paneli → Sesli Posta"
      }
    ],
    fieldTable: [
      { field: "Okunmamış Bildirim Rozeti & Filtre (Tümü / Yeni)", type: "Kırmızı Sayaç", defaultVal: "Canlı", required: false, description: "Sol menüdeki kırmızı rozet dinlenmemiş kaç sesli mesajınız olduğunu anlık bildirir." },
      { field: "Görsel Ses Oynatıcı & .WAV İndirme", type: "İleri/Geri Sarma + İndir", defaultVal: "Tarayıcı İçi", required: false, description: "Mesajı dinlediğiniz anda otomatik 'Okundu' olarak işaretlenir; gerekirse .wav dosyası bilgisayara indirilebilir." },
      { field: "Tek Tıkla Geri Ara & Mesajı Sil", type: "WebPhone + Özel Silme Onayı", defaultVal: "Aktif", required: false, description: "Mesajı bırakan müşteriyi tek tıkla geri arayıp işiniz bitince sesli postayı temizleyebilirsiniz." }
    ],
    sections: [
      {
        heading: "1. Mesai Dışı Bırakılan Mesajları Hızlıca Eritme",
        body: "Sabah ofise geldiğinizde sol menüde kırmızı rozet görüyorsanız ilk iş olarak Sesli Posta sekmesini açıp bekleyen mesajları sırayla dinleyip geri arayabilirsiniz.",
        steps: [
          "Filtreyi 'Okunmamış' seçin.",
          "Mesajı oynatın ve hemen yanındaki 'Geri Ara' butonuyla müşteriye dönüş yapın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Bana hiç sesli mesaj düşmüyor", cause: "Kullanıcı kartınızda Sesli Posta aktif edilmemiş veya Cevapsız yönlendirme hedefi olarak atanmamış.", solution: "Yöneticinizden Kullanıcılar → Özellikler sekmesinde Sesli Posta'yı aktif etmesini isteyin." }
    ],
    relatedPages: ["rapor-sesli-posta", "kullanicilar", "cagri-paneli-kayip-cagri"],
    relatedApis: ["GET /api/voicemail"]
  },
  {
    id: "cagri-paneli-sohbet",
    number: "13",
    groupId: "temsilci-paneli",
    category: "Temsilci Çağrı Paneli",
    title: "Çağrı Paneli — Sekme 9: Sohbet (Müşteri Omnichannel & Ekip İçi Yazışma)",
    shortTitle: "9. Sohbet (Müşteri & Ekip)",
    menuPath: "Temsilci Çağrı Paneli → Sohbet",
    pbxRoute: "/?tab=cagri-merkezi",
    permissions: ["call_panel:tab_chat"],
    badge: "Temsilci Rehberi 10/11 • AI Devral • İç Sohbet",
    readMinutes: 7,
    summary:
      "Çağrı ekranından çıkmadan hem WhatsApp, Telegram, Instagram, Facebook ve e-posta müşteri mesajlarını yanıtlayın hem de ekip arkadaşlarınızla yazışın.",
    screenshots: [
      {
        src: "/screenshots/tabs/call-panel/09-sohbet.jpg",
        caption: "Temsilci Çağrı Paneli → Sekme 9: Sohbet — Müşteri sohbetleri, AI ↔ Temsilci devralma ve ekip içi anlık yazışma",
        routeHint: "Temsilci Çağrı Paneli → Sohbet"
      }
    ],
    fieldTable: [
      { field: "2 Ana Sekme (Müşteri Sohbetleri & Ekip İçi Yazışma)", type: "Birleşik Mesajlaşma (Pakete Duyarlı)", defaultVal: "Starter: Doğrudan Dahili Ekip Sohbeti", required: false, description: "Professional/Enterprise paketlerde dış müşteri kanalları ile şirket içi personel sohbetlerini temiz biçimde ayırır; Starter pakette (Omnichannel lisanssız) müşteri sohbetleri gizlenir ve sekme doğrudan 'Dahili Ekip Sohbeti' olarak açılır." },
      { field: "Sohbeti Temsilci Olarak Devral / AI Asistana Geri Devret", type: "Takeover Anahtarı", defaultVal: "Anlık", required: false, description: "AI asistanın yürüttüğü bir WhatsApp sohbetini tek tıkla devralabilir, özel soruyu yanıtladıktan sonra tekrar AI'a bırakabilirsiniz." },
      { field: "Yeni İç Yazışma Başlat & Gönderildi / İletildi / Okundu Tikleri", type: "Ekip İçi Chat", defaultVal: "Gerçek Zamanlı", required: false, description: "Görüşme sırasında yan departmandaki arkadaşınızdan sessizce bilgi almak için birebir iç sohbet başlatırsınız." },
      { field: "Mesaj / Sohbet Silme (Benden Sil) & Hızlı Cevaplar", type: "Özel Onay Modallı", defaultVal: "Aktif", required: false, description: "Mesaj kutusunda '/' kısayoluyla kurumsal hazır cevapları saniyeler içinde gönderebilirsiniz." }
    ],
    sections: [
      {
        heading: "1. Çağrı Sırasında Ekip Arkadaşından Sessiz Destek Alma",
        body: "Müşteriyi uzun süre bekleme müziğine almak yerine sohbet sekmesinden teknik ekip veya muhasebeye anlık mesaj yazıp saniyeler içinde yanıt alabilirsiniz.",
        steps: [
          "Sohbet sekmesinde 'Ekip İçi' görünümüne geçin ve 'Yeni İç Yazışma Başlat' ile arkadaşınızı seçin.",
          "Müşteri sohbetlerinde ise 'Devral' butonuna basıp yanıtınızı gönderin; gerekirse tekrar AI'a devredin."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Müşteriye mesaj gönderirken 'AI yanıtlıyor' uyarısı var", cause: "Sohbet henüz Yapay Zeka modunda.", solution: "Üstteki 'Sohbeti temsilci olarak devral' butonuna tıkladığınızda AI durur ve mesaj kutusu size açılır." }
    ],
    relatedPages: ["ortak-gelen-kutusu", "cagri-paneli-temsilciler", "rapor-omnichannel-sla"],
    relatedApis: ["GET /api/omnichannel/chats", "POST /api/omnichannel/chats/{session_id}/send"]
  },
  {
    id: "cagri-paneli-masa-telefonum",
    number: "14",
    groupId: "temsilci-paneli",
    category: "Temsilci Çağrı Paneli",
    title: "Çağrı Paneli — Sekme 10: Masa Telefonum (Canlı Görsel IP Telefon Tasarımcısı)",
    shortTitle: "10. Masa Telefonum (BLF)",
    menuPath: "Temsilci Çağrı Paneli → Masa Telefonum",
    pbxRoute: "/?tab=cagri-merkezi",
    permissions: ["call_panel:tab_deskphone"],
    badge: "Temsilci Rehberi 11/11 • Gerçek Cihaz Fotoğrafı • Canlı LCD • Check-Sync",
    readMinutes: 10,
    summary:
      "Masanızdaki Yealink, Grandstream, Fanvil veya Cisco telefonun BLF ve hızlı arama tuşlarını, zil sesini ve ekran ayarlarını görsel önizleme üzerinden kendiniz düzenleyip telefona gönderebilirsiniz.",
    screenshots: [
      {
        src: "/screenshots/tabs/call-panel/deep/deskphone-visual-simulator.jpg",
        caption: "Masa Telefonum — Gerçek Cihaz Fotoğraflı Canlı Görsel Tasarımcı (Yealink T42S ön cephe fotoğrafı üzerinde canlı LCD ekran, tıklanabilir ışıklı DSS/BLF tuşları, alt tuş özet şeridi ve Gerçek/Şematik geçiş anahtarı)",
        routeHint: "Temsilci Çağrı Paneli → Masa Telefonum → Tuşlar"
      }
    ],
    fieldTable: [
      { field: "Üst Aksiyon Çubuğu (Sıfırla • Kod Önizle • Kaydet • Hızlı Uygula • Telefona Gönder & Yeniden Başlat)", type: "5 Uzaktan Kontrol Butonu", defaultVal: "SIP NOTIFY", required: false, description: "'Hızlı Uygula' telefonu kapatmadan Check-Sync göndererek tuşları saniyeler içinde günceller; 'Telefona Gönder & Yeniden Başlat' tam provizyon uygular." },
      { field: "Gerçek Cihaz Fotoğrafı + Canlı LCD & Gerçek/Şematik Geçişi", type: "56 Model / 4 Marka (Yealink, Grandstream, Fanvil, Cisco)", defaultVal: "Gerçek Görünüm Varsayılan", required: false, description: "Telefonunuzun gerçek ön cephe fotoğrafı üzerinde canlı monokrom/renkli/dokunmatik LCD ekran ve ışıklı fiziksel tuşlar yer alır. Fotoğraf üzerindeki tuşlara veya alttaki özet kartlara tıklayarak işlev atayabilir; dilerseniz sağ üstten 'Şematik' görünüme geçebilirsiniz." },
      { field: "Rehberden Tek Tıkla Ata & Otomatik BLF Doldur", type: "BLF / Speed Dial / Voicemail / DND / Transfer / Pickup", defaultVal: "Otomatik İsimli", required: false, description: "Sağdaki dahili listesinden tek tıkla arkadaşınızı seçtiğinizde BLF meşguliyet izleme ve tek tuşla çağrı çekme otomatik tanımlanır." },
      { field: "Meşguliyet Genişleme Modülleri (Sidecar / EXP43 / EXP50 / GBX20)", type: "Model Destekliyse", defaultVal: "Dinamik", required: false, description: "Sekreterya telefonlarına takılan 20–60 tuşlu yan genişleme modüllerini de aynı görsel ekrandan programlar." },
      { field: "Çift Yönlü Anlık DND & Çağrı Yönlendirme Senkronizasyonu", type: "Yealink • Grandstream • Fanvil", defaultVal: "Yeniden Başlatmasız", required: false, description: "Masa telefonundan veya Nornia panelinden yapılan DND ve Her Zaman / Meşgul / Cevapsız çağrı yönlendirme değişiklikleri cihaz yeniden başlamadan iki yönlü anlık senkronize edilir." }
    ],
    editFormSections: [
      {
        level: 3,
        tabTitle: "Alt Sekme 10.1: Ses & Zil Ayarları (Zil Melodisi Dinleme, Kodek & İnterkom)",
        badge: "Masa Telefonum → Ses & Zil",
        screenshot: { src: "/screenshots/tabs/call-panel/deep/deskphone-tab-audio.jpg", caption: "Masa Telefonum → Ses & Zil sekmesi: Fiziksel masa telefonu zil melodisi seçimi, tarayıcıdan ön dinleme ve ses ayarları", routeHint: "Masa Telefonum → Ses & Zil" },
        description: "Fiziksel masa telefonunun zil melodisini tarayıcıdan dinleyerek seçmenizi ve interkom/otomatik cevap tercihlerinizi düzenlemenizi sağlar.",
        fields: [
          { name: "Zil Melodisi + 'Melodiyi Dinle' & Donanım Ses Tercihleri", type: "Ring1..Ring8 + İnterkom", defaultVal: "Ring1.wav", required: false, effect: "Kaydedilip 'Hızlı Uygula' dendiğinde masa telefonunuzun zil sesi anında değişir." }
        ]
      },
      {
        level: 3,
        tabTitle: "Alt Sekme 10.2: Ekran Ayarları (LCD Dil, Saat Formatı, Arka Işık & Bekleme Etiketi)",
        badge: "Masa Telefonum → Ekran",
        screenshot: { src: "/screenshots/tabs/call-panel/deep/deskphone-tab-screen.jpg", caption: "Masa Telefonum → Ekran sekmesi: Telefon LCD dili, 24/12 saat biçimi ve ekran tercihleri", routeHint: "Masa Telefonum → Ekran" },
        description: "Fiziksel telefonunuzun LCD ekranında görünecek dil, saat formatı ve bekleme ekranı görünümünü özelleştirir.",
        fields: [
          { name: "LCD Ekran Dili, Saat Biçimi & Arka Işık", type: "Türkçe/English + 24s/12s", defaultVal: "Türkçe / 24 Saat", required: false, effect: "Değişiklikler soldaki canlı LCD simülatöründe anında önizlenir." }
        ]
      },
      {
        level: 3,
        tabTitle: "Alt Sekme 10.3: Provizyon Sekmesi (LAN / WAN URL & Son Provizyon Durumu)",
        badge: "Masa Telefonum → Provizyon",
        screenshot: { src: "/screenshots/tabs/call-panel/deep/deskphone-tab-provision.jpg", caption: "Masa Telefonum → Provizyon sekmesi: LAN/WAN Auto-Provision URL kopyalama ve cihaz MAC/Endpoint bilgileri", routeHint: "Masa Telefonum → Provizyon" },
        description: "Telefonunuzun MAC adresi, SIP Endpoint kimliği, son provizyon saati ve ofis içi (LAN) / uzak şube (WAN) kurulum bağlantılarını gösterir.",
        fields: [
          { name: "LAN URL Kopyala / WAN URL Kopyala & Son Provizyon Damgası", type: "Zero-Touch URL", defaultVal: "HTTP/HTTPS", required: false, effect: "Telefonu sıfırdan kurarken web arayüzündeki Auto Provision Server URL alanına yapıştırılır." }
        ]
      },
      {
        level: 3,
        tabTitle: "Alt Pencere 10.4: Canlı Oto-Provizyon Kodu (.CFG / .XML) Önizle & İndir Modalı",
        badge: "Masa Telefonum → Kod Önizle",
        screenshot: { src: "/screenshots/tabs/call-panel/deep/deskphone-cfg-preview.jpg", caption: "Masa Telefonum → 'Kod Önizle' Modalı: Telefon için üretilen canlı .cfg/.xml konfigürasyon dosyasını inceleme, kopyalama ve indirme", routeHint: "Masa Telefonum → Kod Önizle" },
        description: "Santralin seçtiğiniz tuş ve ayarlara göre anlık ürettiği ham `.cfg`/`.xml` dosyasını telefona göndermeden önce görmenizi ve indirmenizi sağlar.",
        fields: [
          { name: "Canlı .CFG / .XML İçeriği, 'Kopyala' & 'İndir'", type: "Yealink / Fanvil / Grandstream / Cisco / Snom", defaultVal: "Anlık Render", required: false, effect: "SIP hesabı, kodek önceliği, DTMF ve tüm BLF/DSS satırlarının eksiksiz üretildiğini doğrular." }
        ]
      }
    ],
    sections: [
      {
        heading: "1. 30 Saniyede Masa Telefonunuza BLF Tuşu Ekleme",
        body: "BT ekibine destek talebi açmadan kendi masa telefonunuzun yan tuşlarını anında güncelleyebilirsiniz:",
        steps: [
          "Soldaki görsel telefon üzerinde boş bir tuşa (örn. T2) tıklayın.",
          "Sağdaki 'Rehberden Tek Tıkla Ata' listesinden izlemek istediğiniz arkadaşınızı seçin.",
          "Üstten 'Kaydet' ve ardından 'Hızlı Uygula' butonuna basın; telefonunuz kapanmadan 5 saniye içinde yeni tuş ekranda görünür."
        ]
      }
    ],
    troubleshooting: [
      { problem: "'Tanımlı Fiziksel Masa Telefonunuz Bulunmamaktadır' mesajı çıkıyor", cause: "Hesabınıza yalnızca WebPhone tanımlı, fiziksel IP telefon MAC eşleştirmesi yapılmamış.", solution: "Sistem yöneticiniz Santral → Kullanıcılar → SIP veya Oto Provizyon ekranından masa telefonunuzun MAC adresini dahilinize atadığında bu tasarım stüdyosu otomatik açılır." }
    ],
    relatedPages: ["oto-provizyon", "kullanicilar", "cagri-paneli-web-telefon-aktif-cagri"],
    relatedApis: ["GET /api/deskphone/my-device", "POST /api/deskphone/my-device/save"]
  }
];
