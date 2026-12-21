export const CHAPTERS_SANTRAL_A = [
  {
    id: "kullanicilar",
    number: "13",
    groupId: "santral",
    category: "Santral",
    title: "Kullanıcılar & Dahili Abone Yönetimi",
    shortTitle: "Kullanıcılar",
    menuPath: "Santral → Kullanıcılar",
    pbxRoute: "/?tab=kullanicilar",
    permissions: ["users:read", "users:write", "users:delete"],
    badge: "PJSIP • 3-Seviye Yönlendirme • 2FA • BLF",
    readMinutes: 15,
    summary:
      "Kullanıcı hesapları, dahili numaralar, telefon şifreleri, ses kaydı, çağrı yönlendirme, sesli posta, BLF tuşları ve 2FA güvenlik ayarlarının tamamını buradan yönetirsiniz.",
    screenshots: [
      {
        src: "/screenshots/11-users.jpg",
        caption: "Santral → Kullanıcılar — Çevrimiçi SIP LED durumları (IP adresi hover), rol rozetleri ve abone düzenleme ekranı",
        routeHint: "Santral → Kullanıcılar"
      }
    ],
    fieldTable: [
      { field: "Ad Soyad / Kullanıcı Adı / E-Posta", type: "Metin / Email", defaultVal: "Zorunlu", required: true, description: "Web arayüz girişi, AI isimle dahili transferi (directory_lookup) ve sesli posta e-posta bildirimleri için kullanılır." },
      { field: "Dahili Numara (Extension)", type: "Sayısal (3-5 hane)", defaultVal: "1000+", required: true, description: "Asterisk PJSIP endpoint adı. Otomatik benzersizlik ve Numara Planı aralık kontrolünden geçer." },
      { field: "SIP Kimlik & Güçlü SIP Parolası", type: "24-karakter rastgele", defaultVal: "Otomatik üretilir", required: true, description: "Masa telefonu ve mobil SIP kayıt bilgileri. Masa telefonu QR kodu veya Oto Provizyon ile cihaza otomatik gönderilir." },
      { field: "Rol (Role) & Abone Grubu", type: "Seçim", defaultVal: "Agent / Standart", required: true, description: "Kullanıcının ekran yetkilerini (Rol) ve hangi dış arama kurallarına erişeceğini (Abone Grubu) belirler." },
      { field: "Ses Kayıt Politikası", type: "Aktif / Pasif (AI / Standart)", defaultVal: "Yeni Kullanıcıda Varsayılan Aktif", required: false, description: "Özellikler sekmesinin en üstünde yer alır. AI lisanslı paketlerde çift kanal (RX/TX) kayıt + otomatik transkript/duygu/QA; Starter pakette standart MixMonitor WAV kaydı alınır." },
      { field: "2. Çağrı (Çağrı Bekletme & Meşgul Anonsu)", type: "Toggle (call_waiting)", defaultVal: "Aktif", required: false, description: "Açıkken abone görüşmedeyse arayana 'Aradığınız abone şu anda meşgul' anonsu ve 10 sn arayla çalma tonu dinletilir; aynı anda Web, Desktop, Mobil ve Masa Telefonuna 2. çağrı düşer. Kapalıyken doğrudan meşgul anonsu veya Meşgul Yönlendirmesi devreye girer." },
      { field: "Cevapsız Çağrı Bildirimi ('Sizi Kim Aradı?')", type: "E-Posta (Oto Doldurma) + Pro/Ent: WhatsApp", defaultVal: "Kullanıcı E-Postası Otomatik", required: false, description: "Kullanıcıya ulaşamayan (cevapsız/meşgul) dış ve/veya dahili çağrılar için anlık bildirim gönderilir. Kullanıcının sistemde kayıtlı e-posta adresi bildirim kutusuna otomatik yazılı gelir; kullanıcı bu ayarı kendi Profil Ayarlarından da yönetebilir (Starter pakette yalnızca E-Posta kanalı görünür)." },
      { field: "3 Seviyeli Çağrı Yönlendirme & Kişisel AI Sekreter", type: "Her Zaman / Meşgul / Cevapsız (+ AI Asistan)", defaultVal: "Zaman aşımı: 30 sn", required: false, description: "Her biri bağımsız aç/kapat (active), hedef tipi (Dahili / Çalma Grubu / Kuyruk / Dış GSM / Sesli Posta / Anons / AI Asistan — Not Al & İlet) ve çalma süresi (15–60 sn) destekler. 'AI Asistan (Not Al & İlet)' seçildiğinde asistan arayanın notunu alıp aboneye E-Posta, WhatsApp ve Panel bildirimiyle iletir." },
      { field: "Özellikler Sekmesi: Akıllı Mobil Aktarım (AI GSM) & Yönetici AI Sekreter (*90)", type: "Özellikler Sekmesi + AI Ses Profili", defaultVal: "Özellikler Sekmesinde", required: false, description: "Akıllı Mobil Aktarım (AI GSM) ve yalnızca yöneticiler tarafından açılabilen Yönetici AI Sekreter (*90) kartları Kullanıcı Düzenle → Özellikler sekmesi altında toplanmıştır; dış aramayı gerçekleştirecek AI Temsilci ses profili (Google Live / ElevenLabs) ve eşzamanlılık/meşgul korumaları buradan yönetilir." },
      { field: "Çalacak Cihazlar & SBC / Teams Paralel Çaldırma", type: "WebPhone / Masa Telefonu / Mobil / SBC (Teams)", defaultVal: "Çoklu Paralel Cihaz", required: false, description: "Dış hat tanımında 'SBC Entegrasyonu' açıldığında abone profilindeki çalacak cihazlar listesinde SBC/Teams seçeneği otomatik belirir; gelen çağrılar (kuyruk ve çalma grupları dahil) ofis cihazlarıyla eşzamanlı olarak Teams/SBC tarafında da çalar." },
      { field: "Abone Profilleri (*70)", type: "Ofis / Uzaktan / Dışarıda", defaultVal: "Ofis", required: false, description: "Her profil için ayrı yönlendirme ve DND kuralı tanımlanır; kullanıcı webden veya *70 ile tek tuşla profil değiştirebilir." },
      { field: "Patron-Sekreter (*74, Işıklı BLF & Aramalı VIP Seçici)", type: "Yönetici-Asistan Kalkanı + Canlı Arama Combobox", defaultVal: "Kapalı", required: false, description: "Aktifken patrona gelen aramalar önce sekretere düşer; yalnızca izinli VIP numaralar doğrudan patronu çaldırır. VIP doğrudan erişim alanında isim/dahili/GSM yazıldığında sistem kullanıcıları ve kurumsal rehber kayıtları anında aranıp seçilir; kayıtlı değilse manuel numara doğrudan eklenebilir. IP telefonuna 'Patron-Sekreter (BLF)' tuşu atandığında tek tuşla *74<patron_dahili> açılıp kapanır ve Kırmızı/Yeşil LED anlık senkronize olur." },
      { field: "Hot-Desking (*75 / *76)", type: "Boolean + PIN + Gece Sıfırlama", defaultVal: "auto_logout_midnight: true", required: false, description: "Ortak masadaki Yealink, Fanvil, Grandstream, Cisco SCCP veya chan_sip IP telefona PIN ile oturum açma (Cisco LCD durum mesajı destekli) ve gece yarısı otomatik çıkış seçeneği." },
      { field: "Sesli Posta (Voicemail *97)", type: "Aktif + PIN + E-Posta", defaultVal: "Kapalı", required: false, description: "Cevapsız aramaları sesli mesaja alır ve ses kaydını kullanıcının e-posta adresine WAV ekiyle yollar." },
      { field: "Kodek Önceliği", type: "alaw, ulaw, g722, opus, g729", defaultVal: "g722, alaw, ulaw", required: false, description: "HD ses (G.722/Opus) veya düşük bant genişliği (G.729) tercihi." },
      { field: "Masa Telefonu BLF & Softkey Tuşları", type: "Gerçek Cihaz Fotoğraflı Canlı Görsel Tasarımcı (56 Model)", defaultVal: "Oto Provizyon & Masa Telefonum Senkron", required: false, description: "Kullanıcının IP telefonunun gerçek ön cephe fotoğrafı ve canlı LCD ekranı üzerinde fiziksel DSS/BLF yan tuşlarını (Dahili BLF, Hızlı Arama, Çağrı Park, Patron-Sekreter Işıklı BLF *74<dahili>, DTMF vb.) ve F1–F4 alt tuşlarını görsel olarak programlar; Masa Telefonum sekmesiyle çift yönlü senkron çalışır." },
      { field: "2FA & Oturum Zaman Aşımı", type: "E-Posta / Google Auth / Microsoft Auth (+ Pro/Ent: WhatsApp)", defaultVal: "Nornia Markalı TOTP", required: false, description: "Tek yöntem veya 2 aşamalı zorunlu/esnek (VE/VEYA) 2FA doğrulaması. İlk girişte QR kurulumu tamamlandığında oturum çerezi ve WebPhone kaydı otomatik başlar. Starter pakette WhatsApp 2FA seçeneği gizlenir." }
    ],
    sections: [
      {
        heading: "1. Canlı Kayıt (Presence) LED Göstergesi ve IP Takibi",
        body: "Kullanıcı tablosundaki durum ışığı Asterisk AMI ContactStatus olaylarından ve WebPhone kayıt bildirimlerinden beslenir. Yeşil LED üzerine fareyle geldiğinizde cihaz tipi ve istemcinin gerçek IP adresi görünür (örn. 'Web Phone Bağlı (78.189.210.15)' veya 'Yealink T46U (192.168.1.44)')."
      },
      {
        heading: "2. Cisco Enterprise (78xx/79xx/88xx/89xx) ve Uzak Erişim (Nornia SIP Edge)",
        body: "Kullanıcı kartındaki Cihaz & Uzak Erişim bölümünde standart UDP/TCP 5060 yanı sıra Cisco Enterprise telefonlar için TCP 5160 (UseCallManager/BLF uyumlu) ve şube dışı uzak çalışanlar için Nornia SIP Edge (<alt-alan>.nornia.com.tr:5060/5160) bağlantı bilgileri otomatik üretilir."
      },
      {
        heading: "3. Boss–Admin (Patron–Sekreter) Tek Tuş Işıklı BLF Kısayol Senkronizasyonu",
        body: "Yönetici veya asistanın fiziksel masa telefonunda 'Patron-Sekreter (BLF)' tipi bir DSS/Line tuşu tanımlandığında, Nornia ilgili telefonun provizyon şablonuna *74<patron_dahili> BLF aboneliğini yazar ve Asterisk çekirdeğinde exten => *74<ext>,hint,Custom:BS_<ext> durum ipucunu oluşturur. Yönetici veya asistan tuşa bastığında (ya da web panelden/Runa'dan durumu değiştirdiğinde) backend anında Asterisk DEVICE_STATE(Custom:BS_<ext>) durumunu INUSE (Kırmızı LED — Kalkan Aktif) veya NOT_INUSE (Yeşil LED — Normal Mod) olarak günceller; hem yöneticinin hem asistanın telefon ışıkları milisaniyeler içinde birlikte renk değiştirir."
      },
      {
        heading: "4. CSV ile Toplu Kullanıcı İçe Aktarma ve PJSIP Senkronizasyonu",
        body: "Yeni kullanıcı kaydedildiğinde veya güncellendiğinde Nornia /etc/asterisk/pjsip_custom.conf dosyasını otomatik yeniler ve 'pjsip reload' uygular. Mevcut aktif görüşmeler kesilmez."
      }
    ],
    troubleshooting: [
      { problem: "Dahiliye gelen çağrılar GSM yönlendirmesine düşmüyor", cause: "Yönlendirme kuralı 'Pasif' kalmış veya kullanıcıya bağlı giden arama kuralı/CallerID tanımlı değil.", solution: "Kullanıcı kartında 'Cevapsız' veya 'Meşgul' anahtarını aktif edin, hedef numaranın başına 0 ekleyip kaydedin." },
      { problem: "IP telefon '401 Unauthorized' hatası alıyor", cause: "SIP kullanıcı adı/şifresi hatalı girilmiş veya Fail2Ban yanlış şifre yüzünden IP'yi engellemiş.", solution: "Kullanıcı kartından SIP bilgilerini teyit edin; Güvenlik Kalkanı menüsünden telefonun IP adresinin engelli olmadığını kontrol edin." }
    ],
    relatedPages: ["oto-provizyon", "zil-sesi-profilleri", "abone-grubu", "toplu-konfigurasyon", "roller-kvkk-ve-ldap"],
    relatedApis: ["GET /api/v1/extensions", "POST /api/v1/extensions", "PUT /api/v1/extensions/{extension}", "DELETE /api/v1/extensions/{extension}"]
  },
  {
    id: "anons-yonetimi",
    number: "14",
    groupId: "santral",
    category: "Santral",
    title: "Anons Yönetimi & Yapay Zeka Seslendirme (TTS)",
    shortTitle: "Anons Yönetimi",
    menuPath: "Santral → Anons Yönetimi",
    pbxRoute: "/?tab=anonslar",
    permissions: ["announcements:read", "announcements:write", "announcements:delete"],
    badge: "WAV/MP3 • AI TTS • MOH",
    readMinutes: 7,
    summary:
      "Karşılama, mesai dışı, KVKK, kuyruk bekleme anonsları ve bekleme müziklerini yükleyebilir ya da yazıyı doğrudan doğal Türkçe sese dönüştürebilirsiniz.",
    screenshots: [
      {
        src: "/screenshots/12-announcements.jpg",
        caption: "Anons Yönetimi — Stüdyo Dalga Formlu satır içi ses oynatıcısı, AI TTS stüdyosu ve Bekleme Müziği (MOH) seçimi",
        routeHint: "Santral → Anons Yönetimi"
      }
    ],
    fieldTable: [
      { field: "Anons Adı & Kategori", type: "Metin + Tip", defaultVal: "IVR / Mesai Dışı / Kuyruk / MOH", required: true, description: "Arama Akışı (CallFlow) ve ACD Kuyruk seçim listelerinde görünecek açıklayıcı ad." },
      { field: "Ses Dosyası Yükleme", type: "WAV / MP3 / OGG", defaultVal: "Otomatik 8kHz Mono PCM WAV", required: false, description: "Yüklenen dosya FFmpeg ile Asterisk'in sıfır gecikmeyle çalabildiği 8000 Hz 16-bit Mono WAV formatına otomatik dönüştürülür." },
      { field: "AI Metinden Sese (TTS) Üretici", type: "4 Motor: Local TTS / Edge / Gemini / ElevenLabs", defaultVal: "AI Görev Yönlendirme ile Senkron", required: false, description: "Metni yazıp yerel veya bulut ses motoruyla saniyeler içinde stüdyo anonsu üretir. Yeni anons açıldığında AI Görev & Model Yönlendirme'deki varsayılan motor (ör. Local TTS veya Edge Neural) otomatik seçili gelir." },
      { field: "Local TTS (Yerel CPU Türkçe)", type: "Çevrimdışı 48 kHz • 7 Stil • 0 Token", defaultVal: "local-tr-neutral", required: false, description: "İnternet veya API anahtarı gerektirmeden sunucu CPU'sunda çalışan yerel Türkçe kadın ses modeli (~34 MB; Ahenk Cep tabanlı, CC-BY-4.0). Dahili trnorm motoruyla saat, tarih, telefon numarası ve ekleri doğru telaffuz eder; Nötr, Sakin, Neşeli, Empatik, Üzgün, Vurgulu ve Şaşırmış stillerini destekler." },
      { field: "Stüdyo Dalga Formlu Satır İçi Önizleme & İndirme", type: "Inline Studio Waveform Player", defaultVal: "WebPhone Sesli Posta ile Aynı", required: false, description: "Her anons satırında gerçek WAV ses dalgası çubuğu, tıklayarak istenen saniyeye atlama, hız/ses kontrolü ve tek tık indirme sunan modern Stüdyo Dalga oynatıcısı yer alır." },
      { field: "Bekleme Müziği (MOH) Ataması", type: "Toggle / Sınıf", defaultVal: "default", required: false, description: "Yüklenen müzik dosyasını santral genelinde veya belirli kuyruklarda bekleme müziği olarak etkinleştirir." }
    ],
    sections: [
      {
        heading: "1. Asterisk Format Dönüşümü ve Otomatik Sağlık Onarımı",
        body: "Asterisk telefon hatlarında yüksek örnekleme hızlı stereo MP3 veya 48 kHz WAV dosyalarını doğrudan çalamaz. Nornia her yüklenen veya TTS (Local TTS, Microsoft Edge Neural, Google Gemini, ElevenLabs) ile üretilen anonsu otomatik olarak /var/spool/asterisk/monitor ve /var/lib/asterisk/sounds/custom dizinlerine 8kHz 16-bit Mono WAV olarak dönüştürür ve senkronize eder."
      },
      {
        heading: "2. Local TTS (Yerel CPU) ile Sıfır İnternet / Sıfır Token Anons Üretimi",
        body: "KVKK/air-gapped ortamlarda veya dış TTS API maliyeti olmadan karşılama anonsu üretmek için Seslendirme Motoru olarak 'Local TTS (Yerel CPU • Çevrimdışı • 0 Token)' seçebilirsiniz. Anons tek seferde sentezlenip diske kaydedildiği için canlı çağrılar sırasında ek CPU yükü oluşturmaz.",
        steps: [
          "Sunucuda Local TTS henüz kurulu değilse tek komutla kurun: `cd /opt/ai-project && sudo bash scripts/install_ahenk_tts.sh && pm2 restart aida-backend` (yeni çevrimiçi ve ISO kurulumlarında hazır gelir).",
          "Anons Yönetimi → Yeni Anons Ekle → Yapay Zeka Seslendirme (TTS) sekmesine geçin ve motor olarak 'Local TTS' seçin.",
          "Kurumsal stile uygun ses modunu (örn. Nötr / Kurumsal veya Sakin / Yumuşak) belirleyip 'Sesi Dinle / Ön İzle' ile kontrol ettikten sonra kaydedin."
        ]
      },
      {
        heading: "3. Örnek Kurumsal KVKK & Karşılama Anons Metni",
        body: "AI TTS stüdyosunda aşağıdaki profesyonel kalıbı doğrudan kullanabilirsiniz:",
        codeBlock: {
          title: "Örnek Türkçe Karşılama & KVKK Metni",
          lang: "text",
          code: `Merhaba, Nornia Teknoloji müşteri hizmetlerine hoş geldiniz.
Hizmet kalitemizi artırmak ve 6698 sayılı KVKK kapsamında güvenliğiniz için görüşmelerimiz kayıt altına alınmaktadır.
Satış ve yeni abonelik için 1'i, Teknik Destek için 2'yi, Muhasebe için 3'ü tuşlayınız.
Operatöre bağlanmak için lütfen bekleyiniz.`
        }
      }
    ],
    troubleshooting: [
      { problem: "Arama akışında seçtiğim anons çalmıyor, sessizlik oluyor", cause: "Yüklenen dosya bozuk veya 0 byte olabilir.", solution: "Anons Yönetimi listesinden 'Dinle' butonuyla dosyayı tarayıcıda test edin; çalmıyorsa yeniden yükleyin veya TTS ile tekrar üretin." }
    ],
    relatedPages: ["arama-akis-yonetimi", "acd-kuyruk", "mesai-ve-resmi-tatiller"],
    relatedApis: ["GET /api/v1/announcements"]
  },
  {
    id: "acd-kuyruk",
    number: "15",
    groupId: "santral",
    category: "Santral",
    title: "ACD Kuyruk Yönetimi (Çağrı Dağıtım, SLA, RONA & Anket)",
    shortTitle: "ACD Kuyruk",
    menuPath: "Santral → ACD Kuyruk",
    pbxRoute: "/?tab=kuyruklar",
    permissions: ["queues:read", "queues:write", "queues:delete"],
    badge: "5 Dağıtım Stratejisi • AI Slot Havuzu (1–100) • Penalty • RONA • CSAT",
    readMinutes: 17,
    summary:
      "Gelen çağrıları temsilcilere belirlediğiniz kurallara göre dağıtır; bekleme anonsu, RONA, ACW süresi, kısa bekleyen çağrı eşiği, mola kotası ve çağrı sonrası anket ayarlarını içerir.",
    screenshots: [
      {
        src: "/screenshots/13-acd-queues.jpg",
        caption: "ACD Kuyruk Yönetimi — Kuyruk listesi, üye sayısı, çalma stratejisi, otomatik logout ve anket ayarları",
        routeHint: "Santral → ACD Kuyruk"
      }
    ],
    fieldTable: [
      { field: "Kuyruk Adı & Numarası", type: "Metin + Dahili (2000+/6000+)", defaultVal: "2000", required: true, description: "İç aramalardan ve Arama Akışından yönlendirilecek benzersiz kuyruk numarası." },
      { field: "Çalma Stratejisi (Strategy)", type: "ringall / rrmemory / leastrecent / fewestcalls / random", defaultVal: "rrmemory", required: true, description: "Tümünü Çaldır (ringall), Sıralı Hafızalı (rrmemory), En Son Çağrı Alan (leastrecent), En Az Çağrı Yanıtlayan (fewestcalls) ve Rastgele (random). Aşağıdaki 'Çağrı Dağıtım Stratejileri ve Çalışma Mantığı' bölümünde her birinin adım adım işleyişi ve kullanım senaryosu detaylandırılmıştır." },
      { field: "Temsilci Çalma Süresi (Timeout)", type: "Saniye", defaultVal: "20 sn", required: true, description: "Bir temsilci telefonu kaç saniye açmazsa çağrının sıradaki temsilciye geçeceği." },
      { field: "Maksimum Kuyruk Bekleme & Taşma (Failover)", type: "Saniye + Hedef", defaultVal: "120 sn → AI / Voicemail", required: false, description: "Müşteri kuyrukta bu süreden fazla beklerse başka kuyruğa, AI Asistana veya Sesli Postaya otomatik taşar." },
      { field: "Wrap-Up / ACW Süresi, Akıllı ACW & Zorunlu Sonuç Kodu", type: "Saniye + Hareketsizlik (5–60 sn) + Tavan (15–300 sn) + ACW Kilidi", defaultVal: "5–10 sn • Akıllı ACW Açık • Zorunlu Kod Opsiyonel", required: false, description: "Görüşme kapandıktan sonra temsilcinin not girmesi için tanınan süre. Akıllı ACW açıkken temsilci not yazıyor, sesle dikte ediyor veya AI Not üretiyorsa ACW sayacı otomatik tutulur ve yeni kuyruk çağrısı bağlanmaz. 'Sonuç Kodu Seçimini Zorunlu Tut' açıldığında temsilci bir sonuç kodu seçmeden ACW ekranını kapatamaz; 'Tekrar Aranacak' seçtiğinde tarih/saatli geri arama planlayabilir." },
      { field: "RONA (Ring On No Answer) & Kuyruk Yöneticisine Bildir", type: "Aktif + Limit + E-Posta / WhatsApp", defaultVal: "2 cevapsız → Oto Pause", required: false, description: "Masa başında olmayan ve çağrıyı açmayan temsilciyi otomatik molaya alarak müşterilerin boş telefonda beklemesini engeller. 'Kuyruk Yöneticisine Bildir' açıldığında E-Posta ve/veya WhatsApp üzerinden otomatik molaya düşen temsilci (Ad Soyad / Dahili), arayan numara, çağrının kaçıncı saniyesinde düştüğü ve düşüş nedeni bilgisi anlık gönderilir." },
      { field: "Sıra & Tahmini Bekleme Anonsu", type: "Periyot (sn)", defaultVal: "60 sn", required: false, description: "'Şu an sırada 2. kişisiniz' anonsunu belirlenen aralıkta müşteriye dinletir." },
      { field: "Eşzamanlı Mola Kotası & Onay", type: "Maks. Kişi", defaultVal: "Opsiyonel", required: false, description: "Aynı anda kuyruktan en fazla kaç kişinin molada olabileceğini sınırlar; limit doluysa Süpervizör onayına düşürür." },
      { field: "Otomatik Çıkış (Auto-Logout)", type: "Gece Yarısı / Özel Saat", defaultVal: "18:00 / 00:00", required: false, description: "Mesai bitiminde (örn. 18:00) kuyrukta açık unutulan temsilcileri otomatik logout eder." },
      { field: "Çağrı Sonrası Memnuniyet Anketi (CSAT)", type: "1-5 DTMF + Çoklu Soru", defaultVal: "Kapalı", required: false, description: "Temsilci telefonu kapattığında müşteriyi otomatik sesli ankete aktarır; 1–5 arası tuşlamalar Anket Raporu'na işlenir." },
      { field: "Yapışkan Temsilci (Sticky Agent Routing)", type: "Toggle + Dakika Penceresi", defaultVal: "Opsiyonel (örn. 60 dk)", required: false, description: "Belirlenen dakika penceresi içinde tekrar arayan müşteriyi, daha önce görüştüğü temsilci müsaitse doğrudan aynı temsilciye yönlendirir." },
      { field: "Zil Sesi Profili (Distinctive Ring / Alert-Info)", type: "Varsayılan / İç / Dış / VIP / Kuyruk / Acil", defaultVal: "Varsayılan (Otomatik)", required: false, description: "Bu kuyruktan temsilciye düşen çağrılarda masa telefonlarının (Yealink, Fanvil, Grandstream, Cisco) ve WebPhone/Runa'nın farklı bir zil sesiyle çalmasını sağlar." },
      { field: "Kuyruk Üyeleri, AI Slot Havuzu & Öncelik Seviyesi (Penalty)", type: "İnsan Dahili + Abone Grubu + AI Temsilci (1–100 Kanal) + Seviye 1–10", defaultVal: "Seviye 1 (Penalty 0)", required: true, description: "Kuyruğa hem insan dahilileri/abone grupları hem de Yapay Zeka Temsilcileri üye olarak eklenebilir. AI temsilcilerde 'Üye Tipi' yerine Eşzamanlı Yanıtlama (1–100 Kanal/Slot) sayısı seçilir. Öncelik Seviyesi 1 (Penalty 0) en yüksek öncelikli birinci hat ekibidir; herkes meşgul veya tüm AI slotları doluyken Seviye 2–10 (Penalty 1–9) yedek ekipler sırayla devreye girer." }
    ],
    sections: [
      {
        heading: "1. Çağrı Dağıtım Stratejileri ve Adım Adım Çalışma Mantığı (5 Strateji)",
        body: "ACD kuyruğuna düşen her çağrı, önce en yüksek Öncelik Seviyesine (en düşük Penalty) sahip müsait temsilciler arasından seçilen stratejiye göre dağıtılır. Panelde sunulan 5 dağıtım stratejisinin çalışma mantığı, örnek akışı ve önerilen kullanım alanları aşağıdadır:",
        codeBlock: {
          title: "Nornia ACD Kuyruk — 5 Çağrı Dağıtım Stratejisi Karşılaştırma & Çalışma Rehberi",
          lang: "text",
          code: `Örnek Kuyruk Üyeleri: [1001 Ahmet, 1002 Ayşe, 1003 Mehmet] | Çalma Süresi (Timeout): 20 sn

1) Sıralı Hafızalı — rrmemory (Round Robin Memory)  [ÖNERİLEN / VARSAYILAN]
   • Nasıl Çalışır: Kuyruk, bir önceki çağrının son olarak hangi temsilcide çaldığını hafızasında tutar.
     Yeni çağrı geldiğinde kaldığı yerden bir sonraki müsait temsilciyle başlar; 20 sn açılmazsa sıradakine geçer.
   • Örnek Akış  : 1. Çağrı → 1001 açtı. 2. Çağrı → 1002'den başlar. 3. Çağrı → 1003'ten başlar.
   • En Uygun    : Standart müşteri hizmetleri, satış ve teknik destek ekipleri (en dengeli ve öngörülebilir dağıtım).

2) Tümünü Çaldır — ringall
   • Nasıl Çalışır: Aynı Penalty seviyesindeki tüm müsait temsilcilerin telefonları aynı anda çalar.
     Ahizeyi ilk kaldıran görüşmeyi alır; diğer telefonlarda çalma anında durur.
   • Örnek Akış  : 1. Çağrı → 1001, 1002 ve 1003 eşzamanlı çalar; 1002 açınca 1001 ve 1003 susar.
   • En Uygun    : 2–5 kişilik küçük ekipler, resepsiyon, VIP hızlı yanıt hatları (en düşük ilk yanıt süresi).
   • Dikkat      : 10+ kişilik açık ofislerde gürültü ve aynı anda çoklu ekran pop-up'ı yaratabilir.

3) En Son Çağrı Alan (En Uzun Süredir Boşta) — leastrecent
   • Nasıl Çalışır: Asterisk her temsilcinin en son ne zaman çağrı bitirdiğini takip eder ve en uzun süredir
     boşta bekleyen (en eski görüşme saatine sahip) temsilciyi ilk sırada çaldırır.
   • Örnek Akış  : 1001 (10 dk önce), 1002 (2 dk önce), 1003 (15 dk önce) çağrı bitirdiyse → önce 1003 çalar.
   • En Uygun    : Çağrı sürelerinin çok değişken olduğu destek masaları (uzun görüşme yapan kişi yeni çağrı öncesi dinlenir).

4) En Az Çağrı Yanıtlayan — fewestcalls
   • Nasıl Çalışır: Kuyruk oturumu boyunca toplamda en az sayıda tamamlanmış çağrı yanıtlayan temsilciyi seçer.
     Temsilci açmazsa (timeout) ikinci en az çağrı yanıtlayana geçer.
   • Örnek Akış  : Gün içi sayaçlar 1001: 18, 1002: 12, 1003: 15 çağrı ise → önce 1002 çalar.
   • En Uygun    : Adet bazlı prim / KPI ile çalışan satış ve çağrı merkezi ekipleri.
   • Dikkat      : Vardiyaya öğleden sonra katılan yeni bir temsilci sayaçta 0 olduğu için ilk başta arka arkaya çağrı alabilir.

5) Rastgele — random
   • Nasıl Çalışır: Müsait temsilciler arasından her çağrıda tamamen rastgele bir temsilci seçer; açmazsa
     kalan müsaitler arasından yine rastgele devam eder.
   • Örnek Akış  : Her gelen çağrıda 1001 / 1002 / 1003 eşit olasılıkla seçilir.
   • En Uygun    : Sıra tahmini veya seçici yanıtlama (cherry-picking) yapılmasının istenmediği eşit yetkinlikteki büyük havuzlar.`
        }
      },
      {
        heading: "2. Stratejilerin Penalty, Timeout, Dinamik/Akıllı ACW & RONA ile Etkileşimi",
        body: "Hangi dağıtım stratejisi seçilirse seçilsin Asterisk kuyruk motoru şu kuralları sırasıyla uygular: (1) Önce Penalty (Öncelik) Filtresi: Penalty=0 (1. seviye) ekibinde en az bir müsait temsilci varsa strateji yalnızca Penalty=0 içinde çalışır; Penalty=1 (yedek/kıdemli ekip) yalnızca Penalty=0'daki herkes meşgul, molada veya çevrimdışıyken devreye girer. (2) Timeout & Yeniden Deneme: Seçilen temsilci belirlenen 'Temsilci Çalma Süresi' (örn. 20 sn) içinde açmazsa çağrı stratejiye göre bir sonraki müsait temsilciye geçer. (3) Dinamik / Akıllı Wrap-Up (ACW): Görüşmesini yeni bitiren temsilci ACW süresi dolana kadar (ve Akıllı ACW açıksa not yazma/dikte bitene veya hareketsizlik/tavan süresine ulaşana kadar) Asterisk QueuePause ile strateji tarafından atlanır; 'Notu Kaydet' basıldığında anında Müsait olur. Kuyruğa login olmayan dinamik üyeler ise kesinlikle çaldırılmaz. (4) RONA: Üst üste belirlenen limit kadar çağrıyı açmayan temsilci otomatik molaya alınarak müşterinin boş telefonda beklemesi önlenir."
      },
      {
        heading: "3. Kuyruk İçi Eşzamanlı Slot Limitli Yapay Zeka Temsilci Havuzu (1–100 Kanal)",
        body: "Üniversite tercih dönemleri, kampanya günleri veya yoğun çağrı merkezi operasyonlarında AI Temsilciyi doğrudan ACD Kuyruk içine üye olarak ekleyip aynı anda kaç çağrıyı yanıtlayabileceğini (1–100 Eşzamanlı Kanal / Slot) sınırlayabilirsiniz. AI temsilciler kendileri login/logout yapmadığı için üye kartında Dinamik/Statik yerine 'Eşzamanlı Yanıtlama (Kanal)' kutusu görünür. Örneğin Google AI Studio Tier 1 kullanan bir kurumda AI Temsilciye 35 Kanal atandığında, Asterisk [ai_queue_pool] + [ai_queue_hints] üzerinden 35 sanal AI slotu oluşturur; 35/35 dolduğunda 36.–200. arayanlar hata veya meşgul tonu almadan bekleme müziği ve 'Şu an sırada X. kişisiniz' anonsuyla kuyrukta bekler ve bir görüşme bittiği anda boşalan slota otomatik bağlanır. Öncelik Seviyesi (Seviye 1–10 → Penalty 0–9) ile 'Önce 35 AI Slotu, gerekirse İnsan Danışmanlar' veya 'Önce İnsanlar, hepsi meşgulken AI Slotları' hibrit kurgusu da kurulabilir."
      },
      {
        heading: "4. Çok Katmanlı Destek (Penalty / Tiered Routing) Tasarımı",
        body: "Örneğin Teknik Destek (2001) kuyruğunda 1. Seviye uzmanlara Öncelik 1 (Penalty=0), kıdemli 2. Seviye mühendislere Öncelik 2 (Penalty=1) atayabilirsiniz. Normal trafikte sadece 1. Seviye ekip çalar; tüm 1. Seviye temsilciler meşgul olduğunda çağrılar otomatik olarak 2. Seviye mühendislere taşar."
      },
      {
        heading: "5. Asterisk queues_custom.conf Senkronizasyonu & Paket Kapsamı",
        body: "Kuyruk kaydedildiğinde /etc/asterisk/queues_custom.conf (ve AI slotu varsa /etc/asterisk/extensions_custom.conf [ai_queue_hints]) otomatik yazılır ve 'queue reload all' çalıştırılır. ACD Kuyruk modülü Professional ve Enterprise paketlerine dahildir; Starter IP Santral paketinde grup çaldırma işlemleri için Çalma Grupları (Ring Groups) kullanılır."
      }
    ],
    troubleshooting: [
      { problem: "Kuyrukta bekleyen çağrı var ama müsait temsilcinin telefonu çalmıyor", cause: "Temsilci molada (Paused), Wrap-Up süresinde veya SIP cihazı kayıtlı değil.", solution: "Canlı Çağrı İzleme veya Temsilci Panelinden temsilcinin 'Müsait' olduğunu ve SIP kaydının yeşil olduğunu doğrulayın." }
    ],
    relatedPages: ["calma-gruplari", "zil-sesi-profilleri", "canli-izleme-paneli", "rapor-kuyruk-sla", "arama-akis-yonetimi"],
    relatedApis: ["GET /api/v1/queues", "POST /api/v1/queues", "PUT /api/v1/queues/{queue_id}", "DELETE /api/v1/queues/{queue_id}"]
  },
  {
    id: "calma-gruplari",
    number: "16",
    groupId: "santral",
    category: "Santral",
    title: "Çalma Grupları (Ring Groups — Eş Zamanlı, Sıralı & Dairesel Dağıtım)",
    shortTitle: "Çalma Grupları",
    menuPath: "IP Santral (PBX) → Çalma Grupları",
    pbxRoute: "/?tab=calma-gruplari",
    permissions: ["ring_groups:read", "ring_groups:write", "ring_groups:delete"],
    badge: "Starter Dahil • Dairesel (Round-Robin) • Eş Zamanlı • Failover",
    readMinutes: 9,
    summary:
      "Çağrı merkezi kuyruğu kurmadan Satış, Muhasebe veya Resepsiyon gibi ofis gruplarını tek numara altında toplamanızı ve belirlediğiniz sırada çaldırmanızı sağlar.",
    screenshots: [
      { src: "/screenshots/calma-gruplari.jpg", caption: "Çalma Grupları — Eş zamanlı (Hepsi Birlikte), sıralı (Hunt) ve dairesel dağıtım stratejili grup listesi", routeHint: "IP Santral (PBX) → Çalma Grupları" },
      { src: "/screenshots/tabs/modals/ring-group-edit.jpg", caption: "Çalma Grubu Düzenle — Kuyruk ekranıyla birebir uyumlu avatarlı üye seçimi ve Abone Gruplarına göre hızlı ekleme", routeHint: "IP Santral (PBX) → Çalma Grupları → Düzenle" }
    ],
    fieldTable: [
      { field: "Grup Adı & Grup Numarası", type: "Metin + Dahili (600+)", defaultVal: "600, 601...", required: true, description: "İç dahililerden aranabilen veya dış hat / IVR yönlendirmesi yapılabilen benzersiz çalma grubu numarası." },
      { field: "Çalma Stratejisi", type: "Hepsi Birlikte (ringall) / Dairesel (roundrobin) / Sıralı (hunt) / Hafızalı Sıralı (memoryhunt)", defaultVal: "ringall", required: true, description: "Hepsi Birlikte (ringall): Gruptaki tüm dahililer aynı anda çalar. Dairesel (roundrobin): Bir önceki çağrıda kaldığı aboneden devam ederek tek tek adil dağıtır. Sıralı (hunt): Her çağrıda 1. sıradan başlayarak tek tek sırayla çaldırır. Hafızalı Sıralı (memoryhunt): Önce 1. üyeyi, açılmazsa 1+2'yi, sonra 1+2+3'ü kümülatif ekleyerek çaldırır." },
      { field: "Üye Dahililer & Abone Grupları (Avatarlı Seçici)", type: "Kuyruk ile Aynı Çift Listeli Seçici", defaultVal: "Sayısal Dahililer + Abone Grupları", required: true, description: "Gruba dahil edilecek aktif aboneler profil avatarlarıyla birlikte listelenir; istenirse tanımlı Abone Grupları tek tıkla topluca çalma grubuna dahil edilebilir. Sistem yöneticisi (admin) hesabı seçim listesinden otomatik çıkarılır." },
      { field: "Üye / Toplam Çalma Süresi (Timeout)", type: "Saniye", defaultVal: "20 sn", required: true, description: "Sıralı/Dairesel stratejide her üyenin çalma süresi; Eş Zamanlı stratejide grubun toplam çalma süresi." },
      { field: "Zil Sesi Profili (Distinctive Ring / Alert-Info)", type: "Varsayılan / İç / Dış / VIP / Kuyruk / Acil", defaultVal: "Varsayılan (Otomatik)", required: false, description: "Çalma grubu üzerinden gelen çağrılarda grup üyelerinin IP telefonlarında ve WebPhone/Runa'da özel bir zil sesi (Alert-Info) çalmasını sağlar." },
      { field: "Cevapsız Kalırsa Hedef (Failover)", type: "Dahili / Başka Çalma Grubu / Sesli Posta / Harici GSM / Anons", defaultVal: "Opsiyonel", required: false, description: "Gruptan kimse yanıt vermediğinde veya tüm üyeler meşgul/çevrimdışı olduğunda çağrının otomatik aktarılacağı yedek hedef." }
    ],
    sections: [
      {
        heading: "1. Çalma Grubu ile ACD Kuyruk Arasındaki Fark",
        body: "Çalma Grupları (Starter IP Santral): Abonelerin oturum açmasına (Login/Logout) veya mola yönetimine ihtiyaç duymaz; ofis telefonlarını doğrudan Eş Zamanlı, Sıralı veya Dairesel stratejiyle çaldırır. ACD Kuyruklar (Professional+): Müşteri bekleme müziği, sıra anonsu, SLA, RONA, mola kotası ve Wallboard izleme gereken çağrı merkezi operasyonları içindir."
      },
      {
        heading: "2. Çalma Grubu Performans Raporu Entegrasyonu",
        body: "Her çalma grubuna düşen gelen, cevaplanan ve cevapsız çağrı adetleri ile üye bazlı yanıtlama dağılımı Raporlar & Analiz → Çalma Grubu Performansı ekranında otomatik olarak izlenir."
      }
    ],
    troubleshooting: [
      { problem: "Çalma grubundaki bir üyenin telefonu çalmıyor", cause: "Üyenin SIP/WebPhone cihazı çevrimdışı, DND aktif veya 2. çağrı bekletme kapalıyken başka görüşmede olabilir.", solution: "Kullanıcılar ekranından ilgili dahilinin yeşil (Çevrimiçi) olduğunu ve DND modunun kapalı olduğunu doğrulayın." }
    ],
    relatedPages: ["rapor-calma-grubu", "zil-sesi-profilleri", "acd-kuyruk", "arama-akis-yonetimi", "gelen-arama-kurali"],
    relatedApis: ["GET /api/settings/ring-groups", "POST /api/settings/ring-groups", "GET /api/reports/ring-groups"]
  },
  {
    id: "oto-provizyon",
    number: "16",
    groupId: "santral",
    category: "Santral",
    title: "Oto Provizyon & IP Telefon Otomatik Kurulumu",
    shortTitle: "Oto Provizyon",
    menuPath: "Santral → Oto Provizyon",
    pbxRoute: "/?tab=otomatik-kurulum",
    permissions: ["autoprovision:read", "autoprovision:write", "autoprovision:delete"],
    badge: "Yealink • Grandstream • Fanvil • Cisco SIP & SCCP (56+ Model) • 2000 Telefon",
    readMinutes: 13,
    summary:
      "Yealink, Grandstream, Fanvil ve Cisco masa telefonlarını MAC adresiyle eşleştirip tek tek ayar yapmadan otomatik olarak yapılandırmanızı sağlar.",
    screenshots: [
      {
        src: "/screenshots/14-autoprovision.jpg",
        caption: "Oto Provizyon — Gerçek cihaz görselleriyle kayıtlı IP telefonlar, MAC eşleştirmeleri, LAN/WAN modu ve tek tıkla uzaktan yeniden yapılandırma",
        routeHint: "Santral → Oto Provizyon"
      },
      {
        src: "/screenshots/tabs/deep/autoprovision-firmware.jpg",
        caption: "Oto Provizyon → Firmware Yönetimi — Merkezi IP telefon yazılım deposu ve aktif çağrı korumalı uzaktan güncelleme",
        routeHint: "Santral → Oto Provizyon → Firmware Yönetimi"
      }
    ],
    fieldTable: [
      { field: "MAC Adresi & Akıllı Marka/Model Algılama (188+ IEEE OUI)", type: "12 Hane HEX (aa:bb:cc:dd:ee:ff)", defaultVal: "Otomatik OUI + UA", required: true, description: "Telefonun alt etiketindeki donanım adresi yazıldığı anda 188+ resmi IEEE OUI önekinden marka otomatik seçilir; daha önce santrale provizyon/SIP isteği gelmişse tam model ve yerel ağ (ARP) IP'si de anında doldurulur." },
      { field: "Marka & Model (56 Model Gerçek Cihaz Kataloğu + Otomatik Algıla)", type: "Yealink / Grandstream / Fanvil / Cisco + AUTO", defaultVal: "Otomatik Algıla (İlk Bağlantıda)", required: true, description: "Model 'Otomatik Algıla (İlk Bağlantıda)' bırakıldığında telefon ilk provizyon isteğini gönderdiği an User-Agent başlığından kesin modeli tespit edilerek otomatik kilitlenir ve uygun XML/CFG şablonu derlenir. Manuel model seçiminde gerçek donanım fotoğrafı, DSS tuş kapasitesi ve Sidecar desteği anında önizlenir." },
      { field: "Atanan Dahili Abone", type: "Kullanıcı Seçimi", defaultVal: "Zorunlu", required: true, description: "Kullanıcının SIP kimliği, 24 haneli şifresi, Ad Soyad ekran yazısı ve görsel BLF tuşları otomatik şablona basılır." },
      { field: "Ağ Modu (LAN / WAN / Otomatik)", type: "lan / wan / auto", defaultVal: "auto", required: true, description: "LAN: Santral yerel IP adresini yazar. WAN: Santralin https://<alt-alan>.nornia.com.tr FQDN ve SIP Edge adresini yazar." },
      { field: "Provizyon URL'si", type: "HTTPS/HTTP Link", defaultVal: "https://<fqdn>/api/prov/", required: false, description: "Telefonun web arayüzündeki Auto Provision Server URL alanına veya DHCP Option 66'ya yazılacak adres." },
      { field: "Bağlanmayı Bekleyen Cihazlar (Plug & Assign)", type: "HTTP/HTTPS & TFTP Gelen Kutusu", defaultVal: "Bekleyen Cihazlar Sekmesi", required: false, description: "Fişe takılıp santrale provizyon isteği gönderen ancak henüz dahiliye atanmamış tüm IP telefonlar MAC, IP, Marka ve User-Agent kesin modeliyle otomatik listelenir; teknisyen tek karakter MAC yazmadan kullanıcıyı seçip tek tıkla atama yapar." },
      { field: "Düzenle Üzerinden Kesintisiz MAC Değişimi (Cihaz Yenileme / RMA)", type: "Otomatik Konfigürasyon Aktarımı", defaultVal: "Tek Kayıtta Güncelleme", required: false, description: "Arızalanan bir cihazın düzenleme ekranında yalnızca yeni telefonun MAC adresi yazılıp kaydedildiğinde tüm SIP kimlik bilgileri, BLF/DSS tuşları, yan modül ve şablon ayarları çift kayıt oluşmadan yeni MAC adresine taşınır." },
      { field: "Uzaktan Yeniden Yükle (Reprovision) & Çift Yönlü DND/Yönlendirme", type: "SIP NOTIFY check-sync + Action URL", defaultVal: "Yeniden Başlatmasız", required: false, description: "Telefona dokunmadan BLF, Patron-Sekreter ışıklı kısayol tuşu, Distinctive Ringtone (Alert-Info), Grup Pickup uyarıları, rehber, DND veya yönlendirme değişikliklerinin Yealink, Grandstream, Fanvil ve Cisco cihazlara anında inmesini sağlar." }
    ],
    sections: [
      {
        heading: "1. Desteklenen Markalar, Cisco SIP 8961/89xx/99xx & Cisco SCCP (chan_sccp) — 2000 Telefon Ölçeği",
        body: "Yealink (T3x/T4x/T5x), Fanvil (X/V serisi), Grandstream (GXP/GRP), Snom, Poly ve Cisco Enterprise (78xx/79xx/88xx/89xx/99xx — TCP 5160 UseCallManager) cihazlar tam desteklenir. Cisco CP-8961/89xx/99xx SIP telefonlar için özel XML provizyon şablonu (SEP<MAC>.cnf.xml, cihaz bazlı DefaultFP_<MAC>.xml ve softkeys_<MAC>.xml), otomatik Türkçe dil algılama, HTTP XML kurumsal rehber (arama ve sayfalama), kırmızı BLF LED takibi, 20 saniyelik görsel Çağrı Toplama (Pickup Notify) uyarısı, katılımlı çağrı aktarma (Attended Transfer) ve konferans desteği eksiksiz sunulur. Ayrıca yerel Asterisk chan_sccp + tftpd-hpa senkronizasyonuyla Cisco CP-79xx, CP-7915 (24 tuşlu genişleme modülü) ve CP-7925G Wi-Fi SCCP telefonlar LCD durum mesajlı Hot-Desking (*75/*76) ve 750–2000+ telefon kurumsal ölçekleme ayarlarıyla yönetilir."
      },
      {
        heading: "2. Boss–Admin Işıklı BLF Kısayol Tuşu, Grup Pickup Uyarısı & Farklı Zil Sesi Provizyonu",
        body: "Oto Provizyon motoru, standart dahili ayarlarına ek olarak üç gelişmiş kurumsal masa telefonu özelliğini tüm üreticiler için sıfır elle yapılandırmayla üretir: (1) Boss–Admin (Patron–Sekreter) BLF Tuşu: DSS tuş tipi 'Patron-Sekreter (BLF)' seçildiğinde Yealink (type=16 BLF), Fanvil (Type=1 BLF), Grandstream (P-code BLF) ve Cisco SIP/SCCP (SpeedDial+BLF / hint *74<ext>) için canlı Kırmızı/Yeşil LED senkronizasyonu basılır. (2) Kaynağa Göre Farklı Zil Sesi (Distinctive Ringtone): Sistem Ayarları → Zil Sesi Profilleri altındaki 5 profil Yealink (distinctive_ring_tones), Fanvil (Alert Info 1..5), Grandstream (P1488–P1497) ve Cisco (Bellcore-dr1..dr5) şablonlarına otomatik işlenir. (3) Grup Çağrı Toplama Görsel/Sesli Uyarısı: Kullanıcının dahil olduğu Çağrı Toplama Grubunun görsel pop-up, kısa bip ve gecikme süresi (sn) ayarları Cisco SIP (cisco_pickupnotify_alert/timer), Yealink (blf_visual/audio), Fanvil (Display/Play_BLF_PickUp) ve Grandstream (<P1347>) parametrelerine otomatik aktarılır."
      },
      {
        heading: "3. DHCP Option 66 ile Sıfır-Dokunuş (Zero-Touch) Kurulum",
        body: "Ofis router/DHCP sunucusunda Option 66 (TFTP/HTTP Boot Server) değerini santralinizin provizyon URL'sine ayarlayarak kutudan yeni çıkan yüzlerce telefonu yalnızca ethernet kablosunu takarak kurabilirsiniz.",
        codeBlock: {
          title: "DHCP Option 66 / Telefon Provision URL Örneği",
          lang: "text",
          code: `# Yerel Ofis (LAN) için:
http://192.168.1.25:8000/api/prov/

# Uzak Şube / Evden Çalışan (WAN - Nornia Connect) için:
https://sirketiniz.nornia.com.tr/api/prov/`
        }
      },
      {
        heading: "4. Merkezi IP Telefon Firmware Yönetimi (Aktif Çağrı Korumalı Dağıtım)",
        body: "Oto Provizyon üst çubuğundaki 'Firmware Yönetimi' sekmesinden Yealink, Fanvil, Grandstream ve Cisco masa telefonları için resmi .rom / .bin / .loads yazılım dosyalarını santral deposuna yükleyebilir, model bazlı hedef sürüm atayabilirsiniz. Dağıtım tetiklendiğinde sistem aktif çağrıda olan telefonları otomatik atlar; yalnızca boşta olan cihazlara güvenli güncelleme komutu göndererek çağrı kesintisini engeller."
      }
    ],
    troubleshooting: [
      { problem: "Telefon provizyon URL'sini yazdım ama ayar çekmiyor", cause: "MAC adresi yanlış girilmiş veya HTTPS sertifikası eski firmware'li telefonda güvenilir görünmüyor.", solution: "MAC adresini harf/rakam bazında doğrulayın; eski IP telefonlarda 'Only Accept Trusted Certificates' ayarını kapatın veya LAN içinde HTTP URL kullanın." }
    ],
    relatedPages: ["kullanicilar", "zil-sesi-profilleri", "cagri-toplama-grubu", "cok-subeli-santral-federation", "sunucu-ag-ve-nornia-connect"],
    relatedApis: ["GET /api/v1/extensions"]
  },
  {
    id: "giden-arama-kurali",
    number: "17",
    groupId: "santral",
    category: "Santral",
    title: "Giden Arama Kuralı (Outbound Routing & LCR)",
    shortTitle: "Giden Arama Kuralı",
    menuPath: "Santral → Giden Arama Kuralı",
    pbxRoute: "/?tab=giden-arama-kurallari",
    permissions: ["outbound_rules:read", "outbound_rules:write", "outbound_rules:delete"],
    badge: "Önek • Failover Trunk • PIN • Fraud Koruması",
    readMinutes: 10,
    summary:
      "Dahililerden yapılan dış aramaların hangi hattan, hangi numara dönüşümü ve CallerID ile çıkacağını; yedek hat sırasını ve arama yetkilerini belirler.",
    screenshots: [
      {
        src: "/screenshots/15-outbound-rules.jpg",
        caption: "Giden Arama Kuralı — Önek eşleştirme, birincil/yedek SIP Trunk sırası, CallerID ve PIN koruması",
        routeHint: "Santral → Giden Arama Kuralı"
      }
    ],
    fieldTable: [
      { field: "Kural Adı & Sıralama Önceliği", type: "Metin + Sürükle-Bırak", defaultVal: "Yukarıdan Aşağı", required: true, description: "Dialplan kuralları yukarıdan aşağıya değerlendirir; özel/acil kurallar (112, 444) en üstte olmalıdır." },
      { field: "Önek / Desen (Prefix / Pattern)", type: "Asterisk Pattern", defaultVal: "Örn. 05XXXXXXXXX", required: true, description: "Örn: 05. (GSM), 0212. (İstanbul Avrupa), 00. (Uluslararası), 444XXXX, 112." },
      { field: "Baştan Sil (Strip) & Başa Ekle (Prepend)", type: "Integer + String", defaultVal: "Strip: 1, Prepend: 90", required: false, description: "Kullanıcı 0532... çevirdiğinde baştaki '0'ı silip operatörün istediği '90532...' formatına otomatik dönüştürür." },
      { field: "Birincil & Yedek Dış Hat (Failover Trunk)", type: "Sıralı Trunk Listesi", defaultVal: "Operator_Trunk", required: true, description: "Birincil operatör meşgul/çökük (CONGESTION/CHANUNAVAIL) ise çağrı otomatik 2. yedek SIP Trunk'tan çıkar." },
      { field: "Çıkış Arayan Numarası (Outbound CallerID)", type: "E.164 / DID", defaultVal: "908503607390", required: false, description: "Operatörün kabul ettiği doğrulanmış DID numarası. Abone kartında özel outbound_caller_id tanımlıysa kural eşleşmesinde ve çıkış başlığında öncelikli olarak dikkate alınır." },
      { field: "PIN Koruması, İzinli Aboneler & Abone Başına Tek Kural", type: "PIN + Grup / Abone Seçimi", defaultVal: "1 Abone = 1 Kural", required: false, description: "Çakışan çıkış rotalarını önlemek için her abone en fazla bir özel giden arama kuralına atanabilir; ayrıca uluslararası aramaları sadece 'Yöneticiler' abone grubuna veya 4 haneli PIN girişine kısıtlayabilirsiniz." }
    ],
    sections: [
      {
        heading: "1. Türkiye Standart Giden Arama Kural Seti",
        body: "Türkiye'deki SIP operatörlerinin çoğu 90XXXXXXXXXX formatını bekler. Önerilen kurulum sırası:",
        codeBlock: {
          title: "Örnek Türkiye Giden Arama Desen Tablosu",
          lang: "text",
          code: `1. Acil Numaralar  | Desen: 112          | Strip: 0 | Prepend: (yok) | Tüm Abonelere Açık
2. 444 Kurumsal    | Desen: 444XXXX      | Strip: 0 | Prepend: 90    | Ana Trunk
3. Yurtiçi GSM     | Desen: 05XXXXXXXXX  | Strip: 1 | Prepend: 90    | Ana Trunk -> Yedek Trunk
4. Yurtiçi Sabit   | Desen: 0[2348]XXXXXXXXX | Strip: 1 | Prepend: 90 | Ana Trunk
5. Uluslararası    | Desen: 00.          | Strip: 2 | Prepend: (yok) | Sadece Yönetici Grubu + PIN`
        }
      },
      {
        heading: "2. Dahili Dolandırıcılık (Toll-Fraud) Koruması",
        body: "Nornia backend'indeki is_suspicious_or_fraud_outbound_number motoru, uluslararası çıkış izni kapalıyken yüksek tarifeli (premium/uydu) ülkelere yapılan şüpheli aramaları anında bloklar ve Güvenlik Kalkanı'na alarm düşer."
      }
    ],
    troubleshooting: [
      { problem: "Dış arama yapınca 'All circuits are busy / congested' hatası veriyor", cause: "Operatör gönderilen CallerID'yi veya numara formatını (05.. vs 905..) reddediyor.", solution: "Dış Hat ve Giden Kural üzerinde CallerID'nin operatörün tahsis ettiği 90850.../90212... numarasıyla birebir eşleştiğini doğrulayın; Strip=1, Prepend=90 deneyin." }
    ],
    relatedPages: ["dis-hat-tanimi", "abone-grubu", "gelen-arama-kurali"],
    relatedApis: ["GET /api/v1/outbound-rules", "POST /api/v1/outbound-rules", "DELETE /api/v1/outbound-rules/{rule_id}"]
  },
  {
    id: "gelen-arama-kurali",
    number: "18",
    groupId: "santral",
    category: "Santral",
    title: "Gelen Arama Kuralı (Inbound DID Routing)",
    shortTitle: "Gelen Arama Kuralı",
    menuPath: "Santral → Gelen Arama Kuralı",
    pbxRoute: "/?tab=gelen-arama-kurallari",
    permissions: ["inbound_rules:read", "inbound_rules:write", "inbound_rules:delete"],
    badge: "DID Eşleştirme • Mesai • VIP Yönlendirme",
    readMinutes: 9,
    summary:
      "Dış hat numaralarınıza (0850, 0212 vb.) gelen çağrıların hangi arama akışına, kuyruğa, yapay zeka asistanına veya dahiliye yönleneceğini tanımlar.",
    screenshots: [
      {
        src: "/screenshots/16-inbound-rules.jpg",
        caption: "Gelen Arama Kuralı — DID numara eşleştirmeleri, hedef tipi ve öncelikli yönlendirme tablosu",
        routeHint: "Santral → Gelen Arama Kuralı"
      }
    ],
    fieldTable: [
      { field: "DID Numarası / Deseni", type: "E.164 veya Wildcard (_X.)", defaultVal: "908503607390", required: true, description: "Operatörün SIP To / Request-URI başlığında gönderdiği numara. Asterisk REAL_DID çıkarıcı ile s-extension hatasını önler." },
      { field: "Arayan Numara Filtresi (CID Pattern)", type: "Opsiyonel Desen", defaultVal: "Tümü (*)", required: false, description: "Örn. belirli bir VIP müşterinin numarasını doğrudan müşteri temsilcisinin dahili numarasına yönlendirebilirsiniz." },
      { field: "Hedef Tipi", type: "Seçiniz (Hedefsiz) / CallFlow / ACD Kuyruk / Çalma Grubu / Acil Durum Bildirim Merkezi / AI Asistan / Dahili / SIP Trunk", defaultVal: "Seçiniz (Opsiyonel)", required: false, description: "Numara/DID tanımı sonrasında hedefi boş ('Seçiniz') bırakarak kuralı kaydedebilirsiniz (tabloda 'Hedef Seçilmedi' olarak görünür; hedef atanana kadar gelen çağrı yanlışlıkla AI veya dahiliye düşmeden sonlandırılır). Mesai saati, tatil ve IVR tuşlama mantığı gerekiyorsa Arama Akışı (CallFlow); dışarıdan arandığında acil toplu bildirim başlatmak için 'Acil Durum Bildirim Merkezi' seçilebilir." },
      { field: "Arayan Adı Öneki (CID Prefix)", type: "Metin", defaultVal: "Opsiyonel (örn. SATIS:)", required: false, description: "Birden fazla markası/hattı olan şirketlerde temsilcinin ekranında müşterinin hangi numarayı aradığını gösterir." },
      { field: "Zil Sesi Profili (Distinctive Ring / Alert-Info)", type: "Varsayılan / İç / Dış / VIP / Kuyruk / Acil", defaultVal: "Varsayılan (Otomatik)", required: false, description: "Bu dış hat numarasına (DID) veya belirli VIP arayan kuralına gelen çağrıların özel bir zil sesiyle çalmasını sağlar." },
      { field: "Zaman Koşulu & Gün Bazlı Özel Çalışma Saatleri", type: "Takvim veya Gün Bazlı Özel Saat Matrisi", defaultVal: "Her Güne Ayrı Saat (Örn. Cmt 09:00–14:00)", required: false, description: "Zaman koşulunda 'Özel Saat' seçildiğinde Pazartesi'den Pazar'a her gün için bağımsız başlangıç ve bitiş saati tanımlanabilir (örn. hafta içi 09:00–18:00, Cumartesi 09:00–13:30); mesai içi ve mesai dışı hedefleri otomatik ayrıştırılır." },
      { field: "Kara Liste & Spam Kontrolü", type: "Otomatik", defaultVal: "Her zaman aktif", required: false, description: "Gelen her çağrı kurala girmeden önce Numara Engelleme (Blacklist) kontrolünden geçer." }
    ],
    sections: [
      {
        heading: "1. Çoklu Şirket / Çoklu Hat (Multi-DID) Yapılandırması",
        body: "Tek bir SIP Trunk üzerinden 100'lü DID bloğunuz (örn. 902125551000 – 902125551099) geliyorsa her DID için ayrı gelen arama kuralı oluşturabilir, 1000'i ana IVR'a, 1015'i doğrudan Genel Müdür dahilisine, 1020'yi ise 7/24 AI Teknik Destek Asistanına yönlendirebilirsiniz."
      }
    ],
    troubleshooting: [
      { problem: "Dışarıdan arayınca 'Hatalı & Eşleşmeyen Çağrı'ya düşüyor", cause: "Operatörün gönderdiği DID formatı (örn. +90850... veya 0850...) kuraldaki biçimle uyuşmuyor.", solution: "Raporlar → Hatalı & Eşleşmeyen Çağrı veya Sorun İnceleme ekranından operatörün gönderdiği tam To/DID değerini görüp kuralı o biçimle kaydedin." }
    ],
    relatedPages: ["dis-hat-tanimi", "zil-sesi-profilleri", "arama-akis-yonetimi", "numara-engelleme"],
    relatedApis: ["GET /api/v1/inbound-rules", "POST /api/v1/inbound-rules", "DELETE /api/v1/inbound-rules/{rule_id}"]
  },
  {
    id: "cagri-toplama-grubu",
    number: "19",
    groupId: "santral",
    category: "Santral",
    title: "Çağrı Toplama Grubu (Call Pickup Groups)",
    shortTitle: "Çağrı Toplama Grubu",
    menuPath: "Santral → Çağrı Toplama Grubu",
    pbxRoute: "/?tab=cagri-toplama-gruplari",
    permissions: ["call_pickup_groups:read", "call_pickup_groups:write", "call_pickup_groups:delete"],
    badge: "*8 Grup Toplama • ** Direkt Çekme • Görsel & Sesli Bip Uyarısı • Runa Bildirimi",
    readMinutes: 9,
    summary:
      "Aynı ofis veya departmandaki çalışanların, masa başında olmayan arkadaşlarının çalan telefonunu *8 veya BLF tuşuyla kendi telefonuna çekmesini sağlar.",
    screenshots: [
      {
        src: "/screenshots/17-call-pickup-groups.jpg",
        caption: "Çağrı Toplama Grubu — Departman bazlı pickup grupları ve üye dahili atamaları",
        routeHint: "Santral → Çağrı Toplama Grubu"
      },
      {
        src: "/screenshots/pickup-alerts/01-pickup-alert-modal.jpg",
        caption: "Çağrı Toplama Grubu Düzenleme — Görsel Ekran Uyarısı, Sesli Bildirim (Kısa Bip), Gecikme Süresi (sn) ve üye seçimi",
        routeHint: "Santral → Çağrı Toplama Grubu → Düzenle"
      }
    ],
    fieldTable: [
      { field: "Grup Adı", type: "Metin", defaultVal: "Örn. Muhasebe Toplama", required: true, description: "PJSIP named_call_group ve named_pickup_group kimliği olarak Asterisk'e otomatik yazılır." },
      { field: "Görsel Ekran Uyarısı (visual_alert)", type: "Toggle (Açık/Kapalı)", defaultVal: "Açık", required: false, description: "Gruptaki başka bir dahili çaldığında diğer üyelerin IP telefon ekranında (Cisco Pickup Notify, Yealink/Fanvil BLF pop-up) ve WebPhone/Runa ekranında arayan + çalan dahili kartını gösterir." },
      { field: "Sesli Bildirim — Kısa Bip (audio_alert)", type: "Toggle (Açık/Kapalı)", defaultVal: "Kapalı", required: false, description: "Görsel uyarıya ek olarak rahatsız etmeyen kısa bir uyarı bip sesi çalar. Açık ofislerde ekrana bakmadan arkadaşının telefonunun çaldığını fark etmeyi sağlar." },
      { field: "Uyarı Gecikme Süresi (alert_delay_sec)", type: "0 – 30 Saniye", defaultVal: "5 sn", required: false, description: "Çalan telefonun sahibine önce kendi açabilmesi için tanınan süre (örn. 5 veya 10 sn). Süre dolduğunda hâlâ açılmadıysa gruptaki diğer arkadaşlara görsel/sesli bildirim düşer." },
      { field: "Üye Dahililer", type: "Çoklu Seçim (DualListBox)", defaultVal: "En az 2 dahili", required: true, description: "Gruptaki her üye, gruptaki diğer üyelerin çalan çağrılarını *8 tuşlayarak veya tek tık 'Çağrıyı Çek' butonuyla kendi telefonuna çekebilir." },
      { field: "Direkt Çağrı Çekme (** + Dahili)", type: "Özellik Kodu", defaultVal: "**1005", required: false, description: "Belirli bir dahili numarayı (örn. 1005) hedef alarak doğrudan çağrıyı çekmek için **1005 tuşlanır veya IP telefonda yanıp sönen BLF tuşuna basılır." }
    ],
    sections: [
      {
        heading: "1. Çoklu Marka IP Telefon, WebPhone ve Runa Masaüstü/Mobil Bildirim Davranışı",
        body: "Çağrı Toplama Grubunda Görsel/Sesli Uyarı ve Gecikme Süresi ayarlandığında Nornia her istemci türü için donanımının desteklediği en iyi bildirimi otomatik uygular:",
        codeBlock: {
          title: "Cihaz & Uygulama Bazlı Grup Pickup Bildirim Matrisi",
          lang: "text",
          code: `• Cisco Enterprise SIP (78xx/88xx/89xx/99xx): Asterisk PJSIP cisco_pickupnotify_alert=from,to,beep + cisco_pickupnotify_timer=<sn> (BLF tuşu gerekmeden yerel grup ekran pop-up + bip)
• Yealink (T3x/T4x/T5x)                     : features.pickup.blf_visual_enable + features.pickup.blf_audio_enable (BLF izlenen ekip üyelerinde ekran uyarısı + kısa bip)
• Fanvil (X/V serisi)                       : Display_BLF_PickUp_Popup + Play_BLF_PickUp_Tone (BLF tuşu izlenen arkadaşlarda görsel pop-up + bip)
• Grandstream (GXP/GRP)                     : <P1347> Visual BLF Pickup Alert (ekran uyarısı)
• WebPhone & Runa (Masaüstü + Mobil)        : Uygulamanın her ekranında çalışan global Pickup bildirim şeridi + 2-ton kısa bip + işletim sistemi (macOS/Windows/Mobil) masaüstü bildirimi + tek tık 'Çağrıyı Çek (*8)' butonu`
        }
      },
      {
        heading: "2. Çağrı Toplama Raporlaması ve CDR Takibi",
        body: "Bir çağrı *8, tek tık WebPhone/Runa butonu veya BLF ile başka bir temsilci tarafından çekildiğinde, Nornia CDR kayıtlarında hem ilk çalan dahiliyi hem de çağrıyı toplayan (pickup) dahiliyi ayrı bacaklar halinde kaydeder ve 'Departman & Çağrı Toplama Raporu'nda raporlar."
      }
    ],
    troubleshooting: [
      { problem: "*8 tuşlayınca 'Çağrı çekilemedi' diyor", cause: "Çalan telefon ile *8 tuşlayan telefon aynı Çağrı Toplama Grubunda değil.", solution: "Her iki dahiliyi de aynı Çağrı Toplama Grubuna ekleyip kaydedin." },
      { problem: "Yealink/Fanvil masa telefonunda görsel veya sesli pickup uyarısı çıkmıyor", cause: "Yealink, Fanvil ve Grandstream telefonlar grup pickup uyarısını BLF aboneliği üzerinden tetikler; ilgili arkadaşın dahili numarası BLF tuşunda tanımlı olmayabilir.", solution: "Kullanıcının Masa Telefonu BLF ekranından aynı ekipteki arkadaşlarını BLF tuşuna ekleyin ve Oto Provizyon'dan 'Yeniden Yükle' uygulayın. Cisco SIP ve WebPhone/Runa ise BLF tuşu gerektirmeden doğrudan grup üyeliğiyle bildirim alır." }
    ],
    relatedPages: ["kullanicilar", "oto-provizyon", "abone-grubu", "rapor-kuyruk-sla"],
    relatedApis: ["GET /api/v1/extensions"]
  },
  {
    id: "abone-grubu",
    number: "20",
    groupId: "santral",
    category: "Santral",
    title: "Abone Grubu (Dış Arama Yetki & Politika Grupları)",
    shortTitle: "Abone Grubu",
    menuPath: "Santral → Abone Grubu",
    pbxRoute: "/?tab=abone-gruplari",
    permissions: ["subscriber_groups:read", "subscriber_groups:write", "subscriber_groups:delete"],
    badge: "Yetki Sınıfı • CoS • Toplu Kural",
    readMinutes: 7,
    summary:
      "Kullanıcıları 'Sadece Dahili', 'Yurtiçi' veya 'Yöneticiler' gibi gruplara ayırarak dış arama yetkilerini ve varsayılan çıkış numarasını topluca yönetmenizi sağlar.",
    screenshots: [
      {
        src: "/screenshots/18-subscriber-groups.jpg",
        caption: "Abone Grubu — Yetki sınıfları, izinli giden arama kuralları ve grup üyeleri",
        routeHint: "Santral → Abone Grubu"
      }
    ],
    fieldTable: [
      { field: "Abone Grubu Adı", type: "Metin", defaultVal: "Örn. Standart Çalışanlar", required: true, description: "Kullanıcı kartı ve Giden Arama Kuralında seçilebilir grup adı." },
      { field: "İzinli Giden Arama Kuralları", type: "Çoklu Seçim", defaultVal: "Yurtiçi kurallar", required: false, description: "Bu gruptaki abonelerin kullanabileceği dış arama rotaları. Seçilmeyen rotalar (örn. 00 Uluslararası) otomatik engellenir." },
      { field: "Grup Üyeleri", type: "Dahili Listesi", defaultVal: "Dinamik", required: false, description: "Gruba eklenen kullanıcılar anında grubun dış arama kurallarını ve politikalarını devralır." }
    ],
    sections: [
      {
        heading: "1. Güvenli Kurumsal Class of Service (CoS) Tasarımı",
        body: "En iyi güvenlik pratiği olarak en az 3 Abone Grubu tanımlamanız önerilir: (1) Ortak Alan / Depo Telefonları → Sadece Dahili + 112 Acil; (2) Standart Personel → Yurtiçi Sabit + GSM + 444; (3) Yönetim → Yurtiçi + Uluslararası (PIN korumalı)."
      }
    ],
    troubleshooting: [
      { problem: "Kullanıcı GSM arayamıyor, 'Yetkiniz yok' anonsu duyuyor", cause: "Kullanıcının bağlı olduğu Abone Grubunda GSM giden arama kuralı işaretlenmemiş.", solution: "Santral → Abone Grubu → ilgili grubu düzenle → GSM giden arama kuralını işaretleyip kaydedin." }
    ],
    relatedPages: ["giden-arama-kurali", "kullanicilar", "toplu-konfigurasyon"],
    relatedApis: ["GET /api/v1/subscriber-groups", "POST /api/v1/bulk-config/apply"]
  }
];
