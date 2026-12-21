// Çağrı Raporları & Analiz — Raporlar 1–22 (Her Rapor İçin Ayrı Sayfa, Canlı Görsel & PDF)
export const CHAPTERS_RAPORLAR_A = [
  {
    id: "ozel-rapor-tasarimcisi",
    number: "33",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Özel Rapor Tasarımcısı & AI Rapor Üretici",
    shortTitle: "Özel Rapor Tasarımcısı",
    menuPath: "Çağrı Raporları & Analiz → Özel Rapor Tasarımcısı",
    pbxRoute: "/?tab=ozel-rapor-tasarimcisi",
    permissions: ["reports_custom_builder:access"],
    badge: "Rapor 1/48 • BI Stüdyosu • AI Sorgu",
    readMinutes: 9,
    summary:
      "Hazır 48 raporun dışında, SQL yazmadan kendi sütunlarınızı ve filtrelerinizi seçerek ya da Türkçe tarif ederek özel raporlar oluşturabileceğiniz ekran.",
    screenshots: [
      { src: "/screenshots/reports/ozel-rapor-tasarimcisi.jpg", caption: "Özel Rapor Tasarımcısı — Doğal dil AI rapor üretici, veri kaynağı, sütun/filtre seçici ve canlı önizleme", routeHint: "Çağrı Raporları & Analiz → Özel Rapor Tasarımcısı" }
    ],
    fieldTable: [
      { field: "AI Rapor Üretici Kutusu", type: "Türkçe Doğal Dil", defaultVal: "POST /api/reports/custom/ai-generate", required: false, description: "Örn. 'Bu ay 30 sn üstü bekleyip kaçan çağrıları kuyruk bazında çıkar' cümlesini otomatik veri seti, sütun ve filtrelere çevirir." },
      { field: "Veri Kaynağı (Dataset)", type: "Çağrılar / Kuyruklar / Molalar / Omnichannel / Anketler / Randevular", defaultVal: "calls", required: true, description: "Sorgulanacak ana PostgreSQL kurumsal tablosunu seçer." },
      { field: "Sütunlar, Metrikler & Gruplama (Group By)", type: "Adet / Toplam / Ortalama / Min-Maks / SLA %", defaultVal: "Çoklu Seçim", required: true, description: "Temsilci, kuyruk, DID, saat, yön veya sonuç kodu kırılımlarıyla özet tablo ve grafik üretir." },
      { field: "Koşul Mantığı (AND / OR) & Kayıtlı Şablonlar", type: "Çoklu Koşul + CSV/Excel + Zamanla", defaultVal: "AND", required: false, description: "Kaydedilen özel raporlar ekip arkadaşlarıyla paylaşılabilir veya Zamanlanmış Raporlar ile otomatik e-posta olarak gönderilebilir." }
    ],
    sections: [
      {
        heading: "1. Görsel ve Yapay Zeka İle Özel Rapor Oluşturma",
        body: "İster sol panelden veri kaynağını ve sütunları seçin, ister üstteki AI kutusuna Türkçe talebinizi yazın; sistem saniyeler içinde canlı tabloyu ve grafiği çizer.",
        steps: [
          "Veri kaynağını seçin veya AI Rapor Üretici kutusuna istediğiniz kırılımı Türkçe yazıp 'Oluştur'a basın.",
          "Filtre mantığını (VE / VEYA) ve tarih aralığını doğrulayın, önizleme tablosunu inceleyin.",
          "'Raporu Kaydet' butonuna basıp adlandırın; isterseniz CSV/Excel indirin veya Zamanlanmış Raporlara bağlayın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Özel rapor 0 satır dönüyor", cause: "Birden fazla VE (AND) koşulu kesişmiyor veya seçili tarih aralığında veri yok.", solution: "Tarih aralığını genişletin ya da filtre mantığını VEYA (OR) olarak test edin." }
    ],
    relatedPages: ["zamanlanmis-raporlar", "rapor-pano", "rapor-cdr"],
    relatedApis: ["GET /api/reports/custom/metadata", "POST /api/reports/custom/execute", "POST /api/reports/custom/ai-generate"]
  },
  {
    id: "rapor-pano",
    number: "34",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Rapor Panosu (Genel Çağrı Özet Kokpiti)",
    shortTitle: "Rapor Panosu",
    menuPath: "Çağrı Raporları & Analiz → Pano",
    pbxRoute: "/?tab=raporlar-pano",
    permissions: ["reports_pano:access"],
    badge: "Rapor 2/48 • Yönetici Özeti",
    readMinutes: 6,
    summary:
      "Seçtiğiniz tarih aralığındaki gelen, giden, dahili, cevaplanan ve cevapsız çağrıları; trafik grafiğini ve en aktif temsilci/kuyruk özetlerini bir arada gösterir.",
    screenshots: [
      { src: "/screenshots/reports/rapor-pano.jpg", caption: "Rapor Panosu — Toplam çağrı KPI kartları, cevaplama oranı, trafik trend grafiği ve özet dağılım", routeHint: "Çağrı Raporları & Analiz → Pano" }
    ],
    fieldTable: [
      { field: "Tarih Aralığı & Hızlı Dönem Seçici", type: "Bugün / Dün / 7 Gün / 30 Gün / Bu Ay / Özel", defaultVal: "Son 30 Gün", required: true, description: "Tüm KPI kartları ve trend grafiklerini seçilen zaman dilimine göre anında yeniler." },
      { field: "Özet KPI Kartları", type: "Toplam / Cevaplanan / Cevapsız / AI Çözüm / Ort. Süre", defaultVal: "Canlı Hesap", required: false, description: "Santral genel performansının üst seviye sağlık göstergeleri." },
      { field: "Yön & Sonuç Dağılım Grafikleri", type: "Gelen / Giden / Dahili + Trend", defaultVal: "Etkileşimli Grafik", required: false, description: "Günlük arama hacmindeki yükseliş/düşüşleri ve cevaplama eğrisini görselleştirir." },
      { field: "Süpervizör Kapsam Filtresi", type: "Yönetilen Ekip / Kuyruk İzolasyonu", defaultVal: "Rol Bazlı", required: false, description: "Süpervizör kullanıcısıysa yalnızca yetkili olduğu kuyruk ve ekibin rakamlarını görür." }
    ],
    sections: [
      {
        heading: "1. Günlük & Aylık Performans Kontrolü",
        body: "Sabah operasyon toplantılarında veya haftalık yönetim sunumlarında ilk bakılacak özet ekrandır.",
        steps: [
          "Üst tarih çubuğundan dönem seçin (örn. Bu Hafta veya Geçen Ay).",
          "Cevaplama oranı %90 altına düştüyse 'Kaçan Çağrı Analizi' ve 'Yoğunluk Raporu'na geçerek hangi saatte darboğaz oluştuğunu görün."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Pano rakamları ile Canlı AI Pano sayaçları farklı", cause: "Canlı AI Pano yalnızca bugünü (00:00 UTC+3'ten itibaren), Rapor Panosu ise seçili tarih aralığını gösterir.", solution: "İki ekranı kıyaslamak için Rapor Panosunda tarih filtresini 'Bugün' olarak seçin." }
    ],
    relatedPages: ["rapor-cdr", "rapor-ceo-ozeti", "rapor-yogunluk"],
    relatedApis: ["GET /api/v1/reports/cdr", "GET /api/reports/summary"]
  },
  {
    id: "rapor-cdr",
    number: "35",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "CDR — Detaylı Çağrı Kayıtları & Transfer Zinciri (call_legs)",
    shortTitle: "CDR Çağrı Kayıtları",
    menuPath: "Çağrı Raporları & Analiz → CDR",
    pbxRoute: "/?tab=raporlar-detayli-cagri",
    permissions: ["reports_cdr:access"],
    badge: "Rapor 3/48 • 4 Bölümlü Detay • AI Kök Neden • SIP/PCAP & Core Log",
    readMinutes: 14,
    summary:
      "Santralden geçen tüm aramaların ayrıntılı kaydını; Giriş Rotası ve Çalma Süresi sütunlarını, sol dikey menülü geniş 4 bölümlü CDR Detay penceresini, çift bacaklı ses kalitesini, saniye saniye kronolojiyi, kuyruk serüvenini, SIP/PCAP & Asterisk Core Log arşivini ve 2 katmanlı Otomatik Sorun Tespit Sistemini sunar.",
    screenshots: [
      { src: "/screenshots/reports/rapor-cdr.jpg", caption: "Detaylı CDR — Giriş Rotası, Çalma Süresi, gelişmiş filtreleme, transfer bacakları ve CSV/Excel dışa aktarım", routeHint: "Raporlar & Analiz → Santral Raporları → CDR" },
      { src: "/screenshots/reports/rapor-cdr-diagnostics.jpg", caption: "CDR Detay → Teknik İz → Otomatik Sorun Tespit Sistemi — Anlık kural teşhisi, sorumlu taraf etiketi ve tek tık 'AI ile Derin Analiz Et'", routeHint: "CDR → Büyüteç → Teknik İz → Otomatik Sorun Tespit Sistemi" },
      { src: "/screenshots/reports/rapor-cdr-sip.jpg", caption: "CDR Detay → Teknik İz → SIP Sinyalleşmesi — Sabit 5 sütunlu IP akışı (RTP hariç), ham SIP/SDP inceleyici ve tek tık .pcap indirme", routeHint: "CDR → Büyüteç → Teknik İz → SIP Sinyalleşmesi" },
      { src: "/screenshots/reports/rapor-cdr-core-log.jpg", caption: "CDR Detay → Teknik İz → Core Logu — Gerçek asterisk -rvvvv sözdizimi renklendirmeli konsol logu, arama, kopyalama, .log indirme ve Tam Ekran", routeHint: "CDR → Büyüteç → Teknik İz → Core Logu" },
      { src: "/screenshots/reports/rapor-cdr-chronology.jpg", caption: "CDR Detay → Arama Akışı → Kronoloji Listesi — Saniye saniye Tarih / İşlem / Bilgi tablosu, Kopyala ve Excel indirme", routeHint: "CDR → Büyüteç → Arama Akışı → Kronoloji Listesi" },
      { src: "/screenshots/reports/rapor-cdr-visual-flow.jpg", caption: "CDR Detay → Arama Akışı → Görsel Akış Şeması — Tam yükseklik geçmiş çağrı izi (CallFlow Trace)", routeHint: "CDR → Büyüteç → Arama Akışı → Görsel Akış Şeması" },
      { src: "/screenshots/reports/charts/rapor-cdr-grafik.jpg", caption: "CDR Çağrı Kayıtları — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → CDR → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Giriş Rotası & Çalma Süresi Sütunları", type: "Direkt Dahili / Kuyruk / Çalma Grubu / IVR / AI • Ring sn", defaultVal: "Otomatik İşlenir", required: false, description: "Gelen bir çağrının doğrudan dahiliye mi yoksa kuyruk/çalma grubu/IVR/AI üzerinden mi ulaştığını tek bakışta gösterir. Çalma Süresi sütunu ise giden çağrılarda karşı tarafın kaç saniyede açtığını, gelen çağrılarda dahili veya kuyruk sonrası temsilci çalma süresini saniye cinsinden verir." },
      { field: "Geniş 4 Bölümlü CDR Detay Penceresi (Sol Dikey Menü)", type: "Özet & Kayıtlar • Ses Kalitesi & Hat • Arama Akışı • Teknik İz", defaultVal: "Büyüteç İkonu", required: false, description: "Sol dikey menüde 4 ana bölüm ve hızlı çağrı özet kartı, sağ alanda ise her bölüme özel üst alt sekmeler yer alır. Özet & Kayıtlar içinde 'Çağrı Özeti & Detaylar' (Kullanılan Cihaz tespiti dahil: WebPhone, Masa Telefonu, Mobil, SBC/Teams) ile 'Ses Kayıtları' (gerçek WAV dalga formu + Birleşik / Arayan + Aranan Ayrı kanallar) ayrılır." },
      { field: "Ses Kalitesi & Hat (Çift Bacaklı RTP/RTCP Teşhisi)", type: "Operatör/Trunk Bacağı ↔ Temsilci Bacağı", defaultVal: "MOS / Jitter / Paket Kaybı", required: false, description: "Her çağrıda Operatör Trunk bacağı ile Temsilci/Abone bacağının RTP jitter, paket kaybı ve MOS değerlerini ayrı ayrı karşılaştırır; ses bozulmasının hangi arayüzden kaynaklandığını netleştirir." },
      { field: "Arama Akışı (Kronoloji, Görsel Şema & Kuyruk Serüveni)", type: "3 Alt Sekme + Excel/Kopyala", defaultVal: "Tam Yükseklik", required: false, description: "Kronoloji Listesi çağrının tüm adımlarını saniye saniye 'Tarih | İşlem | Bilgi' tablosunda verir; Görsel Akış Şeması geçmiş IVR yolculuğunu tam yükseklik kanvasta canlandırır; Kuyruk Serüveni ise giriş sırasını, denenen her temsilciyi, açmayanları (RONA), bekleme ve hold adımlarını listeler." },
      { field: "Teknik İz — 2 Katmanlı Otomatik Sorun Tespit Sistemi", type: "Katman 1: 40+ Anlık Kural • Katman 2: Önbellekli AI Derin Analiz", defaultVal: "cdr_technical_trace:access", required: false, description: "Teknik log okumayı bilmeyen destek ekipleri için geliştirilmiştir. Katman 1 (maliyetsiz/anlık) SIP kodlarını, Q.850 sebeplerini, NAT/ACK eksiklerini, Asterisk/PJSIP/ACL/MOH hatalarını ve RTP paket kaybını analiz edip sorumlu tarafı (Operatör, Ağ/Firewall, Temsilci Cihazı, Santral) ve çözüm önerisini anında gösterir. Katman 2 ('AI ile Derin Analiz Et') tek tıkla tüm SIP + Core logunu yapay zekâya yorumlatır, kök nedeni, çözüm adımlarını ve müşteri/ticket cevap taslağını üretip veritabanında önbellekler." },
      { field: "Teknik İz — Sürekli SIP (RTP Hariç), Asterisk Core Log & Tek Tık Destek Paketi (.zip)", type: "Gzip Arşiv • .pcap • .log • .zip", defaultVal: "Yılda ~1–2 GB", required: false, description: "Her çağrının yalnızca SIP sinyalizasyon paketleri (INVITE, 100/183/200 OK, ACK, BYE — RTP hariç) sabit 5 sütunlu IP hizalamasıyla ve gerçek 'asterisk -rvvvv' konsol çıktısı mor/camgöbeği/amber sözdizimi renklendirmesiyle kalıcı arşivlenir. Tek tıkla Wireshark/sngrep uyumlu '.pcap' indirilebilir veya üst çubuktaki 'Destek Paketi (.zip)' butonuyla otomatik sorun analizi + Asterisk Core logu + SIP .pcap + parolaları maskelenmiş NAT/Trunk özeti tek KVKK-uyumlu arşiv halinde operatör/destek ekiplerine iletilebilir." },
      { field: "KVKK Ses Kaydı Erişim Onayı & Denetim Raporu", type: "Zorunlu Onay Penceresi", defaultVal: "Tüm Oynatıcılarda Aktif", required: false, description: "CDR Detay penceresindeki herhangi bir ses kaydı (Birleşik, RX, TX veya bölüm) dinlenmeden veya indirilmeden önce KVKK onay penceresi açılır. Onay verildiğinde kullanıcı, tarih/saat, IP, çağrı bilgisi ve isteğe bağlı gerekçe otomatik olarak 'Ses Kaydı Erişim & Dinleme Raporu'na işlenir." },
      { field: "Çağrı Bacakları, Masa Telefonu Transferi & Birleşik CDR", type: "Kör & Ön Görüşmeli Transfer • Çoklu Ses Bölümü", defaultVal: "Otomatik Birleştirme", required: false, description: "WebPhone, Runa veya fiziksel masa telefonundan yapılan kör (Blind) ve ön görüşmeli (Attended) transferler ile AI → Temsilci/GSM aktarımları tek satırda birleşik süreyle tutulur; detay ekranında tüm ses kayıt bölümleri ayrı ayrı dinlenip indirilebilir. IVR anonsunda kapatılan çağrılar yanlışlıkla AI temsilci yerine gerçek IVR aşamasıyla raporlanır." }
    ],
    sections: [
      {
        heading: "1. Çağrı Sorununu Teknik Bilgi Gerekmeden 10 Saniyede Teşhis Etme",
        body: "Bir müşteri 'sesim gitmedi', 'hat düştü' veya 'kuyrukta çok bekledim' dediğinde artık sunucuya SSH yapıp log aramaya gerek yoktur. CDR satırındaki büyüteç ikonuna bastığınızda sol menüden ilgili bölüme geçerek tüm kanıtları tek ekranda görürsünüz.",
        steps: [
          "CDR tablosundan müşterinin numarasını filtreleyin; Giriş Rotası ve Çalma Süresi sütunlarından çağrının ön özetini görün.",
          "Satır sonundaki büyüteç ikonuna tıklayarak geniş 4 bölümlü CDR Detay penceresini açın.",
          "Sol menüden 'Arama Akışı' bölümüne geçip Kronoloji Listesi, Görsel Akış Şeması ve (kuyruk çağrısıysa) Kuyruk Serüveni alt sekmelerini inceleyin.",
          "Ses veya bağlantı arızası varsa 'Ses Kalitesi & Hat' bölümünden Operatör ve Temsilci bacaklarını kıyaslayın; ardından 'Teknik İz' bölümünde 'Otomatik Sorun Tespit Sistemi' kartındaki teşhisi okuyun veya 'AI ile Derin Analiz Et' butonuna basarak ticket cevap taslağını kopyalayın.",
          "Operatörle veya üst seviye destek ekibiyle paylaşım gerekiyorsa üst çubuktaki 'Destek Paketi (.zip)' butonuna tek tıkla basarak otomatik analiz raporu + Asterisk Core logu + .pcap + şifreleri maskeli NAT/Trunk özetini tek zip halinde indirin (veya '[↓ pcap]' ile yalnızca SIP paketini alın)."
        ]
      }
    ],
    troubleshooting: [
      { problem: "CDR'da DID sütunu boş veya 's' görünüyor", cause: "Eski Asterisk dialplan'ında REAL_DID çıkarıcısı güncellenmemiş.", solution: "Sistem Ayarları → Santral Entegrasyonu'ndan Asterisk senkronizasyonunu çalıştırın; REAL_DID PJSIP To başlığından otomatik okunur." },
      { problem: "CDR Detay penceresinde 'Teknik İz' bölümü görünmüyor", cause: "Kullanıcının rolünde 'CDR Teknik İz & SIP/Core Log' (cdr_technical_trace:access) yetkisi aktif değil.", solution: "Sistem Ayarları → Roller & Yetkiler ekranından ilgili role 'CDR Teknik İz' erişim yetkisini verin." }
    ],
    relatedPages: ["canli-cagri-izleme", "arama-akis-yonetimi", "rapor-ses-kayitlari", "rapor-voip-kalite-mos"],
    relatedApis: ["GET /api/v1/reports/cdr", "GET /api/calls/{call_id}/technical-trace", "POST /api/calls/{call_id}/technical-trace/ai-diagnose", "GET /api/calls/{call_id}/technical-trace/pcap", "GET /api/calls/{call_id}/technical-trace/support-bundle", "GET /api/calls/{call_id}/callflow-trace"]
  },
  {
    id: "rapor-ses-kayitlari",
    number: "36",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Ses Kayıtları Arşivi (Stüdyo Dalga Popup Oynatıcı & Çift Kanal RX/TX)",
    shortTitle: "Ses Kayıtları",
    menuPath: "Çağrı Raporları & Analiz → Ses Kayıtları",
    pbxRoute: "/?tab=raporlar-ses-kayitlari",
    permissions: ["reports_audio:access"],
    badge: "Rapor 4/48 • Gerçek Ses Dalgası • RX/TX Split • 2x Hız • WAV",
    readMinutes: 7,
    summary:
      "Kaydedilen tüm görüşmeleri sade tablodaki Dinle butonuyla açılan Stüdyo Dalga Popup Oynatıcısında gerçek WAV dalga formu üzerinden dinleyebilir, AI/Temsilci bölümleri arasında geçiş yapabilir, 2x hızlandırabilir veya tek tıkla WAV olarak indirebilirsiniz.",
    screenshots: [
      { src: "/screenshots/reports/rapor-ses-kayitlari.jpg", caption: "Ses Kayıtları Arşivi — Geniş Stüdyo Dalga Popup Oynatıcısı (240 gerçek akustik iğne, zaman cetveli, çok bölümlü geçiş, ±10 sn, hız ve WAV indirme ikonu)", routeHint: "Çağrı Raporları & Analiz → Ses Kayıtları" },
      { src: "/screenshots/reports/rapor-kvkk-ses-onay-modal.jpg", caption: "KVKK Ses Kaydı Dinleme / İndirme Onay Penceresi — Oynatma veya indirme öncesi zorunlu onay, hızlı gerekçe seçimi ve denetim kaydı uyarısı", routeHint: "Ses Kayıtları / CDR → Dinle veya İndir" }
    ],
    fieldTable: [
      { field: "KVKK Ses Kaydı Dinleme & İndirme Onay Penceresi", type: "Zorunlu Denetim Onayı + Opsiyonel Gerekçe", defaultVal: "Onaysız Oynatılamaz", required: false, description: "Ses Kayıtları veya CDR ekranında 'Dinle' ya da 'İndir' butonuna tıklandığında önce KVKK onay penceresi açılır. Vazgeçilirse kayıt çalmaz/inmez; onaylanırsa kullanıcı, tarih/saat, IP ve çağrı bilgisi 'Ses Kaydı Erişim & Dinleme Raporu'na kaydedilerek oynatma başlar." },
      { field: "Sade Tablo 'Dinle' Butonu & Stüdyo Dalga Popup Oynatıcısı", type: "Merkezi Popup Modal (Light/Dark + Dinamik Tema)", defaultVal: "240 Gerçek Akustik İğne", required: false, description: "Ses Kaydı sütununda yalnızca kompakt 'Dinle' butonu (çok bölümlü çağrılarda bölüm sayısı rozetiyle) görünür. Tıklandığında açılan geniş popup içinde Web Audio API (decodeAudioData) ile gerçek WAV kaydından çıkarılan 240 hassas ses iğnesi, üst zaman cetveli ve fare üzerinde gezerken çıkan manyetik saniye balonu sunulur." },
      { field: "Çok Bölümlü Kayıt Seçici (Tüm Kayıt / AI / Canlı Temsilci)", type: "Tek Satır Segmented Kontrol + Süre Rozetleri", defaultVal: "Anlık Önbellekli Geçiş", required: false, description: "AI asistanla başlayıp canlı temsilciye veya harici GSM'e aktarılan görüşmelerde 'Tüm Kayıt', 'AI • Destek Temsilcisi' ve 'Temsilci • 0538...' sekmeleri arasında tek tıkla geçiş yaparak her bölümü ayrı ayrı dinleyip indirebilirsiniz." },
      { field: "Oynatma Kontrolleri & Klavye Kısayolları", type: "±10 sn • 1x / 1.5x / 2x • Ses Düzeyi • İndirme İkonu", defaultVal: "Boşluk / ← → / ESC", required: false, description: "Uzun görüşmeleri 1.5x–2x hızda tarayabilir, Boşluk tuşuyla duraklatıp devam ettirebilir, yön tuşlarıyla ±5 sn veya butonlarla ±10 sn atlayabilir, sağ alttaki indirme ikonuyla yetkili WAV dosyasını kaydedebilirsiniz." },
      { field: "Çift Kanal (RX Müşteri / TX Temsilci) & Sade Çoklu Kayıt Büyüteci", type: "Sekmesiz Ses Kayıtları Detay Penceresi", defaultVal: "Teknik Detaylar Sadece CDR'da", required: false, description: "Ses Kayıtları Raporu'nda büyüteç ikonuna basıldığında teknik sekmeler açılmaz; sade, sekmesiz bir pencerede yalnızca ilgili çağrının transfer / ara görüşme gibi çoklu ses kayıt bölümleri (ve Arayan RX / Aranan TX ayrı ses kanalları) gösterilir. SIP, Core Log ve hat kalitesi detayları yalnızca CDR ekranında yer alır." },
      { field: "IVR Hariç Temiz Kayıt & Sınırsız Transfer Zinciri", type: "Post-IVR MixMonitor", defaultVal: "Karşılama Anonsu Kaydedilmez", required: false, description: "Ses kaydı IVR karşılama anonsundan sonra, çağrı gerçek temsilciye/AI asistana/kuyruğa bağlandığında başlar; çoklu transferlerde her bölüm ayrı ayrı kaydedilip dinlenebilir." },
      { field: "WAV İndirme & KVKK Saklama Politikası", type: "Yerel SSD / Harici NAS-SMB-SFTP", defaultVal: "Yetki Kontrollü", required: false, description: "Harici NAS'a taşınan eski kayıtlar dahi bu ekrandan kesintisiz stream edilip dinlenir ve indirilir." }
    ],
    sections: [
      {
        heading: "1. Stüdyo Dalga Popup Oynatıcısı ile Kalite Denetimi & Hukuki Kayıt Çıkarma",
        body: "İtiraz veya şikayet durumlarında ilgili görüşmenin ses kaydına numara, temsilci veya tarih filtresiyle saniyeler içinde ulaşıp gerçek ses dalgası üzerinden konuşma anlarını görerek inceleyebilirsiniz.",
        steps: [
          "Tarih aralığı ve müşteri telefonu veya temsilci dahilisi ile filtreleyin.",
          "İlgili satırdaki 'Dinle' butonuna tıklayın; merkezde Stüdyo Dalga Popup Oynatıcısı yumuşak animasyonla açılır ve kaydı gerçek WAV dalga formuyla yükler.",
          "Çok bölümlü bir görüşmeyse üstteki sekmelerden 'Tüm Kayıt', 'AI' veya 'Temsilci' bölümünü seçin; üst zaman cetveli ve dalga üzerine tıklayarak kritik saniyeye atlayın.",
          "Gerekirse sağ alttaki indirme ikonuna tıklayarak seçili bölümün orijinal WAV dosyasını bilgisayarınıza kaydedin."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Bazı çağrılarda ses kaydı ikonu pasif görünüyor", cause: "İlgili kullanıcının Ses Kayıt Modu 'Kapalı' veya çağrı cevaplanmadan kapandı.", solution: "Kullanıcılar → Düzenle → Özellikler sekmesinden Ses Kayıt Modunu 'Standart' veya 'Yapay Zeka (AI)' yapın." }
    ],
    relatedPages: ["rapor-ses-kaydi-erisim", "rapor-cagri-transkripti", "bakim-yedekleme-ve-kayit-saklama", "rapor-cdr"],
    relatedApis: ["GET /api/v1/recordings/{call_id}"]
  },
  {
    id: "rapor-ses-kaydi-erisim",
    number: "36b",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Ses Kaydı Erişim & Dinleme Raporu (KVKK Denetim Dökümü)",
    shortTitle: "Ses Kaydı Erişim & Dinleme",
    menuPath: "Raporlar & Analiz → Santral Raporları → Ses Kaydı Erişim & Dinleme",
    pbxRoute: "/?tab=raporlar-ses-kaydi-erisim-dinleme",
    permissions: ["reports_recording_access:access"],
    badge: "Santral Raporu • Starter+ • KVKK Onay İzi • Dinleme & İndirme",
    readMinutes: 6,
    summary:
      "6698 sayılı KVKK ve iç denetim uyumluluğu kapsamında hangi kullanıcının, ne zaman, hangi IP adresinden, hangi çağrının ses kaydını onaylayarak dinlediğini veya WAV olarak indirdiğini raporlar.",
    screenshots: [
      { src: "/screenshots/reports/rapor-ses-kaydi-erisim.jpg", caption: "Ses Kaydı Erişim & Dinleme Raporu — Toplam erişim KPI kartları, işlem rozetleri (Dinledi/İndirdi), KVKK onay durumu, gerekçe ve IP adresi tablosu", routeHint: "Raporlar & Analiz → Santral Raporları → Ses Kaydı Erişim & Dinleme" },
      { src: "/screenshots/reports/charts/rapor-ses-kaydi-erisim-grafik.jpg", caption: "Ses Kaydı Erişim & Dinleme Raporu — Grafik Görünümü (Dinleme vs. İndirme dağılımı, en çok erişen kullanıcılar ve günlük erişim trendi)", routeHint: "Raporlar & Analiz → Santral Raporları → Ses Kaydı Erişim & Dinleme → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "4 Özet KPI Kartı", type: "Toplam Erişim / Dinleme / İndirme / Kullanıcı", defaultVal: "Tarih & Saat Filtreli", required: false, description: "Seçilen tarih aralığında toplam onaylı ses kaydı erişimi, dinleme adedi, WAV indirme adedi ve erişim yapan tekil kullanıcı sayısını anlık özetler." },
      { field: "Erişim Kayıtları Sekmesi", type: "Kronolojik KVKK Denetim Tablosu", defaultVal: "Tümü / Dinleme / İndirme", required: false, description: "Her satırda Tarih/Saat, Kullanıcı (Ad + Dahili), İşlem (Dinledi / İndirdi), Arayan Numara, Görüşen, Çağrı ID & Segment, Kaynak Ekran (CDR / Ses Kayıtları), KVKK Onay Rozeti, Erişim Gerekçesi ve İstemci IP adresini gösterir." },
      { field: "Kullanıcı Bazlı Özet Sekmesi & 2 Sekmeli Excel", type: "Kullanıcı Karnesi + .xlsx", defaultVal: "Otomatik Gruplama", required: false, description: "Hangi kullanıcının kaç kez dinleme/indirme yaptığını, kaç farklı çağrıya eriştiğini ve son erişim IP/zamanını tek tabloda toplar; Excel dışa aktarımında hem Erişim Kayıtları hem Kullanıcı Özeti ayrı sayfalar halinde üretilir." },
      { field: "Grafik Görünümü (3 SVG Grafik)", type: "Dağılım + Sıralama + Günlük Trend", defaultVal: "Sağ Üst Grafik Butonu", required: false, description: "Dinleme vs. İndirme oranını, ses kayıtlarına en sık erişen kullanıcı sıralamasını ve gün bazlı erişim trendini görselleştirir." }
    ],
    sections: [
      {
        heading: "1. KVKK & Bilgi Güvenliği Denetim Akışı",
        body: "Ses Kayıtları veya CDR Raporu üzerinden bir çağrının ses kaydı açılmak ya da indirilmek istendiğinde kullanıcıya zorunlu onay penceresi gösterilir. Onay verilmeden ses oynatılmaz; onay verildiğinde işlem saniyesinde bu rapora ve Olay Günlükleri'ne işlenir.",
        steps: [
          "Raporlar & Analiz → Santral Raporları → Ses Kaydı Erişim & Dinleme ekranını açın.",
          "Üstteki hızlı filtre butonlarından Tümü / Dinleme / İndirme seçin veya Detaylı Filtreleme penceresinden tarih/saat aralığını belirleyin.",
          "Kullanıcı bazlı yoğunluğu görmek için 'Kullanıcı Bazlı Özet' sekmesine veya 'Grafik Görünümü'ne geçin; denetim dosyası için sağ üstten Excel (.xlsx) indirin."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Rapor sol menüde görünmüyor", cause: "İlgili rolün 'Ses Kaydı Erişim & Dinleme Raporu' (reports_recording_access:access) yetkisi kapalı olabilir.", solution: "Sistem Ayarları → Roller ekranından ilgili role 'Ses Kaydı Erişim & Dinleme Raporu' erişim iznini verin." }
    ],
    relatedPages: ["rapor-ses-kayitlari", "rapor-cdr", "olay-gunlukleri", "roller-kvkk-ve-ldap"],
    relatedApis: ["GET /api/reports/enterprise/recording-access", "POST /api/audit/activity"]
  },
  {
    id: "rapor-cagri-transkripti",
    number: "37",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Çağrı Transkriptleri (Konuşmacı Ayrımı & Tam Metin Arama)",
    shortTitle: "Çağrı Transkripti",
    menuPath: "Çağrı Raporları & Analiz → Çağrı Transkripti",
    pbxRoute: "/?tab=raporlar-transkript",
    permissions: ["reports_transcripts:access"],
    badge: "Rapor 5/48 • STT • Tam Metin Arama",
    readMinutes: 7,
    summary:
      "Metne dökülen telefon görüşmeleri içinde kelime veya cümle arayabilir, konuşmayı sohbet düzeninde okuyabilir ve ilgili saniyeden ses kaydını başlatabilirsiniz.",
    screenshots: [
      { src: "/screenshots/reports/rapor-cagri-transkripti.jpg", caption: "Çağrı Transkripti — Konuşmacı ayrımlı tam metin dökümü, anahtar kelime arama ve ses senkronizasyonu", routeHint: "Çağrı Raporları & Analiz → Çağrı Transkripti" },
      { src: "/screenshots/reports/charts/rapor-cagri-transkripti-grafik.jpg", caption: "Çağrı Transkripti — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Çağrı Transkripti → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Tam Metin Arama (Full-Text Search)", type: "Kelime / İfade Filtresi", defaultVal: "Anlık Vurgulama", required: false, description: "Örn. 'iptal', 'avukat', 'garanti' veya ürün adı yazarak o kelimenin geçtiği tüm görüşmeleri saniyeler içinde bulur." },
      { field: "Konuşmacı Ayrımı (Diarization)", type: "Müşteri / Temsilci / AI Asistan", defaultVal: "Zaman Damgalı", required: false, description: "Kimin hangi saniyede ne söylediğini sohbet balonu formatında net biçimde ayırır." },
      { field: "Metin Kopyalama & Dışa Aktarım", type: "Kopyala / CSV", defaultVal: "Tek Tık", required: false, description: "Hukuk, kalite veya CRM kayıtlarına eklenecek görüşme dökümünü temiz metin olarak dışa aktarır." }
    ],
    sections: [
      {
        heading: "1. Binlerce Görüşme İçinde Kritik Kelime Yakalama",
        body: "Saatlerce ses kaydı dinlemek yerine tam metin aramasıyla belirli bir kampanya, rakip firma adı veya şikayet sebebinin geçtiği tüm aramaları 2 saniyede tespit edersiniz.",
        steps: [
          "Üst arama çubuğuna aradığınız kelimeyi (örn. 'fatura itirazı') yazın.",
          "Eşleşen görüşme kartına tıklayıp vurgulanan cümleyi okuyun ve isterseniz ilgili ses kaydını oynatın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Görüşmelerin transkripti oluşmuyor", cause: "Kullanıcının Ses Kayıt Modu 'Standart' seçili (AI değil) veya AI API anahtarı tanımlı değil.", solution: "Kullanıcı Özellikleri'nden Ses Kayıt Modunu 'Yapay Zeka (AI)' yapın ve Sistem Ayarları → AI Görev Yönlendirme'de Transkript motorunu doğrulayın." }
    ],
    relatedPages: ["rapor-ses-kayitlari", "rapor-kelime-bulutu", "yapay-zeka-ayar-ve-yonlendirme"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-duygu-analizi",
    number: "38",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Duygu Analizi Raporu (Pozitif / Nötr / Negatif & Kriz Takibi)",
    shortTitle: "Duygu Analizi",
    menuPath: "Çağrı Raporları & Analiz → Duygu Analizi",
    pbxRoute: "/?tab=raporlar-duygu-analizi",
    permissions: ["reports_sentiment:access"],
    badge: "Rapor 6/48 • AI Sentiment",
    readMinutes: 7,
    summary:
      "Görüşmelerin olumlu, nötr ve olumsuz duygu dağılımını temsilci, kuyruk ve zamana göre gösterir; memnuniyetsiz kalan müşterileri hızla ayıklamanıza yardımcı olur.",
    screenshots: [
      { src: "/screenshots/reports/rapor-duygu-analizi.jpg", caption: "Duygu Analizi — Pozitif/Nötr/Negatif yüzdelik dağılım, temsilci kırılımı ve negatif çağrı inceleme listesi", routeHint: "Çağrı Raporları & Analiz → Duygu Analizi" },
      { src: "/screenshots/reports/charts/rapor-duygu-analizi-grafik.jpg", caption: "Duygu Analizi — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Duygu Analizi → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Duygu Dağılım KPI'ları", type: "Pozitif % / Nötr % / Negatif %", defaultVal: "Seçili Dönem", required: false, description: "Müşteri memnuniyet atmosferinin genel nabzını gösterir." },
      { field: "Temsilci & Kuyruk Duygu Karşılaştırması", type: "Kırılım Tablosu", defaultVal: "Sıralanabilir", required: false, description: "Hangi ekipte veya temsilcide negatif görüşme oranının arttığını hızla tespit eder." },
      { field: "Negatif Çağrı Hızlı Filtresi", type: "Ses & Transkript Linkli", defaultVal: "Tek Tık", required: false, description: "Yalnızca öfkeli/memnuniyetsiz görüşmeleri listeleyip yöneticinin anında dinlemesini sağlar." }
    ],
    sections: [
      {
        heading: "1. Proaktif Müşteri Geri Kazanımı",
        body: "Anket doldurmayan ancak görüşme sırasında ses tonu ve ifadeleri negatif olan müşterileri erken yakalayıp kayıp (churn) önleme araması yapabilirsiniz.",
        steps: [
          "Duygu filtresinden 'Negatif' seçeneğine tıklayın.",
          "Listelenen çağrıların AI özetini okuyup acil geri dönüş gereken müşterileri süpervizör ekibine yönlendirin."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Duygu grafikleri boş görünüyor", cause: "AI Özet & Duygu motoru için API anahtarı veya yerel Ollama modeli yapılandırılmamış.", solution: "Sistem Ayarları → AI Görev & Model Yönlendirme'de 'Özet & Duygu Analizi' görevini aktif bir modele atayın." }
    ],
    relatedPages: ["rapor-duygu-isi-haritasi", "rapor-musteri-cile-noktalari", "yapay-zeka-ayar-ve-yonlendirme"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-niyet-raporu",
    number: "39",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Müşteri Niyet Raporu (Otomatik Konu & Talep Sınıflandırma)",
    shortTitle: "Niyet Raporu",
    menuPath: "Çağrı Raporları & Analiz → Niyet Raporu",
    pbxRoute: "/?tab=raporlar-niyet",
    permissions: ["reports_intent:access"],
    badge: "Rapor 7/48 • AI Intent • Özel Kurallar",
    readMinutes: 7,
    summary:
      "Müşterilerin hangi konularda daha sık aradığını (fiyat, arıza, kargo, iade, randevu vb.) otomatik sınıflandırarak çağrı nedenlerinin dağılımını çıkarır.",
    screenshots: [
      { src: "/screenshots/reports/rapor-niyet-raporu.jpg", caption: "Niyet Raporu — Müşteri arama nedenlerinin yüzdesel dağılımı ve özel niyet kuralı yönetimi", routeHint: "Çağrı Raporları & Analiz → Niyet Raporu" },
      { src: "/screenshots/reports/charts/rapor-niyet-raporu-grafik.jpg", caption: "Niyet Raporu — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Niyet Raporu → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Niyet Dağılım Grafiği & Yüzdeleri", type: "Pasta / Bar Grafik", defaultVal: "Otomatik Sınıflandırma", required: false, description: "Çağrı merkezine gelen toplam hacmin hangi iş biriminden kaynaklandığını kanıtlar." },
      { field: "Özel Niyet Kuralı & Anahtar Kelime Tanımlama", type: "Kural Adı + Anahtar Kelimeler", defaultVal: "Özelleştirilebilir", required: false, description: "Kendi sektörünüze özel konular (örn. 'Kombide E01 Hatası', 'Kredi Kartı İade') tanımlayıp otomatik etiketletebilirsiniz." }
    ],
    sections: [
      {
        heading: "1. Çağrı Sebeplerini Azaltmak İçin Kök Neden Analizi",
        body: "Örn. aramaların %38'i 'Kargo Takip' niyetinden geliyorsa CallFlow'a otomatik WhatsApp kargo linki veya AI self-servis ekleyerek insan iş yükünü anında düşürebilirsiniz.",
        steps: [
          "En yüksek hacimli ilk 3 niyet kategorisini belirleyin.",
          "Bu konuları AI Temsilcileri veya Bilgi Bankası (RAG) kapsamına alarak otomasyon oranınızı artırın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Aramaların çoğu 'Diğer / Genel' kategorisinde toplanıyor", cause: "Sektörünüze özel niyet kuralları ve anahtar kelimeler henüz eklenmemiş.", solution: "Niyet Raporu üstündeki özel niyet tanımlarından şirketinize özgü başlık ve anahtar kelimeleri ekleyin." }
    ],
    relatedPages: ["rapor-kelime-bulutu", "rapor-musteri-cile-noktalari", "bilgi-bankasi-rag"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-kalite-degerlendirmeleri",
    number: "40",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Kalite Değerlendirmeleri — Otomatik AI QA Puan Kartları",
    shortTitle: "Kalite Değerlendirmeleri",
    menuPath: "Çağrı Raporları & Analiz → Kalite Değerlendirmeleri",
    pbxRoute: "/?tab=raporlar-qa",
    permissions: ["reports_qa:access"],
    badge: "Rapor 8/48 • 0–100 AI QA • Koçluk",
    readMinutes: 8,
    summary:
      "Tüm görüşmeleri belirlediğiniz kriterlere göre otomatik puanlar; eksik kalan adımları ve temsilci bazlı gelişim önerilerini listeler.",
    screenshots: [
      { src: "/screenshots/reports/rapor-kalite-degerlendirmeleri.jpg", caption: "Kalite Değerlendirmeleri (QA) — Ortalama kalite puanı, temsilci sıralaması ve kriter bazlı puan kartları", routeHint: "Çağrı Raporları & Analiz → Kalite Değerlendirmeleri" },
      { src: "/screenshots/reports/charts/rapor-kalite-degerlendirmeleri-grafik.jpg", caption: "Kalite Değerlendirmeleri — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Kalite Değerlendirmeleri → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Kanıta Dayalı Gerçek QA Puanlama (Boş Çağrı Koruması)", type: "0–100 Puan • Katı Uygunluk Denetimi", defaultVal: "Yetersiz Transkript = Puanlanmaz", required: false, description: "Her temsilcinin selamlama, KVKK, doğru bilgilendirme ve kapanış standartlarına uyumunu yalnızca gerçek konuşma transkriptine dayanarak objektif puanlar. Sessiz/boşlukta bekleyen veya yeterli konuşma içermeyen test çağrılarına yapay 90/100 gibi varsayılan puanlar kesinlikle üretilmez." },
      { field: "Kriter Bazlı Geçti / Kaldı Detayı", type: "Soru Seti Matrisi", defaultVal: "Sistem Ayarları → QA", required: false, description: "Ekibin en çok hangi kuralda (örn. KVKK aydınlatması veya çapraz satış) puan kaybettiğini gösterir." },
      { field: "AI Koçluk & Gelişim Notu", type: "Otomatik Öneri", defaultVal: "Çağrı Bazlı", required: false, description: "Takım liderinin birebir geri bildirim toplantılarında doğrudan kullanabileceği somut öneriler üretir." }
    ],
    sections: [
      {
        heading: "1. %100 Otomatik Kalite Denetimi Nasıl Çalışır?",
        body: "Sistem Ayarları → Çağrı Kalite Kontrol ekranında belirlediğiniz sorular ve puan ağırlıkları (toplam 100) her tamamlanan görüşmenin transkripti üzerinde AI tarafından değerlendirilir.",
        steps: [
          "Düşük QA puanı (<70) alan görüşmeleri filtreleyin.",
          "Satırdaki QA Puan Kartı popup'ını açıp eksik kalan maddeleri ve ilgili konuşma satırını inceleyin."
        ]
      }
    ],
    troubleshooting: [
      { problem: "QA puanları üretilmiyor", cause: "Çağrı Kalite Kontrol kriter havuzu boş veya AI QA görevi devre dışı.", solution: "Sistem Ayarları → Çağrı Kalite Kontrol ekranından kriterleri tanımlayın ve AI Görev Yönlendirme'de QA modelini doğrulayın." }
    ],
    relatedPages: ["rapor-senaryo-sadakati", "rapor-temsilci-performans", "yapay-zeka-ayar-ve-yonlendirme"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-temsilci-notlari",
    number: "41",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Temsilci Notları & ACW Görüşme Özeti Raporu",
    shortTitle: "Temsilci Notları",
    menuPath: "Çağrı Raporları & Analiz → Temsilci Notları",
    pbxRoute: "/?tab=raporlar-notlar",
    permissions: ["reports_notes:access"],
    badge: "Rapor 9/48 • ACW • AI Notlar",
    readMinutes: 6,
    summary:
      "Temsilcilerin görüşme sırasında veya sonrasında aldığı notlar ile yapay zekanın çıkardığı çağrı özetlerini ve sonuç kodlarını tek listede aramanızı sağlar.",
    screenshots: [
      { src: "/screenshots/reports/rapor-temsilci-notlari.jpg", caption: "Temsilci Notları — Görüşme notları, sonuç kodu, müşteri numarası ve dışa aktarım", routeHint: "Çağrı Raporları & Analiz → Temsilci Notları" },
      { src: "/screenshots/reports/charts/rapor-temsilci-notlari-grafik.jpg", caption: "Temsilci Notları — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Temsilci Notları → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Temsilci, Tarih & Metin Arama Filtresi", type: "Tam Metin", defaultVal: "Kronolojik", required: false, description: "Örn. 'teklif gönderildi' veya belirli bir sipariş numarasının geçtiği tüm temsilci notlarını anında bulur." },
      { field: "Sonuç Kodu (Disposition) & Ses Kaydı Bağlantısı", type: "Etiket + Oynat", defaultVal: "CDR İlişkili", required: false, description: "Notun girildiği asıl telefon görüşmesine ve ses kaydına doğrudan geçiş imkanı verir." }
    ],
    sections: [
      {
        heading: "1. Vardiya Devri ve CRM Senkron Takibi",
        body: "Gün sonu açık kalan talepleri, geri arama sözü verilen müşterileri ve satış fırsatlarını tek ekrandan gözden geçirip Excel'e aktarabilirsiniz.",
        steps: [
          "İlgili temsilci veya tarih aralığını seçin.",
          "Kritik notları gözden geçirin veya CSV/Excel olarak dışa aktarın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Not listesi boş görünüyor", cause: "Temsilciler WebPhone görüşme sonrasında ACW not kutusuna kayıt girmemiş.", solution: "Kuyruk ayarlarından ACW süresini (örn. 10 sn) aktif edip temsilcilerin not ve sonuç kodu girmesini teşvik edin." }
    ],
    relatedPages: ["temsilci-cagri-paneli", "rapor-sonuc-kodlari", "rapor-cdr"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-temsilci-performans",
    number: "42",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Temsilci Performans & KPI Raporu (SL, ASA, AHT, ACW & QA Karnesi)",
    shortTitle: "Temsilci Performans & KPI",
    menuPath: "Çağrı Raporları & Analiz → Temsilci Performans & KPI",
    pbxRoute: "/?tab=raporlar-performans",
    permissions: ["reports_perf:access"],
    badge: "Rapor 10/48 • Temsilci SL • AHT • Prim Karnesi",
    readMinutes: 9,
    summary:
      "Temsilcilerin çağrı adetlerini, hizmet seviyesi uyumunu, cevaplama hızını, ortalama konuşma ve mola/ACW sürelerini ve kalite puanlarını yan yana karşılaştırır.",
    screenshots: [
      { src: "/screenshots/reports/rapor-temsilci-performans.jpg", caption: "Temsilci Performans & KPI — Temsilci bazlı gelen/giden/kaçan çağrı, SL uyumu, ASA, AHT, QA ve karşılaştırma tablosu", routeHint: "Çağrı Raporları & Analiz → Temsilci Performans & KPI" },
      { src: "/screenshots/reports/charts/rapor-temsilci-performans-grafik.jpg", caption: "Temsilci Performans & KPI — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Temsilci Performans & KPI → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Gelen / Giden / Cevapsız / Toplam Çağrı", type: "Adet", defaultVal: "Dönem Bazlı", required: false, description: "Temsilcinin iş yükünü ve çağrı karşılama disiplinini ölçer." },
      { field: "Temsilci Hizmet Seviyesi — SL{X} Uyumu (≤{X}s) & SL Filtresi", type: "SL 5 – SL 600 sn (% + SL İçi/Gelen)", defaultVal: "SL 20 (≤20 sn)", required: false, description: "Filtre panelindeki SL kaydırıcı veya hızlı butonlarla (SL 5, 10, 15, 20, 30, 60...) belirlenen hedef süre içinde temsilcinin cevapladığı gelen çağrı yüzdesini ve SL içi/toplam oranını (örn. %92 • 23/25) gösterir; Temsilci Detay penceresinde çağrı bazlı yanıt süresi (sn) rozetiyle doğrulanır." },
      { field: "ASA (Ortalama Cevaplama Hızı)", type: "Saniye", defaultVal: "Gelen Çağrılar", required: false, description: "Temsilcinin kendisine gelen çağrıları ortalama kaç saniyede açtığını ölçer." },
      { field: "Ortalama İşlem Süresi (AHT), ACW, Hold & Doluluk (%)", type: "dk:sn + %", defaultVal: "Konuşulan Çağrılar", required: false, description: "Verimlilik karşılaştırması için AHT (Konuşma + Hold + ACW), Hazır/Meşgul/Mola dağılımı ve Doluluk oranını hesaplar." },
      { field: "Ortalama QA Puanı & Duygu Dengesi", type: "0–100 + % Pozitif", defaultVal: "AI Entegreli", required: false, description: "Sadece hızı değil kaliteyi de dengeleyerek adil prim değerlendirmesi sağlar." }
    ],
    sections: [
      {
        heading: "1. Temsilci SL (Hizmet Seviyesi) Takibi & Prim Değerlendirmesi",
        body: "Filtre panelinden müşteri SLA sözleşmenize uygun SL süresini (varsayılan SL 20 sn, aralık SL 5–600 sn) seçerek her temsilcinin bu süre içinde kaç çağrıyı karşıladığını (%) ve ortalama yanıt hızını (ASA) anında ölçebilirsiniz. Çok hızlı konuşup (düşük AHT) ama düşük QA puanı alan temsilcilerle yüksek SL ve yüksek memnuniyet sağlayan en iyi örnekleri kolayca ayırt edersiniz.",
        steps: [
          "Filtre panelinden tarih aralığını ve hedef SL süresini (örn. SL 15 veya SL 20) seçin.",
          "Tabloda SL Uyumu (%) ve ASA sütunlarını inceleyin; satır sonundaki büyüteç ikonuyla temsilcinin çağrı bazlı yanıt sürelerini doğrulayın.",
          "Excel/CSV çıktısı alarak SL, ASA, AHT ve QA metriklerini İK/prim hesaplama tablosuna doğrudan aktarın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Bir temsilci tabloda görünmüyor", cause: "Seçilen tarih aralığında bu dahili üzerinden hiç çağrı gerçekleşmemiş veya Süpervizör kapsam filtresi dışında.", solution: "Tarih aralığını kontrol edin ve yöneticinizin Rapor & Yönetim Filtresi kapsamını doğrulayın." }
    ],
    relatedPages: ["rapor-temsilci-kronolojisi", "rapor-mola-puantaj", "rapor-kalite-degerlendirmeleri", "canli-izleme-paneli"],
    relatedApis: ["GET /api/reports/enterprise/agent-kpi-metrics?sla_seconds=20", "GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-kuyruk-bekleme",
    number: "43",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Kuyruk / Bekleme Analitiği Raporu",
    shortTitle: "Kuyruk / Bekleme Analitiği",
    menuPath: "Çağrı Raporları & Analiz → Kuyruk / Bekleme Analitiği",
    pbxRoute: "/?tab=raporlar-kuyruk",
    permissions: ["reports_queue:access"],
    badge: "Rapor 11/48 • ACD • Terk & Bekleme",
    readMinutes: 7,
    summary:
      "Her kuyruğa gelen toplam çağrı sayısını, cevaplanan ve terk edilen oranlarını, ortalama bekleme süresini ve en uzun bekleme anlarını raporlar.",
    screenshots: [
      { src: "/screenshots/reports/rapor-kuyruk-bekleme.jpg", caption: "Kuyruk / Bekleme Analitiği — Kuyruk bazlı giren, cevaplanan, terk oranı ve ortalama bekleme süreleri", routeHint: "Çağrı Raporları & Analiz → Kuyruk / Bekleme Analitiği" },
      { src: "/screenshots/reports/charts/rapor-kuyruk-bekleme-grafik.jpg", caption: "Kuyruk / Bekleme Analitiği — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Kuyruk / Bekleme Analitiği → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Kuyruğa Giren / Cevaplanan / Terk Edilen (Abandoned)", type: "Adet & %", defaultVal: "Kuyruk Bazlı", required: false, description: "Müşterilerin temsilciye bağlanamadan kapatma oranını gösterir." },
      { field: "Ortalama Bekleme Süresi (ASA) & Maksimum Bekleme", type: "Saniye", defaultVal: "Gerçek Ölçüm", required: false, description: "Kuyrukta bekleme sabır eşiğini ve personel yeterliliğini ortaya koyar." }
    ],
    sections: [
      {
        heading: "1. Kuyruk Darboğazlarını Giderme",
        body: "Terk oranı %5'in üzerine çıkan kuyruklarda Penalty 1 yedek ekip eklemek veya Smart Callback'i açmak müşteri kaybını anında azaltır.",
        steps: [
          "Terk oranı en yüksek kuyruğu belirleyin.",
          "ACD Kuyruk ayarlarından Periyodik Anons, Smart Callback veya Maksimum Bekleme sonrası AI Asistan devrini yapılandırın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Terk sayısı yüksek ama bekleme süresi çok kısa (2–4 sn)", cause: "Müşteriler karşılama anonsunu duyup hemen kapatıyor (kısa terk).", solution: "Kuyruk karşılama anonsunu kısaltın ve Kuyruk SLA Raporu'nda 0–10 sn terk kovasını inceleyin." }
    ],
    relatedPages: ["rapor-kuyruk-sla", "acd-kuyruk", "rapor-kacan-cagri"],
    relatedApis: ["GET /api/v1/queues"]
  },
  {
    id: "rapor-anket-csat",
    number: "44",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Anket Raporları (Çağrı Sonu CSAT / NPS Memnuniyet Analizi)",
    shortTitle: "Anket Raporları",
    menuPath: "Çağrı Raporları & Analiz → Anket Raporları",
    pbxRoute: "/?tab=raporlar-anket",
    permissions: ["reports_survey:access"],
    badge: "Rapor 12/48 • 1–5 CSAT • Ses Linkli",
    readMinutes: 7,
    summary:
      "Çağrı sonunda telefon tuşları veya WhatsApp üzerinden alınan müşteri memnuniyet puanlarını kuyruk, temsilci ve soru bazında listeler.",
    screenshots: [
      { src: "/screenshots/reports/rapor-anket-csat.jpg", caption: "Anket Raporları (CSAT) — 1–5 puan dağılımı, soru bazlı ortalama ve temsilci memnuniyet sıralaması", routeHint: "Çağrı Raporları & Analiz → Anket Raporları" },
      { src: "/screenshots/reports/charts/rapor-anket-csat-grafik.jpg", caption: "Anket Raporları — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Anket Raporları → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Genel CSAT Ortalaması & Katılım Oranı", type: "5.00 Üzerinden Puan + %", defaultVal: "Anket Katılımcıları", required: false, description: "Müşteri memnuniyet skorunun zaman içindeki trendini ölçer." },
      { field: "1–5 Yıldız / Puan Dağılımı & Soru Kırılımı", type: "Çok Sorulu Anket Desteği", defaultVal: "Kuyruk Bazlı", required: false, description: "Örn. 'Temsilci nezaketi' ile 'Çözüm hızı' sorularının puanlarını ayrı ayrı kıyaslar." },
      { field: "Düşük Puan (1–2) Ses Kaydı & Geri Arama Listesi", type: "Doğrudan Dinleme", defaultVal: "Kırmızı Vurgu", required: false, description: "1 veya 2 puan veren müşterinin görüşmesini hemen dinleyip telafi araması yapmanızı sağlar." }
    ],
    sections: [
      {
        heading: "1. Düşük Memnuniyet Puanlarını Fırsata Çevirme",
        body: "1–2 puan alan her çağrıyı aynı gün içinde ekip liderinin dinleyip müşteriyi geri araması marka sadakatini katlar.",
        steps: [
          "Puan filtresini '1–2 Puan (Düşük)' olarak seçin.",
          "Satırdaki ses kaydı ve transkripti inceleyip müşteriye geri dönüş yapın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Anket sonuçları gelmiyor", cause: "İlgili ACD Kuyrukta 'Memnuniyet Anketi' aktif edilmemiş.", solution: "Santral → ACD Kuyruk → Düzenle → Sekme 11: Memnuniyet Anketi'ni aktif edip sorularınızı kaydedin." }
    ],
    relatedPages: ["acd-kuyruk", "rapor-duygu-analizi", "rapor-temsilci-performans"],
    relatedApis: ["GET /api/v1/queues"]
  },
  {
    id: "rapor-duygu-isi-haritasi",
    number: "45",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Duygu Durumu Isı Haritası (Gün × Saat Memnuniyet Matrisi)",
    shortTitle: "Duygu Isı Haritası",
    menuPath: "Çağrı Raporları & Analiz → Duygu Durumu Isı Haritası",
    pbxRoute: "/?tab=raporlar-duygu-isi-haritasi",
    permissions: ["reports_sentiment_heat:access"],
    badge: "Rapor 13/48 • Gün × Saat Matris",
    readMinutes: 6,
    summary:
      "Haftanın günleri ve saatlerine göre müşteri memnuniyetinin hangi zaman dilimlerinde düştüğünü renkli ısı haritası üzerinde gösterir.",
    screenshots: [
      { src: "/screenshots/reports/rapor-duygu-isi-haritasi.jpg", caption: "Duygu Durumu Isı Haritası — Gün ve saat kırılımlı renkli memnuniyet matrisi", routeHint: "Çağrı Raporları & Analiz → Duygu Durumu Isı Haritası" }
    ],
    fieldTable: [
      { field: "7×24 Renkli Isı Matrisi", type: "Yeşil (Pozitif) / Sarı (Nötr) / Kırmızı (Negatif)", defaultVal: "Seçili Tarih Aralığı", required: false, description: "Örn. Pazartesi 09:00–11:00 veya Cuma 16:00–18:00 arasındaki yoğunluk kaynaklı gerginlik odaklarını ortaya çıkarır." },
      { field: "Hücre Detay Tooltip'i", type: "Çağrı Adedi + Oran", defaultVal: "Hover", required: false, description: "İlgili gün/saat dilimindeki toplam çağrı ve negatif yüzdesini gösterir." }
    ],
    sections: [
      {
        heading: "1. Vardiya ve Kıdemli Temsilci Planlaması",
        body: "Kırmızı yoğunlaşan gün/saat dilimlerine daha deneyimli temsilci veya ek kuyruk kapasitesi yerleştirerek şikayet dalgalarını önleyebilirsiniz.",
        steps: [
          "Son 30 günlük ısı haritasını açıp koyu kırmızı hücreleri belirleyin.",
          "Mola & Puantaj Raporu'ndaki WFM vardiya planını bu yoğun saatlere göre güçlendirin."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Matriste bazı saat dilimleri gri görünüyor", cause: "O saat aralığında AI analizli görüşme gerçekleşmemiş (mesai dışı).", solution: "Mesai saatlerindeki (08:00–19:00) hücreleri baz alın." }
    ],
    relatedPages: ["rapor-duygu-analizi", "rapor-yogunluk", "rapor-mola-puantaj"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-kelime-bulutu",
    number: "46",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Kelime Bulutu & Trendler (Konuşma Sıklık Analizi)",
    shortTitle: "Kelime Bulutu & Trendler",
    menuPath: "Çağrı Raporları & Analiz → Kelime Bulutu & Trendler",
    pbxRoute: "/?tab=raporlar-kelime-bulutu",
    permissions: ["reports_wordcloud:access"],
    badge: "Rapor 14/48 • Türkçe NLP • Tıkla-Filtrele",
    readMinutes: 6,
    summary:
      "Görüşme dökümlerinde en sık geçen ürün, arıza, şikayet ve kampanya kelimelerini gereksiz bağlaçları temizleyerek kelime bulutu halinde sunar.",
    screenshots: [
      { src: "/screenshots/reports/rapor-kelime-bulutu.jpg", caption: "Kelime Bulutu & Trendler — En sık geçen müşteri ifadeleri ve tek tıkla ilgili çağrıları süzme", routeHint: "Çağrı Raporları & Analiz → Kelime Bulutu & Trendler" }
    ],
    fieldTable: [
      { field: "Gerçek Transkript Tabanlı Etkileşimli Kelime Bulutu", type: "Frekans Boyutlu Etiketler (GET /api/reports/wordcloud)", defaultVal: "Türkçe Stop-Word Temizli • Demo Veri Yok", required: false, description: "Tamamen veritabanındaki gerçek çağrı transkriptlerinden hesaplanır (demo/sabit örnek kelime göstermez). Büyük puntolu kelimeler müşterilerin seçili dönemde gerçekten en çok gündeme getirdiği konuları gösterir." },
      { field: "Tıkla-Filtrele (Drill-Down)", type: "Anlık Çağrı Listesi", defaultVal: "Tek Tık", required: false, description: "Herhangi bir kelimeye tıkladığınızda yalnızca o kelimenin geçtiği çağrıları ve dökümleri aşağıda listeler." }
    ],
    sections: [
      {
        heading: "1. Ani Kriz ve Ürün Hatası Erken Tespiti",
        body: "Yeni bir ürün güncellemesi veya kargo aksaklığı sonrası bir kelimenin (örn. 'şifre', 'kırık', 'gecikme') aniden büyümesiyle sorunu rapor beklemeden saatler içinde fark edersiniz.",
        steps: [
          "Dönemi 'Son 7 Gün' yapın ve öne çıkan yeni kelimelere tıklayın.",
          "Eşleşen görüşmeleri inceleyip ilgili departmana anında geri bildirim verin."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Kelime bulutu boş görünüyor", cause: "Seçilen tarih aralığında metne dökülmüş (transkriptli) çağrı kaydı bulunmuyor.", solution: "AI ses kaydı/transkript akışının aktif olduğunu doğrulayın." }
    ],
    relatedPages: ["rapor-cagri-transkripti", "rapor-niyet-raporu", "rapor-musteri-cile-noktalari"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-fcr",
    number: "47",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "İlk Aramada Çözüm — FCR (First Call Resolution) Raporu",
    shortTitle: "İlk Aramada Çözüm (FCR)",
    menuPath: "Çağrı Raporları & Analiz → İlk Aramada Çözüm (FCR)",
    pbxRoute: "/?tab=raporlar-fcr",
    permissions: ["reports_fcr:access"],
    badge: "Rapor 15/48 • 24/48/72s Pencere • FCR %",
    readMinutes: 7,
    summary:
      "Aynı müşterinin belirli bir süre içinde tekrar arayıp aramadığını inceleyerek ilk aramada çözüm (FCR) oranını temsilci ve kuyruk bazında hesaplar.",
    screenshots: [
      { src: "/screenshots/reports/rapor-fcr.jpg", caption: "İlk Aramada Çözüm (FCR) — FCR yüzdesi, tekrar arama penceresi ve ekip karşılaştırması", routeHint: "Çağrı Raporları & Analiz → İlk Aramada Çözüm (FCR)" },
      { src: "/screenshots/reports/charts/rapor-fcr-grafik.jpg", caption: "İlk Aramada Çözüm (FCR) — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → İlk Aramada Çözüm (FCR) → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Temsilci & Kuyruk FCR Puan Kartı (Scorecard)", type: "(İlk Aramada Çözülen / Toplam Tekil Müşteri) × 100", defaultVal: "Hedef > %80 • Temsilci & Kuyruk Karnesi", required: false, description: "Tekrar Eden Arayanlar raporundan ayrışarak doğrudan temsilci ve kuyruk bazlı İlk Aramada Çözüm puan kartı sunar; yüksek FCR hem müşteri memnuniyetini artırır hem gereksiz tekrar çağrı maliyetini düşürür." },
      { field: "Tekrar Arama Zaman Penceresi", type: "24 Saat / 48 Saat / 72 Saat / 7 Gün", defaultVal: "48 Saat", required: false, description: "Sektörünüze göre (örn. teknik destek 72 saat, kargo 24 saat) pencereyi özelleştirir." }
    ],
    sections: [
      {
        heading: "1. Düşük FCR'nin Kök Nedenini Bulma",
        body: "Çok kısa konuşup telefonu kapatan ama müşterisi 2 saat sonra tekrar arayan temsilcileri tespit ederek eğitim ve Bilgi Bankası güncellemelerini hedeflersiniz.",
        steps: [
          "FCR oranı düşük olan kuyruk veya temsilciyi seçin.",
          "'Tekrar Eden Arayanlar' raporuyla birlikte inceleyip çözülemeyen ortak konuları belirleyin."
        ]
      }
    ],
    troubleshooting: [
      { problem: "FCR oranı beklenenden düşük çıkıyor", cause: "Tekrar arama penceresi çok geniş (7 gün) veya aynı bayiler/tedarikçiler gün içinde farklı siparişler için düzenli arıyor.", solution: "Pencereyi 24–48 saat seçerek gerçek destek/çözüm tekrarlarını izole edin." }
    ],
    relatedPages: ["rapor-tekrar-arayanlar", "rapor-temsilci-performans", "rapor-kuyruk-sla"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-ai-insan-roi",
    number: "48",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "AI vs. İnsan Maliyet & Tasarruf (ROI) Paneli",
    shortTitle: "AI vs. İnsan ROI Paneli",
    menuPath: "Çağrı Raporları & Analiz → AI vs. İnsan ROI Paneli",
    pbxRoute: "/?tab=raporlar-roi",
    permissions: ["reports_roi:access"],
    badge: "Rapor 16/48 • Finansal Tasarruf • ROI",
    readMinutes: 7,
    summary:
      "Yapay zeka asistanlarının temsilciye devretmeden çözdüğü çağrı ve sohbetlerin sağladığı maliyet tasarrufunu ve iş yükü kazancını hesaplar.",
    screenshots: [
      { src: "/screenshots/reports/rapor-ai-insan-roi.jpg", caption: "AI vs. İnsan ROI Paneli — Otonom çözüm adedi, kurtarılan temsilci saati ve net finansal tasarruf", routeHint: "Çağrı Raporları & Analiz → AI vs. İnsan ROI Paneli" }
    ],
    fieldTable: [
      { field: "AI Otonom Çözüm Adedi & Kurtarılan Çalışma Saati", type: "Adet + Saat", defaultVal: "Gerçek Süre", required: false, description: "AI'ın insana devretmeden tamamladığı görüşmelerin kaç tam zamanlı temsilciye (FTE) denk geldiğini hesaplar." },
      { field: "İnsan Çağrı Maliyeti vs. AI Token Maliyeti (Net Tasarruf)", type: "TL / USD", defaultVal: "ROI Ayarlarına Göre", required: false, description: "Sistem Ayarları → ROI Rapor Ayarları'nda girdiğiniz saatlik/aylık temsilci maliyetini baz alarak net kârı çıkarır." }
    ],
    sections: [
      {
        heading: "1. Üst Yönetim İçin Yatırım Geri Dönüşü (ROI) Raporlama",
        body: "AI yatırımının maliyetini ne kadar sürede çıkardığını gerçek santral verileriyle kanıtlar.",
        steps: [
          "Önce Sistem Ayarları → ROI Rapor Ayarları'ndan kurumunuzun ortalama temsilci maliyetini girin.",
          "Bu ekrandan aylık/yıllık tasarruf özetini CEO Özet Raporu ile birlikte yönetime sunun."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Tasarruf tutarı $0 veya düşük görünüyor", cause: "ROI Rapor Ayarları'nda baz temsilci maliyeti tanımlanmamış veya henüz AI çağrısı alınmamış.", solution: "Sistem Ayarları → Yapay Zeka & Analiz → ROI Rapor Ayarları'ndan birim maliyetleri kaydedin." }
    ],
    relatedPages: ["rapor-ceo-ozeti", "rapor-verimlilik-ab", "api-butce-ve-tuketim"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-kacan-cagri",
    number: "49",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Kaçan Çağrı Analizi (Cevapsız & Geri Arama Takibi)",
    shortTitle: "Kaçan Çağrı Analizi",
    menuPath: "Çağrı Raporları & Analiz → Kaçan Çağrı Analizi",
    pbxRoute: "/?tab=raporlar-kacan-cagri",
    permissions: ["reports_missed:access"],
    badge: "Rapor 17/48 • Pro (Çağrı Merkezi) • Claim • Geri Dönüş",
    readMinutes: 7,
    summary:
      "Kuyrukta terk edilen veya cevapsız kalan çağrıları, kimin geri dönüş yaptığını ve hangi aramaların hâlâ beklediğini takip etmenizi sağlar.",
    screenshots: [
      { src: "/screenshots/reports/rapor-kacan-cagri.jpg", caption: "Kaçan Çağrı Analizi — Cevapsız çağrılar, geri dönüş durumu, sahiplenen temsilci ve bekleyen liste", routeHint: "Çağrı Raporları & Analiz → Kaçan Çağrı Analizi" },
      { src: "/screenshots/reports/charts/rapor-kacan-cagri-grafik.jpg", caption: "Kaçan Çağrı Analizi — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Kaçan Çağrı Analizi → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Toplam Kaçan / Geri Aranan / Henüz Dönülmeyen", type: "Adet & %", defaultVal: "Otomatik Eşleşme", required: false, description: "Bir numara sonradan dış aramayla arandıysa veya müşteri tekrar bağlandıysa otomatik 'Geri Arandı' işaretlenir." },
      { field: "Sahiplenen Temsilci (Claim) & Tek Tık Geri Arama", type: "missed_claims Entegreli", defaultVal: "Temsilci Paneli Senkron", required: false, description: "Henüz dönülmemiş kaçan çağrıları kırmızı öncelikle en üstte gösterir." }
    ],
    sections: [
      {
        heading: "1. Kaçan Satış Fırsatlarını Kurtarma",
        body: "Özellikle yoğun saatlerde veya öğle arasında kaçan müşterilere 15 dakika içinde dönüş yapılıp yapılmadığını denetler.",
        steps: [
          "Durum filtresini 'Henüz Geri Aranmadı' olarak seçin.",
          "Ekip lideri olarak açık kalan numaraları temsilcilere paylaştırın veya WhatsApp cevapsız çağrı otomatik yanıtlayıcısını aktif edin."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Geri aranan müşteri hala 'Bekliyor' görünüyor", cause: "Temsilci müşteriyi farklı bir cep telefonundan (santral dışı) aramış.", solution: "Geri aramaların santral üzerinden yapılmasını sağlayın veya Çağrı Paneli → Kayıp Çağrı sekmesinden manuel 'Tamamlandı' işaretleyin." }
    ],
    relatedPages: ["temsilci-cagri-paneli", "rapor-kuyruk-bekleme", "rapor-kampanya-geri-arama"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-temsilci-kronolojisi",
    number: "50",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Temsilci Kronolojisi (Saniye Hassasiyetli Gantt Zaman Çizelgesi)",
    shortTitle: "Temsilci Kronolojisi",
    menuPath: "Çağrı Raporları & Analiz → Temsilci Kronolojisi",
    pbxRoute: "/?tab=raporlar-temsilci-kronolojisi",
    permissions: ["reports_agent_status_timeline:access"],
    badge: "Rapor 18/48 • Gantt Şeridi • Detay Popup",
    readMinutes: 7,
    summary:
      "Temsilcilerin gün içinde saat kaçta giriş yaptığını, ne kadar süre görüşmede, müsait veya molada kaldığını renkli zaman çizelgesinde gösterir.",
    screenshots: [
      { src: "/screenshots/reports/rapor-temsilci-kronolojisi.jpg", caption: "Temsilci Kronolojisi — Renkli gün içi Gantt zaman çizelgesi ve saniye bazlı durum değişimi takibi", routeHint: "Çağrı Raporları & Analiz → Temsilci Kronolojisi" },
      { src: "/screenshots/reports/charts/rapor-temsilci-kronolojisi-grafik.jpg", caption: "Temsilci Kronolojisi — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Temsilci Kronolojisi → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Renkli Gün İçi Gantt Şeridi", type: "Yeşil (Müsait) / Mavi (Görüşme) / Turuncu (Mola) / Gri (Çevrimdışı)", defaultVal: "Tarih Seçimli", required: false, description: "Tüm ekibin çalışma disiplinini ve vardiya boşluklarını tek bakışta görmenizi sağlar." },
      { field: "Satır Tıklama — Saniye Bazlı Olay Detay Popup'ı", type: "Çoklu Durum Filtreli Modal", defaultVal: "agent_break_logs", required: false, description: "Bir temsilciye tıklandığında o günkü tüm durum geçişlerini (başlangıç, bitiş, süre, kaynak) filtreli tabloda açar." }
    ],
    sections: [
      {
        heading: "1. Vardiya Uyumunu ve Kısa Kopmaları Denetleme",
        body: "Temsilcilerin sabah geç giriş, öğle molası aşımı veya sık sık kısa süreli çevrimdışı olma alışkanlıklarını net biçimde ortaya çıkarır.",
        steps: [
          "İncelemek istediğiniz günü seçin.",
          "Detayını görmek istediğiniz temsilcinin Gantt şeridine tıklayıp saniye bazlı olay dökümünü açın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Temsilci gece 23:59'a kadar Müsait görünüyor", cause: "Temsilci akşam çıkış (Logout) yapmadan tarayıcıyı açık bırakmış.", solution: "ACD Kuyruk → Otomatik Logout veya Kullanıcı Güvenlik → Hareketsizlikte Otomatik Oturum Kapatma ayarını aktif edin." }
    ],
    relatedPages: ["rapor-mola-puantaj", "rapor-temsilci-performans", "canli-izleme-paneli"],
    relatedApis: ["GET /api/agent/stats"]
  },
  {
    id: "rapor-yogunluk",
    number: "51",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Saatlik & Günlük Yoğunluk Raporu (Trafik Pik Analizi)",
    shortTitle: "Yoğunluk Raporu",
    menuPath: "Çağrı Raporları & Analiz → Yoğunluk Raporu",
    pbxRoute: "/?tab=raporlar-yogunluk",
    permissions: ["reports_traffic_load:access"],
    badge: "Rapor 19/48 • Pro (Çağrı Merkezi) • 00:00–23:59 • WFM",
    readMinutes: 6,
    summary:
      "Çağrı trafiğinin haftanın hangi günlerinde ve hangi saat aralıklarında yoğunlaştığını göstererek vardiya planlamasına yardımcı olur.",
    screenshots: [
      { src: "/screenshots/reports/rapor-yogunluk.jpg", caption: "Yoğunluk Raporu — Saatlik ve haftalık çağrı yoğunluğu grafiği ve pik saat tespiti", routeHint: "Çağrı Raporları & Analiz → Yoğunluk Raporu" }
    ],
    fieldTable: [
      { field: "Saatlik Trafik Dağılımı (00:00–23:59)", type: "Çubuk / Alan Grafiği", defaultVal: "24 Saatlik Dilim", required: false, description: "En yoğun çağrı saatlerini (örn. 10:00–12:00 ve 14:00–16:00) net olarak gösterir." },
      { field: "Haftanın Günleri Karşılaştırması", type: "Pzt–Paz", defaultVal: "Dönem Toplamı", required: false, description: "Pazartesi yoğunluğu veya hafta sonu mesai dışı çağrı talebini kanıtlar." }
    ],
    sections: [
      {
        heading: "1. Yemek Molası ve Vardiya Saatlerini Optimize Etme",
        body: "Çağrı zirvesinin 11:00–12:00 arasında olduğu bir firmada yemek molalarını 12:30–14:00 arasına kaydırarak kaçan çağrıları %40 azaltabilirsiniz.",
        steps: [
          "Son 30 günün saatlik yoğunluk grafiğini inceleyin.",
          "En yüksek cevapsız oranının görüldüğü saatlerde eşzamanlı mola limitini (ACD Kuyruk → Maks. Eşzamanlı Mola) daraltın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Saatler 3 saat kayık görünüyor", cause: "Sunucu saat dilimi UTC kalmış.", solution: "Sistem Ayarları → Tarih, Saat & Bölge Ayarları'ndan Europe/Istanbul (GMT+3) seçin." }
    ],
    relatedPages: ["rapor-hat-kapasite", "rapor-mola-puantaj", "rapor-kuyruk-sla"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-hat-kapasite",
    number: "52",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Hat Kapasite Raporu (Eşzamanlı Kanal Zirvesi — Peak Channels)",
    shortTitle: "Hat Kapasite Raporu",
    menuPath: "Çağrı Raporları & Analiz → Hat Kapasite Raporu",
    pbxRoute: "/?tab=raporlar-hat-kapasite",
    permissions: ["reports_trunk:access"],
    badge: "Rapor 20/48 • Eşzamanlı Kanal • Trunk",
    readMinutes: 6,
    summary:
      "Dış hatlarınızda gün içinde ulaşılan en yüksek eş zamanlı çağrı sayısını, ortalama doluluğu ve kanal yetersizliği riskini izler.",
    screenshots: [
      { src: "/screenshots/reports/rapor-hat-kapasite.jpg", caption: "Hat Kapasite Raporu — Trunk bazlı eşzamanlı kanal zirvesi ve kapasite kullanım grafiği", routeHint: "Çağrı Raporları & Analiz → Hat Kapasite Raporu" },
      { src: "/screenshots/reports/charts/rapor-hat-kapasite-grafik.jpg", caption: "Hat Kapasite Raporu — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Hat Kapasite Raporu → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Maksimum Eşzamanlı Kanal (Peak) & Tanımlı Hat Kapasitesi", type: "Kanal Adedi & % (channel_capacity)", defaultVal: "Dış Hat Kapasitesinden Okunur", required: false, description: "Dış Hat Tanımı ekranında belirlenen sözleşmeli kanal kapasitesini (sert çağrı limitinden bağımsız olarak) baz alır ve eşzamanlı kanal zirvesini gerçek doluluk yüzdesiyle raporlar." },
      { field: "Kanal Doluluk Tarih/Saat Damgası", type: "Zirve Anı", defaultVal: "Saniye Bazlı", required: false, description: "En yüksek eşzamanlı çağrının tam hangi gün ve saatte yaşandığını gösterir." }
    ],
    sections: [
      {
        heading: "1. Gereksiz Kanal Maliyetini veya Hat Tıkanmasını Önleme",
        body: "Operatöre 60 kanal parası öderken zirveniz 12 kanalı geçmiyorsa tasarruf edebilir; aksine 29/30 doluyorsa müşteriler meşgul tonu duymadan kapasite artırabilirsiniz.",
        steps: [
          "Dış Hat Tanımı → Gelişmiş sekmesinden her Trunk'ın sözleşmeli Maksimum Eşzamanlı Çağrı limitini girin.",
          "Bu rapordan aylık zirve doluluk yüzdesini takip edin."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Kapasite %100'ü aşıyor gibi görünüyor", cause: "Dış Hat ayarındaki kanal limiti operatör sözleşmesindeki gerçek rakamdan küçük girilmiş.", solution: "Dış Hat Tanımı → Düzenle → Gelişmiş sekmesinde Maks. Eşzamanlı Çağrı değerini güncelleyin." }
    ],
    relatedPages: ["dis-hat-tanimi", "rapor-operator-dakika", "rapor-yogunluk"],
    relatedApis: ["GET /api/v1/trunks"]
  },
  {
    id: "rapor-did",
    number: "53",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "DID Numara Bazlı Rapor (0850 / 0212 / 444 Hat Performansı)",
    shortTitle: "DID Raporu",
    menuPath: "Çağrı Raporları & Analiz → DID Raporu",
    pbxRoute: "/?tab=raporlar-did",
    permissions: ["reports_did:access"],
    badge: "Rapor 21/48 • Hat Kırılımı • Pazarlama",
    readMinutes: 6,
    summary:
      "Sahip olduğunuz her bir dış telefon numarasına (0850, 0212, kampanya hatları vb.) gelen çağrı sayısını, cevaplama oranını ve konuşma süresini karşılaştırır.",
    screenshots: [
      { src: "/screenshots/reports/rapor-did.jpg", caption: "DID Raporu — Her şirket hattının gelen çağrı adedi, cevaplama oranı ve kaçan çağrı kıyaslaması", routeHint: "Çağrı Raporları & Analiz → DID Raporu" },
      { src: "/screenshots/reports/charts/rapor-did-grafik.jpg", caption: "DID Raporu — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → DID Raporu → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Aranan DID Numarası & Uçtan Uca DID Koruması", type: "E.164 / 0850 / Coğrafi", defaultVal: "IVR/Kuyruk/Abone Dahil Korunur", required: false, description: "Farklı şubeler, markalar veya reklam kampanyaları için ayrılan numaraları ayrı satırlarda ölçer; çağrı IVR tuşlamasından geçip aboneye veya kuyruğa aktarılsa ve cevapsız kalsa dahi ilk aranan DID numarası korunarak doğru hatta sayılır." },
      { field: "Gelen / Cevaplanan / Cevapsız / Cevaplama % / Ort. Süre", type: "KPI Satırı", defaultVal: "Excel Dışa Aktar", required: false, description: "Hangi reklam kanalının veya şube hattının en çok arama ürettiğini kanıtlar." }
    ],
    sections: [
      {
        heading: "1. Reklam ve Şube Hattı Verimliliği Ölçümü",
        body: "Google Ads, Instagram ve web sitesi için farklı 0850 numaraları tanımlayıp hangi mecradan kaç gerçek müşteri araması geldiğini kuruşu kuruşuna ölçebilirsiniz.",
        steps: [
          "Gelen Arama Kuralı'nda her DID numarasına açıklayıcı bir etiket verin.",
          "Ay sonunda DID Raporundan kampanya bazlı çağrı dönüşümünü dışa aktarın."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Tüm çağrılar tek bir ana DID altında görünüyor", cause: "Operatör tüm numaraları aynı SIP To başlığıyla gönderiyor veya ek DID'ler tanımlanmamış.", solution: "Dış Hat Tanımı → SIP Başlıkları sekmesinden Aranan Numara kaynağını (To / Request-URI / P-Called-Party-ID) doğrulayın." }
    ],
    relatedPages: ["gelen-arama-kurali", "dis-hat-tanimi", "rapor-cdr"],
    relatedApis: ["GET /api/v1/reports/cdr"]
  },
  {
    id: "rapor-operator-dakika",
    number: "54",
    groupId: "raporlar",
    category: "Çağrı Raporları & Analiz",
    title: "Operatör Dakika & Paket Tüketim Raporu",
    shortTitle: "Operatör Dakika & Paket",
    menuPath: "Çağrı Raporları & Analiz → Operatör Dakika & Paket",
    pbxRoute: "/?tab=raporlar-operator-dakika",
    permissions: ["reports_trunk_minutes:access"],
    badge: "Rapor 22/48 • Fatura Dönemi • Kota",
    readMinutes: 6,
    summary:
      "Dış hatlarda tanımlı aylık dakika paketlerinizin fatura dönemine ve ücretlendirme periyoduna göre ne kadar kullanıldığını ve kalan dakikanızı takip eder.",
    screenshots: [
      { src: "/screenshots/reports/rapor-operator-dakika.jpg", caption: "Operatör Dakika & Paket — Aylık dakika kotası, kullanılan/kalan dakika yüzdesi ve fatura yenilenme günü", routeHint: "Çağrı Raporları & Analiz → Operatör Dakika & Paket" },
      { src: "/screenshots/reports/charts/rapor-operator-dakika-grafik.jpg", caption: "Operatör Dakika & Paket — Grafik Görünümü (Sağ üstteki Grafik butonuyla açılan dağılım, trend ve karşılaştırma grafikleri)", routeHint: "Çağrı Raporları & Analiz → Operatör Dakika & Paket → Grafik Görünümü" }
    ],
    fieldTable: [
      { field: "Tanımlı Aylık Paket / Kullanılan / Kalan Dakika (%)", type: "İlerleme Çubuğu", defaultVal: "Dış Hat → Dakika Paketi", required: false, description: "Paket %85'e yaklaştığında sürpriz aşım faturası gelmeden önce yedek ekonomik hatta geçiş yapmanızı sağlar." },
      { field: "Ücretlendirme Periyodu (1 sn / 6 sn / 60 sn) & Yenilenme Günü", type: "Operatör Tarifesi", defaultVal: "60 sn", required: false, description: "Operatörünüz 60 saniye periyotla faturalandırıyorsa 12 saniyelik bir aramayı 1 dakika olarak hesaplayarak faturanızla birebir eşleşir." }
    ],
    sections: [
      {
        heading: "1. Fatura Aşımı Olmadan Otomatik Maliyet Kontrolü",
        body: "Birden fazla SIP operatörü kullanan işletmelerde dakika paketi dolan hattan hemen ikinci ekonomik operatöre geçiş için canlı gösterge sunar.",
        steps: [
          "Dış Hat Tanımı → Düzenle → Dakika Paketi sekmesinden paket dakikasını, fatura kesim gününü ve periyodu girin.",
          "Bu ekrandan aylık tüketim hızını takip edin."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Paket limiti 'Tanımlanmadı' görünüyor", cause: "İlgili Dış Hat üzerinde Dakika Paketi sekmesi boş bırakılmış.", solution: "Santral → Dış Hat Tanımı → Düzenle → Sekme 2: Dakika Paketi alanını doldurun." }
    ],
    relatedPages: ["dis-hat-tanimi", "rapor-hat-kapasite", "giden-arama-kurali"],
    relatedApis: ["GET /api/v1/trunks"]
  }
];
