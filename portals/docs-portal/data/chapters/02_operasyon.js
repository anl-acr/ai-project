export const CHAPTERS_OPERASYON = [
  {
    id: "santral-panosu",
    number: "02b",
    groupId: "operasyon",
    category: "Operasyon & İzleme",
    title: "Santral Panosu (Canlı Kapasite, Abone, Dış Hat & Ağ Sağlığı)",
    shortTitle: "Santral Panosu",
    menuPath: "Panolar → Santral",
    pbxRoute: "/?tab=santral-panosu",
    permissions: ["pbx_dashboard:access", "dashboard:access"],
    badge: "Varsayılan Açılış • Canlı 4 sn Telemetri",
    readMinutes: 6,
    summary:
      "Santral yöneticilerinin açılışta tek bakışta lisanslı eş zamanlı çağrı kanalı kullanımını, abone kayıt ve lisans kotasını, SIP Trunk kayıt sağlığını, anlık kanal trafik grafiğini, sunucu kaynaklarını (CPU/RAM/Disk) ve dış IP / gecikme durumunu izlediği gerçek zamanlı PBX operasyon panosudur.",
    screenshots: [
      {
        src: "/screenshots/00-pbx-dashboard.jpg",
        caption: "Santral Panosu — Eş Zamanlı Çağrı Kapasitesi, Abone Lisans Kotası, Dış Hat Durumu ve Sunucu & VoIP Ağ Sağlığı",
        routeHint: "Panolar → Santral"
      }
    ],
    fieldTable: [
      { field: "Eş Zamanlı Çağrı Kapasitesi", type: "Halka Grafik + Kanal Sayacı", defaultVal: "Lisans Limiti (+Tolerans)", required: false, description: "Lisansınızda tanımlı ana eş zamanlı çağrı kanalını ve varsa tolerans kanalını gösterir; Gelen, Giden, AI ve Kuyruk dağılımını 4 sn aralıkla günceller." },
      { field: "Abone Durumu & Lisans Kotası", type: "Halka Grafik + Kota", defaultVal: "Kayıtlı / Lisans Adedi", required: false, description: "Aktif (Çevrimiçi), Pasif (Çevrimdışı), Görüşmede ve Molada abone dağılımını gösterir; lisans kotasına göre kullanılan ve kalan boş abone lisans sayısını hesaplar." },
      { field: "Dış Hat (SIP Trunk) Durumu", type: "Halka Grafik + Canlı Liste", defaultVal: "Canlı PJSIP Kayıt", required: false, description: "Operatör SIP hatlarının Aktif/Kayıtlı, Bağlanıyor ve Pasif/Erişilemez durumlarını, aktif dış hat çağrı sayısını ve NAT durumunu gösterir." },
      { field: "Anlık Eş Zamanlı Çağrı Trafiği", type: "Canlı Alan Grafiği", defaultVal: "Son 24 Ölçüm (4 sn)", required: false, description: "Lisans kapasite sınır çizgisi ile birlikte anlık kanal yoğunluğunu ve oturum zirve değerini (Peak) canlı olarak çizer." },
      { field: "Sunucu & VoIP Ağ Sağlığı", type: "CPU / RAM / Disk + Dış IP", defaultVal: "Otomatik Dış IP", required: false, description: "Sunucu kaynak doluluğunu, VoIP ağ gecikmesini (ms), NAT veya otomatik algılanan Dış IP adresini ve kalan lisans gün sayısını tek kartta özetler." }
    ],
    sections: [
      {
        heading: "1. Lisans Kotası ve Kapasite Uyumu",
        body: "Santral Panosu /api/system/overview ve /api/settings/license/status uçlarından beslenerek kriptografik lisans anahtarında veya Müşteri Lisans Yönetimi'nde tanımlı eş zamanlı kanal (+tolerans) ve maksimum abone adetlerini birebir yansıtır. Dış IP alanı, NAT ayarında elle tanımlı dış IP yoksa sunucunun gerçek çıkış IP'sini otomatik önbellekli sorguyla tespit eder."
      },
      {
        heading: "2. Canlı Abone ve Dış Hat Hızlı Filtreleme",
        body: "Panonun alt bölümündeki Dış Hatlar Canlı Durumu ve Abone Canlı Durum Listesi üzerinden Tümü / Aktif / Pasif / Görüşmede filtreleriyle sorunlu hat veya çevrimdışı dahilileri saniyeler içinde bulabilir, tek tıkla ilgili yönetim ekranına geçiş yapabilirsiniz."
      }
    ],
    troubleshooting: [
      { problem: "Dış IP alanı '-' görünüyor", cause: "Sunucunun internete HTTPS çıkışı geçici olarak kapalı ve NAT ayarında manuel Dış IP girilmemiş olabilir.", solution: "Sistem Ayarları → NAT ve Dış IP Ayarları üzerinden sunucunun sabit dış IP adresini kaydedin veya sunucu internet çıkışını doğrulayın." }
    ],
    relatedPages: ["gercek-zamanli-ai-pano", "canli-izleme-paneli", "sistem-panosu-ve-saglik", "musteri-ve-lisans-yonetimi"],
    relatedApis: ["GET /api/system/overview", "GET /api/settings/license/status", "GET /api/calls/realtime-monitor"]
  },
  {
    id: "gercek-zamanli-ai-pano",
    number: "03",
    groupId: "operasyon",
    category: "Operasyon & İzleme",
    title: "Gerçek Zamanlı AI Pano (Dashboard)",
    shortTitle: "Gerçek Zamanlı AI Pano",
    menuPath: "Operasyon & İzleme → Gerçek Zamanlı AI Pano",
    pbxRoute: "/?tab=pano",
    permissions: ["dashboard:access"],
    badge: "Canlı KPI • AI Özet",
    readMinutes: 7,
    summary:
      "Yöneticilerin santralin anlık çağrı hacmini, yapay zeka karşılama oranını, duygu dağılımını, günlük SLA performansını, aktif kriz alarmlarını ve son görüşme transkriptlerini tek bakışta takip ettiği ana komuta merkezidir.",
    screenshots: [
      {
        src: "/screenshots/02-dashboard.jpg",
        caption: "Gerçek Zamanlı AI Pano — Günlük çağrı KPI'ları, AI otomasyon oranı ve canlı trafik grafikleri",
        routeHint: "Operasyon & İzleme → Gerçek Zamanlı AI Pano"
      }
    ],
    fieldTable: [
      { field: "Toplam / Cevaplanan / Kaçan Çağrı", type: "Canlı Sayaç", defaultVal: "Bugün 00:00 (UTC+3)", required: false, description: "Her gece yerel saat 00:00'da (UTC+3) otomatik sıfırlanan günlük çağrı metrikleri." },
      { field: "AI Otomasyon & Çözüm Oranı (%)", type: "Yüzde KPI", defaultVal: "Canlı hesap", required: false, description: "İnsan temsilciye aktarılmadan Yapay Zeka Sesli Asistan tarafından uçtan uca çözülen çağrıların oranı." },
      { field: "Canlı Duygu Dağılımı", type: "Pozitif / Nötr / Negatif", defaultVal: "Anlık", required: false, description: "Görüşmelerin duygu skoru dağılımı; negatif eşik aşılırsa Kriz Alarmı tetiklenir." },
      { field: "Aktif SIP Hat & Dahili Özeti", type: "Durum Kartı", defaultVal: "Canlı AMI", required: false, description: "Çevrimiçi SIP Trunk ve kayıtlı abone sayısını Asterisk AMI üzerinden anlık gösterir." },
      { field: "Zaman Aralığı & Tenant Filtresi", type: "Filtre", defaultVal: "Bugün / Aktif Tenant", required: false, description: "Bugün, Son 7 Gün veya Son 30 Gün kırılımında KPI ve saatlik yoğunluk grafiğini günceller." }
    ],
    sections: [
      {
        heading: "1. Pano Bileşenleri ve Günlük Sıfırlama Kuralı",
        body: "AI Pano, /api/workspace/dashboard-widgets-summary ve /api/reports/wallboard uçlarından beslenir. Tüm günlük sayaçlar Türkiye yerel saatine göre 00:00:00 itibarıyla sıfırlanır; geçmiş günler ise Çağrı Raporları & Analiz altındaki kalıcı PostgreSQL tablolarında saklanır."
      },
      {
        heading: "2. Kriz Radarı ve Hızlı Aksiyonlar",
        body: "Panonun üst kısmındaki uyarı bandı, devam eden bir çağrıda müşterinin yüksek öfke/şikayet belirtisi göstermesi durumunda süpervizörü sesli ve görsel olarak uyarır. Tek tıkla Canlı Çağrı İzleme ekranına geçip 'Sessiz Dinle' veya 'Sufle (Whisper)' başlatabilirsiniz."
      }
    ],
    troubleshooting: [
      { problem: "Pano verileri 0 görünüyor veya yenilenmiyor", cause: "Tarayıcı sekmesi uzun süre uyku modunda kalmış veya Asterisk AMI bağlantısı kopmuş olabilir.", solution: "Sayfayı yenileyin; devam ederse Yönetim & Ayarlar → Sistem Panosu & Sağlık ekranından Asterisk AMI durumunu kontrol edin." }
    ],
    relatedPages: ["canli-izleme-paneli", "canli-cagri-izleme", "rapor-cdr"],
    relatedApis: ["GET /api/reports/wallboard", "GET /api/workspace/crisis-alerts", "GET /api/v1/system/capacity"]
  },
  {
    id: "canli-izleme-paneli",
    number: "04",
    groupId: "operasyon",
    category: "Operasyon & İzleme",
    title: "Canlı İzleme Paneli (Wallboard)",
    shortTitle: "Canlı İzleme Paneli",
    menuPath: "Operasyon & İzleme → Canlı İzleme Paneli",
    pbxRoute: "/?tab=canli-wallboard",
    permissions: ["wallboard:access"],
    badge: "TV Modu • Özelleştirilebilir",
    readMinutes: 7,
    summary:
      "Çağrı merkezi operasyon katındaki büyük TV ekranları ve süpervizör monitörleri için tasarlanmış, sürükle-bırak widget düzenine sahip tam ekran (Kiosk/TV) canlı performans panosudur.",
    screenshots: [
      {
        src: "/screenshots/03-wallboard.jpg",
        caption: "Canlı İzleme Paneli (Wallboard) — Kuyrukta bekleyenler, temsilci durum matrisi ve SLA eşik göstergeleri",
        routeHint: "Operasyon & İzleme → Canlı İzleme Paneli"
      }
    ],
    fieldTable: [
      { field: "Kuyrukta Bekleyen Çağrı", type: "Canlı Sayaç + Alarm", defaultVal: "Eşik: 3+", required: false, description: "ACD kuyruklarında bekleyen toplam müşteri sayısı ve en uzun bekleme süresi (saniye). Eşik aşılınca kart kırmızı uyarıya döner." },
      { field: "Temsilci Durum Matrisi", type: "Grid Tablo", defaultVal: "Tüm Kuyruklar", required: false, description: "Her temsilcinin anlık durumu (Müsait, Konuşuyor, Çalıyor, Molada + Mola Türü, Çevrimdışı) ve o durumda geçirdiği canlı sayaç." },
      { field: "SLA Hedef Göstergesi (%)", type: "Gauge / Progress", defaultVal: "%85 (20 sn)", required: false, description: "Hedef saniye içinde yanıtlanan çağrıların toplam kuyruk çağrılarına oranı." },
      { field: "Düzen Özelleştirme & 4 Görünüm Modu", type: "Liste / Büyük Kart / Standart Kart / Kompakt Kart", defaultVal: "Sürükle-Bırak Sütunlar", required: false, description: "Profil Ayarları → Canlı İzleme Paneli üzerinden sürükle-bırak sıralanabilir ve açılıp kapanabilir sütunlar (Departman, Durum, Aktivite, Giriş / Canlı Mesai Süresi, Gelen/Giden/Cevapsız, Transfer Ettiği, Transferden Aldığı ve mola türü bazlı canlı kullanım süreleri) ile departman, abone grubu, durum veya mola bazlı gruplama desteklenir." },
      { field: "Transfer Ettiği & Transferden Aldığı Sayaçları", type: "Tıklanabilir Rozet / Sütun", defaultVal: "Açık (Profil Ayarından Yönetilir)", required: false, description: "Her temsilcinin gün içinde başka dahiliye transfer ettiği (Trf. Etti / T↗) ve transfer ile devraldığı (Trf. Aldı / T↙) çağrı adetlerini kör ve ön görüşmeli ayrımıyla anlık gösterir; Profil Ayarları → Canlı İzleme Paneli içinden isteğe bağlı açılıp kapatılabilir." },
      { field: "Tıklanabilir Çağrı Sayaçları & Detay Popup Penceresi", type: "Canlı Detay Modalı", defaultVal: "Tüm Sayaçlarda Aktif", required: false, description: "Temsilci kartı veya satırındaki Gelen, Giden, Cevapsız, Transfer Ettiği, Transferden Aldığı ve Toplam butonlarından herhangi birine tıklandığında ilgili çağrıların numara, kişi, saat, konuşma süresi, transfer yönü (kimden → kime, kör/ön görüşmeli) ve ses kaydı Dinle oynatıcısını içeren detay penceresi açılır." },
      { field: "Tam Ekran (TV / Kiosk) Modu", type: "Toggle", defaultVal: "Kapalı", required: false, description: "Sol menüyü ve üst çubuğu gizleyerek büyük ekranlarda maksimum okunabilirlik sağlar." },
      { field: "Canlı Kuyruk Kaydırma (Intraday Rebalancing)", type: "Temsilci Kartı → Süpervizör Menüsü", defaultVal: "Geçici (30dk–Vardiya) / Kalıcı", required: false, description: "Yoğunlaşan kuyruklara anlık destek sağlamak için ayarlara girmeden temsilciyi yetkili olduğunuz başka bir kuyruğa öncelik (Penalty 0/1/2) ve süre belirleyerek ekleyip çıkarabilirsiniz. Asterisk AMI (QueueAdd/QueueRemove) anında senkronlanır; süresi dolan geçici atamalar otomatik geri alınır." },
      { field: "Ekibe Anlık Kriz Duyurusu (Supervisor Broadcast)", type: "Üst Bar → 'Ekibe Duyuru Gönder'", defaultVal: "Bilgi / Uyarı / Kritik Kriz", required: false, description: "Seçili kuyruklara veya tüm ekibinize Web Telefon ekranlarının tepesinde sabit duran renkli uyarı şeridi yayınlar; 'Okudum / Anladım' onayını temsilci bazlı canlı takip eder ve tek tıkla yayından kaldırılabilir." },
      { field: "Canlı Ekran İzleme & Anlık Kayıt (Live Screen Watch)", type: "Temsilci Kartı → 'Ekranı İzle (Canlı)'", defaultVal: "0 Disk Canlı İzleme + Manuel Kayıt", required: false, description: "Girişte tek seferlik vardiya onayı veren temsilcilerin ekranını tekrar onay sormadan anında canlı izleyebilir; izlerken tek tıkla 'Ekran Görüntüsü Al' (WebP/JPEG) veya 'Video Kaydı Başlat/Durdur' (düşük FPS WebM) ile çağrı ve kalite raporlarına kayıt ekleyebilirsiniz." }
    ],
    sections: [
      {
        heading: "1. Kuyruk ve Ekip Filtreleme",
        body: "Süpervizörler kendi sorumluluğundaki kuyrukları (örn. sadece Satış 6000 veya Teknik Destek 6001) seçerek Wallboard'u departmana özel görüntüleyebilir. Rol ayarlarında 'supervisor:scope_filter' tanımlıysa süpervizör yalnızca yetkili olduğu kuyrukları görür."
      },
      {
        heading: "2. Görsel & Sesli Eşik Alarmları",
        body: "Bekleyen çağrı sayısı veya en uzun bekleme süresi tanımlı SLA eşiğini geçtiğinde ilgili kuyruk kartı dikkat çekici uyarı rengine geçer. Böylece takım liderleri moladaki temsilcileri hızla çağrıya döndürebilir."
      },
      {
        heading: "3. Temsilci Transfer Takibi & Tek Tıkla Çağrı Detayı İnceleme",
        body: "Temsilcilerin gün içi Gelen, Giden, Cevapsız, Transfer Ettiği ve Transferden Aldığı sayaçları hem kart hem de Satır (Liste) görünümünde tıklanabilir butonlar olarak sunulur. Herhangi bir sayaca tıklandığında açılan detay penceresinde kategoriler arası geçiş yapabilir, numara/kişi arayabilir, kör/ön görüşmeli transfer rotasını (kimden → kime) görebilir ve ses kaydını doğrudan dinleyebilirsiniz. Transfer sütunlarının görünürlüğü ve sırası Profil Ayarları → Canlı İzleme Paneli → Gösterilecek Bilgiler & Sütun Sıralaması bölümünden kişiselleştirilir."
      },
      {
        heading: "4. Canlı Kuyruk Kaydırma, Kriz Duyurusu ve Ekran İzleme Operasyonu",
        body: "Süpervizör yetkisine sahip kullanıcılar yoğunluk anında üç kritik aksiyonu doğrudan Wallboard üzerinden yönetir: (1) Temsilci kartındaki kalkan ikonundan 'Kuyruk Kaydır (Destek)' ile boşta kalan personeli 30 dk / 1 saat / 2 saatliğine yoğun kuyruğa aktarır (süre bitince sistem otomatik geri alır); (2) Üst bardaki 'Ekibe Duyuru Gönder' butonuyla tüm ekibe sabit talimat şeridi basıp kimlerin 'Okudum / Anladım' dediğini canlı izler; (3) 'Ekranı İzle (Canlı)' ile temsilcinin CRM/işlem ekranını disk tüketmeden anlık izler, kritik anlarda ekran görüntüsü veya düşük FPS video kaydı alıp rapora bağlar."
      }
    ],
    troubleshooting: [
      { problem: "TV ekranında oturum bir süre sonra kapanıyor", cause: "Kullanıcı kartında 'Otomatik Oturum Kapatma (Idle Timeout)' aktif olabilir.", solution: "TV ekranı için sadece 'wallboard:access' yetkili özel bir kullanıcı oluşturun ve kullanıcı kartında otomatik oturum kapatmayı devre dışı bırakın." },
      { problem: "Ekranı İzle açıldığında 'onay henüz aktif değil' yazıyor", cause: "Sistem Ayarları → Ekran İzleme & Kayıt kapalıdır veya temsilci girişteki tek seferlik onay şeridini henüz başlatmamıştır.", solution: "Sistem Ayarları → Ekran İzleme & Kayıt ekranından özelliği açın; temsilcinin panel üstündeki 'Tek Seferlik Onayı Başlat' butonuna bir kez basması yeterlidir." }
    ],
    relatedPages: ["canli-cagri-izleme", "ai-kalite-triyaj", "acd-kuyruk", "rapor-kuyruk-sla", "rapor-temsilci-performans"],
    relatedApis: ["GET /api/reports/wallboard", "GET /api/reports/agents", "GET /api/reports/agents/{extension}/calls", "POST /api/supervisor/queue-rebalance", "POST /api/supervisor/broadcasts", "GET /api/supervisor/screen/live/{agent_ext}", "POST /api/supervisor/screen/captures"]
  },
  {
    id: "canli-cagri-izleme",
    number: "05",
    groupId: "operasyon",
    category: "Operasyon & İzleme",
    title: "Canlı Çağrı İzleme & Süpervizör Müdahalesi",
    shortTitle: "Canlı Çağrı İzleme",
    menuPath: "Operasyon & İzleme → Canlı Çağrı İzleme",
    pbxRoute: "/?tab=canli-cagri-izleme",
    permissions: ["realtime_calls:read", "call_monitor:listen", "call_monitor:whisper", "call_monitor:barge", "supervisor:agent_status", "supervisor:agent_logout"],
    badge: "ChanSpy • Whisper • Barge",
    readMinutes: 9,
    summary:
      "Santral üzerindeki tüm aktif (konuşulan, çalan, kuyrukta bekleyen ve AI tarafından yönetilen) çağrıları anlık izleme; süpervizörlerin Sessiz Dinleme (Listen), Temsilciye Fısıldama (Whisper), Araya Girme (Barge-In), Çağrı Aktarma, Sonlandırma ve temsilci mola/oturum müdahalesi yapma ekranıdır.",
    screenshots: [
      {
        src: "/screenshots/04-realtime-calls.jpg",
        caption: "Canlı Çağrı İzleme — Aktif kanallar, süre sayaçları ve Süpervizör Listen / Whisper / Barge kontrolleri",
        routeHint: "Operasyon & İzleme → Canlı Çağrı İzleme"
      }
    ],
    fieldTable: [
      { field: "Sessiz Dinle (Listen)", type: "ChanSpy Modu (q)", defaultVal: "Yetki: call_monitor:listen", required: false, description: "Süpervizörün telefonunu çaldırır; ne müşteri ne temsilci süpervizörün dinlediğini duyar." },
      { field: "Sufle / Fısılda (Whisper)", type: "ChanSpy Modu (qw)", defaultVal: "Yetki: call_monitor:whisper", required: false, description: "Süpervizör her iki tarafı duyar ancak konuştuğunda YALNIZCA temsilci duyar (müşteri duymaz). Eğitim ve kriz koçluğu için idealdir." },
      { field: "Araya Gir (Barge-In)", type: "ChanSpy Modu (qB)", defaultVal: "Yetki: call_monitor:barge", required: false, description: "Süpervizörü 3'lü konferans gibi görüşmeye dahil eder; hem müşteri hem temsilci süpervizörü duyar." },
      { field: "Canlı Transfer / Sonlandır", type: "AMI Redirect / Hangup", defaultVal: "Yetki: realtime_calls:write", required: false, description: "Aktif bir çağrıyı başka dahiliye/kuyruğa anında yönlendirir veya zorla sonlandırır." },
      { field: "Temsilci Durum Müdahalesi", type: "Müsait / Mola / Logout", defaultVal: "Yetki: supervisor:agent_status", required: false, description: "Molada unutulmuş temsilciyi Müsait'e alır, mola onay talebini onaylar/reddeder veya oturumunu uzaktan kapatır." },
      { field: "Süpervizör Denetim Kaydı", type: "Otomatik Audit Log", defaultVal: "Her zaman aktif", required: false, description: "Yapılan her Listen/Whisper/Barge işlemi kim, kimi, ne zaman ve kaç saniye dinledi bilgisiyle Süpervizör Denetim Raporu'na işlenir." },
      { field: "Görsel Arama Akışı İzleme (LiveCallFlowCanvas)", type: "İkisi Birlikte / Görsel Akış / Liste", defaultVal: "Canlı + Tam Ekran", required: false, description: "Çağrı detayı açıldığında çağrının Görsel Arama Akışı (CallFlow) üzerindeki geçmiş ve aktif düğümlerini canlı olarak vurgular; kullanıcı tek tıkla Görsel Akış, Liste veya İkisi Birlikte görünümüne ya da Tam Ekran tuvale geçebilir." }
    ],
    sections: [
      {
        heading: "1. Listen / Whisper / Barge Çalışma Mekanizması",
        body: "Süpervizör butona bastığında Nornia arka planda Asterisk AMI üzerinden süpervizörün kayıtlı dahili numarasını (WebPhone veya masa telefonu) çaldırır. Süpervizör ahizeyi kaldırdığında Asterisk ChanSpy motoru hedef temsilcinin aktif SIP kanalına seçilen modda bağlanır.",
        steps: [
          "Süpervizör hesabınıza atanmış dahili numaranın (örn. 1000) WebPhone veya masa telefonunda çevrimiçi olduğundan emin olun.",
          "Aktif Çağrılar listesinde müdahale etmek istediğiniz görüşmenin sağındaki Dinle / Fısılda / Araya Gir butonuna tıklayın.",
          "Kendi telefonunuz çaldığında cevaplayın; bağlantı anında kurulur ve tüm işlem denetim günlüğüne kaydedilir."
        ]
      },
      {
        heading: "2. Canlı Görsel Arama Akışı (CallFlow) Yolculuğu İzleme",
        body: "Bir çağrı Arama Akışı (CallFlow) üzerinden geçiyorsa, canlı çağrı kartındaki 'İncele' penceresini açtığınızda çağrının hangi IVR menüsünde, hangi tuşlamada, hangi kuyrukta veya AI düğümünde olduğunu doğrudan görsel akış diyagramı üzerinde canlı olarak görebilirsiniz.",
        steps: [
          "Aktif Çağrılar tablosunda ilgili çağrının sağındaki 'İncele' butonuna tıklayın.",
          "'Adım Adım Çağrı Yolculuğu' başlığındaki görünüm anahtarından 'İkisi Birlikte', 'Görsel Akış' veya 'Liste' seçeneklerinden dilediğinizi seçin.",
          "Geniş akış şemalarını detaylı incelemek için görsel tuvalin sağ üstündeki 'Tam Ekran' düğmesine basın; geçilen adımlar yeşil, aktif adım vurgulu halkayla işaretlenir."
        ]
      },
      {
        heading: "3. Kuyruk Mola Onay Talepleri",
        body: "Kuyruk ayarlarında eşzamanlı mola limiti (örn. aynı anda en fazla 2 kişi molada olabilir) doluysa, temsilcinin mola isteği bu ekranda süpervizöre canlı bildirim olarak düşer. Süpervizör tek tıkla onaylayabilir veya gerekçeli reddedebilir."
      }
    ],
    troubleshooting: [
      { problem: "Dinle / Whisper butonuna basınca kendi telefonum çalmıyor", cause: "Süpervizör kullanıcısına dahili numara atanmamış veya dahili SIP kayıtlı (registered) değil.", solution: "Kullanıcı kartında geçerli bir dahili numara tanımlı olduğunu ve WebPhone/IP telefonun yeşil 'Bağlı' olduğunu doğrulayın." }
    ],
    relatedPages: ["canli-izleme-paneli", "temsilci-cagri-paneli", "arama-akis-yonetimi", "rapor-cdr"],
    relatedApis: ["GET /api/v1/calls/active", "GET /api/calls/{call_id}/callflow-trace", "POST /api/v1/calls/monitor", "POST /api/v1/calls/{call_id}/transfer", "GET /api/supervisor/break-requests"]
  },
  {
    id: "ortak-gelen-kutusu",
    number: "07",
    groupId: "operasyon",
    category: "Operasyon & İzleme",
    title: "Ortak Gelen Kutusu (Omnichannel)",
    shortTitle: "Ortak Gelen Kutusu",
    menuPath: "Operasyon & İzleme → Ortak Gelen Kutusu",
    pbxRoute: "/?tab=coklu-kanal",
    permissions: ["omnichannel:access"],
    badge: "WhatsApp • Web Sohbet • Chatbot • Meta • E-Posta",
    readMinutes: 10,
    summary:
      "WhatsApp Business Cloud API (çoklu hat desteğiyle), Web Sitesi Canlı Sohbet Widget'ı (Web Sohbet / webchat), Telegram Bot, Instagram Direct, Facebook Messenger ve Kurumsal E-Posta (SMTP/IMAP) mesajlarını tek bir birleşik gelen kutusunda toplayan, Omnichannel Chatbot ↔ İnsan Temsilci devir teslimini ve toplu WhatsApp kampanyalarını yöneten modüldür.",
    screenshots: [
      {
        src: "/screenshots/05-omnichannel.jpg",
        caption: "Ortak Gelen Kutusu — Çok kanallı sohbet listesi, hat rozetleri, AI/İnsan devir ve hızlı cevaplar",
        routeHint: "Operasyon & İzleme → Ortak Gelen Kutusu"
      }
    ],
    fieldTable: [
      { field: "Kanal & Hat Filtresi", type: "Çoklu Seçim", defaultVal: "Tümü", required: false, description: "WhatsApp (Satış Hattı / Destek Hattı rozetli), Telegram, Instagram, Facebook, E-Posta ve Webchat oturumlarını filtreler." },
      { field: "Atama Modu (AI ↔ İnsan)", type: "Toggle / Buton", defaultVal: "AI Otomatik", required: false, description: "'Devral (Takeover)' ile sohbeti AI'dan insan temsilciye alırsınız; 'AI'a Devret' ile tekrar otonom yanıta bırakırsınız." },
      { field: "Hızlı Cevaplar (/ kısayolu)", type: "Şablon Ekleme", defaultVal: "Tanımlı şablonlar", required: false, description: "Mesaj kutusuna '/' yazarak IBAN, adres, kargo takip gibi hazır yanıtları tek tuşla eklersiniz." },
      { field: "WhatsApp Toplu Yayın (Broadcast)", type: "CSV / TXT İçe Aktarma", defaultVal: "Modal", required: false, description: "CSV/TXT dosyasından numaraları temizleyip tekilleştirerek Meta onaylı şablon veya bilgilendirme mesajı gönderir." },
      { field: "Rehbere Hızlı Kaydet", type: "Tek Tık Modal", defaultVal: "Otomatik Eşleşme", required: false, description: "Numara son 10 hane eşleşmesiyle rehberde yoksa 'Rehbere Kaydet' butonu çıkar; kayıtlıysa müşteri adı (örn. Anıl Özel) otomatik görünür." },
      { field: "Sohbet Kalite (QA) & Özet", type: "AI Değerlendirme", defaultVal: "Otomatik", required: false, description: "Kapanan yazılı görüşmeleri otomatik puanlar ve Omnichannel SLA raporuna işler." }
    ],
    sections: [
      {
        heading: "1. Çoklu WhatsApp Hattı, Persona ve Karşılama Menüsü",
        body: "Sistem Ayarları → Kanal Entegrasyonları altında birden fazla WhatsApp Business hattı (örn. Satış Hattı +90 850 360 7390, Destek Hattı +90 850 360 7391) tanımlanabilir. Gelen her mesaj Meta phone_number_id bilgisiyle ilgili hatta eşleşir, sohbet kartında hat rozeti görünür ve yeni oturumlarda müşteriye otomatik 3 butonlu karşılama menüsü ([Fiyat ve Bilgi], [Randevu Al], [Canlı Temsilci]) gönderilebilir."
      },
      {
        heading: "2. Cevapsız Çağrı Sonrası Otomatik WhatsApp Karşılama",
        body: "Santrale gelen bir telefon çağrısı cevapsız (NOANSWER/BUSY) sonuçlandığında, arayan cep telefonu numarasına tanımlı WhatsApp hattından otomatik nazik bir karşılama ve geri dönüş mesajı iletilir; müşteri yanıt verirse sohbet doğrudan Ortak Gelen Kutusu'na düşer."
      },
      {
        heading: "3. Omnichannel Chatbot & Web Sitesi Canlı Sohbet (Web Sohbet) Devir Teslimi",
        body: "Yapay Zeka (AI) → Omnichannel Chatbot Stüdyosunda oluşturulan hibrit botlar WhatsApp, Web Sitesi Widget, Instagram, Telegram, Facebook ve E-Posta kanallarından gelen ilk mesajları otonom karşılar. Web sitesine tek satır `<script>` koduyla eklenen widget üzerinden gelen görüşmeler Gelen Kutusunda 'Web Sohbet' rozetiyle listelenir; bot müşteriyi canlı temsilciye aktardığında sohbet tüm geçmişi ve toplanan CRM bilgileriyle ilgili kuyruktaki temsilciye otomatik atanır."
      }
    ],
    troubleshooting: [
      { problem: "WhatsApp'ta 24 saatten eski sohbete serbest metin gönderilemiyor", cause: "Meta WhatsApp Business Cloud API 24 saatlik müşteri hizmet penceresi kuralı.", solution: "Mesaj penceresindeki 'Onaylı Şablon Gönder (HSM Template)' butonunu kullanarak Meta onaylı bir şablon ile sohbeti yeniden açın." }
    ],
    relatedPages: ["omnichannel-chatbot", "kanallar-crm-ve-dis-api", "rapor-voip-kalite-mos", "rehber"],
    relatedApis: ["GET /api/omnichannel/chats", "POST /api/omnichannel/chats/{session_id}/send", "POST /api/omnichannel/whatsapp/broadcast", "POST /api/v1/omnichannel/whatsapp/send"]
  },
  {
    id: "api-butce-ve-tuketim",
    number: "08",
    groupId: "operasyon",
    category: "Operasyon & İzleme",
    title: "API Bütçe ve Tüketim Takibi",
    shortTitle: "API Bütçe ve Tüketim",
    menuPath: "Operasyon & İzleme → API Bütçe ve Tüketim",
    pbxRoute: "/?tab=api-butce-ve-tuketim",
    permissions: ["api_budgets:read", "api_budgets:write"],
    badge: "Token • Maliyet • Kota",
    readMinutes: 6,
    summary:
      "Google Gemini, OpenAI, ElevenLabs, Deepgram, Anthropic ve Groq yapay zeka sağlayıcılarının gerçek zamanlı token/dakika tüketimini, tahmini ABD Doları ($) maliyetini, aylık harcama tavanlarını ve bütçe uyarı eşiklerini yönettiğiniz finansal kontrol merkezidir.",
    screenshots: [
      {
        src: "/screenshots/06-api-budgets.jpg",
        caption: "API Bütçe ve Tüketim — Sağlayıcı bazlı token/dakika kullanımı ve aylık bütçe limitleri",
        routeHint: "Operasyon & İzleme → API Bütçe ve Tüketim"
      }
    ],
    fieldTable: [
      { field: "Aylık Bütçe Limiti ($)", type: "Decimal USD", defaultVal: "Örn. $100 / ay", required: false, description: "Her sağlayıcı (Gemini, OpenAI, ElevenLabs vb.) için ayrı aylık üst harcama limiti." },
      { field: "Uyarı Eşiği (%)", type: "Integer (50-95)", defaultVal: "%80", required: false, description: "Bütçe bu yüzdeye ulaştığında yöneticilere e-posta ve sistem bildirimi gönderilir." },
      { field: "Limit Aşımı Politikası", type: "Seçim", defaultVal: "Uyarı Gönder / Yerel LLM'e Düş", required: false, description: "Bütçe dolduğunda AI görevlerini otomatik daha ekonomik modele veya insan kuyruğuna yönlendirebilirsiniz." },
      { field: "Görev Kırılımı", type: "Tablo / Grafik", defaultVal: "Canlı", required: false, description: "Canlı Sesli Asistan, Transkript, Duygu Analizi, QA Puanlama ve AI Konfigürasyon Asistanı bazında tüketim detayı." }
    ],
    sections: [
      {
        heading: "1. Token Tasarrufu ve Hibrit Model Optimizasyonu",
        body: "API Bütçe ekranını Sistem Ayarları → AI Görev & Model Yönlendirme ile birlikte kullanarak büyük maliyet avantajı sağlayabilirsiniz: Örneğin canlı sesli görüşmelerde Gemini Live kullanırken, çağrı sonrası özet/QA puanlama işlemlerini daha ekonomik Flash/Yerel Ollama modellerine yönlendirerek aylık AI faturasını %60'a kadar düşürebilirsiniz."
      }
    ],
    troubleshooting: [
      { problem: "AI Asistan çağrıları aniden insan kuyruğuna düşmeye başladı", cause: "Aylık API bütçe limiti %100'e ulaşmış ve sert durdurma politikası aktif olabilir.", solution: "API Bütçe ve Tüketim ekranından ilgili sağlayıcının aylık limitini artırın veya sağlayıcı panelinde kredi bakiyesini kontrol edin." }
    ],
    relatedPages: ["yapay-zeka-ayar-ve-yonlendirme", "ai-temsilcileri"],
    relatedApis: ["GET /api/system/overview"]
  }
];
