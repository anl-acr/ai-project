export const CHAPTERS_CAGRI_YONLENDIRME = [
  {
    id: "arama-akis-yonetimi",
    number: "28",
    groupId: "cagri-yonlendirme",
    category: "Çağrı & Yönlendirme",
    title: "Arama Akış Yönetimi (Görsel CallFlow & IVR Tasarımcısı)",
    shortTitle: "Arama Akış Yönetimi",
    menuPath: "Çağrı & Yönlendirme → Arama Akış Yönetimi",
    pbxRoute: "/?tab=arama-akislari",
    permissions: ["call_flow:read", "call_flow:write", "call_flow:delete"],
    badge: "Sürükle-Bırak IVR • Simülatör • Koşullu Dallanma",
    readMinutes: 14,
    summary:
      "Gelen çağrıların nasıl karşılanacağını sürükle-bırak düğümlerle kurguladığınız görsel IVR editörü. Mesai kontrolü, anons, tuşlama menüsü, API sorgusu ve kuyruk yönlendirmelerini tek tuvalde birleştirir.",
    screenshots: [
      {
        src: "/screenshots/26-call-flow.jpg",
        caption: "Arama Akış Yönetimi (CallFlow Editor) — Sürükle-bırak IVR akış tuvali, Mesai/Tatil dalları ve düğüm özellikleri",
        routeHint: "Çağrı & Yönlendirme → Arama Akış Yönetimi"
      },
      {
        src: "/screenshots/callflow-menu-ext-dial.jpg",
        caption: "IVR Menü Düğümü — 'Menü İçinde Dahili Numara Tuşlama' anahtarı, çift listeli dahili seçici ve 'Tümünü Ekle' kontrolü",
        routeHint: "Arama Akış Yönetimi → Menü Düğümü Ayarları"
      },
      {
        src: "/screenshots/callflow-digit-timerule.png",
        caption: "IVR Menü Tuş Bazlı Zaman Dilimi — Her tuş (1-2-3...) için Merkezi Mesai veya Özel Saat/Günler ve Mesai Dışı / Resmi Tatil aksiyon yönetimi",
        routeHint: "Arama Akış Yönetimi → Menü Düğümü → Tuş Zaman Dilimi"
      }
    ],
    fieldTable: [
      { field: "Akış Başlangıcı (node-start)", type: "Kök Düğüm", defaultVal: "Her akışta 1 adet", required: true, description: "Gelen Arama Kuralından (DID) gelen çağrının akışa girdiği giriş noktası." },
      { field: "Senaryo (Mesai & Resmi Tatil Kontrolü)", type: "Merkezi Takvim Canlı Önizleme / Özel Saat", defaultVal: "3 Çıkış (Mesai İçi / Dışı / Tatil)", required: false, description: "'Merkezi Mesai & Resmi Tatil Takvimini Kullan' işaretlendiğinde sistemin güncel mesai saatleri (örn. 09:00–19:00) ve resmi tatilleri canlı olarak çekilip hem düzenleme penceresinde hem tuval düğüm kartında gösterilir." },
      { field: "IVR Tuşlama Menüsü (DTMF)", type: "0–9, *, # + Tekrar/Hata Kolu", defaultVal: "Timeout 8 sn, 3 deneme", required: false, description: "Kayıtlı anons veya TTS okuyup müşterinin tuşladığı rakama göre (1: Satış, 2: Destek vb.) ilgili kola yönlendirir. Hatalı tuşlamada döngü veya operatör koluna geçer." },
      { field: "Menü İçinde Dahili Numara Tuşlama", type: "Aç/Kapat + Çift Listeli Seçici + Tümünü Ekle", defaultVal: "Kapalı", required: false, description: "Aktif edildiğinde arayan kişi IVR menüsü okunurken izin verilen dahili numarayı (örn. 1000) doğrudan tuşlayarak bağlanabilir. Hangi dahililerin aranabileceği soldan sağa seçilir veya 'Tümünü Ekle' ile toplu eklenir." },
      { field: "Menü Tuşlarına Özel Zaman Dilimi Bağlama", type: "Tuş Bazlı Merkezi / Özel Saat + Mesai Dışı & Tatil Aksiyonu", defaultVal: "Tuş Bazlı Aç/Kapat", required: false, description: "Tek bir IVR menüsündeki 1-2-3 gibi tuşlara ayrı zaman kuralı bağlanabilir. Mesai içinde çağrı tuşun ana portuna gider; Mesai Dışı ve Resmi Tatil durumlarında ise satır içinden (Anons+Kapat, Dahili, Kuyruk, Çalma Grubu, AI Asistan, CallFlow veya Kapat) aksiyon yönetilir." },
      { field: "Anons Oynat (recorded / tts)", type: "Ses Dosyası / TTS", defaultVal: "Kesintisiz veya Tuşla Geçilebilir", required: false, description: "KVKK bilgilendirme, kampanya veya tatil duyurusu çalar." },
      { field: "Koşul / Değişken & API Sorgusu", type: "true / false veya success / error", defaultVal: "Dinamik", required: false, description: "Arayan numara, DID veya Evrensel API sorgu sonucuna (örn. VIP müşteri mi?) göre akışı dinamik dallandırır." },
      { field: "Hedefe Yönlendir", type: "ACD Kuyruk / Dahili / AI Temsilci / Konferans / Dış Numara / Sesli Posta", defaultVal: "Seçimli", required: true, description: "Çağrıyı son hedefe iletir; ulaşılamazsa alternatif kol (fallback) tanımlanabilir." },
      { field: "Canlı Akış Simülatörü", type: "Test Aracı (/api/settings/call-flow/simulate)", defaultVal: "Ücretsiz Test", required: false, description: "Gerçek telefon aramadan örnek tarih, saat, arayan numara ve tuşlama vererek çağrının hangi düğümlerden geçtiğini adım adım simüle eder." }
    ],
    sections: [
      {
        heading: "1. Örnek Kurumsal 7/24 Hibrit (İnsan + AI) CallFlow Mimarisi",
        body: "En yaygın kurumsal senaryoda mesai saatlerinde müşteri IVR'dan satış/destek kuyruğuna gider; mesai dışında veya resmi tatillerde ise doğrudan Yapay Zeka Sesli Asistanı devreye girerek 7/24 sipariş/randevu alır:",
        codeBlock: {
          title: "Örnek CallFlow Dallanma Şeması",
          lang: "text",
          code: `[Akış Başlangıcı (DID: 908503607390)]
   └── [Mesai & Tatil Kontrolü]
         ├── (Mesai Saatleri: Pzt-Cum 09:00-18:00)
         │     └── [KVKK & Karşılama IVR Menüsü]
         │           ├── Tuş 1 -> [ACD Kuyruk: 2000 Satış] --(120sn Taşma)--> [AI Asistan: Sales_AI]
         │           ├── Tuş 2 -> [ACD Kuyruk: 2001 Teknik Destek]
         │           ├── Tuş 0 / Zaman Aşımı -> [Resepsiyon Dahili: 1000]
         ├── (Mesai Dışı)
         │     └── [Anons: Mesai Dışı] -> [AI Asistan: 7/24 Nöbetçi Asistan]
         └── (Resmi Tatil)
               └── [Anons: Bayram/Tatil Duyurusu] -> [Sesli Posta / WhatsApp Yönlendirme]`
        }
      },
      {
        heading: "2. Çoklu Akış (Workflow) Yönetimi",
        body: "Birden fazla bağımsız arama akışı (örn. Ana Hat IVR, Teknik Destek Hattı IVR, Kampanya Hattı) oluşturup her birini Gelen Arama Kurallarında farklı DID numaralarına bağlayabilirsiniz."
      }
    ],
    troubleshooting: [
      { problem: "IVR tuşlamalarım algılanmıyor", cause: "SIP Trunk DTMF modu operatörle uyuşmuyor (inband vs rfc4733).", solution: "Santral → Dış Hat Tanımı → Gelişmiş sekmesinde DTMF modunu 'rfc4733' (veya 'auto') yapıp kaydedin." },
      { problem: "Tasarladığım yeni CallFlow devreye girmedi", cause: "Akış kaydedilmiş ama Gelen Arama Kuralında hedef olarak bu akış seçilmemiş.", solution: "Santral → Gelen Arama Kuralı ekranında ilgili DID'nin hedefini yeni CallFlow olarak seçip kaydedin." }
    ],
    relatedPages: ["gelen-arama-kurali", "mesai-ve-resmi-tatiller", "anons-yonetimi", "ai-temsilcileri"],
    relatedApis: ["GET /api/v1/inbound-rules", "POST /api/v1/inbound-rules"]
  },
  {
    id: "mesai-ve-resmi-tatiller",
    number: "29",
    groupId: "cagri-yonlendirme",
    category: "Çağrı & Yönlendirme",
    title: "Mesai Saatleri & Resmi Tatil Takvimi",
    shortTitle: "Mesai & Resmi Tatiller",
    menuPath: "Çağrı & Yönlendirme → Mesai & Resmi Tatiller",
    pbxRoute: "/?tab=mesai-ve-tatiller",
    permissions: ["work_hours:read", "work_hours:write", "work_hours:delete"],
    badge: "Haftalık Takvim • Türkiye Resmi Tatilleri • Öğle Arası",
    readMinutes: 7,
    summary:
      "Şirketinizin haftalık çalışma saatlerini, öğle aralarını, resmi ve dini tatil günlerini tanımlayarak çağrıların mesai içi ve dışı akışlara doğru yönlenmesini sağlar.",
    screenshots: [
      {
        src: "/screenshots/27-work-hours.jpg",
        caption: "Mesai & Resmi Tatiller — Haftalık gün-saat takvimi ve resmi tatil günleri listesi",
        routeHint: "Çağrı & Yönlendirme → Mesai & Resmi Tatiller"
      }
    ],
    fieldTable: [
      { field: "Gün Bazlı Çalışma Saatleri", type: "Pazartesi–Pazar (Başlangıç–Bitiş)", defaultVal: "Pzt–Cum 09:00–18:00", required: true, description: "Her gün bağımsız açık/kapalı işaretlenebilir (örn. Cumartesi 09:00–13:00 yarım gün, Pazar kapalı)." },
      { field: "Resmi Tatiller Listesi", type: "Tarih + Ad + Tekrarlama", defaultVal: "TR Resmi Tatiller Hazır", required: false, description: "Tarih geldiğinde CallFlow'un 'Resmi Tatil (holiday)' kolunu ve WhatsApp mesai dışı otomatik yanıtını otomatik tetikler." },
      { field: "Özel Şirket Tatili / Acil Kapanış", type: "Tarih Aralığı", defaultVal: "Opsiyonel", required: false, description: "Planlı bakım, elektrik kesintisi veya şirket etkinliği günlerinde tek tıkla tatil anonsuna geçebilirsiniz." },
      { field: "Saat Dilimi", type: "Timezone", defaultVal: "Europe/Istanbul (UTC+3)", required: true, description: "Sistem Ayarları → Tarih, Saat & Bölge Ayarları ile tam senkronizedir." }
    ],
    sections: [
      {
        heading: "1. Hem Sesli Santral, Hem AI Mesai Koruması Hem WhatsApp AI ile Ortak Kullanım",
        body: "Burada belirlediğiniz mesai ve tatil saatleri tek merkezden üç noktayı yönetir: (1) Arama Akışı (CallFlow) Mesai Kontrol düğümü, (2) AI Sesli Asistan Mesai Dışı Canlı Aktarım Koruması ve direkt dahili mesai dışı anonsu (abonenin kişisel çağrı geçmişine cevapsız kayıt + bildirim düşerek, kuyruk kayıp çağrılarını kirletmeden), (3) WhatsApp Mesai Dışı Otomatik Yanıtlayıcı (After-Hours Auto-Responder)."
      }
    ],
    troubleshooting: [
      { problem: "Saat 10:00 olmasına rağmen santral mesai dışı anonsu çalıyor", cause: "Sunucu saat dilimi UTC'de kalmış veya o gün Resmi Tatiller listesinde işaretli olabilir.", solution: "Sistem Ayarları → Tarih, Saat & Bölge ekranında Europe/Istanbul (UTC+3) seçili olduğunu ve bugün için aktif tatil kaydı olmadığını kontrol edin." }
    ],
    relatedPages: ["arama-akis-yonetimi", "bakim-yedekleme-ve-kayit-saklama", "ortak-gelen-kutusu"],
    relatedApis: ["GET /api/system/overview"]
  },
  {
    id: "dis-arama-dialer",
    number: "30",
    groupId: "cagri-yonlendirme",
    category: "Çağrı & Yönlendirme",
    title: "Otomatik Dış Arama (Outbound Dialer & Kampanyalar)",
    shortTitle: "Dış Arama (Dialer)",
    menuPath: "Çağrı & Yönlendirme → Dış Arama (Dialer)",
    pbxRoute: "/?tab=dis-arama-dialer",
    permissions: ["dialer:read", "dialer:write", "dialer:delete"],
    badge: "AI Dialer • Kuyruk Dialer • CSV • Tekrar Deneme",
    readMinutes: 10,
    summary:
      "Randevu hatırlatma, bilgilendirme, anket veya satış aramaları için müşteri listelerini otomatik arar; açılan çağrıları AI asistana, kuyruğa veya anonsa bağlar.",
    screenshots: [
      {
        src: "/screenshots/28-dialer.jpg",
        caption: "Dış Arama (Dialer) — Kampanya kartları, canlı ilerleme çubuğu, CSV numara yükleme ve Başlat/Duraklat kontrolü",
        routeHint: "Çağrı & Yönlendirme → Dış Arama (Dialer)"
      }
    ],
    fieldTable: [
      { field: "Kampanya Adı & Çağrı Yanıtlandığında Hedef", type: "AI Asistan / ACD Kuyruk / Anons Oku & Kapat / Arama Akışı (IVR)", defaultVal: "AI Asistan", required: true, description: "AI Modu: Müşteri açtığında seçilen AI Temsilci kişiselleştirilmiş veriyle konuşur. Kuyruk Modu: Müsait temsilciye aktarır. Anons Oku & Kapat: Seçili sesli anonsu çalıp çağrıyı otomatik sonlandırır ve CDR'a işler. Arama Akışına Git: Seçili görsel IVR / çağrı akışını (AudioSocket) başlatır." },
      { field: "Eşzamanlı Kanal Sayısı (Concurrency)", type: "Integer (1–50)", defaultVal: "3", required: true, description: "Aynı anda kaç dış arama yapılacağını belirler. Lisans ve SIP Trunk kanal limitini aşmamalıdır." },
      { field: "Çıkış CallerID & Zaman Penceresi", type: "DID + Saat Aralığı", defaultVal: "09:30–18:30", required: true, description: "Müşterilerin gece veya mesai dışında aranmasını yasal olarak engelleyen çalışma saati penceresi." },
      { field: "Kampanya Bazlı Gerçek Zamanlı Canlı Pano (Live Dashboard)", type: "Satır İkonu (Canlı Pano)", defaultVal: "Anlık Trafik & Hız", required: false, description: "Her kampanya satırındaki canlı pano ikonuna tıklandığında o kampanyanın anlık aktif çağrılarını, ulaşma/cevaplama/meşgul/cevapsız dağılımını, çağrı hızını (pacing) ve CDR senkronlu sonuç akışını gerçek zamanlı izlersiniz." },
      { field: "Tekrar Deneme (Retry) Politikası & Detaylı Kampanya Raporu", type: "Deneme Sayısı + Bekleme (dk) + Rapor", defaultVal: "2 deneme / 30 dk arayla", required: false, description: "Meşgul veya cevapsız kalan numaraları belirtilen dakika sonra otomatik tekrar arar; tüm numara bazlı sonuçlar Kampanya & Geri Arama Raporu'na ve grafik görünümüne anlık aktarılır." },
      { field: "CSV / Excel Liste Yükleme", type: "phone, name, custom_data", defaultVal: "UTF-8 CSV", required: true, description: "Müşteriye özel sütunlar (örn. fatura_tutari, arac_plakasi) AI asistanın sistem bağlamına otomatik geçer." }
    ],
    sections: [
      {
        heading: "1. Örnek CSV Kampanya Dosya Biçimi",
        body: "Kampanya oluşturduktan sonra aşağıdaki formatta CSV dosyanızı yükleyip 'Başlat' butonuna basmanız yeterlidir:",
        codeBlock: {
          title: "Örnek Dialer CSV Dosyası (UTF-8)",
          lang: "csv",
          code: `phone,name,randevu_tarihi,not
05321234567,Ahmet Yılmaz,25 Kasım 14:30,Yıllık bakım teyidi
05429876543,Ayşe Kaya,25 Kasım 16:00,Demo görüşmesi hatırlatma`
        }
      }
    ],
    troubleshooting: [
      { problem: "Kampanyayı başlattım ama hiç arama çıkmıyor", cause: "Şu anki saat kampanya zaman penceresi dışında, aktif SIP Trunk yok veya listede 'Bekliyor (pending)' kayıt kalmamış.", solution: "Kampanya zaman penceresini ve yüklenen numara listesinde bekleyen kayıt sayısını kontrol edin." }
    ],
    relatedPages: ["ai-temsilcileri", "dis-hat-tanimi", "rapor-voip-kalite-mos"],
    relatedApis: ["GET /api/settings/dialer/campaigns", "POST /api/settings/dialer/campaigns", "POST /api/settings/dialer/campaigns/{campaign_id}/upload-list", "POST /api/settings/dialer/campaigns/{campaign_id}/control"]
  },
  {
    id: "randevu-takvimi",
    number: "31",
    groupId: "cagri-yonlendirme",
    category: "Çağrı & Yönlendirme",
    title: "Randevu Takvimi (AI & Temsilci Randevu Yönetimi)",
    shortTitle: "Randevu Takvimi",
    menuPath: "Çağrı & Yönlendirme → Randevu Takvimi",
    pbxRoute: "/?tab=takvim",
    permissions: ["calendar:read", "calendar:write", "calendar:delete"],
    badge: "AI Otomatik Kayıt • Tam CRUD • Çakışma Kontrolü • ICS & Excel",
    readMinutes: 6,
    summary:
      "Sesli asistanların, WhatsApp botlarının ve temsilcilerin oluşturduğu tüm müşteri randevularını tam CRUD yönetimi, çakışma kontrolü, tek tık arama ve ICS/Excel dışa aktarımıyla yönettiğiniz ekran.",
    screenshots: [
      {
        src: "/screenshots/29-calendar.jpg",
        caption: "Randevu Takvimi — AI ve temsilci tarafından alınan randevular, durum filtreleri ve yeni randevu ekleme",
        routeHint: "Çağrı & Yönlendirme → Randevu Takvimi"
      }
    ],
    fieldTable: [
      { field: "Müşteri Adı & Telefonu", type: "Metin + Telefon", defaultVal: "Zorunlu", required: true, description: "Randevu sahibinin kimliği; tek tıkla WebPhone ile aranabilir veya WhatsApp teyit mesajı gönderilebilir." },
      { field: "Randevu Tarih & Saati", type: "YYYY-MM-DD HH:MM", defaultVal: "Zorunlu", required: true, description: "AI Asistan canlı çağrıda çakışma kontrolü yaparak müsait saate doğrudan kayıt oluşturur." },
      { field: "Kaynak (AI / Temsilci / API)", type: "Otomatik Rozet", defaultVal: "Otomatik", required: false, description: "Randevunun telefon AI asistanından mı, WhatsApp'tan mı yoksa dış API'den mi geldiğini gösterir." },
      { field: "Tam CRUD, Çakışma Kontrolü & ICS / Excel Dışa Aktarım", type: "Ekle / Düzenle / Sil + .ics & .xlsx", defaultVal: "Tenant İzoleli", required: false, description: "Yeni randevu ekleme, saat/durum güncelleme, aynı saat çakışma uyarısı, tek tıkla Web Telefon araması ve takvim uygulamaları (Outlook / Google / Apple Calendar) için .ics ile raporlama için Excel (.xlsx) dışa aktarımı sunar." },
      { field: "Durum", type: "Bekliyor / Onaylandı / Tamamlandı / İptal", defaultVal: "Onaylandı", required: false, description: "AI Randevu & Bilgi Bankası Raporu'nda dönüşüm oranı hesaplanır." }
    ],
    sections: [
      {
        heading: "1. AI Sesli Asistan ile Otomatik Randevu Alma",
        body: "AI Temsilci konuşma sırasında müşteriden ad, telefon ve uygun tarih/saati aldığında Async Tool Engine üzerinden arka planda PostgreSQL appointments tablosuna kaydı işler ve müşteriye sesli teyit verir. Kayıt saniyeler içinde bu takvimde görünür."
      }
    ],
    troubleshooting: [
      { problem: "AI görüşmede randevu aldığını söyledi ama takvimde görünmüyor", cause: "AI senaryosunda randevu oluşturma aracı/talimatı aktif değil veya tenant eşleşmesi farklı.", solution: "AI Temsilcisi ayarlarında randevu aracının etkin olduğunu ve doğru aktif tenant'a baktığınızı doğrulayın." }
    ],
    relatedPages: ["ai-temsilcileri", "rapor-duygu-analizi", "ortak-gelen-kutusu"],
    relatedApis: ["GET /api/v1/appointments", "POST /api/v1/appointments"]
  }
];
