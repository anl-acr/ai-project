export const CHAPTERS_YAPAY_ZEKA = [
  {
    id: "ai-konfigurasyon-asistani",
    number: "09",
    groupId: "yapay-zeka",
    category: "Yapay Zeka & Bilgi",
    title: "AI Konfigürasyon Asistanı (Doğal Dil ile Santral Yönetimi)",
    shortTitle: "AI Konfigürasyon Asistanı",
    menuPath: "Yapay Zeka & Bilgi → AI Konfigürasyon Asistanı",
    pbxRoute: "/?tab=ai-konfigurasyon-asistani",
    permissions: ["ai_config_assistant:read", "ai_config_assistant:write"],
    badge: "Doğal Dil • Sesli Dikte • Undo",
    readMinutes: 8,
    summary:
      "Menülerde tek tek dolaşmadan Türkçe yazarak veya konuşarak santral ayarı yapmanızı sağlar. Her değişiklikten önce önizleme gösterir ve geri alma noktası oluşturur.",
    screenshots: [
      {
        src: "/screenshots/07-ai-config-assistant.jpg",
        caption: "AI Konfigürasyon Asistanı — Doğal dil komut kutusu, önizleme planı ve tek tıkla geri alma geçmişi",
        routeHint: "Yapay Zeka & Bilgi → AI Konfigürasyon Asistanı"
      }
    ],
    fieldTable: [
      { field: "Komut Kutusu & Sesli Dikte", type: "Metin / Mikrofon", defaultVal: "Türkçe NLP", required: true, description: "Örn: '1030-1035 arası 6 adet satış temsilcisi aç, hepsini 2000 Satış kuyruğuna ekle ve ses kaydını aktif et.'" },
      { field: "Önizleme Değişiklik Planı (Dry-Run)", type: "Yapısal Diff", defaultVal: "Zorunlu Onay", required: true, description: "Hiçbir değişiklik yönetici onayı olmadan uygulanmaz; eklenecek/güncellenecek her kayıt tek tek listelenir." },
      { field: "Otomatik Snapshot & Tek Tıkla Geri Al", type: "Rollback Engine", defaultVal: "Her uygulamada", required: false, description: "Plan uygulanmadan önce mevcut santral yapılandırması anlık kopyalanır; geçmiş listesinden tek tıkla eski hale dönülebilir." }
    ],
    sections: [
      {
        heading: "1. Güvenli 3 Aşamalı Uygulama Akışı (Planla → Onayla → Geri Al)",
        body: "AI Konfigürasyon Asistanı üretim santrallerinde sıfır risk prensibiyle çalışır.",
        steps: [
          "İstediğiniz santral değişikliğini Türkçe olarak yazın veya mikrofon ikonuna basarak söyleyin.",
          "'Plan Oluştur' butonuna basın; sistem arka planda /api/ai-config-assistant/plan ile tam etki analizini çıkarır.",
          "Ekrandaki değişiklik kartlarını inceleyip 'Planı Uygula'ya basın. Sistem otomatik Snapshot alır, veritabanı ve Asterisk dosyalarını senkronize eder."
        ],
        codeBlock: {
          title: "Örnek Doğal Dil Komutları",
          lang: "text",
          code: `• "Satış departmanı için 2010 numaralı yeni ACD kuyruğu oluştur, çalma stratejisi rrmemory olsun ve 1001, 1002 dahililerini ekle."
• "05320001122 numarasını spam gerekçesiyle kara listeye ekle."
• "Hafta içi 09:00-18:00 dışındaki tüm aramaları AI Karşılama asistanına yönlendir."
• "Tüm kullanıcıların dış arama CallerID numarasını 908503607390 olarak güncelle."`
        }
      }
    ],
    troubleshooting: [
      { problem: "Asistan plan üretemiyor veya API anahtarı hatası veriyor", cause: "Sistem Ayarları → Yapay Zeka API Ayarları altında geçerli bir LLM sağlayıcı anahtarı girilmemiş.", solution: "Gemini veya OpenAI API anahtarınızı tanımlayıp bağlantıyı doğrulayın." }
    ],
    relatedPages: ["ai-temsilcileri", "toplu-konfigurasyon", "bakim-yedekleme-ve-kayit-saklama"],
    relatedApis: ["POST /api/ai-config-assistant/plan", "POST /api/ai-config-assistant/apply", "POST /api/ai-config-assistant/undo/{snapshot_id}"]
  },
  {
    id: "ai-temsilcileri",
    number: "10",
    groupId: "yapay-zeka",
    category: "Yapay Zeka & Bilgi",
    title: "AI Temsilcileri & Görsel Senaryo Editörü",
    shortTitle: "AI Temsilcileri",
    menuPath: "Yapay Zeka & Bilgi → AI Temsilcileri",
    pbxRoute: "/?tab=yapay-zeka-temsilcileri",
    permissions: ["ai_agents:read", "ai_agents:write", "ai_agents:delete"],
    badge: "Gemini Live • AudioSocket • 7 Sekme",
    readMinutes: 14,
    summary:
      "Telefon çağrılarını doğal sesle karşılayan, isimle dahiliye aktaran, randevu oluşturan ve görsel senaryo editörüyle kurgulanan sesli yapay zeka asistanlarını yönetir.",
    screenshots: [
      {
        src: "/screenshots/08-ai-agents.jpg",
        caption: "AI Temsilcileri — Sesli asistan listesi, 7 sekmeli detaylı yapılandırma ve Görsel Senaryo Editörü",
        routeHint: "Yapay Zeka & Bilgi → AI Temsilcileri"
      },
      {
        src: "/screenshots/v316/shot_2_directory.png",
        caption: "4'lü Akıllı Rehber & AI → AI Sıcak Devir — Personel, ACD Kuyrukları, Çalma Grupları ve AI Temsilcilere doğal dille aktarım",
        routeHint: "AI Temsilcileri → Görsel Senaryo Editörü → İsimle Transfer (directory_lookup)"
      }
    ],
    fieldTable: [
      { field: "Sekme 1: Kimlik, Avatar Seçici & Sistem Talimatı (general_prompt)", type: "Avatar + Prompt + Rol", defaultVal: "Türkçe Kurumsal", required: true, description: "Asistanın adı, raporlarda ve panolarda görünecek avatarı (hazır AI bot avatar koleksiyonu veya bilgisayardan özel fotoğraf yükleme), karşılama cümlesi, üslubu ve davranış kuralları. Görsel Senaryo Editöründe Açılış/Karşılama veya Kapanış düğümü tanımlıysa öncelik senaryodaki metne verilir ve Kimlik sekmesiyle çift yönlü senkronize çalışır." },
      { field: "Sekme 2: Ses Motoru — STT & TTS (voice_tts)", type: "Provider Seçimi", defaultVal: "Google Gemini Native", required: true, description: "STT: Google Gemini Native, Deepgram Nova-2, OpenAI Whisper, ElevenLabs Scribe. TTS: Gemini Dahili Ses, ElevenLabs (ses klonlama dahil), OpenAI TTS (Alloy/Nova/Shimmer)." },
      { field: "Sekme 3: Arka Plan Sesi & Test Stüdyosu (ambient_test)", type: "Akustik Ambiyans", defaultVal: "Kapalı / Call Center", required: false, description: "Doğallık için gerçekçi arka plan sesleri: call_center (operasyon uğultusu), office_keyboard, cafe_lounge, soft_rain, analog_warmth. Canlı mikrofon test stüdyosu içerir." },
      { field: "Sekme 4: Söz Kesme, Gürültü Temizleyici & Uyarlanabilir VAD (barge_in_vad)", type: "Denoiser + Adaptive VAD + Backup STT", defaultVal: "Varsayılan Denoiser + 2.2 sn Kurtarma", required: false, description: "Gelen müşteri sesinde varsayılan gürültü azaltıcı (Denoiser), karşılama anonsu koruması (barge_in_protect_greeting) ve ortam taban gürültüsüne otomatik uyum sağlayan Adaptive VAD çalışır. Müşteri cümlesini bitirdiğinde Gemini Live'a `audioStreamEnd` sinyali gönderilir; yoğun arka plan gürültüsünde model 2.2 saniye içinde yanıt vermezse yedek Gemini Flash STT kurtarma mekanizması devreye girerek söylenen ismi veya talebi kaçırmadan işler." },
      { field: "Sekme 5: Zeka Motoru — LLM & RAG (llm_brain)", type: "Model + Bilgi Bankası", defaultVal: "Gemini Live / GPT-4o", required: true, description: "LLM sağlayıcı seçimi (Google Gemini, ElevenLabs Conversational, OpenAI GPT-4o, Anthropic Claude 3.5, Groq) ve Bilgi Bankası (RAG) bağlama." },
      { field: "Sekme 6: Konuşma Doğallığı & Güvenlik (behavior_guardrails)", type: "Guardrails", defaultVal: "Aktif", required: false, description: "Yasaklı kelimeler, küfür/suistimal durumunda nazik sonlandırma ([ACTION: HANGUP]), maksimum konuşma süresi ve konu dışı koruma." },
      { field: "Sekme 7: Müşteri CRM Entegrasyonu (crm_integration)", type: "Async Tool Engine", defaultVal: "Opsiyonel", required: false, description: "Evrensel API Sihirbazı ile tanımlanan dış REST servislerini konuşma kesilmeden arka planda (Async Tool Execution — WebSocket 1007 çökmesi olmadan) sorgulayıp müşteriye sesli aktarır." },
      { field: "Görsel Senaryo Editörü & Hazır Şablonlar", type: "Node-Based Akış", defaultVal: "Sürükle-Bırak + Manuel Bağlantı", required: false, description: "Karşılama, Diyalog, Niyet Dallanması (dal başına çıkış portu), KVKK Onayı, Form & Veri Toplama (satır/virgül alanları), Sessiz E-Posta Gönder (send_email / SMTP), İsimle Dahili Transferi, GSM/Kuyruk Aktarımı ve Kapanış düğümlerini destekler. Düğümleri sürükle-bırak veya tıkla-bağla portlarıyla manuel bağlayabilir, 'Teknik Destek — Seviye 1 Çözüm + Arıza Maili & Eskalasyon' gibi hazır şablonları tek tıkla yükleyebilirsiniz." },
      { field: "GSM / Harici Transfer Çıkış Kuralı & Hızlı Test", type: "Giden Kural / SIP Trunk / Otomatik", defaultVal: "Rotayı Kontrol Et + GSM'i Çaldır", required: false, description: "Transfer düğümünde hedef 'Özel / GSM' seçildiğinde hangi Giden Arama Kuralı veya SIP Trunk üzerinden dışarı çıkılacağı belirlenir. Editör içindeki 'Rotayı Kontrol Et' ve 'GSM'i Şimdi Çaldır' butonlarıyla uzun senaryo testi yapmadan 2 saniyede dış arama doğrulanır." },
      { field: "İsimle Aktarma — 4'lü Akıllı Rehber (Personel + Kuyruk + Çalma Grubu + AI → AI Sıcak Devir)", type: "4 Kapsam + Çoklu İsim Ayrıştırma + Döngü Koruması", defaultVal: "Personel • Kuyruk • Grup • AI Temsilci", required: false, description: "Müşteri bir personelin adını ('Anıl Acar'), bir departman/ACD kuyruğunu veya çalma grubunu ('Muhasebe') ya da başka bir AI temsilciyi ('Teknik Destek') söylediğinde AI otomatik eşleştirip bağlar. Düğüm ayarlarından 4 kapsam (Personel/Dahililer, ACD Kuyrukları, Çalma Grupları, AI Temsilciler) ayrı ayrı açılıp kapatılabilir. AI → AI devirde hat kopmadan diğer AI asistan kendi ses profili, RAG bilgi bankası ve senaryo akışıyla görüşmeyi devralır (maks. 3 devir döngü koruması, MixMonitor ve CDR yolculuk kaydı korunur)." },
      { field: "Mesai Dışı Akıllı Koruma (block_transfer_after_hours)", type: "Mesai Takvimi Senkron", defaultVal: "AI Temsilci Bazlı Toggle", required: false, description: "Mesai saatleri dışında AI asistan müşteriyi karşılayıp bilgi verir ancak canlı temsilciye aktarım aşamasına geldiğinde aktarımı engeller, mesai saatleri içinde geri dönüş yapılacağını belirtir ve aranan kişinin kişisel çağrı geçmişine 'Mesai Dışı / Cevapsız' kaydı ile bildirim düşer (kuyruk kayıp çağrı listesini kirletmez)." },
      { field: "Kişisel AI Sekreter (Not Al & İlet)", type: "Abone Profil Yönlendirme Hedefi", defaultVal: "E-Posta / WhatsApp / Panel", required: false, description: "Kullanıcının Her Zaman, Meşgul veya Cevapsız yönlendirmesinde 'AI Asistan (Not Al & İlet)' seçildiğinde AI arayanı abonenin adıyla karşılar, iletilmek istenen notu alır ve aboneye seçili kanallardan (E-Posta, WhatsApp, Web/Mobil Bildirim) özetle birlikte anında iletir." },
      { field: "Yönetici AI Sekreter / AI Concierge (*90)", type: "Admin Yetkili • ConfBridge Bağlantısı", defaultVal: "Prefix *90 (Özelleştirilebilir)", required: false, description: "Yetkili yönetici özelleştirilebilir prefix'i (*90) çevirip 'Bana X kişisini bağla' dedikten sonra telefonu kapatır. AI sistem rehberinden numarayı bulup kurum ve yönetici adıyla karşı tarafı arar, görüşmeye uygunluğunu sorar; uygunsa yöneticiyi geri arayıp ConfBridge üzerinden iki tarafı birleştirir. Yönetici bazlı eşzamanlılık kilidi (en fazla 1 aktif iş), yönetici meşgul koruması ve AI ses profili seçimi içerir." },
      { field: "25-Tap Anti-Aliasing FIR, Sıcaklık EQ, RMS Dengeleyici (AGC) & Uzun Görüşme Kararlılığı", type: "AudioSocket DSP Motoru", defaultVal: "Otomatik Aktif", required: false, description: "Gemini 24 kHz çıkışını Asterisk 8 kHz hattına indirirken 76.9 dB aliasing bastırmalı 25-tap Blackman-sinc FIR filtresi, +1.6 dB göğüs tınısı sıcaklığı ve yumuşak RMS doygunluk dengeleyici (AGC) uygular; G.711 yırtılmasını ve uzun konuşmada ses incelmesini engeller. Kayan bağlam penceresi (24k→12k token), arka plan transkript yazımı ve otomatik kilit koruması sayesinde 2+ dakikalık uzun destek görüşmeleri kesintisiz sürer." }
    ],
    sections: [
      {
        heading: "1. 4'lü Akıllı İsimle Transfer (Personel, Kuyruk, Çalma Grubu & AI → AI Sıcak Devir) ve Mesai Dışı Koruma",
        body: "Görsel Senaryo Editörüne 'İsimle Dahili / Personel Transferi (directory_lookup)' düğümü eklendiğinde Nornia, seçilen kapsamlara göre aktif personel rehberini, ACD kuyruklarını, çalma gruplarını ve aynı kiracıya (tenant) ait diğer AI temsilcileri dinamik olarak AI sistem talimatına enjekte eder. Arayan 'Muhasebe ile görüşmek istiyorum' dediğinde doğrudan Muhasebe kuyruğuna; 'Teknik Destek' talep ettiğinde bu birime bakan Teknik Destek AI asistanına kanal içi sıcak devir ([ACTION: TRANSFER_AI:<id>]) ile hat kesilmeden bağlanır. Devralan AI asistan önceki konuşma bağlamını, ses kaydını (MixMonitor) ve CDR çağrı yolculuğunu koruyarak kendi senaryosunu çalıştırır (maksimum 3 devir döngü koruması). Aynı isimde birden fazla personel varsa departman/dahili teyidi alınır; mesai dışı koruma aktifse canlı aktarım engellenip cevapsız kayıt düşülür."
      },
      {
        heading: "1b. Kişisel AI Sekreter (Not Al & İlet) ve Yönetici AI Sekreter (AI Concierge — *90)",
        body: "Kişisel AI Sekreter, kullanıcı çağrıya yanıt veremediğinde (Meşgul / Cevapsız / Her Zaman) devreye girerek arayanın mesajını doğal diyalogla alır ve E-Posta / WhatsApp / Panel bildirimi olarak iletir. Yönetici AI Sekreter (*90) ise ters yönde çalışan proaktif bir sekreterdir: Admin tarafından yetkilendirilen yönetici *90'ı tuşlayıp 'Bana Ahmet Bey'i bağla' der ve telefonu kapatır; seçilen AI Temsilci ses profiliyle çalışan asistan rehberden numarayı arar, kurum ve yönetici adını söyleyerek müsaitlik teyidi alır ve olumlu yanıt alınca yöneticiyi geri arayıp ConfBridge üzerinden kesintisiz bağlar. AI tarafından yapılan bu dış aramalar CDR ve Abone Çağrı Özeti raporlarında doğrudan ilgili yönetici adına işlenir."
      },
      {
        heading: "2. Görsel Senaryo Akışı, Sessiz E-Posta Gönderimi ve Hazır Destek/Satış Şablonları",
        body: "Görsel Senaryo Editöründe düğümleri birbirine sağ/sol portlardan sürükleyerek veya tıklayarak bağlayabilir, bağlantı çizgilerinin ortasındaki '×' ile silebilirsiniz. 'Form & Veri Toplama' düğümünden sonra bağlanan 'E-Posta Gönder' düğümü görüşme özetini müşteriye metni sesli okumadan arka planda sessizce SMTP üzerinden ilgili ekibe iletir. Hazır şablonlar menüsündeki 'Teknik Destek — Seviye 1 Çözüm + Arıza Maili & Eskalasyon' şablonu ise sorunu Bilgi Bankası'ndan çözmeye çalışır, çözülmezse arıza maili atıp canlı teknik uzmana aktarır.",
        codeBlock: {
          title: "AI Sesli Asistan Dahili Aksiyon Etiketleri (AudioSocket Engine)",
          lang: "text",
          code: `[ACTION: HANGUP]                        -> Nazik vedalaşma sonrası çağrıyı kapatır
[ACTION: TRANSFER:1000]                 -> Çağrıyı 1000 dahilisine aktarır (AMI Redirect)
[ACTION: TRANSFER:queue:9001]           -> Çağrıyı 9001 numaralı ACD Kuyruğuna aktarır
[ACTION: TRANSFER_AI:agent-tech]        -> Çağrıyı hat kopmadan diğer AI temsilciye (sıcak devir) aktarır
[ACTION: TRANSFER:05XXXXXXXXX]          -> Çağrıyı yetkili giden kural/trunk ile GSM'e aktarır
[ACTION: TOOL_CALL name="eposta_gonder" to="satis@firma.com" subject="Talep"] -> Arka planda sessiz SMTP mail atar
[ACTION: TOOL_CALL name="bilgi_bankasi_ara" query="web telefon bağlantısı"] -> Geniş RAG'da anlık hibrit arama yapar`
        }
      }
    ],
    troubleshooting: [
      { problem: "AI konuşurken kendi yankısı yüzünden cümle ortasında susuyor", cause: "Karşı tarafın hoparlöründen gelen yankı Barge-In VAD'ı tetikliyor.", solution: "Sekme 4 (Söz Kesme & VAD) içinde Yankı Bastırma / Minimum Ses Genliği eşiğini yükseltin (önerilen: 150-220)." },
      { problem: "AI isimle transfer yaparken yanlış dahiliye aktarıyor", cause: "Kullanıcı kartında Ad Soyad alanı eksik veya senaryoda directory_lookup düğümü ekli değil.", solution: "Kullanıcı kartlarının tam ad içerdiğini doğrulayın ve Görsel Senaryo'ya 'İsimle Dahili Transferi' düğümünü ekleyip kaydedin." }
    ],
    relatedPages: ["acd-kuyruk", "ai-kalite-triyaj", "omnichannel-chatbot", "bilgi-bankasi-rag", "yapay-zeka-ayar-ve-yonlendirme", "arama-akis-yonetimi"],
    relatedApis: ["GET /api/v1/ai-agents", "POST /api/v1/ai-calls/originate"]
  },
  {
    id: "ai-kalite-triyaj",
    number: "10b",
    groupId: "yapay-zeka",
    category: "Yapay Zeka & Bilgi",
    title: "AI Kalite Triyaj & Anomali Merkezi (Yüksek Hacimli Auto-QA)",
    shortTitle: "AI Kalite Triyaj",
    menuPath: "Yapay Zeka (AI) → AI Kalite Triyaj",
    pbxRoute: "/?tab=qa-triage",
    permissions: ["qa_triage:read", "qa_triage:write", "qa_triage:delete"],
    badge: "İstisna Bazlı QA • Anomali Radarı • Gerçek Zamanlı",
    readMinutes: 10,
    summary:
      "Yüksek hacimli çağrı merkezlerinde sorunsuz görüşmeleri ayıklayıp yalnızca riskli, şikayet içeren veya kural ihlali görülen çağrıları süpervizörlerin önüne getirir.",
    screenshots: [
      {
        src: "/screenshots/qa-triage.jpg",
        caption: "Yapay Zeka (AI) → AI Kalite Triyaj & Anomali Merkezi — 3 katmanlı huni KPI'ları ve canlı sürüklenebilir karar paneli",
        routeHint: "Yapay Zeka (AI) → AI Kalite Triyaj"
      }
    ],
    fieldTable: [
      { field: "Katman 1 — Sıfır Maliyetli Hızlı Risk Tarayıcı", type: "Otomatik (%100 Çağrı)", defaultVal: "Aktif (0 LLM Maliyeti)", required: false, description: "Biten her çağrıyı milisaniyede tarar: akustik bağırma/stres, kritik/yasal ifadeler (CİMER, BTK, BDDK, avukat, iptal), 16 haneli kart numarası paylaşımı (KVKK/PCI riski), eksik zorunlu açılış cümlesi, kısa kapatma (<15 sn kapat-kaç), aşırı uzun görüşme ve 48 saatte 3+ tekrar arama sinyallerini 0–100 arasında puanlar; temiz %85–90'ı LLM maliyeti olmadan eler." },
      { field: "Katman 2 — Tek Geçişli Birleşik AI Analiz", type: "Seçici Risk + %2 Kalibrasyon", defaultVal: "Risk ≥ 35 veya KVKK", required: false, description: "Risk eşiğini aşan veya istatistiksel kalibrasyon örneklemine giren çağrıları tek bir birleşik AI çağrısında değerlendirir (özet, duygu, QA puanı, churn riski, KVKK ihlali, kök neden etiketi, delil alıntısı ve olay saniyesi)." },
      { field: "Katman 3 — Triyaj Kuyruğu (Exception Inbox)", type: "Eşit Yükseklikli Sürüklenebilir Split-View", defaultVal: "Risk ≥ 65 veya QA ≤ 65", required: false, description: "Süpervizör vakayı 20–30 saniyede kapatır: ses oynatıcı 'Olay Anına Atla (mm:ss)' ile doğrudan ihlal saniyesine konumlanır, vurgulanmış transkript satırlarına tıklanabilir, çağrıya bağlı otomatik/manuel ekran görüntüleri ve videolar ses kaydının altında izlenir. Sol vaka listesi sürüklenerek (%20–%52) daraltılıp genişletilebilir." },
      { field: "Tek Tıkla Süpervizör Karar Aksiyonları", type: "Koçluk / Geri Ara / Yanlış Alarm", defaultVal: "Otomatik Sıradaki Vakaya Geçiş", required: false, description: "'Onayla & Koçluk Gönder' temsilcinin bildirim zilinde anında görünür; 'Müşteriyi Kurtar (Geri Ara)' acil öncelikli geri arama görevi açar; 'Yanlış Alarm' model isabet oranını ölçer. Orta/düşük seviye kalite eksikleri süpervizörü meşgul etmeden doğrudan temsilciye otomatik mikro-koçluk olarak iletilir." },
      { field: "Anomali & Kök Neden Radarı", type: "Ani Sıçrama (Spike) + Temsilci Sapması (Outlier)", defaultVal: "Son 60 dk vs Geçmiş Ortalama", required: false, description: "Normal saatlik ortalamanın 2.5 katını aşan şikayet patlamalarını (örn. '3D Secure SMS Sorunu 6x sıçrama') aksiyon önerisiyle alarm verir ve tek tıkla 'Ekibe Duyuru Gönder' penceresini doldurur. Ayrıca ekip ortalamasından sapan (yüksek kısa kapatma, yüksek risk/tekrar arama, KVKK ihlali) temsilcileri listeler." },
      { field: "Detaylı Filtre & Huni Ayarları Popup'ı", type: "Hızlı Zaman + Özel Tarih + Kural/Ölçek", defaultVal: "Sağ Üst 'Filtre' Butonu", required: false, description: "24/72 saat, 7/30 gün hızlı seçimler, başlangıç-bitiş tarih seçici, önem düzeyi ve 'Sadece KVKK' filtresi ile 3 katmanlı huni eşikleri, yasaklı/zorunlu kelimeler ve dakikalık AI hız limiti (RPM) ayarları tek ortalanmış popup'ta toplanır." },
      { field: "Otomatik Süpervizör Kapsam İzolasyonu", type: "managed_queues + managed_users + PBXQueue.supervisors", defaultVal: "Zorunlu Backend İzolasyonu", required: false, description: "Kuyruk veya temsilci kısıtı tanımlı süpervizörler yalnızca kendi yetkili oldukları kuyruk ve ekibin vakalarını, radarını, sayaç rozetini ve bildirimlerini görür; kapsam dışı vakalara API seviyesinde HTTP 403 döner." }
    ],
    sections: [
      {
        heading: "1. Süpervizörün 30 Saniyelik Günlük Triyaj Akışı",
        body: "Ekran 12 saniyede bir gerçek zamanlı olarak sessizce güncellenir (manuel yenileme veya tarama gerektirmez). Süpervizör sol menüdeki 'AI Kalite Triyaj' rozetinden bekleyen kritik vaka sayısını görüp ekrana girer, ilk vakada 'Olay Anına Atla' ile sadece sorunlu 20 saniyeyi dinler, gerekirse sesin altındaki ekran kaydını kontrol eder ve tek tıkla Koçluk veya Müşteri Kurtarma Geri Araması başlatarak otomatik sonraki vakaya geçer."
      },
      {
        heading: "2. 1M+ Çağrı/Gün Ölçeği ve Maliyet Koruması",
        body: "Yüksek hacimli kurulumlarda arka plandaki asenkron kuyruk motoru REDIS_URL aktifken dağıtık Redis Streams (çoklu sunucu/worker), tek sunucuda ise çoklu asyncio worker havuzu üzerinden çalışır. Katman-1 ön eleme ve dakikalık LLM hız limiti (RPM) sayesinde trafik patlamalarında API kotası korunur ve analiz maliyeti %85–90 azaltılır."
      }
    ],
    troubleshooting: [
      { problem: "Süpervizör bazı kuyrukların vakalarını görmüyor", cause: "Kullanıcı kartında 'Yönetilen Kuyruklar (managed_queues)' veya 'Yönetilen Kullanıcılar' kısıtı tanımlıdır.", solution: "Sistem Ayarları → Kullanıcılar üzerinden süpervizörün yetkili olduğu kuyruk/ekip kapsamını güncelleyin." },
      { problem: "Çok fazla yanlış alarm (False Positive) düşüyor", cause: "Katman-3 Triyaj Eşiği düşük veya çok genel bir uyarı kelimesi tanımlanmıştır.", solution: "Sağ üstteki 'Filtre' → 'Eleme Hunisi & Ölçek Ayarları' sekmesinden Triyaj Eşiğini (örn. 65 → 75) yükseltin ve genel kelimeleri çıkarın." }
    ],
    relatedPages: ["canli-izleme-paneli", "rapor-kalite-degerlendirmeleri", "roller-kvkk-ve-ldap"],
    relatedApis: ["GET /api/qa-triage/inbox", "GET /api/qa-triage/cases/{case_id}", "POST /api/qa-triage/cases/{case_id}/action", "GET /api/qa-triage/radar", "GET /api/qa-triage/config", "POST /api/qa-triage/config"]
  },
  {
    id: "omnichannel-chatbot",
    number: "11",
    groupId: "yapay-zeka",
    category: "Yapay Zeka & Bilgi",
    title: "Omnichannel Chatbot Stüdyosu (Hibrit AI + Akış & Web Widget)",
    shortTitle: "Omnichannel Chatbot",
    menuPath: "Yapay Zeka & Bilgi → Omnichannel Chatbot",
    pbxRoute: "/?tab=omnichannel-chatbot",
    permissions: ["omnichannel_chatbot:read", "omnichannel_chatbot:write", "omnichannel_chatbot:delete"],
    badge: "Hibrit AI + Akış • 6 Kanal • Web Widget • Canlı Simülatör",
    readMinutes: 12,
    summary:
      "WhatsApp, web sohbet, Instagram, Telegram, Facebook ve e-posta için butonlu veya yapay zeka destekli sohbet botları tasarlayıp canlı test edebileceğiniz ekran.",
    screenshots: [
      {
        src: "/screenshots/chatbot/01-studio-flow-simulator.jpg",
        caption: "Omnichannel Chatbot Stüdyosu — Üst canlı KPI bandı, 9 adımlı Görsel Akış Tasarımcısı ve sağda aktif Canlı Test Simülatörü (butonlar, akış izi ve toplanan CRM verisi)",
        routeHint: "Yapay Zeka & Bilgi → Omnichannel Chatbot"
      },
      {
        src: "/screenshots/chatbot/02-channels-web-widget.jpg",
        caption: "Kanallar & Web Widget — 6 Omnichannel kanal seçimi, belirli WhatsApp hatlarına bağlama, marka rengi/konum özelleştirme ve tek satır <script> yerleştirme kodu",
        routeHint: "Omnichannel Chatbot → Kanallar & Web Widget"
      },
      {
        src: "/screenshots/chatbot/05-templates-gallery-modal.jpg",
        caption: "Hazır Kurumsal Chatbot Şablonları — Tek tıkla kurulabilen 4 sektörel şablon (Müşteri Hizmetleri, E-Ticaret, Satış/Lead Gen, 7/24 Teknik Destek)",
        routeHint: "Omnichannel Chatbot → Hazır Şablonlar"
      }
    ],
    fieldTable: [
      { field: "Üst Canlı KPI Bandı", type: "5 Canlı Metrik Kartı", defaultVal: "Gerçek Zamanlı", required: false, description: "Aktif Chatbot sayısı, toplam Bot Sohbeti, Bot Çözüm Oranı (Containment %), Toplanan Lead/Form adedi ve Ortalama CSAT (1–5) puanını anlık takip eder." },
      { field: "Hazır Kurumsal Şablonlar (4 Şablon)", type: "Tek Tık Kurulum", defaultVal: "4 Sektörel Bot", required: false, description: "Kurumsal Müşteri Hizmetleri & Randevu, E-Ticaret & Sipariş Takip, Satış & Teklif Toplama (Lead Gen) ve 7/24 Teknik Destek & Arıza Kayıt şablonlarını eksiksiz akışıyla anında oluşturur." },
      { field: "AI ile Bot Tasarla (Doğal Dil Sihirbazı)", type: "Türkçe NLP / Gemini", defaultVal: "Otomatik Akış", required: false, description: "İstediğiniz senaryoyu düz Türkçe anlatın; sistem karşılama, butonlu menü, KVKK, CRM form, AI/RAG, temsilci aktarımı ve CSAT adımlarını otomatik çizer." },
      { field: "Görsel Akış Tasarımcısı (11 Adım Tipi)", type: "Düğüm Bazlı Editör", defaultVal: "Sıralı & Dallı", required: true, description: "Karşılama, Buton/Liste Menüsü, AI & Bilgi Bankası (RAG), KVKK Onayı, Form/Veri Toplama (CRM), Koşullu Dallanma, API/ERP Webhook, Bilgi Mesajı, Canlı Temsilci Aktarımı, CSAT Anketi ve Sohbet Sonu." },
      { field: "Bağlı Omnichannel Kanalları (6 Kanal)", type: "Çoklu Kanal Seçimi", defaultVal: "WhatsApp + Webchat", required: true, description: "Tek bir botu aynı anda WhatsApp, Web Sitesi Widget, Instagram DM, Telegram, Facebook Messenger ve E-Posta kanallarında çalıştırır; istenirse belirli WhatsApp hatlarına sabitlenir." },
      { field: "Web Sitesi Gömülü Widget SDK", type: "Shadow-DOM <script>", defaultVal: "Tek Satır Kod", required: false, description: "Herhangi bir web sitesinin </body> etiketinden önce yapıştırılan tek satır kod ile sıfır CSS çakışmalı canlı sohbet balonu açar; canlı temsilciye aktarılan görüşmeler Ortak Gelen Kutusu → Web Sohbet kanalına düşer." },
      { field: "Canlı Test Simülatörü (Sağ Panel)", type: "Anlık Kanal Testi", defaultVal: "Her Sekmede Sabit", required: false, description: "Gerçek WhatsApp veya web sitesi bağlamadan botu kanal seçerek (Web Sohbet, WhatsApp, Instagram vb.) butonlu olarak test eder; altta Canlı Akış İzi (Trace) ve Toplanan CRM Verisini gösterir." }
    ],
    sections: [
      {
        heading: "1. Hiç Tecrübesi Olmayanlar İçin 30 Saniyede İlk Chatbot Kurulumu",
        body: "Omnichannel Chatbot Stüdyosu sıfırdan teknik kurgu gerektirmeden kullanıma hazır olacak şekilde tasarlanmıştır.",
        steps: [
          "Sol menüden Yapay Zeka (AI) → Omnichannel Chatbot ekranına girin.",
          "Üst araç çubuğundan 'Hazır Şablonlar' ile 4 sektör şablonundan birini seçin veya 'AI ile Bot Tasarla' butonuna basıp Türkçe bir cümleyle ihtiyacınızı yazın.",
          "Sağ taraftaki 'Canlı Test Simülatörü' içinde 'Başlat' butonuna tıklayın; butonlara basarak, form doldurarak ve serbest soru sorarak botun tüm akışını canlı doğrulayın.",
          "Kanallar & Web Widget sekmesinden aktif kanalları seçin, üstten durumu 'Aktif' yapıp 'Kaydet'e basın."
        ]
      },
      {
        heading: "2. Hibrit Çalışma Mimarisi: 11 Akış Adımı + RAG Yapay Zeka",
        body: "Nornia chatbot motoru (`chatbot_service.py`) yalnızca katı buton ağaçlarına sıkışmaz. Müşteri menü dışına çıkıp serbest bir soru sorduğunda (ör. 'Cumartesi kaça kadar açıksınız?' veya 'Kurulum ücreti ne kadar?'), 'Müşteri menü dışı serbest metin yazdığında Yapay Zeka (RAG) otomatik devreye girsin' seçeneği açıksa Gemini + Bilgi Bankası (RAG) anında doğru yanıtı verir ve sohbet akışını bozmaz. Form/Veri Toplama (`collect_input`) adımlarında toplanan ad-soyad, telefon ve e-posta bilgileri otomatik doğrulamadan geçirilerek santral CRM Rehberine (`Contact`) kaydedilir.",
        codeBlock: {
          title: "Desteklenen 11 Chatbot Akış Adımı",
          lang: "text",
          code: `1. greeting       -> Karşılama Mesajı (Değişken destekli açılış)
2. menu           -> Buton / Liste Menüsü (WhatsApp Quick Reply & Webchat butonları + anahtar kelime eşleşmesi)
3. ai_rag         -> AI & Bilgi Bankası (RAG) (Bağlı AI Temsilcisi + doküman/web verisiyle serbest soru yanıtı)
4. kvkk           -> KVKK / Açık Rıza Onayı (Onayla / Vazgeç dallanması)
5. collect_input  -> Form / Veri Toplama (Metin, Telefon, E-posta, Sayı doğrulaması + Otomatik CRM Rehber kaydı)
6. condition      -> Koşullu Dallanma (Mesai saati açık/kapalı, kanal, anahtar kelime veya değişken kontrolü)
7. webhook        -> API / ERP Sorgusu (Harici REST GET/POST ile sipariş/fatura sorgulama, {{order_no}} şablonlu)
8. message        -> Bilgi / Medya Mesajı (Duyuru, adres, IBAN veya bilgilendirme kartı)
9. transfer       -> Canlı Temsilci Aktarımı (Belirtilen Omnichannel kuyruğuna AI sohbet özetiyle devir)
10. csat          -> Memnuniyet Anketi (CSAT) (1–5 yıldız/puan toplama ve otomatik raporlama)
11. end           -> Sohbeti Kapat (Nazik kapanış ve oturum tamamlama)`
        }
      },
      {
        heading: "3. Web Sitesine Tek Satır Kodla Canlı Sohbet Widget'ı Ekleme",
        body: "Kanallar & Web Widget sekmesinde marka başlığı, alt başlık, açılış balonu, sağ/sol konum ve kurumsal renk seçildiğinde Nornia otomatik olarak harici bağımlılığı olmayan (Zero-Dependency) Shadow-DOM tabanlı bir JavaScript SDK üretir. Kod herhangi bir kurumsal web sitesine, WordPress'e veya e-ticaret temasına eklendiğinde sitenin CSS stillerini asla bozmaz.",
        codeBlock: {
          title: "Web Sitesi HTML </body> Öncesine Yapıştırılacak Kod",
          lang: "html",
          code: `<script src="https://firma.nornia.com.tr/sdk/nornia-chatbot.js" data-bot="bot_corporate_01" data-tenant="tenant-default" async></script>`
        }
      },
      {
        heading: "4. Ortak Gelen Kutusu (Omnichannel) & Canlı Temsilci Devir Teslimi",
        body: "Bot akışı 'Canlı Temsilci Aktarımı' adımına ulaştığında veya müşteri belirlenen aktarım anahtar kelimelerinden birini ('temsilci', 'canlı destek', 'şikayet') yazdığında, Nornia oturumu otomatik olarak `assigned_agent = human` moduna geçirir, seçilen hedef kuyruktaki müsait temsilciye atar (`auto_assign_chat_session_from_queue`) ve temsilcinin Ortak Gelen Kutusu ekranında tüm önceki bot yazışmalarını ve toplanan CRM verilerini tek bakışta görmesini sağlar."
      }
    ],
    troubleshooting: [
      { problem: "Web sitesine eklediğim chatbot balonu görünmüyor", cause: "Botun durumu 'Pasif' bırakılmış, kanallar listesinde 'Web Sitesi Widget' seçilmemiş veya script URL'i HTTP/HTTPS karma içerik nedeniyle engellenmiş olabilir.", solution: "Chatbot Stüdyosunda botu 'Aktif' duruma getirin, Kanallar sekmesinde 'Web Sitesi Widget' kartının yeşil noktalı olduğunu doğrulayın ve siteniz HTTPS ise script adresinin `https://` kullandığından emin olun." },
      { problem: "Müşteri serbest soru sorduğunda bot şirket bilgilerini bilmiyor", cause: "Bilgi Bankası (RAG) altında doküman/web içeriği henüz eklenmemiş veya 'AI, Mesai & Genel Ayarlar' sekmesinde RAG serbest yanıt seçeneği kapalı.", solution: "Bilgi Bankası (RAG) modülünden fiyat/SSS dokümanlarınızı yükleyin ve bot ayarlarında 'Müşteri menü dışı serbest metin yazdığında Yapay Zeka (RAG) otomatik devreye girsin' kutusunu işaretleyin." },
      { problem: "WhatsApp'ta yeni bot yerine eski genel AI yanıtı geliyor", cause: "İlgili chatbot pasif olabilir veya 'Belirli WhatsApp Hatları' filtresi farklı bir hatta sınırlandırılmış olabilir.", solution: "Botun 'Aktif' ve 'WhatsApp' kanalının seçili olduğunu doğrulayın; tüm hatlarda çalışmasını istiyorsanız belirli WhatsApp hattı seçimini boş bırakın." }
    ],
    relatedPages: ["ortak-gelen-kutusu", "ai-temsilcileri", "bilgi-bankasi-rag", "kanallar-crm-ve-dis-api", "omnichannel-memnuniyet-anketi-csat"],
    relatedApis: [
      "GET /api/omnichannel/chatbots",
      "POST /api/omnichannel/chatbots",
      "POST /api/omnichannel/chatbots/generate",
      "POST /api/omnichannel/chatbots/{bot_id}/simulate",
      "GET /api/omnichannel/chatbots/analytics",
      "GET /sdk/nornia-chatbot.js",
      "POST /api/public/webchat/message"
    ]
  },
  {
    id: "bilgi-bankasi-rag",
    number: "11",
    groupId: "yapay-zeka",
    category: "Yapay Zeka & Bilgi",
    title: "Bilgi Bankası (RAG — Doküman & Web Tarama)",
    shortTitle: "Bilgi Bankası (RAG)",
    menuPath: "Yapay Zeka & Bilgi → Bilgi Bankası (RAG)",
    pbxRoute: "/?tab=bilgi-bankasi",
    permissions: ["rag_kb:read", "rag_kb:write", "rag_kb:delete"],
    badge: "PDF • Web Crawler • İki Kademeli Hibrit RAG • TTL Önbellek",
    readMinutes: 10,
    summary:
      "Sesli asistanların ve sohbet botlarının ürün, fiyat, garanti ve şirket prosedürleriyle ilgili sorulara kendi dokümanlarınızdan doğru yanıt vermesini sağlar.",
    screenshots: [
      {
        src: "/screenshots/09-rag-kb.jpg",
        caption: "Bilgi Bankası (RAG) — PDF/Doküman yükleme, Web Sitesi Tarayıcı, Manuel SSS ve Canlı Sorgu Testi",
        routeHint: "Yapay Zeka & Bilgi → Bilgi Bankası (RAG)"
      }
    ],
    fieldTable: [
      { field: "PDF / Doküman Yükleme", type: "Dosya (.pdf, .txt, .docx)", defaultVal: "Çoklu dosya", required: false, description: "Kataloglar, fiyat listeleri, sözleşme ve SSS belgelerini otomatik metne çevirip anlamsal parçalara (document_chunks) böler." },
      { field: "Web Sitesi Tarama (Web Crawler)", type: "URL + Derinlik", defaultVal: "verify=False SSL uyumlu", required: false, description: "Kurumsal web sitenizi (self-signed SSL dahil) tarar, navigasyon gürültüsünü temizleyerek bilgi bankasına indeksler." },
      { field: "Manuel Bilgi & SSS Kartı", type: "Başlık + Zengin Metin", defaultVal: "Anında aktif", required: false, description: "Anlık kampanya, çalışma saati değişikliği veya kritik şirket kurallarını saniyeler içinde eklemenizi sağlar." },
      { field: "Medya Kütüphanesi (RAG Media)", type: "Görsel / PDF Katalog", defaultVal: "WhatsApp/Chat uyumlu", required: false, description: "Müşteri 'katalog gönderir misiniz?' dediğinde AI'ın WhatsApp/Telegram üzerinden otomatik paylaşabileceği broşür ve görseller." },
      { field: "Anlamsal Arama Testi", type: "Canlı Sorgu", defaultVal: "/api/rag/search", required: false, description: "Örnek bir müşteri sorusu yazıp AI'ın hangi bilgi parçalarını çektiğini anında doğrulayabilirsiniz." }
    ],
    sections: [
      {
        heading: "1. İki Kademeli Akıllı Sesli AI RAG & Yüksek Trafik Performansı",
        body: "Nornia, canlı sesli çağrılarda hem WebSocket 1007 protokol çökmesini önlemek hem de 100+ sayfalık üniversite tercih kılavuzu, ürün kataloğu veya mevzuat gibi büyük dokümanlarda yüksek token maliyeti ve içerik kırpılması yaşamamak için iki kademeli akıllı RAG mimarisi kullanır:",
        codeBlock: {
          title: "İki Kademeli Sesli AI RAG & TTL Önbellek Mimarisi",
          lang: "text",
          code: `• Küçük / Orta Bilgi Bankası (≤ 18 blok ve ≤ 12.000 karakter):
  → 60 sn RAM önbelleğinden çağrı başında doğrudan Gemini Live systemInstruction içine yüklenir (sıfır arama gecikmesi).

• Geniş Bilgi Bankası (> 18 blok veya > 12.000 karakter — örn. 100+ sayfalık Kılavuz / Katalog):
  → Her çağrıda tüm kılavuz yerine ~3.000 karakterlik kompakt Kaynak İndeksi yüklenir (%70–85 daha düşük başlangıç token maliyeti).
  → Arayan sorusunu sorduğu anda arka planda Hibrit Arama (pgvector kosinüs + Türkçe tam kelime/sayı ILIKE puanlama) çalışarak
    en alakalı 4 blok canlı oturuma otomatik enjekte edilir; tüm 200+ doküman bloğu kayıpsız taranır.
  → AI ek detay gerekirse [ACTION: TOOL_CALL name="bilgi_bankasi_ara" query="..."] aracıyla anlık sorgu da yapabilir.

• Bellek İçi TTL Önbellek (Yüksek Eşzamanlı Trafik Koruması):
  → Sık sorulan sorular (örn. taban puan, burs, yurt ücreti, fiyat listesi) için embedding 30 dk, arama sonucu 5 dk RAM'de tutulur.
  → Tekrarlayan sorular < 1 ms hızla, 0 ek veritabanı / embedding API yüküyle yanıtlanır.
  → Yeni doküman yüklendiğinde veya kaynak silindiğinde önbellek otomatik temizlenir.`
        }
      },
      {
        heading: "2. Yüksek Doğruluk İçin İçerik Hazırlama Kuralları",
        body: "RAG kalitesi yüklenen metnin yapısıyla doğrudan ilişkilidir.",
        steps: [
          "Fiyat ve paket bilgilerini düz paragraf yerine 'Paket Adı: X | Fiyat: Y TL | Kapsam: Z' biçiminde net yazın.",
          "Güncelliğini yitiren eski fiyat listesi PDF'lerini mutlaka kaynak listesinden silin ki AI çelişkili bilgi vermesin.",
          "Her yükleme sonrası 'Sorgu Testi' kutusunda 3-4 kritik müşteri sorusu deneyerek doğru parçanın döndüğünü teyit edin."
        ]
      }
    ],
    troubleshooting: [
      { problem: "Web sitesi taraması boş içerik döndürüyor", cause: "Hedef site tamamen istemci taraflı (SPA/JavaScript) render ediliyor veya bot koruması (Cloudflare) arkasında.", solution: "İlgili sayfaların metnini PDF olarak kaydedip yükleyin veya Manuel SSS kartı olarak ekleyin." }
    ],
    relatedPages: ["ai-temsilcileri", "omnichannel-chatbot", "ortak-gelen-kutusu", "rapor-duygu-analizi"],
    relatedApis: ["GET /api/rag/sources", "POST /api/rag/crawl", "POST /api/rag/manual", "GET /api/rag/search"]
  },
  {
    id: "kural-ve-senaryo-editoru",
    number: "12",
    groupId: "yapay-zeka",
    category: "Yapay Zeka & Bilgi",
    title: "Kural & Senaryo Editörü (AI Davranış ve Yasaklı Kelimeler)",
    shortTitle: "Kural & Senaryo Editörü",
    menuPath: "Yapay Zeka & Bilgi → Kural & Senaryo Editörü",
    pbxRoute: "/?tab=kural-editoru",
    permissions: ["rule_editor:read", "rule_editor:write", "rule_editor:delete"],
    badge: "Guardrails • Eskalasyon",
    readMinutes: 7,
    summary:
      "Asistanların ve temsilcilerin görüşmelerde uyması gereken iş kurallarını, yasaklı kelimeleri ve belirli ifadeler geçtiğinde çalışacak yönlendirme aksiyonlarını belirler.",
    screenshots: [
      {
        src: "/screenshots/10-rule-editor.jpg",
        caption: "Kural & Senaryo Editörü — İş kuralları, yasaklı kelime filtresi ve otomatik eskalasyon koşulları",
        routeHint: "Yapay Zeka & Bilgi → Kural & Senaryo Editörü"
      }
    ],
    fieldTable: [
      { field: "Kural Adı & Öncelik", type: "Metin + Sayı", defaultVal: "Öncelik 1-100", required: true, description: "Kuralların değerlendirilme sırasını belirler." },
      { field: "Tetikleyici Koşul (Trigger)", type: "Anahtar Kelime / Niyet / Duygu", defaultVal: "İçerir (Contains)", required: true, description: "Örn: 'iptal', 'avukat', 'Tüketici Hakem Heyeti', 'yönetici' kelimeleri geçtiğinde." },
      { field: "Aksiyon (Action)", type: "Transfer / Uyarı / Kapat / Etiket", defaultVal: "Süpervizör Alarmı", required: true, description: "Kriz alarmı üretme, doğrudan İkna/VIP kuyruğuna aktarma veya KVKK ihlal günlüğüne kaydetme." },
      { field: "Yasaklı Kelimeler (Block Words)", type: "Kelime Listesi", defaultVal: "Tenant Bazlı", required: false, description: "AI'ın asla telaffuz etmeyeceği ve müşteri söylediğinde güvenlik/suistimal sayacını artıracak kelimeler." }
    ],
    sections: [
      {
        heading: "1. Kriz Eskalasyonu ve Uyumluluk (Compliance) Denetimi",
        body: "Burada tanımlanan her kural yalnızca canlı AI görüşmelerinde değil, aynı zamanda çağrı sonrası Senaryo Sadakati (Compliance) ve Müşteri Çile Noktaları raporlarında otomatik denetim ölçütü olarak kullanılır. Örneğin 'temsilci KVKK aydınlatmasını okumadan işlem yapmamalı' kuralı tüm görüşmelerde otomatik kontrol edilir."
      }
    ],
    troubleshooting: [
      { problem: "Eklediğim yeni kural aktif görüşmede tetiklenmiyor", cause: "Kural durumu 'Pasif' bırakılmış veya kaydedildikten sonra yeni çağrı beklenmemiş olabilir.", solution: "Kuralın sağındaki aktiflik anahtarının açık olduğunu doğrulayın; kurallar yeni başlayan çağrılarda anında devreye girer." }
    ],
    relatedPages: ["ai-temsilcileri", "omnichannel-chatbot", "rapor-duygu-analizi", "canli-cagri-izleme"],
    relatedApis: ["GET /api/v1/ai-agents", "GET /api/workspace/crisis-alerts"]
  },
  {
    id: "musteri-deneyimi-cx-voc",
    number: "13",
    groupId: "yapay-zeka",
    category: "Yapay Zeka & Bilgi",
    title: "Nornia CX / VoC Suite — Anket Stüdyosu, Kapalı Döngü Vaka (SLA), EX & İtibar Merkezi",
    shortTitle: "CX / VoC Suite",
    menuPath: "Yapay Zeka & Bilgi → CX / VoC Suite (6 Alt Sekme • Eklenti Lisans Modülü)",
    pbxRoute: "/?tab=musteri-deneyimi-cx-voc",
    permissions: ["cx_voc:read", "cx_voc:write", "cx_voc:delete"],
    badge: "Eklenti Lisans • NPS/CSAT/CES • Closed-Loop • EX • İtibar",
    readMinutes: 16,
    summary:
      "Nornia CX / VoC Suite, ayrı lisanslanabilir bir kurumsal eklenti modülü olarak santralinizin üzerine harici 3. parti VoC yazılımı kurma ihtiyacını ortadan kaldırır. Çok sorulu dallanan Web/SMS/WhatsApp anketleri (NPS/CSAT/CES), düşük puanlarda otomatik açılan SLA'lı Kapalı Döngü Vaka/Ticket yönetimi, 5 kişi gizlilik kalkanlı anonim Çalışan Deneyimi (EX/eNPS), Google/Meta/App Store/Webhook İtibar Merkezi ve AI Rakip Kıyaslama panosunu tek çatı altında sunar.",
    prerequisites: [
      "Lisans anahtarında `cx_voc` eklenti modülü (veya tam `*` kurumsal lisans) aktif olmalıdır.",
      "Rol ayarlarında ilgili yöneticilere `cx_voc:read`, `cx_voc:write` ve isteğe bağlı `cx_voc:delete` yetkileri tanımlanır.",
      "WhatsApp veya E-Posta üzerinden otomatik anket dağıtımı için ilgili kanal (WhatsApp Cloud API / SMTP) yapılandırılmış olmalıdır; kanal yoksa tek kullanımlık `/s/{token}` web bağlantısı her zaman üretilir."
    ],
    fieldTable: [
      { field: "VoC Genel Bakış Panosu", type: "NPS (-100/+100), CSAT, CES, eNPS, SLA", defaultVal: "Gerçek Zamanlı", required: false, description: "Tüm anket, vaka ve itibar yorumlarını tek ekranda birleştirerek gerçek NPS, CSAT, CES, eNPS, Kapalı Döngü Kapanma Oranı ve AI konu/duygu dağılımını gösterir." },
      { field: "Anket Stüdyosu & Dallanan Mantık", type: "NPS / CSAT / CES / Çoktan Seçmeli / Metin", defaultVal: "/s/{token} Kamu Sayfası", required: true, description: "Giriş gerektirmeyen mobil uyumlu `/s/{token}` sayfası. Örn. NPS ≤ 6 seçildiğinde 'Deneyiminizi olumsuz etkileyen ana konu hangisiydi?' sorusunu dinamik açar." },
      { field: "Düşük Puanda Otomatik Kapalı Döngü Vaka", type: "Ticket + Departman + SLA (saat)", defaultVal: "Aktif (4 saat SLA)", required: false, description: "NPS ≤ 6, CSAT ≤ 2 veya CES ≤ 2 yanıtı geldiğinde AI konu etiketine göre (Lojistik, Finans, Çağrı Merkezi, BT) ilgili departmana SLA geri sayımlı vaka otomatik açar." },
      { field: "Çalışan Deneyimi (EX / Anonim eNPS)", type: "Anonim Hash + Min. 5 Kişi Kalkanı", defaultVal: "Min. 5 Katılımcı", required: false, description: "Çalışan yanıtları kimliksiz saklanır; 5 kişiden az yanıt veren departmanların skorları gizlilik gereği otomatik maskelenir." },
      { field: "İtibar & Yorum Merkezi", type: "Google Maps / IG / FB / App & Play Store / Webhook", defaultVal: "AI Yanıt Önerisi + Vaka", required: false, description: "Resmi API veya Evrensel Webhook (`POST /api/public/cx/reputation-webhook/{source_id}`) üzerinden gelen tüm yorumları AI ile puanlar, nazik Türkçe yanıt önerir ve tek tıkla Ticket açar." },
      { field: "Rakip Kıyaslama (Competitive Intel)", type: "Özellik Bazlı 0–100 Matrisi", defaultVal: "6 İş Özelliği", required: false, description: "Kendi markanız ile rakiplerin Fiyat, Kargo, Müşteri Hizmetleri, Hız, Kalite ve Dijital alanlarındaki AI puanlarını ve rakiplerin zayıf noktalarını yan yana kıyaslar." }
    ],
    sections: [
      {
        heading: "1. Faz 1 — Dallanan Anket Stüdyosu ve Kapalı Döngü (Closed-Loop) Akışı",
        body: "Anket Stüdyosu'nda tek tıkla 3 hazır kurumsal şablon (Çağrı Sonu NPS+CSAT, Destek CES, Anonim Çalışan eNPS) yüklenebilir. Bir müşteri düşük puan verdiğinde sistem otomatik olarak departmana SLA'lı vaka açar; yetkili kişi vaka içinden tek tıkla müşteriyi geri arar, çözüm notunu girer ve müşteriye teyit anketi göndererek döngüyü kapatır.",
        steps: [
          "Sol menüden **Yapay Zeka & Bilgi → CX / VoC Suite** ekranını açın ve **Anket Stüdyosu** sekmesinden **Hazır Şablon Yükle** butonuna basın.",
          "İlgili anket kartında **Link / Gönder** butonuna tıklayarak tek kullanımlık `/s/{token}` bağlantısı üretin (isteğe bağlı olarak WhatsApp veya E-Posta ile anında gönderin).",
          "Düşük puanlı yanıtlar (NPS ≤ 6 veya CSAT ≤ 2) anında **Kapalı Döngü Vakalar** sekmesinde SLA geri sayımıyla listelenir.",
          "Vakayı açıp müşteriyi geri arayın, çözüm notunu girin ve **Çözümü Kaydet & Döngüyü Kapat** diyerek çözüm sonrası teyit anketini tetikleyin."
        ]
      },
      {
        heading: "2. Faz 2 — Anonim Çalışan Deneyimi (EX / eNPS) ve Gizlilik Kalkanı",
        body: "**Çalışan Deneyimi (EX)** sekmesi, aynı anket motorunu İK ve ekip liderleri için tam anonim modda çalıştırır. Departman seçip **Anonim Link Üret** dediğinizde her çalışan için tek kullanımlık benzersiz bağlantı oluşur; yanıtlar kullanıcı adından bağımsız tek yönlü hash ile kaydedilir ve minimum katılımcı eşiği (varsayılan 5 kişi) altındaki departmanlar otomatik maskelenir."
      },
      {
        heading: "3. Faz 3 — İtibar Merkezi, Evrensel Webhook ve Rakip Kıyaslama",
        body: "**İtibar & Yorum Merkezi** sekmesinden Google Haritalar, Instagram/Facebook Yorumlar, App Store/Google Play veya Şikayetvar/Pazar Yeri sağlayıcıları için **Evrensel Webhook** kaynağı oluşturabilirsiniz. Oluşan benzersiz URL ve `X-CX-Secret` anahtarıyla dış yorumlar anlık akar; AI her yoruma duygu, özellik puanı (0–100) ve hazır yanıt önerisi üretir. Rakip markalar için açılan kaynaklar **Rakip Kıyaslama** sekmesinde özellik bazlı matris olarak gösterilir.",
        codeBlock: {
          title: "Evrensel İtibar Webhook Örneği (POST /api/public/cx/reputation-webhook/{source_id})",
          code: `curl -X POST "https://app.nornia.com.tr/api/public/cx/reputation-webhook/1" \\
  -H "Content-Type: application/json" \\
  -H "X-CX-Secret: <KAYNAK_WEBHOOK_SECRET>" \\
  -d '{
    "author_name": "Ahmet Y.",
    "rating": 2,
    "review_text": "Kargo teslimatı çok gecikti ama müşteri hizmetleri temsilcisi ilgiliydi."
  }'`
        }
      }
    ],
    troubleshooting: [
      { problem: "Departman eNPS skoru 'Gizlilik Maskeli' görünüyor", cause: "Anonimlik kalkanı gereği ilgili departmandan minimum eşik (varsayılan 5 kişi) altında yanıt toplanmıştır.", solution: "En az 5 çalışan yanıt verdiğinde departman kırılımı otomatik olarak açılır; genel şirket eNPS skoru toplam yanıt üzerinden görünür." },
      { problem: "Sol menüde 'CX / VoC Suite' sekmesini göremiyorum", cause: "Lisans paketinde `cx_voc` eklentisi kapalıdır veya kullanıcının rolünde `cx_voc:read` yetkisi işaretli değildir.", solution: "Sistem Ayarları → Roller ekranından `cx_voc` izinlerini verin ve lisansınızda `cx_voc` modülünün aktif olduğunu doğrulayın." }
    ],
    relatedPages: ["ai-kalite-triyaj", "rapor-anket-csat", "rapor-duygu-analizi", "rapor-musteri-cile-noktalari"],
    relatedApis: [
      "GET /api/cx/overview",
      "GET /api/cx/surveys",
      "POST /api/cx/surveys/{survey_id}/send-invite",
      "GET /api/public/survey/{token}",
      "POST /api/public/survey/{token}/submit",
      "GET /api/cx/cases",
      "POST /api/cx/cases/{case_id}/close-loop",
      "GET /api/cx/ex/analytics",
      "POST /api/public/cx/reputation-webhook/{source_id}",
      "GET /api/cx/competitive/dashboard"
    ]
  }
];
