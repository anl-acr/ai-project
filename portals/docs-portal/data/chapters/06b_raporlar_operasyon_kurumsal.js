// Çağrı Raporları & Analiz — Raporlar 23–44 (Her Rapor İçin Ayrı Sayfa, Canlı Görsel & PDF)
export const CHAPTERS_RAPORLAR_B = [
  {
    id: "rapor-hatali-cagri",
    number: "55",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Hatalı & Eşleşmeyen Çağrı Raporu (Arıza & Yetki Teşhisi)",
    shortTitle: "Hatalı & Eşleşmeyen Çağrı",
    menuPath: "Çağrı Raporları & Analiz → Hatalı & Eşleşmeyen Çağrı",
    pbxRoute: "/?tab=raporlar-hatali-cagri",
    permissions: ["reports_invalid_calls:access"],
    badge: "Rapor 23/48 • SIP Hata Teşhisi",
    readMinutes: 6,
    summary:
      "Yanlış çevrilen numaraları, yetkisiz çıkış denemelerini, kuralı eşleşmeyen gelen aramaları ve operatör kaynaklı red hatalarını anlaşılır nedenleriyle listeler.",
    screenshots: [
      { src: "/screenshots/reports/rapor-hatali-cagri.jpg", caption: "Hatalı & Eşleşmeyen Çağrı — Başarısız arama denemeleri ve Türkçe kök neden teşhisi", routeHint: "Çağrı Raporları & Analiz → Hatalı & Eşleşmeyen Çağrı" },
      { src: "/screenshots/reports/charts/rapor-hatali-cagri-grafik.jpg", caption: "Hatalı & Eşleşmeyen Çağrı — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Hatalı & Eşleşmeyen Çağrı → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Arayan, Çevrilen Numara & Hata Kategorisi", type: "Kural Yok / Yetkisiz / Operatör Reddi / Karantina", defaultVal: "Otomatik Teşhis", required: false, description: "Bir kullanıcı 'dışarıyı arayamıyorum' dediğinde saniyeler içinde eksik giden kuralı veya operatör hatasını gösterir." },
      { field: "SIP Yanıt Kodu & Önerilen Çözüm", type: "403 / 404 / 486 / 503", defaultVal: "Türkçe Açıklama", required: false, description: "Teknik SIP kodlarını yöneticinin hemen düzeltebileceği sade açıklamaya çevirir." }
    ],
    sections: [
      {
        heading: "1. Eksik Yönlendirme Kurallarını Anında Yakalama",
        body: "Yeni satın alınan bir 0850 hattı Gelen Arama Kuralı'na eklenmeyi unutulursa gelen çağrılar anında bu raporda görünür.",
        steps: [
          "Son 24 saatteki hatalı çağrıları listeleyin.",
          "'DID Eşleşmedi' veya 'Giden Kural Yok' uyarısı veren numaralar için ilgili kuralı ekleyin."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Çok sayıda 'Yetkisiz Uluslararası Deneme' görünüyor", cause: "Bir abone yetkisi olmayan yurt dışı numara aramaya çalışıyor veya hesap ele geçirilmiş olabilir.", solution: "İlgili aboneyi kontrol edin; şüpheliyse Dış Arama Karantinası'na alıp SIP şifresini yenileyin." }
    ],
    relatedPages: ["giden-arama-kurali", "gelen-arama-kurali", "sorun-inceleme-sip-debugger"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-ivr-terk",
    number: "56",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "IVR Terk Oranı & Tuşlama (DTMF) Dağılım Raporu",
    shortTitle: "IVR Terk Oranı",
    menuPath: "Çağrı Raporları & Analiz → IVR Terk Oranı",
    pbxRoute: "/?tab=raporlar-ivr-terk",
    permissions: ["reports_ivr_drop:access"],
    badge: "Rapor 24/48 • CallFlow • DTMF Analizi",
    readMinutes: 6,
    summary:
      "Arayanların IVR menüsünde hangi tuşları seçtiğini ve menüyü tamamlamadan tam hangi adımda veya saniyede telefonu kapattığını gösterir.",
    screenshots: [
      { src: "/screenshots/reports/rapor-ivr-terk.jpg", caption: "IVR Terk Oranı — CallFlow düğüm bazlı terk yüzdeleri ve DTMF tuşlama dağılımı", routeHint: "Çağrı Raporları & Analiz → IVR Terk Oranı" },
      { src: "/screenshots/reports/charts/rapor-ivr-terk-grafik.jpg", caption: "IVR Terk Oranı — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → IVR Terk Oranı → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "IVR Düğüm Bazlı Giriş & Terk Oranı (%)", type: "Huni (Funnel) Analizi", defaultVal: "CallFlow Senkron", required: false, description: "Çok uzun veya karmaşık anons nedeniyle müşterilerin yarıda kapattığı düğümleri tespit eder." },
      { field: "DTMF Tuşlama Dağılımı (1–9, 0, *, #)", type: "Adet & %", defaultVal: "Tuş Bazlı", required: false, description: "En çok seçilen departmanı 1. sıraya alarak müşteri deneyimini hızlandırmanızı sağlar." }
    ],
    sections: [
      {
        heading: "1. IVR Menüsünü Sadeleştirme",
        body: "30 saniyeden uzun karşılama anonsları IVR terk oranını %25'in üzerine çıkarır; bu raporla hangi anonsun kısaltılması gerektiğini veriye dayalı görürsünüz.",
        steps: [
          "Terk yüzdesi %15 üzerindeki IVR düğümlerini belirleyin.",
          "Arama Akış Yönetimi'nde o düğümün anonsunu kısaltın ve en popüler seçeneği ilk sıraya alın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Hatalı/zaman aşımı tuşlama oranı yüksek", cause: "Anons bitmeden tuşlama izni veya bekleme süresi çok kısa.", solution: "CallFlow IVR düğümünde timeout süresini 5–7 sn yapın ve geçersiz tuşta otomatik ana kuyruğa aktarın." }
    ],
    relatedPages: ["arama-akis-yonetimi", "anons-yonetimi", "rapor-kuyruk-bekleme"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-aktarma-bekletme",
    number: "57",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Aktarma (Transfer) & Bekletme (Hold) Analiz Raporu",
    shortTitle: "Aktarma & Bekletme",
    menuPath: "Çağrı Raporları & Analiz → Aktarma & Bekletme",
    pbxRoute: "/?tab=raporlar-aktarma-bekletme",
    permissions: ["reports_transfer_hold:access"],
    badge: "Rapor 25/48 • Kör/Danışmalı • Hold sn",
    readMinutes: 6,
    summary:
      "Hangi temsilcilerin çağrıları daha sık aktardığını ve müşteriyi bekleme müziğinde ortalama ne kadar beklettiğini raporlar.",
    screenshots: [
      { src: "/screenshots/reports/rapor-aktarma-bekletme.jpg", caption: "Aktarma & Bekletme — Temsilci bazlı transfer adedi, aktarım matrisi ve ortalama Hold süresi", routeHint: "Çağrı Raporları & Analiz → Aktarma & Bekletme" },
      { src: "/screenshots/reports/charts/rapor-aktarma-bekletme-grafik.jpg", caption: "Aktarma & Bekletme — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Aktarma & Bekletme → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Transfer Adedi & Oranı (Kör / Danışmalı)", type: "Temsilci & Hedef Kırılımı", defaultVal: "call_legs Kaynaklı", required: false, description: "Gereksiz 'topu başkasına atma' davranışlarını ve yanlış IVR yönlendirmelerini ortaya çıkarır." },
      { field: "Ortalama & Maksimum Bekletme (Hold) Süresi", type: "Saniye", defaultVal: "Müşteri Sabır Metriği", required: false, description: "Müşteriyi uzun süre hatta bekleten bilgi eksikliklerini (RAG/AI Fısıldama ihtiyacı) tespit eder." }
    ],
    sections: [
      {
        heading: "1. Müşteriyi Departmanlar Arası Dolaştırmayı Önleme",
        body: "Bir kuyruktan başka bir kuyruğa sürekli transfer yapılıyorsa IVR anonsu net değildir veya temsilcinin yetkisi eksiktir.",
        steps: [
          "En sık transfer yapılan kaynak → hedef çiftlerini inceleyin.",
          "AI Fısıldama veya Bilgi Bankası (RAG) dokümanlarını güçlendirerek bekletme süresini düşürün."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Transfer sayısı yüksek ama hepsi AI'dan geliyor", cause: "AI Temsilcisi canlı aktarım kurallarıyla çağrıları satış/destek kuyruğuna devrediyor.", solution: "Temsilci filtresinden insan dahilileri seçerek sadece ekip içi transferleri ayrı değerlendirin." }
    ],
    relatedPages: ["rapor-cdr", "rapor-fcr", "rapor-sessizlik-soz-kesme"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-verimlilik-ab",
    number: "58",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Verimlilik Karşılaştırması (A/B Testi: AI vs. İnsan / Ekip vs. Ekip)",
    shortTitle: "Verimlilik Karşılaştırması",
    menuPath: "Çağrı Raporları & Analiz → Verimlilik Karşılaştırması",
    pbxRoute: "/?tab=raporlar-verimlilik",
    permissions: ["reports_ab_testing:access"],
    badge: "Rapor 26/48 • A/B Kıyas • FCR & CSAT",
    readMinutes: 6,
    summary:
      "Yapay zeka asistanları ile insan temsilcileri ya da iki farklı kuyruğu/senaryoyu konuşma süresi, çözüm oranı ve kalite puanı açısından karşılaştırır.",
    screenshots: [
      { src: "/screenshots/reports/rapor-verimlilik-ab.jpg", caption: "Verimlilik Karşılaştırması (A/B) — AI vs. İnsan veya farklı kuyruk/senaryo performans kıyası", routeHint: "Çağrı Raporları & Analiz → Verimlilik Karşılaştırması" }
    ],
    fieldTable: [
      { field: "Grup A vs. Grup B Karşılaştırma Kartları (Gerçek AI Algılama)", type: "AHT / FCR % / QA / Pozitif Duygu %", defaultVal: "AI vs. İnsan (isAiHandledCall)", required: false, description: "AI Temsilci çağrılarını gerçek oturum ve AI kimlik verisiyle tespit ederek insan temsilci çağrılarıyla karşılaştırır; yeni bir AI prompt veya senaryo değişikliğinin çözüm oranını gerçekten artırıp artırmadığını ölçer." },
      { field: "Kazanan Varyant & Yüzdesel Fark Göstergesi", type: "+% / -% Delta", defaultVal: "Otomatik Hesap", required: false, description: "Veriye dayalı optimizasyon kararları almanızı sağlar." }
    ],
    sections: [
      {
        heading: "1. AI Senaryosu ve Kuyruk Stratejisi Testi",
        body: "İki farklı karşılama veya satış senaryosunu aynı dönemde kıyaslayıp yüksek dönüşümlü olanı kalıcı hale getirebilirsiniz.",
        steps: [
          "Karşılaştırmak istediğiniz iki grubu (örn. Satış AI vs. Satış Kuyruğu) seçin.",
          "AHT, pozitif duygu ve çözüm yüzdelerindeki farkı inceleyin."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Gruplardan birinde veri yetersiz uyarısı var", cause: "İstatistiksel karşılaştırma için seçili dönemde yeterli çağrı oluşmamış.", solution: "Tarih aralığını Son 30 Gün veya 90 Gün olarak genişletin." }
    ],
    relatedPages: ["rapor-ai-insan-roi", "ai-temsilcileri", "rapor-kalite-degerlendirmeleri"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-musteri-cile-noktalari",
    number: "59",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Müşteri Çile Noktaları (Tekrarlayan Şikayet & Darboğaz Radarı)",
    shortTitle: "Müşteri Çile Noktaları",
    menuPath: "Çağrı Raporları & Analiz → Müşteri Çile Noktaları",
    pbxRoute: "/?tab=raporlar-cile-noktalari",
    permissions: ["reports_friction:access"],
    badge: "Rapor 27/48 • AI Kök Neden • Şikayet Kümesi",
    readMinutes: 6,
    summary:
      "Olumsuz duygu, uzun görüşme ve tekrar aramalardan yola çıkarak müşterilerin en çok takıldığı sorun başlıklarını öncelik sırasıyla listeler.",
    screenshots: [
      { src: "/screenshots/reports/rapor-musteri-cile-noktalari.jpg", caption: "Müşteri Çile Noktaları — Tekrarlayan şikayet kümeleri, etki skoru ve iyileştirme önerileri", routeHint: "Çağrı Raporları & Analiz → Müşteri Çile Noktaları" },
      { src: "/screenshots/reports/charts/rapor-musteri-cile-noktalari-grafik.jpg", caption: "Müşteri Çile Noktaları — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Müşteri Çile Noktaları → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Çile Noktası Kümesi & Etkilenen Müşteri Sayısı", type: "AI Kümeleme", defaultVal: "Şiddet Sıralı", required: false, description: "Yüzlerce ayrı şikayeti 5–10 somut iş problemine indirger." },
      { field: "Örnek Görüşme Linkleri & AI Çözüm Önerisi", type: "Kanıt + Aksiyon", defaultVal: "Otomatik", required: false, description: "Yönetim toplantılarında 'müşteriler neyden şikayet ediyor?' sorusunu gerçek ses kanıtlarıyla yanıtlar." }
    ],
    sections: [
      {
        heading: "1. Müşteri Kaybını (Churn) Kökünden Durdurma",
        body: "Aynı sorunun her hafta onlarca müşteriyi sinirlendirmesini beklemeden ilk dalgada yakalayıp süreç düzeltmesi yapabilirsiniz.",
        steps: [
          "En yüksek etki skoruna sahip ilk 3 çile noktasını açın.",
          "İlgili ürün, lojistik veya finans departmanına kanıt dökümlerle aksiyon açın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Çile noktaları listesi boş", cause: "Seçili dönemde negatif/şikayet içeren AI analizli çağrı tespit edilmemiş.", solution: "Tarih aralığını genişleterek tekrar kontrol edin." }
    ],
    relatedPages: ["rapor-duygu-analizi", "rapor-niyet-raporu", "rapor-ceo-ozeti"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-senaryo-sadakati",
    number: "60",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Senaryo Sadakati & Yasal Uyum (Compliance) Raporu",
    shortTitle: "Senaryo Sadakati",
    menuPath: "Çağrı Raporları & Analiz → Senaryo Sadakati Raporu",
    pbxRoute: "/?tab=raporlar-senaryo-sadakati",
    permissions: ["reports_compliance:access"],
    badge: "Rapor 28/48 • KVKK • Zorunlu Cümleler",
    readMinutes: 6,
    summary:
      "Görüşmelerde kullanılması gereken karşılama, KVKK metni, kimlik doğrulama veya yasal bilgilendirme adımlarına ne oranda uyulduğunu ölçer.",
    screenshots: [
      { src: "/screenshots/reports/rapor-senaryo-sadakati.jpg", caption: "Senaryo Sadakati — Zorunlu ifade uyum yüzdesi ve eksik bırakılan çağrıların denetim listesi", routeHint: "Çağrı Raporları & Analiz → Senaryo Sadakati Raporu" },
      { src: "/screenshots/reports/charts/rapor-senaryo-sadakati-grafik.jpg", caption: "Senaryo Sadakati — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Senaryo Sadakati Raporu → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Genel & Temsilci Bazlı Uyum Yüzdesi (%)", type: "0–100% Compliance", defaultVal: "Zorunlu Maddeler", required: false, description: "Finans, sigorta, sağlık ve telekom gibi regüle sektörlerde yasal ceza riskini sıfırlar." },
      { field: "İhlal / Eksik Cümle Listesi", type: "Çağrı + Ses + Transkript", defaultVal: "Anında Denetim", required: false, description: "Örn. 'Görüşmemiz kayıt altına alınmaktadır' veya kimlik doğrulama sorusu atlanan çağrıları tek tıkla ayıklar." }
    ],
    sections: [
      {
        heading: "1. Düzenleyici Kurum (BDDK / KVKK / BTK) Denetimine Hazırlık",
        body: "Tüm görüşmelerde zorunlu yasal ifadelerin okunduğunu belgelendirir ve uyumsuzlukları aynı gün giderir.",
        steps: [
          "Kural & Senaryo Editörü veya QA kriterlerinden zorunlu ifadelerinizi tanımlayın.",
          "Bu rapordan uyum oranı %95 altındaki temsilcilere hedefli hatırlatma yapın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Uyum %100 veya boş görünüyor", cause: "Zorunlu senaryo kuralları henüz tanımlanmamış.", solution: "Yapay Zeka → Kural & Senaryo Editörü ve Sistem Ayarları → Çağrı Kalite Kontrol kurallarını yapılandırın." }
    ],
    relatedPages: ["rapor-kalite-degerlendirmeleri", "kural-ve-senaryo-editoru", "roller-kvkk-ve-ldap"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-sessizlik-soz-kesme",
    number: "61",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Sessizlik (Dead-Air) & Söz Kesme (Talk-Over) Akustik Raporu",
    shortTitle: "Sessizlik & Söz Kesme",
    menuPath: "Çağrı Raporları & Analiz → Sessizlik & Söz Kesme",
    pbxRoute: "/?tab=raporlar-sessizlik",
    permissions: ["reports_silence:access"],
    badge: "Rapor 29/48 • Dead-Air • Talk-Over",
    readMinutes: 6,
    summary:
      "Ses kayıtlarını analiz ederek görüşmelerdeki uzun sessizlik sürelerini ve temsilcinin müşterinin sözünü kesme oranını raporlar.",
    screenshots: [
      { src: "/screenshots/reports/rapor-sessizlik-soz-kesme.jpg", caption: "Sessizlik & Söz Kesme — Ortalama Dead-Air süresi, Talk-Over oranı ve temsilci iletişim kalitesi", routeHint: "Çağrı Raporları & Analiz → Sessizlik & Söz Kesme" },
      { src: "/screenshots/reports/charts/rapor-sessizlik-soz-kesme-grafik.jpg", caption: "Sessizlik & Söz Kesme — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Sessizlik & Söz Kesme → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Ortalama & Maksimum Sessizlik (Dead-Air sn)", type: "Saniye / %", defaultVal: "Akustik Analiz", required: false, description: "Yüksek sessizlik, temsilcinin bilgi ararken müşteriyi hatta sessizce beklettiğini veya CRM ekranının yavaş kaldığını gösterir." },
      { field: "Söz Kesme (Talk-Over) Oranı (%)", type: "Çakışan Konuşma %", defaultVal: "Nezaket Metriği", required: false, description: "Müşteri cümlesini bitirmeden sık sık araya giren temsilcileri tespit ederek iletişim koçluğu sağlar." }
    ],
    sections: [
      {
        heading: "1. Müşteri İletişim Kalitesini Akustik Veriyle İyileştirme",
        body: "Dead-Air oranı yüksek temsilcilere AI Fısıldama ve Hızlı CRM Screen Pop açarak bilgi arama sessizliğini ortadan kaldırabilirsiniz.",
        steps: [
          "Sessizlik oranı %20 üzerindeki görüşmeleri filtreleyin.",
          "Ses kaydını dinleyip beklemenin bilgi eksikliğinden mi yoksa teknik bir kesintiden mi kaynaklandığını doğrulayın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Söz kesme oranı her çağrıda yüksek çıkıyor", cause: "Kulaklık mikrofonuna hoparlörden yankı (echo) sızıyor olabilir.", solution: "Avatar → Profil Ayarları → Donanım sekmesinden 'Yapay Zeka (AI) RNNoise Gürültü Engelleme' modunu açın." }
    ],
    relatedPages: ["rapor-ses-kayitlari", "rapor-aktarma-bekletme", "kisisel-profil-ve-ust-cubuk"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-ceo-ozeti",
    number: "62",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "CEO Özet Raporu (Tek Sayfa Üst Yönetim Stratejik Karnesi)",
    shortTitle: "CEO Özet Raporu",
    menuPath: "Çağrı Raporları & Analiz → CEO Özet Raporu",
    pbxRoute: "/?tab=raporlar-ceo-ozeti",
    permissions: ["reports_ceo_summary:access"],
    badge: "Rapor 30/48 • Yönetim Özeti • PDF/Mail",
    readMinutes: 6,
    summary:
      "Üst yönetim için telefon, yazılı kanallar, müşteri memnuniyeti, SLA, yapay zeka tasarrufu ve öne çıkan riskleri tek özette birleştirir.",
    screenshots: [
      { src: "/screenshots/reports/rapor-ceo-ozeti.jpg", caption: "CEO Özet Raporu — Tek sayfa stratejik KPI'lar, AI tasarruf özeti, duygu/QA karnesi ve yönetici aksiyonları", routeHint: "Çağrı Raporları & Analiz → CEO Özet Raporu" }
    ],
    fieldTable: [
      { field: "Stratejik Özet Kartları (Gerçek AI Karşılama Payı)", type: "Toplam Etkileşim / Cevaplama % / AI Karşılama Payı % / Net ROI / CSAT / QA", defaultVal: "Dönem Kıyaslı", required: false, description: "Şirketin tüm müşteri iletişim sağlığını ve gerçek AI karşılama payını 30 saniyede okunabilir tek yönetici özeti halinde verir." },
      { field: "AI Yönetici Değerlendirmesi & Zamanlanmış Gönderim", type: "Otomatik Türkçe Özet + PDF", defaultVal: "Haftalık / Aylık", required: false, description: "Zamanlanmış Raporlar üzerinden her Pazartesi sabahı genel müdürün e-postasına otomatik gönderilebilir." }
    ],
    sections: [
      {
        heading: "1. Haftalık & Aylık Yönetim Kurulu Sunumu",
        body: "Farklı 10 rapordan manuel Excel birleştirmek yerine tek tıkla eksiksiz yönetici karnesi çıkarır.",
        steps: [
          "Dönemi 'Geçen Hafta' veya 'Geçen Ay' seçin.",
          "Zamanlanmış Raporlar ekranından CEO Özetini her Pazartesi 08:30 için yöneticilere tanımlayın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "AI Yönetici Özeti paragrafı boş", cause: "Özetleme LLM modeli seçili değil veya o dönemde çağrı verisi yok.", solution: "AI Görev & Model Yönlendirme'de özetleme görevini aktif bir modele bağlayın." }
    ],
    relatedPages: ["rapor-ai-insan-roi", "zamanlanmis-raporlar", "rapor-pano"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-mola-puantaj",
    number: "63",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Mola & Puantaj Raporu + WFM Vardiya Planlayıcı",
    shortTitle: "Mola & Puantaj",
    menuPath: "Çağrı Raporları & Analiz → Mola & Puantaj Raporu",
    pbxRoute: "/?tab=raporlar-mola-puantaj",
    permissions: ["reports_breaks_attendance:access"],
    badge: "Rapor 31/48 • WFM Vardiya • İK Puantaj",
    readMinutes: 9,
    summary:
      "Temsilcilerin ilk giriş, son çıkış, net çalışma süresi, mola dağılımı ve vardiya planına göre geç kalma/erken çıkma sapmalarını çıkarır.",
    screenshots: [
      { src: "/screenshots/reports/rapor-mola-puantaj.jpg", caption: "Mola & Puantaj Raporu — Giriş/Çıkış saatleri, mola türleri kırılımı, WFM vardiya uyumu ve Excel dışa aktarım", routeHint: "Çağrı Raporları & Analiz → Mola & Puantaj Raporu" },
      { src: "/screenshots/reports/charts/rapor-mola-puantaj-grafik.jpg", caption: "Mola & Puantaj — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Mola & Puantaj Raporu → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "İlk Giriş / Son Çıkış / Toplam Oturum / Net Çalışma", type: "HH:MM + Dakika", defaultVal: "UTC+3 Günlük", required: false, description: "Bordro ve puantaj takibi için temsilcinin fiili çalışma süresini kuruşu kuruşuna çıkarır." },
      { field: "Mola Türü Kırılımı & Mola Limit Aşımı", type: "Yemek / İhtiyaç / Eğitim / Toplantı / RONA", defaultVal: "agent_break_logs", required: false, description: "Sistem Ayarları → Mola Tanımları'ndaki günlük dakika limitini aşan satırları kırmızı vurgular." },
      { field: "Entegre WFM Vardiya Planlayıcı", type: "Haftalık Vardiya Atama + Sapma Kontrolü", defaultVal: "agent_shifts", required: false, description: "Her temsilciye özel mesai başlangıç/bitiş saati tanımlayıp geç kalma ve erken çıkma dakikalarını otomatik hesaplar." }
    ],
    sections: [
      {
        heading: "1. WFM Vardiya Tanımlama ve Aylık İK Puantajı Çıkarma",
        body: "Hem günlük mola disiplinini denetlemek hem de ay sonunda İK departmanına tek tıkla bordro eki vermek için kullanılır.",
        steps: [
          "Üstteki WFM Vardiya Planlayıcı kartından her temsilcinin vardiya başlangıç/bitiş saatlerini tanımlayın.",
          "Özet veya Detaylı Oturum görünümünde geç kalma/mola aşımı satırlarını inceleyip Excel olarak indirin."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Mola türlerinden biri raporda sütun olarak çıkmıyor", cause: "İlgili mola türü o tarih aralığında hiç kullanılmamış.", solution: "Sistem Ayarları → Mola Tanımları'nda aktif olduğunu doğrulayın; kullanıldığı anda raporda otomatik görünür." }
    ],
    relatedPages: ["rapor-temsilci-kronolojisi", "roller-kvkk-ve-ldap", "rapor-temsilci-performans"],
    relatedApis: ["GET /api/agent/stats"]
  },
  {
    id: "rapor-omnichannel-sla",
    number: "64",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Omnichannel Kanal & SLA Raporu (WhatsApp, Telegram, Meta, E-Posta)",
    shortTitle: "Omnichannel Kanal & SLA",
    menuPath: "Çağrı Raporları & Analiz → Omnichannel Kanal & SLA",
    pbxRoute: "/?tab=raporlar-omnichannel",
    permissions: ["reports_omnichannel:access"],
    badge: "Rapor 32/48 • FRT • Çözüm Süresi",
    readMinutes: 7,
    summary:
      "WhatsApp, Telegram, Instagram, Facebook ve e-posta yazışmalarının sayısını, ilk yanıt ve çözüm sürelerini, bot kapatma oranını ve ekip yükünü ölçer.",
    screenshots: [
      { src: "/screenshots/reports/rapor-omnichannel-sla.jpg", caption: "Omnichannel Kanal & SLA — Kanal kırılımlı sohbet hacmi, İlk Yanıt Süresi (FRT), AI vs. İnsan çözümü", routeHint: "Çağrı Raporları & Analiz → Omnichannel Kanal & SLA" },
      { src: "/screenshots/reports/charts/rapor-omnichannel-sla-grafik.jpg", caption: "Omnichannel Kanal & SLA — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Omnichannel Kanal & SLA → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Kanal Bazlı Oturum & Mesaj Hacmi", type: "WhatsApp / Telegram / Instagram / Facebook / E-Posta", defaultVal: "Çoklu Hat Destekli", required: false, description: "Müşterilerin hangi yazılı kanalı en yoğun kullandığını ve çoklu WhatsApp hatlarının dağılımını gösterir." },
      { field: "İlk Yanıt Süresi (FRT) & Ortalama Çözüm Süresi", type: "Saniye / Dakika", defaultVal: "SLA Hedefli", required: false, description: "Müşteri mesaj attıktan kaç saniye sonra ilk yanıtı aldığını ve sorunun kaç dakikada kapandığını ölçer." },
      { field: "AI Otonom vs. Canlı Temsilci Devir Oranı", type: "% Dağılım", defaultVal: "chat_sessions", required: false, description: "WhatsApp AI asistanınızın yazılı trafiğin yüzde kaçını insana ihtiyaç duymadan çözdüğünü kanıtlar." }
    ],
    sections: [
      {
        heading: "1. Yazılı Destek SLA Takibi",
        body: "Özellikle e-ticaret ve satış hatlarında 2 dakikanın altındaki İlk Yanıt Süresi (FRT) dönüşüm oranını doğrudan artırır.",
        steps: [
          "Kanal filtresinden WhatsApp veya E-Posta'yı seçip FRT ortalamasını kontrol edin.",
          "Mesai dışı geç yanıtları önlemek için Kanal Entegrasyonları'ndan WhatsApp Mesai Dışı AI yanıtlayıcısını aktif tutun."
        ]
      }
    ],
    troubleshooting: [
      { problem: "E-Posta oturumları raporda görünmüyor", cause: "Kanal Entegrasyonları'nda IMAP gelen kutusu dinleyicisi yapılandırılmamış.", solution: "Sistem Ayarları → Kanal Entegrasyonları → E-Posta sekmesinden IMAP/SMTP ayarlarını kaydedin." }
    ],
    relatedPages: ["ortak-gelen-kutusu", "kanallar-crm-ve-dis-api", "rapor-ai-insan-roi"],
    relatedApis: ["GET /api/omnichannel/sessions"]
  },
  {
    id: "rapor-sonuc-kodlari",
    number: "65",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Çağrı Sonuç Kodları (Dispositions) Raporu",
    shortTitle: "Çağrı Sonuç Kodları",
    menuPath: "Çağrı Raporları & Analiz → Çağrı Sonuç Kodları",
    pbxRoute: "/?tab=raporlar-sonuc-kodlari",
    permissions: ["reports_disposition:access"],
    badge: "Rapor 33/48 • Dönüşüm • Etiketleme",
    readMinutes: 6,
    summary:
      "Görüşme sonlarında seçilen veya yapay zekanın atadığı sonuç kodlarının (satış, teklif, şikayet, geri aranacak vb.) kuyruk ve temsilci dağılımını gösterir.",
    screenshots: [
      { src: "/screenshots/reports/rapor-sonuc-kodlari.jpg", caption: "Çağrı Sonuç Kodları — Sonuç etiketi dağılımı, satış dönüşüm oranları ve temsilci kırılımı", routeHint: "Çağrı Raporları & Analiz → Çağrı Sonuç Kodları" },
      { src: "/screenshots/reports/charts/rapor-sonuc-kodlari-grafik.jpg", caption: "Çağrı Sonuç Kodları — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Çağrı Sonuç Kodları → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Sonuç Kodu Adedi & Yüzdesi", type: "Kuyruk / Temsilci Bazlı", defaultVal: "ACD Kuyruk → Sekme 2", required: false, description: "Örn. Satış kuyruğunda gelen 100 çağrıdan kaçının 'Satış Tamamlandı' ile sonuçlandığını gösterir." },
      { field: "Kodlanmamış Çağrı Oranı", type: "Uyum Takibi", defaultVal: "ACW Disiplini", required: false, description: "Sonuç kodu seçmeden çağrıyı kapatan temsilcileri takip etmenizi sağlar." }
    ],
    sections: [
      {
        heading: "1. Satış ve Destek Dönüşüm Hunisi",
        body: "Her kuyruğa özel sonuç kodları tanımlayarak satış, teknik destek ve tahsilat ekiplerinin başarı oranlarını net biçimde ayırabilirsiniz.",
        steps: [
          "ACD Kuyruk → Düzenle → Çağrı Sonuç Kodları sekmesinden kuyruğunuza özgü etiketleri tanımlayın.",
          "Bu rapordan haftalık dönüşüm yüzdelerini Excel olarak dışa aktarın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Sonuç kodu seçimi temsilci ekranında çıkmıyor", cause: "İlgili kuyrukta sonuç kodu listesi tanımlanmamış.", solution: "ACD Kuyruk → Düzenle → Sekme 2: Çağrı Sonuç Kodları alanına kodlarınızı ekleyin." }
    ],
    relatedPages: ["acd-kuyruk", "rapor-temsilci-notlari", "temsilci-cagri-paneli"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-kampanya-geri-arama",
    number: "66",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Kampanya (Dialer) & Akıllı Geri Arama (Smart Callback) Raporu",
    shortTitle: "Kampanya & Geri Arama",
    menuPath: "Çağrı Raporları & Analiz → Kampanya & Geri Arama",
    pbxRoute: "/?tab=raporlar-kampanya-geri-arama",
    permissions: ["reports_dialer_callback:access"],
    badge: "Rapor 34/48 • Dialer • Smart Callback",
    readMinutes: 6,
    summary:
      "Otomatik dış arama kampanyalarının ulaşma ve dönüşüm oranlarını, kuyruk bazlı akıllı geri arama sonuçlarıyla birlikte raporlar.",
    screenshots: [
      { src: "/screenshots/reports/rapor-kampanya-geri-arama.jpg", caption: "Kampanya & Geri Arama — Dialer ilerleme/ulaşma oranları ve Smart Callback geri dönüş performansı", routeHint: "Çağrı Raporları & Analiz → Kampanya & Geri Arama" },
      { src: "/screenshots/reports/charts/rapor-kampanya-geri-arama-grafik.jpg", caption: "Kampanya & Geri Arama — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Kampanya & Geri Arama → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Kampanya İlerleme, Numara Bazlı Detay & CDR Senkronlu Ulaşma (%)", type: "Toplam / Aranan / Cevaplanan / Meşgul / Cevapsız + Numara Dökümü", defaultVal: "Kampanya Bazlı + Excel", required: false, description: "Yüklenen numara listesinin yüzde kaçına başarıyla ulaşıldığını, ortalama konuşma süresini ve her bir numaranın deneme/temsilci/sonuç kodu detayını CDR ile senkronize şekilde ölçer." },
      { field: "Smart Callback Başarı & Ortalama Dönüş Süresi", type: "Kuyruk Bazlı", defaultVal: "Otomatik Geri Arama", required: false, description: "Kuyrukta bekleyemeyip geri arama talep eden müşterilere kaç dakika içinde dönüldüğünü raporlar." }
    ],
    sections: [
      {
        heading: "1. Dış Arama Kampanyası Verimlilik Analizi",
        body: "Hangi saat aralığında dış aramaların en yüksek cevaplama oranına ulaştığını görüp kampanya saat pencerelerini optimize edebilirsiniz.",
        steps: [
          "Aktif veya tamamlanan kampanyayı seçip cevaplanan/cevapsız dağılımını inceleyin.",
          "Ulaşılamayan numaralar için tekrar deneme (retry) aralığını Dialer ayarlarından güncelleyin."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Dialer kampanyasında tüm çağrılar 'Cevapsız/Hata' düşüyor", cause: "Seçili çıkış hattı (Trunk) veya CallerID operatör tarafından reddediliyor.", solution: "Dış Arama kampanyasında doğru Trunk'ın seçili olduğunu ve Hatalı Çağrı Raporu'ndaki red nedenini kontrol edin." }
    ],
    relatedPages: ["dis-arama-dialer", "acd-kuyruk", "rapor-kacan-cagri"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-kuyruk-sla",
    number: "67",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Kuyruk SLA & Hız Dilimleri Raporu (0–10s / 10–20s / 20–30s / 30s+)",
    shortTitle: "Kuyruk SLA & Hız Dilimleri",
    menuPath: "Çağrı Raporları & Analiz → Kuyruk SLA & Hız Dilimleri",
    pbxRoute: "/?tab=raporlar-kuyruk-sla",
    permissions: ["reports_queue_sla:access"],
    badge: "Rapor 35/48 • 80/20 SLA • Hız Kovaları",
    readMinutes: 7,
    summary:
      "Çağrıların belirlenen saniye hedefi içinde ne oranda yanıtlandığını 0–10s, 10–20s, 20–30s, 30–60s ve 60s+ dilimlerine ayırarak ölçer.",
    screenshots: [
      { src: "/screenshots/reports/rapor-kuyruk-sla.jpg", caption: "Kuyruk SLA & Hız Dilimleri — Saniye kovalarına göre cevaplanma/terk dağılımı ve SLA % uyumu", routeHint: "Çağrı Raporları & Analiz → Kuyruk SLA & Hız Dilimleri" },
      { src: "/screenshots/reports/charts/rapor-kuyruk-sla-grafik.jpg", caption: "Kuyruk SLA & Hız Dilimleri — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Kuyruk SLA & Hız Dilimleri → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "SLA Eşik Hedefi (sn) & Gerçekleşen SLA (%)", type: "10s / 15s / 20s / 30s Eşik", defaultVal: "20 sn (%80 Hedef)", required: false, description: "Kurumsal hizmet sözleşmesi (SLA) taahhütlerinizin gerçekleşme oranını kesin rakamla verir." },
      { field: "Cevaplanma & Terk Hız Kovaları", type: "0–10s / 10–20s / 20–30s / 30–60s / 60s+", defaultVal: "Kuyruk Bazlı", required: false, description: "Müşterilerin tam kaçıncı saniyede sabrının tükenip telefonu kapattığını netleştirir." }
    ],
    sections: [
      {
        heading: "1. Kurumsal SLA Sözleşmesi Takibi",
        body: "Dış kaynak (BPO) çağrı merkezleri ve kurumsal destek birimleri için aylık SLA karnesinin resmi kanıtıdır.",
        steps: [
          "Üstten SLA eşik saniyesini (örn. 20 sn) ve tarih aralığını seçin.",
          "20–30s kovasındaki yığılma yüksekse kuyruktaki Temsilci Çalma Süresini (örn. 20s → 15s) kısaltarak sıradaki temsilciye geçişi hızlandırın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "SLA yüzdesi düşük ama ortalama bekleme kısa", cause: "Birkaç uzun bekleyen çağrı SLA eşiğini aşmış.", solution: "ACD Kuyruk → Maksimum Bekleme Süresi'nden 45–60 sn sonrası için AI Asistan veya Yedek Kuyruk taşması tanımlayın." }
    ],
    relatedPages: ["rapor-kuyruk-bekleme", "acd-kuyruk", "canli-izleme-paneli"],
    relatedApis: ["GET /api/v1/queues"]
  },
  {
    id: "rapor-tekrar-arayanlar",
    number: "68",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Tekrar Eden Arayanlar (Repeat Callers & Sık Arayan Analizi)",
    shortTitle: "Tekrar Eden Arayanlar",
    menuPath: "Çağrı Raporları & Analiz → Tekrar Eden Arayanlar",
    pbxRoute: "/?tab=raporlar-tekrar-arayanlar",
    permissions: ["reports_repeat_callers:access"],
    badge: "Rapor 36/48 • Çözümsüzlük & VIP Takibi",
    readMinutes: 6,
    summary:
      "Seçilen dönemde birden fazla kez arayan numaraları arama sayısı ve son görüştüğü temsilciyle listeler; çözülemeyen sorunları görmenizi kolaylaştırır.",
    screenshots: [
      { src: "/screenshots/reports/rapor-tekrar-arayanlar.jpg", caption: "Tekrar Eden Arayanlar — En sık arayan numaralar, tekrar sayısı ve son görüşme detayları", routeHint: "Çağrı Raporları & Analiz → Tekrar Eden Arayanlar" },
      { src: "/screenshots/reports/charts/rapor-tekrar-arayanlar-grafik.jpg", caption: "Tekrar Eden Arayanlar — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Tekrar Eden Arayanlar → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Kronik Arayan Numara, Risk Seviyesi & Tekrar Sayısı", type: "Minimum Eşik (2+ / 3+ / 5+)", defaultVal: "Kronik Arayan Odaklı", required: false, description: "FCR Temsilci/Kuyruk Puan Kartı'ndan ayrı olarak doğrudan kronik/sık arayan dış numaralara odaklanır; aynı dönemde defalarca arayan müşterileri risk seviyesi ve çözümsüzlük göstergesiyle öne çıkarır." },
      { field: "Cevaplanan / Cevapsız Dağılımı & Son Temsilci", type: "Çağrı Geçmişi Linkli", defaultVal: "Tek Tık İnceleme", required: false, description: "Numaraya tıklandığında o müşterinin tüm geçmiş çağrılarını ve transkriptlerini açar." }
    ],
    sections: [
      {
        heading: "1. Kronik Müşteri Sorunlarını Kıdemli Ekibe Yönlendirme",
        body: "3 kez üst üste arayan bir müşteri artık yüksek şikayet riski taşır; bu rapordan yakalanıp doğrudan takım lideri tarafından aranabilir.",
        steps: [
          "Minimum tekrar filtresini '3+ Arama' yapın.",
          "Listelenen müşterilerin son görüşme özetini okuyup kalıcı çözüm üretin; rahatsız edici spam ise tek tıkla Kara Listeye alın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Şirketin kendi şubeleri veya kuryeleri en üstte çıkıyor", cause: "Kurum içi/partner GSM numaraları düzenli arama yapıyor.", solution: "Rehberde isimlendirilen iç partnerleri ayırt edip harici müşteri numaralarına odaklanın." }
    ],
    relatedPages: ["rapor-fcr", "rapor-musteri-cile-noktalari", "numara-engelleme"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-departman-toplama",
    number: "69",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Departman & Abone Grubu Raporu (*8 Çağrı Toplama Dahil)",
    shortTitle: "Departman & Abone Grubu",
    menuPath: "Raporlar & Analiz → Santral Raporları → Departman & Abone Grubu Raporu",
    pbxRoute: "/?tab=raporlar-departman-toplama",
    permissions: ["reports_dept_pickup:access"],
    badge: "Rapor 37/48 • 4 Sekme • Pickup Duyarlı • Büyüteç Detay",
    readMinutes: 7,
    summary:
      "Departman, Abone Grubu ve Lokasyon bazlı gelen/giden/dahili çağrı performansını (cevaplanan/cevapsız kırılımıyla) ve Çağrı Toplama (*8 / **Dahili) liderlik ile detay kayıtlarını tek ekranda sunar.",
    screenshots: [
      { src: "/screenshots/reports/rapor-departman-toplama.jpg", caption: "Departman & Abone Grubu Raporu — Departmanlar, Abone Grupları, Lokasyonlar ve Çağrı Toplama (*8) liderlik ile detay tablosu", routeHint: "Raporlar & Analiz → Santral Raporları → Departman & Abone Grubu Raporu" },
      { src: "/screenshots/reports/charts/rapor-departman-toplama-grafik.jpg", caption: "Departman & Abone Grubu — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Raporlar & Analiz → Santral Raporları → Departman & Abone Grubu Raporu → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "4 Görünüm Sekmesi", type: "Departmanlar • Abone Grupları • Lokasyonlar • Çağrı Toplama (*8)", defaultVal: "Tam Genişlik KPI + Tablo", required: false, description: "Kurum içi tüm organizasyon birimlerini ve abone gruplarını gelen/giden/dahili cevaplanan-cevapsız adetleri ve toplam konuşma süresiyle kıyaslar." },
      { field: "Pickup-Duyarlı Atribüsyon (*8 / **Dahili)", type: "Grup Arkadaşı Kurtarma Takibi", defaultVal: "Cevaplandı Olarak İşlenir", required: false, description: "Örneğin Satış departmanından Destek departmanındaki 1000'e gelen çağrıyı 1001 dahili *8 ile çekip açtığında çağrı Destek departmanına cevapsız değil 'Cevaplandı' olarak yazılır; Çağrı Toplama sekmesinde ise hem liderlik tablosu hem de orijinal hedef ↔ çağrıyı çeken personel detayları listelenir." },
      { field: "Standart Sağ Büyüteç Detay Popup'ı & Araç Çubuğu", type: "Grafik • Sütunlar • Excel • Filtrele", defaultVal: "Tek Tık Excel İndir", required: false, description: "Her departman veya abone grubu satırının en sağındaki büyüteç ikonuyla ilgili birimin çağrı/personel detayları ortalanmış popup'ta açılır ve filtrelenmiş veri tek tıkla Excel'e indirilebilir. Üst çubuktaki Sütunlar ikonuyla görünür sütunlar özelleştirilebilir." }
    ],
    sections: [
      {
        heading: "1. Departman ve Abone Grubu Bazlı İş Yükü & *8 Kurtarma Analizi",
        body: "Hangi departmanda veya abone grubunda gelen/dahili cevapsız çağrıların arttığını görüp *8 çağrı toplama gruplarını ve personel dağılımını net verilerle optimize edebilirsiniz.",
        steps: [
          "Üst araç çubuğundaki Filtrele ikonundan tarih aralığını, Grafik ikonundan görsel özetleri ve Sütunlar ikonundan görmek istediğiniz sütunları seçin.",
          "Departmanlar, Abone Grupları veya Lokasyonlar sekmesinde bir satırın sağındaki büyüteç ikonuna tıklayarak alt kırılımları inceleyip Excel'e aktarın.",
          "Çağrı Toplama (*8) sekmesine geçerek arkadaşının çalan telefonunu çekip yanıtlayan personellerin liderlik tablosunu ve çekilen çağrı detaylarını izleyin."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Tüm kullanıcılar 'Departman Tanımsız' altında görünüyor", cause: "Kullanıcı profillerine departman atanmamış.", solution: "Toplu Konfigürasyon ekranından saniyeler içinde kullanıcı gruplarına Departman ve Lokasyon atayın." }
    ],
    relatedPages: ["cagri-toplama-grubu", "abone-grubu", "rapor-abone-ozeti", "toplu-konfigurasyon"],
    relatedApis: ["GET /api/reports/department-summary"]
  },
  {
    id: "rapor-voip-kalite-mos",
    number: "70",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "VoIP & Ses Kalitesi — MOS, Jitter, RTT & Paket Kaybı Raporu",
    shortTitle: "VoIP & Ses Kalitesi (MOS)",
    menuPath: "Çağrı Raporları & Analiz → VoIP & Ses Kalitesi (MOS)",
    pbxRoute: "/?tab=raporlar-voip-kalite",
    permissions: ["reports_voip_quality:access"],
    badge: "Rapor 38/48 • Çift Yönlü MOS • Asterisk RTCP • Tek Yönlü Ses",
    readMinutes: 9,
    summary:
      "Görüşmelerin MOS ses kalitesi puanını, çift yönlü (İndirme / Yükleme) jitter ve paket kaybını, çağrının geçtiği ağ arayüzünü (NIC / wg0), tünel ayrımını ve tek yönlü/sıfır RTP kesintilerini raporlar.",
    screenshots: [
      { src: "/screenshots/reports/rapor-voip-kalite-mos.jpg", caption: "VoIP & Ses Kalitesi (MOS) — Ortalama MOS puanı, Jitter, RTT, paket kaybı ve sorunlu çağrı listesi", routeHint: "Çağrı Raporları & Analiz → VoIP & Ses Kalitesi (MOS)" },
      { src: "/screenshots/reports/charts/rapor-voip-kalite-mos-grafik.jpg", caption: "VoIP & Ses Kalitesi (MOS) — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → VoIP & Ses Kalitesi (MOS) → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "MOS Puanı (1.0–4.5)", type: "4.0+ Mükemmel / 3.5–4.0 İyi / <3.5 Sorunlu", defaultVal: "ITU-T E-Model", required: false, description: "Ses kalitesinin uluslararası standarttaki objektif puanı; Gelen (Download) ve Giden (Upload) yönlerin en kötü değerine göre hesaplanır." },
      { field: "Çift Yönlü Jitter & Paket Kaybı (↓ İndirme / ↑ Yükleme)", type: "WebRTC RTCP + Asterisk RTCP", defaultVal: "İki Yön Ayrı", required: false, description: "Temsilci müşteriyi net duyuyor ama temsilcinin sesi müşteriye kesik gidiyorsa '↑ Yükleme (Upload)' sütununda kayıp ve jitter netçe yakalanır." },
      { field: "Arayüz / Yol (NIC & Tünel Eşleştirme)", type: "wg0 (Tünel) / ens224 (Trunk) / ens192 (LAN)", defaultVal: "Otomatik ip route get", required: false, description: "Çoklu ağ kartına sahip santrallerde her çağrının hangi Linux ethernet kartından veya Nornia Connect tünelinden geçtiğini gösterir; tünel çağrılarında 'Santral ↔ Tünel' ile 'Kullanıcı Bacağı' jitter değerlerini ayırır." },
      { field: "Çift Bacaklı (Dual-Leg) Operatör vs Temsilci RTP Analizi & Süpervizör Kalite Popup'ı", type: "Trunk Bacağı ↔ Temsilci Bacağı", defaultVal: "CDR + Süpervizör Popup", required: false, description: "Her çağrının Operatör/Trunk bacağı ile Temsilci/Abone bacağını ayrı ayrı ölçer (AMI RTCP IAJitter milisaniye hassasiyetinde). Süpervizörler Temsilci Ses Kalitesi popup'ından sorunlu temsilcinin son çağrılarını ve hangi bacakta bozulma yaşandığını anında görür." },
      { field: "Hat Teşhisi & Tek Yönlü / Sıfır RTP Tespiti", type: "Kullanıcı (Upload/Download) • Tünel • Trunk • Tek Yönlü / Sıfır RTP", defaultVal: "Otomatik Kök Neden", required: false, description: "Açılan çağrıda bir yönde veya çift yönde hiç RTP ses paketi akmadıysa (rxcount=0 veya txcount=0) otomatik 'Tek Yönlü (Gelen/Giden Yok)' veya 'Sıfır RTP (Sessiz)' kırmızı rozetiyle uyarır ve Paket Kaybı KPI kartında toplam sayıyı gösterir." }
    ],
    sections: [
      {
        heading: "1. Tek Yönlü Ses, Upload Kesintisi ve Tünel Kök Neden Tespiti",
        body: "Bir görüşmede ses bozulduğunda 'sorun santralde mi, tünelde mi, operatör trunk'ında mı, yoksa temsilcinin kendi internetinde mi?' sorusunu 4 segmentte netleştirir: Kullanıcı (Upload/Download), Tünel Hattı (wg0), Trunk Arayüzü (Asterisk RTCP) ve Tek Yönlü/Sıfır RTP (Firewall/NAT port engeli).",
        steps: [
          "Tablodaki 'Jitter (İndirme / Yükleme)' ve 'Paket Kaybı (İnd. / Yük.)' sütunlarında ↓ (Download) ile ↑ (Upload) değerlerini karşılaştırın.",
          "'Arayüz / Yol' sütununun üzerine fareyle gelerek tünel çağrılarında wg0 ile kullanıcı bacağı jitter farkını, dış hat çağrılarında ise ilgili trunk NIC adını (ör. ens224) inceleyin.",
          "'Tek Yönlü (Gelen/Giden Yok)' veya 'Sıfır RTP (Sessiz)' rozeti görüyorsanız Sorun İnceleme → SIP ALG & NAT sekmesinden SIP ALG ve RTP port (10000–20000) erişimini kontrol edin."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Uzak çalışanlarda Jitter ve paket kaybı yüksek", cause: "Zayıf Wi-Fi sinyali veya katı NAT üzerinden UDP paket kaybı.", solution: "Masa telefonunda TCP Transport / Nornia SIP Edge, WebPhone'da ise kablolu Ethernet bağlantısı önerin." }
    ],
    relatedPages: ["sorun-inceleme-sip-debugger", "dis-hat-tanimi", "sunucu-ag-ve-nornia-connect"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-yonlendirme-gsm",
    number: "71",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Yönlendirme (Follow-Me / GSM) Maliyet & Kullanım Raporu",
    shortTitle: "Yönlendirme (Follow-Me / GSM)",
    menuPath: "Çağrı Raporları & Analiz → Yönlendirme (Follow-Me / GSM)",
    pbxRoute: "/?tab=raporlar-yonlendirme-gsm",
    permissions: ["reports_forwarding_gsm:access"],
    badge: "Rapor 39/48 • GSM Maliyeti • Follow-Me",
    readMinutes: 6,
    summary:
      "Cep telefonlarına ve dış numaralara yönlendirilen çağrıların kullanıcı bazlı adet ve dakika toplamlarını çıkararak yönlendirme maliyetini takip etmenizi sağlar.",
    screenshots: [
      { src: "/screenshots/reports/rapor-yonlendirme-gsm.jpg", caption: "Yönlendirme (Follow-Me / GSM) — Abone bazlı cep telefonuna yönlenen çağrı adedi ve toplam GSM dakikası", routeHint: "Çağrı Raporları & Analiz → Yönlendirme (Follow-Me / GSM)" },
      { src: "/screenshots/reports/charts/rapor-yonlendirme-gsm-grafik.jpg", caption: "Yönlendirme (Follow-Me / GSM) — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Yönlendirme (Follow-Me / GSM) → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Abone Dahilisi, Yönlendirme Türü & Hedef GSM Numarası", type: "Her Zaman / Meşgul / Cevapsız / Follow-Me", defaultVal: "Operatör Çıkışlı", required: false, description: "Hangi personelin sürekli cep telefonuna yönlendirme açık unuttuğunu anında tespit eder." },
      { field: "Yönlendirilen Çağrı Adedi & Toplam GSM Dakikası", type: "Adet + dk:sn", defaultVal: "Maliyet Kontrolü", required: false, description: "Mobil uygulama (Nornia Mobile / WebRTC) yerine ücretli GSM yönlendirmesi kullanan aboneleri belirleyip tasarruf sağlar." }
    ],
    sections: [
      {
        heading: "1. GSM Yönlendirme Faturasını Sıfırlama",
        body: "Cep telefonuna GSM yönlendirmesi yerine Nornia Mobil Uygulamasını (Wi-Fi/4.5G WebRTC) kurdurarak aynı mobiliteyi sıfır operatör ücretiyle elde edebilirsiniz.",
        steps: [
          "En yüksek GSM yönlendirme dakikasına sahip kullanıcıları listeleyin.",
          "Bu kullanıcılara Profil Ayarları → Uygulamalar & İndir üzerinden QR kodla Mobil Uygulama kurun ve gereksiz GSM yönlendirmesini kapatın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "GSM yönlendirmesi çalışıyor ama raporda görünmüyor", cause: "Yönlendirme hedefi iç dahili olarak ayarlanmış (GSM değil).", solution: "Bu rapor özellikle dış hat (Operator_Trunk) üzerinden GSM/dış numaraya çıkan yönlendirmeleri öne çıkarır." }
    ],
    relatedPages: ["kullanicilar", "rapor-operator-dakika", "kisisel-profil-ve-ust-cubuk"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-supervizor-denetim",
    number: "72",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Süpervizör Dinleme & Müdahale Denetim Raporu (ChanSpy Audit)",
    shortTitle: "Süpervizör Denetim",
    menuPath: "Çağrı Raporları & Analiz → Süpervizör Dinleme & Müdahale",
    pbxRoute: "/?tab=raporlar-supervizor-denetim",
    permissions: ["reports_supervisor_audit:access"],
    badge: "Rapor 40/48 • ChanSpy • Değiştirilemez Log",
    readMinutes: 6,
    summary:
      "Hangi süpervizörün ne zaman, hangi görüşmeye dinleme, fısıldama, araya girme veya mola müdahalesi yaptığını kayıt altına alır.",
    screenshots: [
      { src: "/screenshots/reports/rapor-supervizor-denetim.jpg", caption: "Süpervizör Dinleme & Müdahale — ChanSpy Listen/Whisper/Barge ve canlı durum müdahale denetim tablosu", routeHint: "Çağrı Raporları & Analiz → Süpervizör Dinleme & Müdahale" },
      { src: "/screenshots/reports/charts/rapor-supervizor-denetim-grafik.jpg", caption: "Süpervizör Denetim — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Süpervizör Dinleme & Müdahale → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Süpervizör, Hedef Temsilci & Müdahale Tipi", type: "Listen / Whisper / Barge / Force Logout / Break Action", defaultVal: "Değiştirilemez Audit", required: false, description: "Yetki suistimalini önler ve tüm canlı dinlemeleri tam şeffaflıkla kayıt altına alır." },
      { field: "Tarih/Saat, Çağrı ID & Kaynak IP", type: "Tam İzlenebilirlik", defaultVal: "CSV Dışa Aktar", required: false, description: "Hukuki veya İK denetimlerinde resmi kanıt olarak sunulabilir." }
    ],
    sections: [
      {
        heading: "1. İç Denetim ve KVKK Şeffaflığı",
        body: "Canlı dinleme yetkisine sahip tüm takım liderlerinin koçluk aktivitelerini hem eğitim verimliliği hem gizlilik uyumu açısından izleyebilirsiniz.",
        steps: [
          "Süpervizör veya müdahale tipine göre filtreleyin.",
          "Düzenli aylık iç denetim arşivi için CSV çıktısı alın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Canlı dinleme yapıldığı halde kayıt düşmedi", cause: "Dinleme panelden değil fiziksel telefon özellik koduyla yapılmış olabilir.", solution: "Web arayüzündeki Canlı Çağrı İzleme butonları her işlemi anında bu denetim tablosuna yazar." }
    ],
    relatedPages: ["canli-cagri-izleme", "olay-gunlukleri", "roller-kvkk-ve-ldap"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-engellenen-ihlal",
    number: "73",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Engellenen Çağrı & Güvenlik İhlal Raporu (Kara Liste + Toll-Fraud)",
    shortTitle: "Engellenen Çağrı & İhlal",
    menuPath: "Çağrı Raporları & Analiz → Engellenen Çağrı & İhlal",
    pbxRoute: "/?tab=raporlar-engellenen-ihlal",
    permissions: ["reports_blacklist_security:access"],
    badge: "Rapor 41/48 • Kara Liste • Suistimal",
    readMinutes: 6,
    summary:
      "Kara listeyle engellenen aramaları, konuşmalardaki yasaklı kelime ihlallerini ve güvenlik kalkanının durdurduğu saldırı denemelerini tek listede toplar.",
    screenshots: [
      { src: "/screenshots/reports/rapor-engellenen-ihlal.jpg", caption: "Engellenen Çağrı & İhlal — Kara liste redleri, yasaklı kelime tespitleri ve güvenlik ihlal kayıtları", routeHint: "Çağrı Raporları & Analiz → Engellenen Çağrı & İhlal" },
      { src: "/screenshots/reports/charts/rapor-engellenen-ihlal-grafik.jpg", caption: "Engellenen Çağrı & İhlal — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Engellenen Çağrı & İhlal → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "İhlal Türü & Kaynak (Numara / IP / Dahili)", type: "Kara Liste / Yasaklı Kelime / Toll-Fraud / SIP Brute-Force", defaultVal: "Otomatik Kayıt", required: false, description: "Santral güvenlik katmanlarının kaç adet spam ve saldırı girişimini önlediğini gösterir." },
      { field: "Gerekçe / Tespit Edilen İfade & Alınan Aksiyon", type: "Engellendi / Çağrı Kapatıldı / Karantina", defaultVal: "Audit Loglu", required: false, description: "Hukuki delil gerektiren taciz veya dolandırıcılık aramalarını tarih/saat kanıtıyla saklar." }
    ],
    sections: [
      {
        heading: "1. Taciz, Spam ve Siber Saldırı Raporlaması",
        body: "Haftalık güvenlik taramalarında engellenen saldırı trendlerini ve kara listeden en sık zorlayan numaraları inceleyebilirsiniz.",
        steps: [
          "İhlal türü filtresinden Kara Liste veya Güvenlik İhlali seçin.",
          "Tekrarlayan IP saldırıları varsa Güvenlik Kalkanı → Bölgesel Erişim (GeoIP) kalkanını sıkılaştırın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Meşru bir müşteri Kara Liste nedeniyle engellenmiş", cause: "Müşterinin numarası yanlışlıkla Kara Listeye eklenmiş veya yasaklı kelime yanlış eşleşmiş.", solution: "Santral → Numara Engelleme ekranından ilgili kaydı arayıp kaldırın." }
    ],
    relatedPages: ["numara-engelleme", "guvenlik-kalkani", "olay-gunlukleri"],
    relatedApis: ["GET /api/v1/blacklist"]
  },
  {
    id: "rapor-ai-randevu-rag",
    number: "74",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "AI Randevu Dönüşümü & Bilgi Bankası (RAG) Eksik Tespit Raporu",
    shortTitle: "AI Randevu & RAG",
    menuPath: "Çağrı Raporları & Analiz → AI Randevu & Bilgi Bankası",
    pbxRoute: "/?tab=raporlar-ai-randevu-rag",
    permissions: ["reports_ai_appointments_rag:access"],
    badge: "Rapor 42/48 • Randevu • RAG Bilgi Açığı",
    readMinutes: 7,
    summary:
      "Asistanların aldığı randevuların tamamlanma oranlarını ve bilgi bankasında karşılığı bulunamadığı için yanıtlanamayan müşteri sorularını listeler.",
    screenshots: [
      { src: "/screenshots/reports/rapor-ai-randevu-rag.jpg", caption: "AI Randevu & Bilgi Bankası — AI randevu dönüşüm metrikleri ve RAG dokümanlarında eksik kalan müşteri soruları", routeHint: "Çağrı Raporları & Analiz → AI Randevu & Bilgi Bankası" },
      { src: "/screenshots/reports/charts/rapor-ai-randevu-rag-grafik.jpg", caption: "AI Randevu & RAG — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → AI Randevu & Bilgi Bankası → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "AI Tarafından Oluşturulan Randevular & Durum Dağılımı", type: "Bekliyor / Onaylandı / Tamamlandı / İptal", defaultVal: "Randevu Takvimi Senkron", required: false, description: "AI asistanın gerçek iş/satış randevusuna dönüşüm başarısını ölçer." },
      { field: "RAG Bilgi Açığı (Cevaplanamayan Sorular)", type: "Önerilen Yeni SSS Başlıkları", defaultVal: "Otomatik Keşif", required: false, description: "AI'ın yanıtlayamadığı için canlı temsilciye aktardığı soruları listeler; bu başlıkları RAG'a ekledikçe AI otomasyonu her hafta yükselir." }
    ],
    sections: [
      {
        heading: "1. Yapay Zekanızı Her Hafta Daha Akıllı Hale Getirme",
        body: "Bu rapordaki 'Cevapsız Kalan Sorular' listesini haftada 1 kez Bilgi Bankası (RAG) → Manuel SSS bölümüne eklemek AI otonom çözüm oranını %90+ seviyesine taşır.",
        steps: [
          "RAG Bilgi Açığı tablosundaki en sık sorulan eksik konuları inceleyin.",
          "Bilgi Bankası (RAG) → Veri Ekleme ekranından doğru yanıtları ekleyip kaydedin."
        ]
      }
    ],
    troubleshooting: [
      { problem: "AI randevu oluşturmuyor", cause: "AI Temsilcisi senaryosunda veya sistem talimatında randevu alma adımı tanımlı değil.", solution: "AI Temsilcileri → Görsel Senaryo veya Sistem Talimatı'na randevu toplama adımını ekleyin." }
    ],
    relatedPages: ["bilgi-bankasi-rag", "randevu-takvimi", "ai-temsilcileri"],
    relatedApis: ["GET /api/appointments"]
  },
  {
    id: "rapor-sesli-posta",
    number: "75",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Sesli Posta (Voicemail) Raporu & Dinlenmemiş Mesaj Takibi",
    shortTitle: "Sesli Posta Raporu",
    menuPath: "Çağrı Raporları & Analiz → Sesli Posta (Voicemail)",
    pbxRoute: "/?tab=raporlar-sesli-posta",
    permissions: ["reports_voicemail:access"],
    badge: "Rapor 43/48 • Okunmamış • WAV Dinleme",
    readMinutes: 6,
    summary:
      "Dahililere ve kuyruklara bırakılan tüm sesli mesajları dinlenmiş/dinlenmemiş durumuyla gösterir; tarayıcıdan dinleyip geri dönüşleri takip edebilirsiniz.",
    screenshots: [
      { src: "/screenshots/reports/rapor-sesli-posta.jpg", caption: "Sesli Posta Raporu — Tüm dahililere bırakılan sesli mesajlar, okunma durumu ve merkezi WAV oynatıcı", routeHint: "Çağrı Raporları & Analiz → Sesli Posta" },
      { src: "/screenshots/reports/charts/rapor-sesli-posta-grafik.jpg", caption: "Sesli Posta Raporu — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Sesli Posta (Voicemail) → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Hedef Dahili, Arayan Numara, Tarih & Mesaj Süresi", type: "Merkezi Voicemail Tablosu", defaultVal: "Okunmamış Öncelikli", required: false, description: "Temsilcilerin gözden kaçırdığı veya dinlemeyi unuttuğu müşteri sesli mesajlarını yöneticiye anında bildirir." },
      { field: "WAV Oynat / İndir & Okundu Durumu", type: "Dinlendi / Yeni", defaultVal: "Anlık Stream", required: false, description: "Yönetici doğrudan bu ekrandan sesli mesajı dinleyip ilgili personele görev atayabilir." }
    ],
    sections: [
      {
        heading: "1. Mesai Dışı Bırakılan Hiçbir Sesli Mesajı Kaçırmama",
        body: "Sabah 09:00'da mesai başlarken gece veya hafta sonu bırakılan tüm sesli mesajların kaç saat içinde dinlenip geri dönüldüğünü denetler.",
        steps: [
          "Durum filtresini 'Dinlenmedi (Yeni)' yapın.",
          "Bekleyen mesajları dinleyip ilgili dahiliye veya ekip liderine aktarın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Kullanıcıya sesli mesaj bırakılamıyor", cause: "Kullanıcı kartında Sesli Posta kapalı veya Cevapsız Yönlendirme hedefi Sesli Posta seçilmemiş.", solution: "Kullanıcılar → Düzenle → Özellikler'den Sesli Posta'yı aktif edip Profiller & Yönlendirme'de Cevapsız hedefi olarak atayın." }
    ],
    relatedPages: ["temsilci-cagri-paneli", "kullanicilar", "rapor-kacan-cagri"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-konferans-kullanim",
    number: "76",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Konferans Odası Kullanım Raporu (ConfBridge Katılımcı & Süre)",
    shortTitle: "Konferans Odası Kullanımı",
    menuPath: "Çağrı Raporları & Analiz → Konferans Odası Kullanımı",
    pbxRoute: "/?tab=raporlar-konferans",
    permissions: ["reports_conferences:access"],
    badge: "Rapor 44/48 • ConfBridge • Ses Kaydı",
    readMinutes: 6,
    summary:
      "Konferans odalarında yapılan toplantı sayılarını, sürelerini, katılımcı listelerini ve varsa ses kayıtlarını raporlar.",
    screenshots: [
      { src: "/screenshots/reports/rapor-konferans-kullanim.jpg", caption: "Konferans Odası Kullanımı — Oda bazlı toplantı sayısı, katılımcı detayı, süre ve ses kaydı", routeHint: "Çağrı Raporları & Analiz → Konferans Odası Kullanımı" },
      { src: "/screenshots/reports/charts/rapor-konferans-kullanim-grafik.jpg", caption: "Konferans Odası Kullanımı — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Konferans Odası Kullanımı → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Konferans Oda Numarası, Toplantı Adedi & Toplam Süre", type: "Oda Bazlı Özet", defaultVal: "3000+ Odalar", required: false, description: "Hangi toplantı odalarının aktif kullanıldığını ve aylık toplam toplantı dakikasını gösterir." },
      { field: "Katılımcı Dökümü & Toplantı Ses Kaydı", type: "Giriş/Çıkış Saati + WAV", defaultVal: "Kayıt Açıksa", required: false, description: "Toplantıya hangi dahili veya dış telefonun kaç dakika katıldığını ve toplantı kaydını listeler." }
    ],
    sections: [
      {
        heading: "1. Kurumsal Toplantı Arşivi ve Maliyet Takibi",
        body: "Dış katılımcıların arandığı (Dial-Out) yönetim toplantılarının süresini ve kayıt arşivini tek merkezden denetlersiniz.",
        steps: [
          "Tarih aralığını seçip oda bazlı toplantı geçmişini açın.",
          "İlgili toplantının katılımcı dökümünü ve kayıt dosyasını indirin."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Toplantı ses kaydı görünmüyor", cause: "İlgili konferans odasında Ses Kaydı anahtarı kapalı.", solution: "Santral → Konferans → Düzenle ekranından Ses Kaydı seçeneğini aktif edin." }
    ],
    relatedPages: ["konferans", "rapor-ses-kayitlari", "rapor-operator-dakika"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-calma-grubu",
    number: "77",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Çalma Grubu Performans Raporu (Starter IP Santral)",
    shortTitle: "Çalma Grubu Performansı",
    menuPath: "Çağrı Raporları & Analiz → IP Santral Raporları → Çalma Grubu Performansı",
    pbxRoute: "/?tab=raporlar-calma-grubu",
    permissions: ["reports_ring_group:access"],
    badge: "Rapor 45/48 • Starter Dahil • Grup & Üye Analizi",
    readMinutes: 6,
    summary:
      "Çalma gruplarına gelen çağrıların cevaplanan/cevapsız sayılarını, ortalama çalma sürelerini ve grup üyeleri arasındaki yanıt dağılımını gösterir.",
    screenshots: [
      { src: "/screenshots/reports/rapor-calma-grubu.jpg", caption: "Çalma Grubu Performans Raporu — Grup bazlı cevaplama oranı, saatlik yoğunluk ve üye kırılımı", routeHint: "Raporlar & Analiz → Santral Raporları → Çalma Grubu Raporu" }
    ],
    fieldTable: [
      { field: "Grup KPI Kartları (Toplam, Cevaplanan, Cevapsız, Cevaplama Oranı)", type: "Özet Kartlar", defaultVal: "Dönem Bazlı", required: false, description: "Seçilen tarih aralığı ve çalma grubundaki genel karşılama performansını tek bakışta verir." },
      { field: "Üye Dağılımı & Ortalama Çalma Süresi", type: "Tablo + Oran", defaultVal: "Grup Bazlı", required: false, description: "Eş Zamanlı, Sıralı veya Dairesel (Round-Robin) gruplarda hangi abonenin kaç çağrı yanıtladığını netleştirir." },
      { field: "Sağ Üst 'Detaylı Filtreleme' Penceresi & Excel/CSV Dışa Aktarım", type: "Standart Rapor Filtresi", defaultVal: "Hızlı Tarih + Grup", required: false, description: "Bugün, Dün, Son 7/30/90 Gün, Bu Ay, özel tarih aralığı ve belirli çalma grubu filtresi uygular." },
      { src: "/screenshots/reports/charts/rapor-calma-grubu-grafik.jpg", caption: "Çalma Grubu Performansı — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → IP Santral Raporları → Çalma Grubu Performansı → Grafik Görünümü" }
    ],
    sections: [
      {
        heading: "1. Ofis Departman Gruplarının Karşılama Kalitesini Ölçme",
        body: "Çağrı merkezi kuyruğu kullanmayan ofis departmanlarında (Satış, Muhasebe, Resepsiyon) hangi çalma grubunda cevapsız çağrıların biriktiğini ve çalma stratejisinin (Eş Zamanlı vs. Dairesel) verimini denetlersiniz.",
        steps: [
          "Sağ üstteki 'Filtrele' butonundan tarih aralığı ve ilgili çalma grubunu seçin.",
          "Cevaplama oranı düşük gruplarda üye sayısını veya çalma süresini (timeout) Santral → Çalma Grupları ekranından optimize edin."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Çalma grubu raporu boş görünüyor", cause: "Seçili tarih aralığında çalma grubuna yönlenen çağrı yok veya Gelen Arama Kuralı / CallFlow doğrudan tek dahiliye yönlendirilmiş.", solution: "Gelen Arama Kuralı veya CallFlow hedefini ilgili Çalma Grubu'na yönlendirin ve tarih filtresini genişletin." }
    ],
    relatedPages: ["calma-gruplari", "rapor-abone-ozeti", "rapor-direkt-cevapsiz"],
    relatedApis: ["GET /api/reports/ring-groups"]
  },
  {
    id: "rapor-abone-ozeti",
    number: "78",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Abone Çağrı Özeti & Pasif Dahililer Raporu (Starter IP Santral)",
    shortTitle: "Abone Çağrı Özeti & Pasifler",
    menuPath: "Çağrı Raporları & Analiz → IP Santral Raporları → Abone Çağrı Özeti & Pasif Dahililer",
    pbxRoute: "/?tab=raporlar-abone-ozeti",
    permissions: ["reports_subscriber_summary:access"],
    badge: "Rapor 46/48 • Starter Dahil • 2 Sekme • Detay Popup",
    readMinutes: 7,
    summary:
      "Her dahilinin gelen, giden ve dahili çağrı toplamlarını özetler; ayrıca seçilen dönemde hiç kayıt olmamış veya hiç arama almamış pasif dahilileri ayırır.",
    screenshots: [
      { src: "/screenshots/reports/rapor-abone-ozeti.jpg", caption: "Abone Çağrı Özeti & Pasif Dahililer — Dahili bazlı gelen/giden/dahili çağrı adetleri, cevaplama oranı ve pasif abone tespiti", routeHint: "Raporlar & Analiz → Santral Raporları → Abone Çağrı Özeti" }
    ],
    fieldTable: [
      { field: "Sekme 1: Abone Çağrı Adetleri (Dahili Cevaplanan/Cevapsız Dahil)", type: "Gelen (Cvp/Cvpsız) • Giden (Cvp/Cvpsız) • Dahili (Cvp/Cvpsız) • Toplam Süre", defaultVal: "Admin Hariç", required: false, description: "Her sayısal abone için gelen, giden ve dahili çağrıların cevaplanan/cevapsız kırılımını, cevaplama oranını ve toplam konuşma dakikasını listeler; Abone Grubu filtresiyle grup bazlı süzme destekler." },
      { field: "Ortalanmış 'Çağrı Detayları' Popup Modalı & Tek Tık Excel İndirme", type: "4 Mini KPI + Yön Filtresi + Arama + Sayfalama + Excel", defaultVal: "Sayılara Tıklayınca", required: false, description: "Herhangi bir abonenin çağrı sayısına tıklandığında ilgili filtrelenmiş çağrı listesi şık cam efektli popup içinde açılır; sağ üstteki Kapat (X) butonunun solundaki İndir ikonuyla o filtrelenmiş liste doğrudan Excel olarak indirilir." },
      { field: "Sekme 2: Pasif Dahililer & Cihaz Durumu", type: "Hiç Çağrı Almayan / Çevrimdışı Aboneler", defaultVal: "SIP & WebPhone Durumu", required: false, description: "Kullanılmayan lisansları, bağlantısı kopmuş masa telefonlarını veya uzun süredir arama yapmayan ofis hatlarını anında ortaya çıkarır." },
      { field: "Sağ Üst 'Detaylı Filtreleme' Penceresi & Zamanlanmış Rapor Desteği", type: "Tarih + Departman + Arama + Excel/CSV", defaultVal: "Son 30 Gün", required: false, description: "Zamanlanmış Raporlar ekranından da düzenli e-posta olarak gönderilebilir." }
    ],
    sections: [
      {
        heading: "1. Atıl Dahilileri ve Abone İş Yükünü Tek Ekranda Denetleme",
        body: "Ofis içi personel telefon trafiğini ölçmek ve uzun süredir kullanılmayan dahili/lisans kaynaklarını belirlemek için idealdir.",
        steps: [
          "Sağ üstteki 'Filtrele' butonundan tarih aralığı veya departman filtresi seçin.",
          "Herhangi bir abonenin üzerine tıklayarak 'Çağrı Detayları' popup'ından tekil çağrı dökümünü inceleyin.",
          "'Pasif Dahililer & Cihaz Durumu' sekmesine geçerek çevrimdışı veya hiç çağrı almamış aboneleri listeleyin."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Admin kullanıcısı listede görünmüyor", cause: "Sistem yöneticisi (admin) hesabı çağrı almayan yönetim hesabı olduğu için raporu kirletmemesi adına bilinçli olarak hariç tutulur.", solution: "Çağrı alacak yöneticiler için sayısal dahili numaralı (örn. 1000) normal bir abone hesabı kullanın." }
    ],
    relatedPages: ["kullanicilar", "rapor-direkt-cevapsiz", "rapor-calma-grubu", "zamanlanmis-raporlar"],
    relatedApis: ["GET /api/reports/subscriber-summary"]
  },
  {
    id: "rapor-direkt-cevapsiz",
    number: "79",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Direkt Cevapsız Çağrılar & Geri Dönüş Raporu (Starter IP Santral)",
    shortTitle: "Direkt Cevapsız & Geri Dönüş",
    menuPath: "Çağrı Raporları & Analiz → IP Santral Raporları → Direkt Cevapsız Çağrılar",
    pbxRoute: "/?tab=raporlar-direkt-cevapsiz",
    permissions: ["reports_direct_missed:access"],
    badge: "Rapor 47/48 • Starter Dahil • 48 Saat Otomatik Geri Dönüş",
    readMinutes: 6,
    summary:
      "Kuyruk kullanmadan doğrudan dahililere veya çalma gruplarına düşüp cevapsız kalan aramaları listeler ve 48 saat içinde geri dönüş yapılıp yapılmadığını eşleştirir.",
    screenshots: [
      { src: "/screenshots/reports/rapor-direkt-cevapsiz.jpg", caption: "Doğrudan Cevapsız Çağrılar & Geri Dönüş Takibi — 48 saatlik otomatik geri arama eşleştirmesi ve bekleyen çağrılar", routeHint: "Raporlar & Analiz → Santral Raporları → Doğrudan Cevapsız" }
    ],
    fieldTable: [
      { field: "Toplam Direkt Cevapsız / Geri Dönülen / Bekleyen", type: "KPI Kartları & %", defaultVal: "48 Saat Penceresi", required: false, description: "Kuyruk dışı cevapsız aramalarda müşteriye dönüş oranını ve henüz aranmamış kritik kayıtları gösterir." },
      { field: "Otomatik 48 Saat Geri Dönüş Tespiti", type: "Geri Arandı (Saat & Yapan Dahili) / Bekliyor", defaultVal: "Otomatik CDR Eşleşme", required: false, description: "Cevapsız çağrıdan sonraki 48 saat içinde herhangi bir abone o numarayı arayıp görüştüyse veya müşteri tekrar bağlandıysa satır otomatik yeşil 'Geri Arandı' olur." },
      { field: "Sağ Üst 'Detaylı Filtreleme' Penceresi & Zamanlanmış Rapor Desteği", type: "Tarih + Durum + Dahili + Arama + Excel/CSV", defaultVal: "Standart Filtre Modalı", required: false, description: "Yalnızca 'Bekliyor' durumundaki dönülmemiş aramaları süzüp ofis ekibine dağıtabilirsiniz." },
      { src: "/screenshots/reports/charts/rapor-direkt-cevapsiz-grafik.jpg", caption: "Direkt Cevapsız & Geri Dönüş — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → IP Santral Raporları → Direkt Cevapsız Çağrılar → Grafik Görünümü" }
    ],
    sections: [
      {
        heading: "1. Kuyruk Olmadan Sıfır Cevapsız Müşteri Takibi",
        body: "Starter paket kullanan ofisler, klinik/muayenehaneler ve KOBİ'ler için ACD kuyruk kurmadan kaçırılan her aramanın geri aranmasını garanti altına alır.",
        steps: [
          "Sağ üstteki 'Filtrele' butonundan tarih aralığını ve 'Sadece Bekleyenler' durumunu seçin.",
          "Dönüş bekleyen numaraları ilgili abonelere iletin; arama yapıldığında satır otomatik olarak 'Geri Arandı' durumuna geçer."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Müşteri geri arandığı halde hâlâ 'Bekliyor' görünüyor", cause: "Geri arama 48 saatlik pencereden sonra yapılmış veya giden arama müşteriye ulaşmadan cevapsız kapanmış olabilir.", solution: "Geri aramanın cevaplanmış (ANSWERED) olduğundan ve son 48 saat içinde yapıldığından emin olun." }
    ],
    relatedPages: ["rapor-abone-ozeti", "rapor-calma-grubu", "rapor-kacan-cagri", "zamanlanmis-raporlar"],
    relatedApis: ["GET /api/reports/direct-missed"]
  },
  {
    id: "rapor-acil-durum-bildirim",
    number: "80",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Acil Durum Bildirim & En'ler Raporu",
    shortTitle: "Acil Durum Bildirim",
    menuPath: "Çağrı Raporları & Analiz → Santral (PBX) Raporları → Acil Durum Bildirim",
    pbxRoute: "/?tab=acil-durum-bildirim-raporu",
    permissions: ["reports_emergency_alerts:access"],
    badge: "Rapor 48/48 • CDR Oturum Listesi • Büyüteç Detay & Top-5 En'ler",
    readMinutes: 7,
    summary:
      "Tetiklenen acil bildirimlerin çağrı detaylarını, kimin kaçıncı aramada açtığını, tuşlama onaylarını ve en hızlı/en çok yanıt veren kişi sıralamalarını sunar.",
    screenshots: [
      {
        src: "/screenshots/emergency-alerts/09-report-main.jpg",
        caption: "Acil Durum Bildirim & En'ler Raporu — Sağ üst ikonlu Yenile/CSV/Filtrele araç çubuğu, CDR tarzı Geçmiş Bildirim Oturumları, Top-5 En'ler kartları ve Numara Bazlı Performans Tablosu",
        routeHint: "Raporlar & Analiz → Santral (PBX) Raporları → Acil Durum Bildirim"
      },
      {
        src: "/screenshots/emergency-alerts/10-report-detail-modal.jpg",
        caption: "Oturum Detayı Modalı (Büyüteç) — Oturum içi DTMF dağılımı, her alıcının kaçıncı aramada açtığı (1. aramada açtı / 2. aramada açtı / Açmadı) ve Tüm Arama Denemeleri sekmesi",
        routeHint: "Acil Durum Bildirim Raporu → Oturum Satırı → Büyüteç İkonu"
      }
    ],
    fieldTable: [
      { field: "Sağ Üst İkonlu Araç Çubuğu (Yenile / CSV İndir / Filtrele Popup)", type: "3 İkon Butonu + Popup Modal", defaultVal: "Bugün", required: false, description: "Varsayılan olarak Bugün aralığını açar. Filtrele ikonuna tıklandığında açılan popup'tan Bugün / Son 7 Gün / Son 30 Gün (aktif vurgulu hızlı butonlar), özel tarih aralığı, belirli Bildirim Profili ve Hedef Türü (Tümü / Sadece GSM / Sadece Dahili) seçilebilir; aktif filtreler üst şeritte tarih rozetiyle birlikte görünür." },
      { field: "Geçmiş Bildirim Oturumları Tablosu (Tarih Filtreli & Sayfalı)", type: "Oturum # • Tarih/Saat • Bildirim • Başlatan/Kaynak • Hedef • Açan • Açmayan • Tuşlama • Durum", defaultVal: "Seçili Tarih Aralığı • 10/25/50/100 Sayfa", required: false, description: "Yalnızca filtreden seçilen tarih aralığına ve hedef türüne ait bildirim tetiklemelerini (Web Panel, Dahili/Web Phone veya DID) kendi oturum numarasıyla listeler; kart başlığında seçili tarih aralığı rozeti yer alır ve uzun listeler alt sayfalamayla (TablePagination) yönetilir." },
      { field: "Büyüteç (Detay) Penceresi — Alıcı Sonuçları & Tüm Denemeler", type: "2 Sekmeli Detay Modalı + DTMF Dağılımı", defaultVal: "Satır Büyüteç İkonu", required: false, description: "Oturum içi DTMF dağılımını, her alıcının kaçıncı aramada açtığını ('1. aramada açtı', '2. aramada açtı' veya açmadı), bastığı tuşu ve 'Tüm Arama Denemeleri' sekmesinde 1., 2., 3. tekrar aramalarının kronolojisini gösterir." },
      { field: "Top-5 En'ler Kartları", type: "En Çok Açanlar • En Çok Açmayanlar • En Hızlı Yanıt Verenler", defaultVal: "Top 5 Sıralama", required: false, description: "Acil bildirimlere en yüksek yanıt veren, en sık cevapsız bırakan ve en kısa çalma süresinde (ortalama saniye) açan kişi/GSM numaralarını otomatik sıralar." },
      { field: "Numara Bazlı Performans Tablosu & CSV İndirme", type: "Kişi • Numara • Tür • Toplam Bildirim (Deneme) • Açtığı • Açmadığı • Başarı % • En Sık Tuşlama", defaultVal: "UTF-8 CSV", required: false, description: "Her GSM veya dahili numarasının genel acil bildirim yanıt karnesini çıkarır ve tek tıkla CSV olarak indirir." }
    ],
    sections: [
      {
        heading: "1. Oturum Bazlı Denetim ve Tekrar Arama Analizi",
        body: "Bir acil tatbikat veya gerçek olay sonrasında Geçmiş Bildirim Oturumları tablosundan ilgili oturumun sağındaki büyüteç ikonuna tıklayarak hangi personelin ilk aramada, hangisinin 2. veya 3. tekrar aramada çağrıyı açtığını, hangilerinin hiç ulaşamadığını ve kimin hangi tuşa bastığını saniyesi saniyesine inceleyebilirsiniz."
      },
      {
        heading: "2. En'ler ile Operasyonel Hazırlık Takibi",
        body: "En Çok Çağrıyı Açmayanlar listesi, acil durumlarda telefonuna ulaşmakta zorlanılan nöbetçi veya yöneticileri erken tespit etmenizi; En Hızlı Yanıt Verenler ve En Çok Açanlar listeleri ise ekiplerin tatbikat başarı performansını ölçmenizi sağlar."
      }
    ],
    troubleshooting: [
      { problem: "Yeni başlattığım bildirim raporda görünmüyor", cause: "Filtrele popup'ında önceki bir tarih aralığı veya farklı bir bildirim profili seçili kalmış olabilir.", solution: "Sağ üstteki Filtrele ikonuna basıp 'Filtreleri Sıfırla' veya 'Bugün' seçeneğini uygulayın ve Yenile ikonuna tıklayın." }
    ],
    relatedPages: ["acil-durum-bildirim-merkezi", "rapor-calma-grubu", "rapor-cdr", "zamanlanmis-raporlar"],
    relatedApis: ["GET /api/emergency-alerts/reports", "GET /api/emergency-alerts/live"]
  }
];
