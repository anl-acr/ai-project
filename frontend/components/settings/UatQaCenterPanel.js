import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  ClipboardCheck,
  CheckCircle2,
  XCircle,
  SkipForward,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Copy,
  Check,
  Download,
  AlertTriangle,
  Play,
  Bookmark,
  Circle,
  Sparkles,
  ExternalLink,
  Search
} from "lucide-react";
import { useTheme } from "../../utils/theme";
import InfoTooltip from "../common/InfoTooltip";
import { formatLocalYmd } from "../../utils/dateUtils";

function buildApiBase(backendHost) {
  if (typeof window === "undefined") return `http://${backendHost || "localhost:8000"}`;
  const proto = window.location.protocol || "http:";
  const host = backendHost || window.location.host;
  if (host.startsWith("http://") || host.startsWith("https://")) return host.replace(/\/+$/, "");
  return `${proto}//${host}`;
}

const UAT_MODULES = [
  {
    id: "m1",
    title: "1. Giriş, Güvenlik, 2FA & Oturum",
    tests: [
      { id: "UAT-01.1", title: "Yanlış Şifre & Brute-Force Koruması", steps: "Giriş ekranında yanlış şifre ile 5 kez üst üste giriş deneyin.", expected: "Hız limiti / geçici kilit uyarısı görünür ve kaba kuvvet denemesi engellenir." },
      { id: "UAT-01.2", title: "Oturum Sürekliliği (F5 Yenileme)", steps: "Doğru bilgilerle giriş yapın, ardından tarayıcıda F5 ile sayfayı yenileyin.", expected: "Oturum düşmeden aynı ekranda açık kalır, tekrar giriş istemez." },
      { id: "UAT-01.3", title: "Authenticator (Google/Microsoft) 2FA", steps: "Bir test kullanıcısında Authenticator 2FA açın, QR okutun ve çıkış yapıp tekrar giriş yapın.", expected: "6 haneli kod doğrulanır; ikinci girişte QR tekrar çıkmadan sadece 6 haneli kod sorar." },
      { id: "UAT-01.4", title: "E-Posta 2FA Doğrulaması", steps: "E-Posta 2FA aktif kullanıcıyla giriş yapıp gelen 6 haneli kodu girin.", expected: "Maskeli e-postaya kod ulaşır ve süre dolmadan doğrulama başarılı olur." },
      { id: "UAT-01.5", title: "Parolamı Unuttum Akışı", steps: "Giriş ekranından 'Parolamı Unuttum' deyin, gelen e-postadaki linke tıklayıp yeni şifre belirleyin.", expected: "Sıfırlama bağlantısı sunucunun gerçek adresiyle açılır ve yeni şifreyle giriş yapılabilir." },
      { id: "UAT-01.6", title: "Güvenilen Cihaz Kilidi (Trusted Device)", steps: "Kullanıcıda cihaz kilidini açın ve farklı bir tarayıcı / gizli sekmeden giriş deneyin.", expected: "Yetkisiz cihaz engellenir ve Olay Günlükleri'ne DEVICE_KEY_BLOCKED kaydı düşer." },
      { id: "UAT-01.7", title: "KVKK İlk Giriş Onay Popup'ı", steps: "KVKK ayarlarından onayı aktifleştirip onay vermemiş bir kullanıcıyla giriş yapın.", expected: "Onay ekranı açılır, kabul edilince yasal onay logu kaydedilir ve tekrar sorulmaz." },
      { id: "UAT-01.8", title: "Çıkış Sonrası Eski Token İptali", steps: "Çıkış Yap (Logout) butonuna basın, tarayıcı Geri tuşuna basın veya eski token ile API deneyin.", expected: "Eski NSESS token sunucuda anında iptal edilir (401 Unauthorized)." },
      { id: "UAT-01.9", title: "Güvenlik Kasası (AES-256-GCM / Argon2id) & API Maskeleme", steps: "Mevcut ve yeni oluşturulan kullanıcı şifreleriyle giriş yapın; AI/Kanal ayarları yanıtlarında kayıtlı API anahtarlarını kontrol edin.", expected: "Şifre doğrulama hatasız çalışır; ayar yanıtlarında ham API anahtarları yerine maskeli (****) değer döner." },
      { id: "UAT-01.10", title: "Gerçek Geo-IP Ülke Engelleme (HTTP & SIP)", steps: "Güvenlik Kalkanı → Ülke Engeli ekranında IP test aracını (/api/security/geo/test) çalıştırın ve örnek ülke kuralını test edin.", expected: "Ülke tespiti doğru döner; engelli ülke HTTP ve SIP (Fail2Ban) tarafında engellenir, LAN/WireGuard IP'leri beyaz listede kalır." }
    ]
  },
  {
    id: "m2",
    title: "2. Roller (RBAC) & Çoklu Müşteri",
    tests: [
      { id: "UAT-02.1", title: "Kısıtlı Özel Rol Denetimi", steps: "Sadece Çağrı Paneli, Rehber (Okuma) ve CDR yetkili yeni rol oluşturup bir kullanıcıya atayın.", expected: "Kullanıcı yalnızca izinli sekmeleri görür; ekleme/silme butonları gizlidir." },
      { id: "UAT-02.2", title: "Şef Rolüne Sistem/Log Yetkisi Verme", steps: "Şef (Supervisor) rolüne Olay Günlükleri veya Güvenlik Kalkanı yetkisi verip giriş yapın.", expected: "Ekran call-center'a geri atmadan sorunsuz açılır." },
      { id: "UAT-02.3", title: "Çoklu Müşteri (Tenant B) İzolasyonu", steps: "Yeni bir test müşterisi (Tenant B) ve 1 kullanıcısını oluşturup onunla giriş yapın.", expected: "Tenant B kullanıcısı Ana Müşteri çağrılarını, rehberini, WebSocket akışlarını, telefon yönlendirmelerini ve sunucu altyapı sekmelerini kesinlikle göremez." },
      { id: "UAT-02.4", title: "Lisans & Kota Sınır Kontrolü", steps: "Tenant kotasından fazla dahili veya eşzamanlı çağrı kanalı tanımlamayı deneyin.", expected: "Net Türkçe uyarı ile limit aşımı engellenir." },
      { id: "UAT-02.5", title: "İmzalı Süresiz/Süreli Lisans & Donanım Kilidi (HWID)", steps: "Mevcut süresiz anahtarın uyarısız doğrulandığını görün; Panel'den yeni imzalı lisans üretip doğrulayın ve oynanmış anahtar/farklı HWID reddini test edin.", expected: "Geçerli anahtarlar onaylanır; değiştirilmiş imza veya kopyalanmış donanım kimliği anında reddedilir." },
      { id: "UAT-02.6", title: "Eş Zamanlı Çağrı (Linkedid/SC) & Akıllı Kapasite Önerisi", steps: "Panelde abone sayısı ve paket seçerek önerilen eş zamanlı çağrı hesabını görün; santral panosundaki lisans kotasıyla karşılaştırın.", expected: "Öneri otomatik hesaplanır; santral eş zamanlı çağrıları Linkedid bazlı doğru sayar ve lisans değeriyle uyuşur." }
    ]
  },
  {
    id: "m3",
    title: "3. Temel Ses, Trunk, Web Phone & Çağrı",
    tests: [
      { id: "UAT-03.1", title: "Dahiliden Dahiliye Arama", steps: "Bir dahiliden başka bir dahiliyi arayın (örn. 1000 → 1999) ve en az 15 sn konuşun.", expected: "Çift yönlü net ses, ekranda doğru arayan isim ve numarası." },
      { id: "UAT-03.2", title: "Dışarıdan Gelen Arama & 32 Sn Kopma Testi", steps: "Cep telefonundan santral 0850/sabit hattını arayın, açın ve 40 saniyeden fazla konuşun.", expected: "Doğru kurala düşer, iki yönlü ses net, 32. saniyede ACK/NAT kopması yaşanmaz." },
      { id: "UAT-03.3", title: "Dışarıya Giden GSM/Sabit Arama", steps: "Web Phone veya masa telefonundan kendi cep numaranızı arayın.", expected: "Doğru giden kural ve tanımlı CallerID (0850...) ile bağlanır, çift yönlü ses net." },
      { id: "UAT-03.4", title: "Bekletme (Hold) & Bekletme Müziği", steps: "Aktif görüşmede Hold tuşuna basın, 10 sn bekleyip geri alın.", expected: "Karşı taraf bekletme müziğini duyar; geri alınca ses anında normale döner." },
      { id: "UAT-03.5", title: "Kör Aktarma (Blind Transfer)", steps: "Aktif dış çağrıyı başka bir dahiliye kör aktarma ile gönderin.", expected: "Hedef dahili çalar, açınca müşteri sesi kesintisiz aktarılır." },
      { id: "UAT-03.6", title: "Danışmalı Aktarma (Attended Transfer)", steps: "Müşteriyi bekletip hedef dahili ile ön görüşme yapın, ardından çağrıyı birleştirin.", expected: "Ön görüşme sonrası tek tıkla müşteri hedef dahiliye bağlanır." },
      { id: "UAT-03.7", title: "3'lü Konferans & Konferans Odası", steps: "Konferans odasını 3 farklı cihazdan arayın ve panelden sustur/çıkar deneyin.", expected: "3 taraf birbirini net duyar; yönetici kontrolleri anında etki eder." },
      { id: "UAT-03.8", title: "Çağrı Toplama (*8 / Pickup Grubu)", steps: "Aynı gruptaki bir dahili çalarken diğer dahiliden *8 veya Pickup tuşuna basın.", expected: "Çalan çağrı anında diğer dahiliye çekilir ve ses kurulur." },
      { id: "UAT-03.9", title: "Web Phone Çıkışta Çevrimdışı LED", steps: "Web Phone bağlı kullanıcıyla çıkış yapın ve Kullanıcılar listesine bakın.", expected: "Dahilinin Web Phone LED'i anında çevrimdışı durumuna geçer." },
      { id: "UAT-03.10", title: "Dış IVR DTMF Tuşlama Testi", steps: "Dışarıdaki bir IVR (operatör/banka) numarasını arayıp 1, 2, # tuşlarına basın.", expected: "Karşı IVR tuşlamaları eksiksiz algılar (RFC2833)." },
      { id: "UAT-03.11", title: "Web Telefon İkon Barı & Üst Bar Kalp Atışlı İkaz İkonu", steps: "Web Telefon başlığındaki Oto Cevap & Gürültü Engelleme ikonlarını ve üst barın en solunu kontrol edin.", expected: "Yazılar taşmadan tek satır ikon olarak durur; sorun yoksa kırmızı ikaz ikonu gizlenir, sorun olduğunda kalp atışı ile yanıp sönerek Sistem Kontrolü modalını açar." },
      { id: "UAT-03.12", title: "Web Telefon Çalarken/Görüşmede Tam Genişlik & Açılır DTMF", steps: "Gelen çağrıda karşılama kartını, aktif görüşmede ise sol tuş takımının gizlenip açılır Tuşlar (DTMF) ve Transfer/Konferans butonlarının görünümünü test edin.", expected: "Ringing ekranı ortalanır, çift tıkta hata vermez; InCall'da tam genişlik açılır, DTMF duyulabilir gider, görüşme bitince tuş alanı temizlenir." },
      { id: "UAT-03.13", title: "Call Flip (Cihazlar Arası Aktarım)", steps: "Aktif görüşmeyi Web Telefon ile Mobil veya Masaüstü uygulama arasında Call Flip ile devredin.", expected: "Çağrı düşmeden hedef cihaza geçer ve ses kesintisiz devam eder." },
      { id: "UAT-03.14", title: "Canlı Çevirmen (Tam Yükseklik Geçişi)", steps: "Aktif görüşmede 'Çeviri / Not' butonuna basıp Canlı Çevirmen paneline geçin ve geri dönün.", expected: "Panel altta boşluk bırakmadan tam yükseklikte açılır ve not alanıyla sorunsuz yer değiştirir." },
      { id: "UAT-03.15", title: "Akustik Ses Biyometrisi (EMB_V1)", steps: "Bir müşteri için ses profili kaydedin (enrollment), ardından yeni çağrıda canlı ses doğrulama penceresini açın.", expected: "Kayıt ve canlı doğrulama hatasız çalışır; mini widget'ta biyometri ve çevirmen butonları yer almaz." },
      { id: "UAT-03.16", title: "Kullanıcı Bazlı Otomatik Cevaplama (Auto-Answer)", steps: "Kullanıcı özellik sekmesinden veya Web Telefon üst ikonundan Otomatik Cevaplama açıp bu dahiliyi arayın.", expected: "Gelen çağrı belirlenen gecikme süresi (sn) sonunda kulaklıkta otomatik açılır." },
      { id: "UAT-03.17", title: "SRTP (force_srtp / Trunk) & Farklı Zil Sesi (Distinctive Ring)", steps: "Trunk/PBX SRTP açıp Asterisk senkronlayın; özel çağrı kuralı ile Distinctive Ringing test edin.", expected: "pjsip_custom.conf içinde media_encryption=sdes oluşur; masa telefonuna Alert-Info başlığı doğru gider." },
      { id: "UAT-03.18", title: "Mobil VoIP Push (APNs / FCM)", steps: "Mobil uygulama arka planda/kapalıyken bu dahiliye gelen çağrı bırakın.", expected: "Mobil cihaza VoIP push bildirimi düşer ve çağrı karşılanabilir." }
    ]
  },
  {
    id: "m4",
    title: "4. IP Telefonlar & Oto-Provizyon",
    tests: [
      { id: "UAT-04.1", title: "MAC Ekleme & TFTP/HTTP Otomatik Kurulum", steps: "Oto-Provizyon ekranında fiziksel cihaz MAC'ini dahiliye bağlayıp telefonu yeniden başlatın.", expected: "Cihaz yapılandırmayı çekip kayıt olur; TFTP Canlı Loglarında 200 OK görünür." },
      { id: "UAT-04.2", title: "BLF LED & Hızlı Arama Tuşları", steps: "Programlanmış BLF tuşunun izlediği dahiliyi arayın, ardından BLF tuşuna basıp arama yapın.", expected: "LED çalarken/konuşurken renk değiştirir; tuşa basınca ilgili dahiliyi arar." },
      { id: "UAT-04.3", title: "Kurumsal XML Rehber", steps: "Masa telefonunun Rehber (Directory) tuşuna basıp kurum rehberini açın.", expected: "Santraldeki güncel kişiler telefon ekranında Türkçe karakterleriyle listelenir." },
      { id: "UAT-04.4", title: "UTC+3 Saat & Türkçe Menü", steps: "Telefonun ekranındaki tarih, saat ve menü dilini kontrol edin.", expected: "Türkiye saati (UTC+3) doğru ve arayüz Türkçedir." },
      { id: "UAT-04.5", title: "Hızlı Gönder (Check-Sync) & Reboot", steps: "Oto-Provizyon panelinden cihaz için Hızlı Gönder ve Reboot butonlarına basın.", expected: "Cihaz uzaktan yapılandırmayı yeniler ve yeniden başlar." },
      { id: "UAT-04.6", title: "TFTP Dizini Dosya Silme & Log Temizleme", steps: "TFTP dizinine geçici bir test dosyası yükleyip silin, ardından TFTP loglarını temizleyin.", expected: "400 Geçersiz MAC hatası almadan dosya silinir ve loglar temizlenir." },
      { id: "UAT-04.7", title: "Ortak Masa Telefonu (Hot-Desking)", steps: "Hot-Desking ile masa telefonuna farklı bir dahili oturumu açıp kapatın.", expected: "Telefon yeni dahili kimliğine geçer, kapatınca eski haline döner." }
    ]
  },
  {
    id: "m5",
    title: "5. CallFlow, Yönlendirme, Mesai & Karaliste",
    tests: [
      { id: "UAT-05.1", title: "Mesai İçi / Mesai Dışı / Tatil Dallanması", steps: "Mesai saatini geçici olarak mevcut saatin dışına alıp hattı arayın (sonra eski haline alın).", expected: "Mesai dışı anonsu veya yönlendirmesi doğru şekilde devreye girer." },
      { id: "UAT-05.2", title: "CallFlow IVR Menüsü (Anons + TTS)", steps: "TTS metinli bir CallFlow menüsünü arayıp 1 ve 2 seçeneklerini tuşlayın.", expected: "TTS metni sesli okunur ve her tuş tanımlı hedefe yönlenir." },
      { id: "UAT-05.3", title: "3 Seviyeli GSM Yönlendirme (Her Zaman / Meşgul / Cevapsız)", steps: "Dahili çevrimdışıyken veya açmadığında GSM yönlendirmesini aktif edip arayın.", expected: "Belirlenen timeout sonunda çağrı cep telefonuna düşer." },
      { id: "UAT-05.4", title: "Sticky Agent (Son Görüştüğü Temsilci)", steps: "Aynı cep numarasıyla iki kez arayın (ilk görüşme bitince tekrar arayın).", expected: "Son görüştüğü temsilci müsaitse çağrı doğrudan ona düşer." },
      { id: "UAT-05.5", title: "Sesli Posta (Voicemail) & E-Posta İletimi", steps: "Cevapsız çağrıda sesli mesaj bırakın, panelden dinleyin ve e-posta kutunuzu kontrol edin.", expected: "Sesli mesaj kaydı 404 vermeden çalar ve e-posta bildirimi ulaşır." },
      { id: "UAT-05.6", title: "Kara Liste (Blacklist) Engelleme", steps: "Test cep numaranızı karalisteye ekleyin, santrali arayın, ardından numarayı karalisteden silin.", expected: "Engelli numara anında reddedilir ve güvenlik raporuna işlenir." },
      { id: "UAT-05.7", title: "Sesli Mesaj (Voicemail) Otomatik Yazıya Döküm (STT)", steps: "Bir dahiliye sesli mesaj bırakın ve birkaç saniye sonra Sesli Posta ekranını yenileyin.", expected: "Sesli mesaj otomatik yazıya dökülür ve metin dökümü kayıt kartında görünür." }
    ]
  },
  {
    id: "m6",
    title: "6. Çağrı Merkezi, Kuyruk, Mola & Süpervizör",
    tests: [
      { id: "UAT-06.1", title: "Kuyruk Giriş/Çıkış & Wallboard Yansıması", steps: "Temsilciyi kuyruğa sokun, dışarıdan kuyruğa çağrı bırakın ve Wallboard'u izleyin.", expected: "Bekleyen çağrı, temsilci durumu ve cevaplama süresi canlı güncellenir." },
      { id: "UAT-06.2", title: "Mola Başlat/Bitir & Puantaj Raporu", steps: "Temsilciyi 1 dakikalık molaya çıkarın (çağrı gelmediğini görün), sonra molayı bitirin.", expected: "Moladayken çağrı düşmez; süre günlük performans ve Mola/Puantaj raporuna işlenir." },
      { id: "UAT-06.3", title: "Süpervizör Dinle / Fısılda / Araya Gir (ChanSpy)", steps: "Aktif bir çağrıya canlı izleme ekranından ve masa telefonundan Dinle/Fısılda/Araya Gir deneyin.", expected: "Dinle sessizdir, Fısılda'yı müşteri duymaz, Araya Gir'de 3 taraf konuşur." },
      { id: "UAT-06.4", title: "Canlı Çağrı Aktarma & Sonlandırma", steps: "Gerçek Zamanlı Çağrı İzleme ekranından aktif bir çağrıyı sonlandırın.", expected: "Çağrı anında kapanır ve panelden düşer." },
      { id: "UAT-06.5", title: "Geri Arama (Callback) & Cevapsız Sahiplenme", steps: "Cevapsız bir çağrıyı temsilci panelinden sahiplenip geri arama kaydını tamamlayın.", expected: "Sahiplenme durumu diğer temsilcilere yansır ve tamamlandı olarak kapanır." },
      { id: "UAT-06.6", title: "Dinamik Kuyruk Giriş/Mola Kapısı & Öncelik Seviyesi (1–10)", steps: "Kuyruktan çıkış yapmış temsilciye direkt çağrı gönderin; mola açıkken kuyruk ayarı kaydedip reload yapın; üye Öncelik Seviyesini (1–10) kontrol edin.", expected: "Çıkış yapmış temsilci direkt çağrı/ACW sonrası otomatik login olmaz; reload sonrası mola durumu korunur." },
      { id: "UAT-06.7", title: "Kısa Bekleyen Çağrı Eşiği (Short Abandon)", steps: "Kuyrukta varsayılan kapalı geldiğini görün; açıp 10 sn yazın ve kuyruğa 10 sn altında kapatılan bir test çağrısı bırakın.", expected: "10 sn altındaki bu çağrı raporlarda, Wallboard'da, geri arama listesinde ve bildirimlerde kayıp çağrı sayılmaz." },
      { id: "UAT-06.8", title: "Akıllı ACW, Zorunlu Sonuç Kodlaması & Satır İçi Geri Arama", steps: "Kuyrukta zorunlu kodlama açın; çağrı bitiminde not yazarken/dikte ederken yeni çağrı gelmediğini, kod seçmeden hazır moda geçilemediğini ve aynı ekrandan geri arama planlandığını test edin.", expected: "Not yazma koruması çalışır, sonuç kodu seçilmeden kilidi açmaz ve planlanan geri arama kaydedilir." },
      { id: "UAT-06.9", title: "Kuyruk Konuşma Metni (Call Script) & CTI Gömülü CRM Iframe", steps: "Kuyrukta konuşma metnini aktif edin; kullanıcı CTI sekmesinden gömülü CRM Iframe açıp URL girin ve bu kuyruktan çağrı alın.", expected: "Kuyruğun konuşma metni Web Telefonda görünür; CRM sayfası Temsilci Masaüstü / Web Telefonda gömülü iframe olarak açılır." },
      { id: "UAT-06.10", title: "Süpervizör Kokpiti: El Kaldır (SOS), Canlı Dengeleme & Kriz Duyurusu", steps: "Temsilciden El Kaldır (SOS) basın; süpervizörden canlı kuyruk üyesi ekle/çıkar/mola yapın ve üst şeride ekip kriz duyurusu gönderin.", expected: "SOS uyarısı süpervizöre anında düşer, kuyruk değişimi canlı yansır ve duyuru temsilci üst şeridinde akar." },
      { id: "UAT-06.11", title: "Canlı Ekran İzleme & Otomatik Ekran Görüntüsü / Video Kaydı", steps: "Temsilci ilk girişte tek seferlik ekran onayını versin; süpervizörden tekrar onay istemeden canlı izleme, anlık ekran görüntüsü/video kaydı ve Sistem Ayarları otomatik kayıt aç/kapa ayarlarını test edin.", expected: "Canlı izleme sorunsuz açılır; manuel ve otomatik ekran görüntüsü/video kayıtları rapora işlenir." },
      { id: "UAT-06.12", title: "Wallboard Proaktif Eşik Alarmları & WhatsApp Çağrı Sonrası Anket (NPS)", steps: "Kuyrukta eşik alarmını açıp yöneticisine WhatsApp/E-posta uyarısını test edin; anket ayarında WhatsApp seçip test çağrısını sonlandırın.", expected: "Eşik aşımında kuyruk yöneticisine bildirim gider; çağrı bitince arayan numaraya WhatsApp anketi iletilir." },
      { id: "UAT-06.13", title: "Kuyruk AI Slot Havuzu (1–100) & Ağırlıklı Chat ACD / Blending", steps: "Kuyruğa AI asistan eş zamanlı slot sayısı tanımlayın; Omnichannel karıştırma (blending) ve ağırlıklı chat dağıtımını test edin.", expected: "AI slot limitleri Asterisk hint'leriyle çalışır; ses + sohbet eş zamanlı kapasite dengesi korunur." }
    ]
  },
  {
    id: "m7",
    title: "7. Yapay Zeka (AI Asistan, RAG & Senaryo)",
    tests: [
      { id: "UAT-07.1", title: "AI Sesli Karşılama & Barge-in (Söz Kesme)", steps: "AI temsilci hattını arayın; AI konuşurken hafif ortam sesinde kesilmediğini, konuşunca sözünü kestiğini test edin.", expected: "Doğal Türkçe ses, 1007 kopması yok, temiz barge-in çalışır." },
      { id: "UAT-07.2", title: "RAG Bilgi Bankası Sorgusu", steps: "Bilgi Bankasına özgün bir bilgi (örn. özel kampanya kodu) yükleyip AI'a telefonla sorun.", expected: "AI yüklenen belgedeki bilgiyi doğru şekilde sesli yanıtlar." },
      { id: "UAT-07.3", title: "İsimle Dahiliye Transfer", steps: "AI görüşmesinde kayıtlı bir personelin adını verip bağlamasını isteyin.", expected: "AI [ACTION: TRANSFER:...] ile çağrıyı ilgili dahiliye yönlendirir." },
      { id: "UAT-07.4", title: "AI Randevu Oluşturma & Müşteri Sorgulama", steps: "AI'dan belirli tarih/saate randevu oluşturmasını isteyin ve Randevu Takvimi'ni kontrol edin.", expected: "Randevu veritabanına hatasız kaydedilir ve Takvim'de görünür." },
      { id: "UAT-07.5", title: "Çağrı Sonu Transkript, Duygu & QA Skoru", steps: "AI görüşmesi bitince Raporlar → Transkript ve QA ekranını kontrol edin.", expected: "Konuşma dökümü, duygu etiketi ve QA değerlendirmesi oluşur." },
      { id: "UAT-07.6", title: "Canlı Pano WebSocket Otomatik Yeniden Bağlanma", steps: "Canlı Panoda bir çağrı açıkken sunucuda backend yeniden başlatın.", expected: "Bağlantı koptuktan birkaç saniye sonra WebSocket otomatik yeniden bağlanır." },
      { id: "UAT-07.7", title: "İki Katmanlı Hibrit RAG & Zamanlanmış KB Otomatik Tarama", steps: "Bilgi Bankasında web kaynağına zamanlanmış otomatik yeniden tarama (Auto Re-Crawl) açın ve aynı sorguyu iki kez test edin.", expected: "İki katmanlı önbellek ile hızlı yanıt alınır; zamanlanmış tarama ayarı kaydedilip tetiklenir." },
      { id: "UAT-07.8", title: "Canlı Webhook Araç Çağrısı, CRM Bağlamı & Fısıltılı Sıcak Transfer", steps: "AI görüşmesinde özel API (webhook) aracı tetikleyin, kayıtlı müşteri CRM bilgisinin bağlama düştüğünü ve sıcak transferde temsilciye fısıltı özeti okunduğunu doğrulayın.", expected: "Webhook yanıtı AI tarafından sesli aktarılır; sıcak transferde temsilci önce özeti duyup sonra müşteriyle buluşur." },
      { id: "UAT-07.9", title: "Çoklu AI Ses Motoru (Gemini Live / ElevenLabs / Deepgram)", steps: "AI Asistan ayarlarından aktif ettiğiniz ses motoruyla test çağrısı yapın.", expected: "Seçili motor (Gemini Live, ElevenLabs ConvAI WS veya Deepgram akışlı LLM→TTS) kesintisiz ses üretir." },
      { id: "UAT-07.10", title: "LLM Senaryo Simülatörü & AI-to-AI Persona Test Süiti", steps: "Senaryo editöründe canlı LLM simülatörünü çalıştırın ve AI-to-AI otomatik persona testini başlatın.", expected: "Gerçek LLM yanıtlarıyla çok turlu diyalog ve persona puanlaması tamamlanır." },
      { id: "UAT-07.11", title: "AI Ses B-2 Kurumsal Özellikleri (Aç/Kapa Paketi)", steps: "AI Asistan & Bütçe ayarlarından MCP istemci, Inbound Denoise, Çağrı İçi DTMF, Tool Filler, Telaffuz Sözlüğü, Cross-Call Memory, Smart Barge-In, JSON Çıkarımı, Maliyet Telemetrisi/Sert Bütçe ve Prompt Versiyon/Geri Alma seçeneklerini test edin.", expected: "Tüm aç/kapa anahtarları kaydedilir, telemetri/bütçe sınırı ve prompt geri alma sorunsuz çalışır." }
    ]
  },
  {
    id: "m8",
    title: "8. Omnichannel (WhatsApp, Telegram, E-Posta)",
    tests: [
      { id: "UAT-08.1", title: "WhatsApp Yeni Oturum 3 Butonlu Karşılama", steps: "Daha önce yazmamış bir numaradan 0850 WhatsApp hattına mesaj gönderin.", expected: "[Fiyat ve Bilgi], [Randevu Al], [Canlı Temsilci] hızlı yanıt butonları gelir." },
      { id: "UAT-08.2", title: "Canlı Temsilci Devri & Mesajlaşma", steps: "Canlı Temsilci seçip Ortak Gelen Kutusu'ndan müşteriye cevap yazın.", expected: "Oturum insana devredilir, mesaj müşteriye anında ulaşır." },
      { id: "UAT-08.3", title: "Cevapsız Çağrı Otomatik WhatsApp Mesajı", steps: "Dışarıdan santrali arayıp açılmadan kapatın.", expected: "Arayan cep numarasına otomatik WhatsApp bilgilendirme mesajı gider." },
      { id: "UAT-08.4", title: "Toplu WhatsApp Yayını (CSV İçe Aktar)", steps: "2 test numarası içeren CSV dosyası seçip yayın ekranını doğrulayın.", expected: "Numaralar otomatik temizlenir, tekilleştirilir ve gönderim çalışır." },
      { id: "UAT-08.5", title: "Rehbere Kaydet & İsim Eşleştirme", steps: "Kayıtsız bir WhatsApp numarasını sohbet içinden Rehbere Kaydet ile kaydedin.", expected: "Kişi adı anında sohbet başlığında görünür ve kaydet butonu gizlenir." },
      { id: "UAT-08.6", title: "E-Posta (SMTP) Test Bildirimi", steps: "E-Mail Bildirimleri ekranından test e-postası gönderin.", expected: "Test e-postası kurumsal HTML şablonuyla gelen kutusuna ulaşır." }
    ]
  },
  {
    id: "m9",
    title: "9. Raporlar, Ses Kayıtları & Denetim Logları",
    tests: [
      { id: "UAT-09.1", title: "CDR Filtreleme, Ses Dinleme & İndirme", steps: "Raporlar → CDR ekranında tarih/numara filtreleyip bir ses kaydını oynatın ve indirin.", expected: "Waveform oynatıcı sorunsuz çalar ve dosya eksiksiz iner." },
      { id: "UAT-09.2", title: "Kurumsal Raporlar (SLA, Mola, MOS, Voicemail, Konferans)", steps: "Her bir kurumsal rapor ekranını tek tek açıp tarih aralığı değiştirin.", expected: "Hiçbir raporda 500/boş çökme olmadan veriler listelenir." },
      { id: "UAT-09.3", title: "5 Analitik Rapor (A/B, Çile, Sadakat, Sessizlik, CEO)", steps: "Çağrı olmayan bir tarih aralığı seçip 5 rapora bakın, ardından çağrı olan bugünü seçin.", expected: "Boş tarihte sahte %74/4.6 yerine gerçek 0 görünür; dolu tarihte gerçek veriden hesaplanır." },
      { id: "UAT-09.4", title: "Zamanlanmış Rapor 'Şimdi Çalıştır'", steps: "Zamanlanmış Raporlar ekranından bir raporu Şimdi Çalıştır ile tetikleyin.", expected: "Rapor e-posta eki olarak hatasız iletilir." },
      { id: "UAT-09.5", title: "Olay Günlükleri (Audit) CSV & JSON İndirme", steps: "Olay Günlükleri ekranında CSV ve JSON butonlarına tıklayın.", expected: "Gerçek IP bilgileriyle UTF-8 Türkçe uyumlu CSV ve JSON dosyaları iner." },
      { id: "UAT-09.6", title: "Tüm Santral (17 PBX), Çağrı Merkezi & AI Raporlarında Grafik Modu", steps: "Santral (CDR + 16 rapor), Çağrı Merkezi ve AI raporlarında Tablo / Grafik modu geçişini tek tek kontrol edin.", expected: "Tüm raporlarda SVG grafikler seçili tema rengiyle hatasız ve taşmadan çizilir." },
      { id: "UAT-09.7", title: "Acil Durum Raporu Tarih Seçici & PCM Sessizlik/Söz Kesme Analitiği", steps: "Acil Durum Bildirim Raporunda Bugün/Son 7 Gün/Son 30 Gün + takvim filtresini deneyin; çağrı detayında PCM sessizlik ve söz kesme oranlarını kontrol edin.", expected: "Tarih seçici diğer raporlarla birebir aynı çalışır; PCM sessizlik/talk-over verileri görünür." },
      { id: "UAT-09.8", title: "WFM (Shrinkage / Erlang-C), Utilization & Gerçek FCR Raporları", steps: "WFM vardiya/kapasite planlama ekranını ve performans raporlarındaki Utilization ile gerçek FCR sütunlarını kontrol edin.", expected: "Erlang-C personel hesabı, verimlilik (Utilization) ve tekrar arama bazlı gerçek FCR değerleri doğru hesaplanır." }
    ]
  },
  {
    id: "m10",
    title: "10. Dialer, CRM & Harici REST API",
    tests: [
      { id: "UAT-10.1", title: "Dialer Kampanya Oluşturma & Başlat/Duraklat", steps: "Kendi test numaranızla kampanya açın, Başlat ve ardından Duraklat tuşuna basın.", expected: "Sahte demo kişiler yok; Başlat deyince gerçek AMI çağrısı başlatılır, Duraklat anında keser." },
      { id: "UAT-10.2", title: "Hazır CRM Canlı HTTP Bağlantı Testi", steps: "CRM Entegrasyonlarında Simülasyon Modunu kapatıp bir HTTP URL ile Test Et deyin.", expected: "Gerçek HTTP durum kodu ve ms gecikme ölçümü döner." },
      { id: "UAT-10.3", title: "Kurumsal Dış API Token (X-API-Key)", steps: "Yeni API anahtarı üretin ve GET /api/v1/status çağrısını test edin.", expected: "Geçerli token 200 döner, yetkisiz/geçersiz token 401/403 ile reddedilir." },
      { id: "UAT-10.4", title: "Evrensel API Canlı Logları", steps: "Evrensel API Sihirbazı ekranındaki canlı log alanını kontrol edin.", expected: "Sahte MNG/tckn logları yok; gerçek API kayıtları görünür." },
      { id: "UAT-10.5", title: "Giden AI Dialer & Telesekreter Algılama (AMD)", steps: "AI temsilci atanmış giden Dialer kampanyası başlatıp insan açışı ve telesekreter durumunu test edin.", expected: "Çağrı AI asistana bağlanır ve telesekreter algılama (AMD) sonucu rapora işlenir." }
    ]
  },
  {
    id: "m11",
    title: "11. API Rate Limit & Merkezi Hata Yönetimi",
    tests: [
      { id: "UAT-11.1", title: "Rate Limit Kural Simülatörü", steps: "API Hız Limiti → Kural Simülatörü'nde POST /api/auth/login ve POST /api/calls/register test edin.", expected: "Login için Kimlik Doğrulama Koruması, calls/register için Muaf sonucu döner." },
      { id: "UAT-11.2", title: "Özel Kural Ekleme & Özel Silme Modalı", steps: "Kırmızı + butonuyla geçici bir test kuralı ekleyin ve silin.", expected: "Kural eklenir; silerken tarayıcı confirm() yerine uygulama onay modalı açılır." },
      { id: "UAT-11.3", title: "Manuel Test IP Karantina & Kaldırma", steps: "Canlı İhlaller sekmesinde örnek bir IP (198.51.100.10) engelleyip tekrar Kaldır deyin.", expected: "IP karantinaya alınır ve tek tıkla engeli kalkar." },
      { id: "UAT-11.4", title: "Merkezi Hata Yönetimi Test & Yaşam Döngüsü", steps: "Test Hatası oluştur → Satıra tıkla Stack Trace incele → Çözüldü yap → Çözülenleri Temizle.", expected: "Tüm adımlar hatasız tamamlanır ve kayıt temizlenir." },
      { id: "UAT-11.5", title: "Genel Tur Sonu Sıfır Açık Hata Kontrolü", steps: "Diğer modülleri gezdikten sonra Merkezi Hata Yönetimi'ni yenileyin.", expected: "Açık gerçek Frontend veya Backend hata sayısı 0 olmalıdır." }
    ]
  },
  {
    id: "m12",
    title: "12. Otel PMS, Acil Durum & Toplu Konfig",
    tests: [
      { id: "UAT-12.1", title: "Otel & PMS Temel Akışı (*78 Housekeeping & Uyandırma)", steps: "Test odasına Check-In yapın, kat hizmetleri (*78) ve uyandırma (*55 / AMI) test edin, Check-Out yapın.", expected: "Oda durumu, folio, *78 housekeeping (*74 Patron-Sekreter ile çakışmadan) ve uyandırma araması sorunsuz çalışır." },
      { id: "UAT-12.2", title: "Acil Durum Bildirim Merkezi", steps: "Test profili oluşturup test alarmı tetikleyin.", expected: "Hedeflere anons/DTMF araması ve e-posta alarmı gider." },
      { id: "UAT-12.3", title: "Toplu Konfigürasyon Merkezi", steps: "Toplu Konfigürasyon sekmesini açıp 2 test kullanıcısında ayar önizleyin/uygulayın.", expected: "Ekran tam genişlikte düzgün açılır ve toplu güncelleme kaydedilir." }
    ]
  },
  {
    id: "m13",
    title: "13. Görsel, Gece/Gündüz Modu & Tema",
    tests: [
      { id: "UAT-13.1", title: "Gece Modu (Dark Mode) Görsel Kontrolü", steps: "Gece moduna geçip CallFlow, Raporlar, Kullanıcılar, Evrensel API ve Sistem Ayarlarını gezin.", expected: "Kayıp kenarlık, görünmeyen metin veya bozuk kontrast yok." },
      { id: "UAT-13.2", title: "Dinamik Tema Rengi Değişimi", steps: "Profil ayarlarından tema rengini değiştirin (örn. Emerald / Blue) ve panelleri gezin.", expected: "Tüm ana butonlar, aktif sekmeler ve Tenant/Rate Limit/Error Center renkleri anında uyarlanır." },
      { id: "UAT-13.3", title: "Türkçe URL Slug & F5 Koruma", steps: "Farklı rapor ve ayar alt sekmelerinde URL'yi kontrol edip F5 basın.", expected: "URL Türkçe slug gösterir ve yenilemede aynı sekmede kalır." },
      { id: "UAT-13.4", title: "Profil Modalı 'Vazgeç' Butonu & Dar Ekran", steps: "Profil ayarları modalını açıp Vazgeç butonunu ve dar ekranda tabloları kontrol edin.", expected: "Vazgeç butonu nötr gri/beyaz stildedir; tablolar yatay kayar, taşma yapmaz." },
      { id: "UAT-13.5", title: "Santral Panosu Kotaları, Dış IP, Sol Menü Kartı & Ortalanmış Arama", steps: "Santral Panosu, üst bar Global Search ve sol menü altındaki Sistem Çevrimiçi/Versiyon kartını farklı tema renklerinde (örn. kırmızı) kontrol edin.", expected: "Global Search tam ortalıdır; Sistem Çevrimiçi yazısı her zaman yeşildir; Eş zamanlı çağrı, Abone durumu ve Dış IP alanları doğru dolar." }
    ]
  },
  {
    id: "m14",
    title: "14. Yedekleme & Elektrik Kesintisi (Reboot)",
    tests: [
      { id: "UAT-14.1", title: "Tam Sistem Yedeği & İndirme", steps: "Sistem Yedekleme ekranından yeni yedek alın ve dosyanın indiğini doğrulayın.", expected: "Yedek arşivi oluşur ve sıfırdan büyük boyutta indirilir." },
      { id: "UAT-14.2", title: "Geri Yükleme Noktası", steps: "Geri Yükleme Noktası ekranından anlık kayıt oluşturun.", expected: "Kayıt listede zaman damgasıyla görünür." },
      { id: "UAT-14.3", title: "Sunucu Reboot Sonrası Otomatik Ayağa Kalkma", steps: "Test sunucusuna reboot atın, 60 sn bekleyip tüm servisleri (Panel, Asterisk, Redis, TFTP, Telefon) kontrol edin.", expected: "Elle müdahale olmadan tüm servisler otomatik başlar ve telefon tekrar kayıt olur." },
      { id: "UAT-14.4", title: "Reboot Sonrası Otomatik Preflight QA", steps: "Yukarıdaki 'Hızlı Sağlık Kontrolü' butonuna veya sunucuda preflight_qa.py'ye basın.", expected: "Tüm servisler yeşil (0 FAIL) döner — sistem müşteri teslimine hazırdır!" }
    ]
  },
  {
    id: "m15",
    title: "15. AI Kalite Triyaj, Hibrit QA & Kalibrasyon",
    tests: [
      { id: "UAT-15.1", title: "AI Kalite Triyaj Merkezi & 3 Katmanlı Akıllı Huni", steps: "Sol menüdeki AI grubundan AI Kalite Triyaj ekranını açın; 2 sekmeyi, sürüklenebilir sütun ayırıcıyı, ortalanmış Filtre modalını ve canlı senkronu test edin.", expected: "Ekran hatasız açılır, iki sütun eşit yükseklikte sürüklenerek boyutlanır ve filtreler anlık uygulanır." },
      { id: "UAT-15.2", title: "Süpervizör İzleme Yetkisi & Zil (Bell) Triyaj Bildirimleri", steps: "Kısıtlı kuyruk/kullanıcı yetkili süpervizörle Triyaj ekranına girin; çağrı sonrası oluşan triyaj uyarılarını üst bardaki zil menüsünde kontrol edin.", expected: "Yalnızca yetkili kuyruk/kullanıcı kayıtları görünür; uyarılar zil listesine ve portal bildirimlerine düşer." },
      { id: "UAT-15.3", title: "Hibrit Manuel QA Puanlama, İtiraz (Dispute) & Kalibrasyon", steps: "Bir çağrıya manuel QA puanı verin, temsilci itirazı (dispute) açıp yanıtlayın ve Kalibrasyon ekranını kontrol edin.", expected: "Manuel puanlama, itiraz akışı ve değerlendirici kalibrasyon karşılaştırması sorunsuz kaydedilir." }
    ]
  },
  {
    id: "m16",
    title: "16. Web Sitesi, Dokümantasyon & Satış PDF",
    tests: [
      { id: "UAT-16.1", title: "Kurumsal Web Sitesi (www.nornia.com.tr)", steps: "www.nornia.com.tr sayfasını açıp yeni özellik listesini ve ekran görsellerini kontrol edin.", expected: "Yeni eklenen özellikler eksiksiz yer alır ve tüm görseller güncel temadadır (eski turuncu tema görseli yok)." },
      { id: "UAT-16.2", title: "Dokümantasyon Portalı (dokuman.nornia.com.tr) & Satış PDF", steps: "dokuman.nornia.com.tr üzerinde yeni modül sayfalarını, ekran görüntülerini, PDF indirmeyi ve 12 sayfalık Satış Kataloğu PDF'ini kontrol edin.", expected: "Görsellerde Sistem Kontrolü popup'ı görünmez, tüm PDF'ler güncel tema görselleriyle temiz açılır." }
    ]
  },
  {
    id: "m17",
    title: "17. Tarayıcı & Microsoft Teams Eklentileri (Chrome Click-to-Dial & Teams Add-On)",
    tests: [
      { id: "UAT-17.1", title: "Chrome Click-to-Dial — Paket İndirme & Kurulum", steps: "dokuman.nornia.com.tr/masaustu-mobil-ve-webphone/ (veya /downloads/nornia-click-to-dial.zip) adresinden ZIP paketini indirip chrome://extensions üzerinden Geliştirici Modu → Paketlenmemiş Öğe Yükle ile kurun.", expected: "Eklenti hatasız yüklenir, yeni Nornia ikonu araç çubuğunda görünür ve Ayarlar → Bağlantıyı Test Et yeşil onay döner." },
      { id: "UAT-17.2", title: "Chrome Click-to-Dial — Sayfada Numara Algılama & Sağ Tık ile Arama", steps: "Herhangi bir CRM, ERP veya web sayfasında 05xx / 0850 / 0212 telefon numarası açın; yanındaki Nornia ikonuna tıklayın ve ayrıca bir numarayı seçip sağ tık → 'Nornia ile Ara' seçeneğini deneyin.", expected: "Sayfadaki numaraların yanında hafif arama butonu çıkar; tıklama veya sağ tık sonrası masaüstü bildirimi ve sayfa içi onay toast'ı görünür." },
      { id: "UAT-17.3", title: "Chrome Click-to-Dial — API Originate & Hızlı Web Telefon Modları", steps: "Önce API Originate modunda (calls:write anahtarı + dahili) bir arama başlatın; ardından eklenti ayarlarından 'Hızlı Web Telefon' moduna geçip yeni bir numaraya tıklayın.", expected: "API modunda önce kendi dahiliniz çalar, açınca hedef aranır; Web Telefon modunda açık Nornia Web Telefon sekmesi öne gelip numara tuş takımına otomatik dolar." },
      { id: "UAT-17.4", title: "Microsoft Teams Add-On — Dinamik ZIP Paketi İndirme", steps: "https://<santral-adresi>/api/downloads/teams-app adresine gidip paketi indirin; ZIP içindeki manifest.json, color.png (192x192) ve outline.png (32x32) dosyalarını kontrol edin.", expected: "Santral alan adınıza özel validDomains ve /teams sekmeleri otomatik işlenmiş geçerli bir Teams Manifest v1.17 ZIP paketi iner." },
      { id: "UAT-17.5", title: "Microsoft Teams Add-On — Teams Yükleme, /teams Oturum & Tema Uyumu", steps: "Teams Admin Center (veya Teams → Uygulamalar → Özel Uygulama Yükle) üzerinden nornia-teams-app.zip paketini yükleyin ve sol menüden Nornia Telefon sekmesini açıp giriş yapın.", expected: "iframe/CSP engeli olmadan /teams ekranı açılır; Teams Açık/Koyu temasına otomatik uyum sağlar ve giriş sonrası Web Telefon, Kayıp Çağrı, Geçmiş ve Rehber sekmeleri çalışır." },
      { id: "UAT-17.6", title: "Microsoft Teams Add-On — Teams İçi Mikrofon & WebRTC Çağrı Testi", steps: "Microsoft Teams içindeki Nornia Telefon sekmesinden mikrofon iznini onaylayıp bir dahili veya dış numara arayın; görüşme sırasında Kayıp Çağrı / Rehber sekmelerine geçip geri dönün.", expected: "Teams içi WebRTC sesi çift yönlü net kurulur; sekme değiştirirken aktif çağrı kesilmez." }
    ]
  },
  {
    id: "m18",
    title: "18. Nornia CX / VoC Suite (Anket, Kapalı Döngü Vaka, EX & İtibar)",
    tests: [
      { id: "UAT-18.1", title: "Anket Stüdyosu — Hazır Şablon, Dallanan /s/{token} & NPS Hesabı", steps: "CX / VoC Suite → Anket Stüdyosu'nda 'Hazır Şablon Yükle'ye basın, NPS anketi için Link Üret → Önizle açın; NPS 5 seçip dallanan 'Neden' sorusunun açıldığını görerek gönderin.", expected: "Anket giriş istemeden mobilde/webde açılır, dallanan soru dinamik belirir, yanıt kaydedilir ve VoC Pano NPS skoru güncellenir." },
      { id: "UAT-18.2", title: "Kapalı Döngü (Closed-Loop) Otomatik Vaka & SLA Geri Sayımı", steps: "UAT-18.1'de düşük puan (NPS ≤ 6) gönderdikten sonra 'Kapalı Döngü Vakalar' sekmesini açın, vakayı seçip çözüm notu girerek 'Teyit Anketi Gönder & Döngüyü Kapat' butonuna basın.", expected: "Düşük puanda ilgili departmana SLA geri sayımlı vaka otomatik açılır; çözüm sonrası durum 'Teyit Anketi Gönderildi' / 'Döngü Kapandı' olur." },
      { id: "UAT-18.3", title: "Çalışan Deneyimi (EX / eNPS) & Min. 5 Kişi Anonimlik Kalkanı", steps: "Çalışan Deneyimi sekmesinden bir departman için toplu anonim link üretin ve 1–2 test yanıtı gönderin.", expected: "Yanıtlarda çalışan kimliği görünmez; 5 kişiden az yanıt veren departmanın skoru 'Gizlilik Maskeli' olarak gizlenir." },
      { id: "UAT-18.4", title: "İtibar Merkezi — Webhook, AI Yanıt Önerisi & Vaka Dönüşümü", steps: "İtibar & Yorum Merkezi'nden 2 yıldızlı bir test yorumu ekleyin; otomatik AI yanıt önerisini düzenleyip yayınlayın ve 'Vaka (Ticket) Aç' butonunu test edin.", expected: "AI duygu ve konu etiketlerini otomatik çıkarır, nazik Türkçe yanıt önerir ve tek tıkla SLA'lı vaka oluşturur." },
      { id: "UAT-18.5", title: "Rakip Kıyaslama (Competitive Intelligence) Özellik Matrisi", steps: "Rakip Kıyaslama sekmesinden kendi markanız ve 1 rakip marka için yorumlar ekleyip tabloyu inceleyin.", expected: "Fiyat, Kargo, Müşteri Hizmetleri, Kalite gibi özelliklerde 0–100 skorları ve rakiplerin AI zayıf noktaları karşılaştırmalı listelenir." }
    ]
  }
];

const FLAT_TESTS = UAT_MODULES.flatMap((m) =>
  m.tests.map((t) => ({ ...t, moduleId: m.id, moduleTitle: m.title }))
);

const STATUS_BADGE = {
  pass: { label: "Başarılı", cls: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30" },
  fail: { label: "Hatalı", cls: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30" },
  skip: { label: "Atlandı", cls: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30" },
  pending: { label: "Bekliyor", cls: "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700" }
};

export default function UatQaCenterPanel({ backendHost = "localhost:8000", userPermissions = [] }) {
  const { bg, hover, text, ring, lightBg, borderLight } = useTheme();
  const apiBase = buildApiBase(backendHost);

  const canWrite =
    !Array.isArray(userPermissions) ||
    userPermissions.length === 0 ||
    userPermissions.includes("*") ||
    userPermissions.includes("uat_qa_center:write");
  const canDelete =
    !Array.isArray(userPermissions) ||
    userPermissions.length === 0 ||
    userPermissions.includes("*") ||
    userPermissions.includes("uat_qa_center:delete");

  const [results, setResults] = useState({}); // { "UAT-01.1": { status: "pass"|"fail"|"skip", note: "", updated_at } }
  const [currentTestId, setCurrentTestId] = useState(FLAT_TESTS[0].id);
  const [noteDraft, setNoteDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [expandedMod, setExpandedMod] = useState("m1");
  const [filterMode, setFilterMode] = useState("all"); // all | pending | fail | pass
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedFailed, setCopiedFailed] = useState(false);
  const [quickChecks, setQuickChecks] = useState(null);
  const [quickSummary, setQuickSummary] = useState(null);
  const [quickLoading, setQuickLoading] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (msg, kind = "success") => {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 3500);
  };

  const loadProgress = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/api/system/uat-progress`);
      if (res.ok) {
        const data = await res.json();
        const prog = data.progress || {};
        const loadedRes = prog.results && typeof prog.results === "object" ? prog.results : {};
        setResults(loadedRes);
        const startId = prog.current_test_id && FLAT_TESTS.some((t) => t.id === prog.current_test_id)
          ? prog.current_test_id
          : FLAT_TESTS[0].id;
        setCurrentTestId(startId);
        const found = FLAT_TESTS.find((t) => t.id === startId);
        if (found) setExpandedMod(found.moduleId);
        setNoteDraft(loadedRes[startId]?.note || "");
      }
    } catch {
      // Fallback to localStorage if backend unavailable
      try {
        const raw = localStorage.getItem("nornia_uat_progress_v1");
        if (raw) {
          const parsed = JSON.parse(raw);
          setResults(parsed.results || {});
          if (parsed.current_test_id) setCurrentTestId(parsed.current_test_id);
        }
      } catch {}
    } finally {
      setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    loadProgress();
  }, [loadProgress]);

  const persistProgress = async (nextResults, nextCurrentId) => {
    try {
      localStorage.setItem(
        "nornia_uat_progress_v1",
        JSON.stringify({ results: nextResults, current_test_id: nextCurrentId })
      );
    } catch {}
    if (!canWrite) return;
    setSaving(true);
    try {
      await fetch(`${apiBase}/api/system/uat-progress`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          results: nextResults,
          current_test_id: nextCurrentId
        })
      });
    } catch {
      // localStorage already saved
    } finally {
      setSaving(false);
    }
  };

  const currentIdx = Math.max(0, FLAT_TESTS.findIndex((t) => t.id === currentTestId));
  const currentTest = FLAT_TESTS[currentIdx] || FLAT_TESTS[0];
  const currentEntry = results[currentTest.id] || { status: "pending", note: "" };

  const selectTest = (testId) => {
    const t = FLAT_TESTS.find((x) => x.id === testId);
    if (!t) return;
    setCurrentTestId(t.id);
    setExpandedMod(t.moduleId);
    setNoteDraft(results[t.id]?.note || "");
  };

  const stats = useMemo(() => {
    const total = FLAT_TESTS.length;
    let pass = 0;
    let fail = 0;
    let skip = 0;
    FLAT_TESTS.forEach((t) => {
      const st = results[t.id]?.status;
      if (st === "pass") pass += 1;
      else if (st === "fail") fail += 1;
      else if (st === "skip") skip += 1;
    });
    const completed = pass + fail + skip;
    const pending = total - completed;
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    const passPct = total > 0 ? Math.round((pass / total) * 100) : 0;
    return { total, pass, fail, skip, pending, completed, pct, passPct };
  }, [results]);

  const markAndAdvance = async (status) => {
    if (!canWrite) return;
    const nextResults = {
      ...results,
      [currentTest.id]: {
        status,
        note: noteDraft.trim(),
        updated_at: new Date().toISOString()
      }
    };
    const nextTest = FLAT_TESTS[currentIdx + 1] || currentTest;
    setResults(nextResults);
    setCurrentTestId(nextTest.id);
    setExpandedMod(nextTest.moduleId);
    setNoteDraft(nextResults[nextTest.id]?.note || "");
    await persistProgress(nextResults, nextTest.id);
    if (currentIdx === FLAT_TESTS.length - 1) {
      showToast("Son test adımı kaydedildi!");
    }
  };

  const saveNoteOnly = async () => {
    if (!canWrite) return;
    const nextResults = {
      ...results,
      [currentTest.id]: {
        status: currentEntry.status || "pending",
        note: noteDraft.trim(),
        updated_at: new Date().toISOString()
      }
    };
    setResults(nextResults);
    await persistProgress(nextResults, currentTest.id);
    showToast("Test notu kaydedildi.");
  };

  const jumpToFirstPending = () => {
    const firstPend = FLAT_TESTS.find((t) => !results[t.id]?.status || results[t.id]?.status === "pending");
    if (firstPend) {
      selectTest(firstPend.id);
      showToast(`Kaldığınız ilk teste gidildi: ${firstPend.id}`);
    } else {
      showToast("Tüm test adımları tamamlanmış görünüyor!");
    }
  };

  const runQuickHealthCheck = async () => {
    setQuickLoading(true);
    try {
      let res = await fetch(`${apiBase}/api/uat/auto-smoke`, { method: "POST" });
      if (res.status === 404) {
        res = await fetch(`${apiBase}/api/system/uat-quick-check`, { method: "POST" });
      }
      if (!res.ok) throw new Error("Otomatik sağlık & regresyon testi çalıştırılamadı");
      const data = await res.json();
      setQuickChecks(data.checks || []);
      setQuickSummary(data.summary || null);
      const failCnt = data?.summary?.fail ?? (data.checks || []).filter((c) => c.status === "fail").length;
      if (failCnt > 0) {
        showToast(`Otomatik QA testi tamamlandı: ${failCnt} kritik hata tespit edildi!`, "error");
      } else {
        showToast(`Otomatik QA testi başarılı (${(data.checks || []).length} kontrol tamamlandı).`);
      }
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setQuickLoading(false);
    }
  };

  const copyFailedSummary = () => {
    const failedItems = FLAT_TESTS.filter((t) => results[t.id]?.status === "fail");
    if (failedItems.length === 0) {
      showToast("Hatalı işaretlenmiş test bulunmuyor.");
      return;
    }
    const lines = [
      `Nornia PBX UAT Hata Listesi (${failedItems.length} madde — İlerleme: %${stats.pct})`,
      ""
    ];
    failedItems.forEach((t) => {
      const note = results[t.id]?.note || "Not girilmedi";
      lines.push(`- [${t.id}] ${t.moduleTitle} / ${t.title}: ${note}`);
    });
    navigator.clipboard?.writeText(lines.join("\n"));
    setCopiedFailed(true);
    showToast(`${failedItems.length} hatalı test panoya kopyalandı — doğrudan sohbete yapıştırabilirsiniz.`);
    setTimeout(() => setCopiedFailed(false), 2500);
  };

  const exportMarkdownReport = () => {
    const lines = [
      `# Nornia PBX Kabul Testi (UAT) Raporu`,
      `- **Tarih:** ${new Date().toLocaleString("tr-TR")}`,
      `- **Tamamlanma:** %${stats.pct} (${stats.completed}/${stats.total})`,
      `- **Başarılı:** ${stats.pass} | **Hatalı:** ${stats.fail} | **Atlandı:** ${stats.skip} | **Bekleyen:** ${stats.pending}`,
      "",
      "| ID | Modül | Test | Durum | Not |",
      "|---|---|---|---|---|"
    ];
    FLAT_TESTS.forEach((t) => {
      const r = results[t.id] || { status: "pending", note: "" };
      const lbl = STATUS_BADGE[r.status]?.label || "Bekliyor";
      const safeNote = String(r.note || "-").replace(/\|/g, "/").replace(/\n/g, " ");
      lines.push(`| ${t.id} | ${t.moduleTitle} | ${t.title} | ${lbl} | ${safeNote} |`);
    });
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nornia-uat-raporu-${formatLocalYmd()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleConfirmReset = async () => {
    try {
      await fetch(`${apiBase}/api/system/uat-progress`, { method: "DELETE" });
    } catch {}
    try {
      localStorage.removeItem("nornia_uat_progress_v1");
    } catch {}
    setResults({});
    setCurrentTestId(FLAT_TESTS[0].id);
    setExpandedMod("m1");
    setNoteDraft("");
    setConfirmResetOpen(false);
    showToast("Tüm test ilerlemesi sıfırlandı.");
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
        Kabul Testi (UAT) ilerlemesi yükleniyor...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-[130] px-4 py-3 rounded-xl shadow-xl border text-xs font-bold flex items-center gap-2.5 ${
            toast.kind === "error"
              ? "bg-rose-950/95 border-rose-500/40 text-rose-100"
              : "bg-emerald-950/95 border-emerald-500/40 text-emerald-100"
          }`}
        >
          {toast.kind === "error" ? <AlertTriangle size={15} /> : <CheckCircle2 size={15} />}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Top Progress Header Card */}
      <div className={"p-5 rounded-2xl bg-white dark:bg-slate-900 border shadow-sm space-y-4 " + borderLight}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className={"w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 " + lightBg + " " + text}>
              <ClipboardCheck size={22} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Müşteri Kurulum Öncesi Kabul Testi (UAT) Merkezi
                </h3>
                <span className={"px-2.5 py-0.5 rounded-full text-xs font-black " + lightBg + " " + text}>
                  %{stats.pct} Tamamlandı
                </span>
                <InfoTooltip
                  title="İnteraktif Kabul Testi (UAT)"
                  text="Tüm santral modüllerini tek tek adım adım test edin, not alın, ilerlemenizi sunucuda saklayın. Test bittiğinde bu ekranı sistemden tek adımda kaldırabiliriz."
                />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {stats.total} test adımı • {UAT_MODULES.length} modül • Kaldığınız adım otomatik kaydedilir ({saving ? "Kaydediliyor..." : "Senkronize"}).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={runQuickHealthCheck}
              disabled={quickLoading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Play size={13} className={text} />
              <span>{quickLoading ? "Test Koşuluyor..." : "Otomatik QA Sağlık Testi (10 Kontrol)"}</span>
            </button>
            <button
              type="button"
              onClick={jumpToFirstPending}
              className={"inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-white shadow-sm " + bg + " " + hover}
            >
              <Bookmark size={13} />
              <span>Kaldığım Yere Git</span>
            </button>
            <button
              type="button"
              onClick={copyFailedSummary}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-500/30 bg-rose-500/5 text-rose-600 dark:text-rose-400 hover:bg-rose-500/15 text-xs font-bold"
            >
              {copiedFailed ? <Check size={13} /> : <Copy size={13} />}
              <span>Hatalıları Kopyala ({stats.fail})</span>
            </button>
            <button
              type="button"
              onClick={exportMarkdownReport}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download size={13} />
              <span>Rapor (.md)</span>
            </button>
            {canDelete && stats.completed > 0 && (
              <button
                type="button"
                onClick={() => setConfirmResetOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-500 hover:text-rose-600 hover:border-rose-300"
                title="Tüm test ilerlemesini sıfırla"
              >
                <RotateCcw size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Main Progress Bar + Counters */}
        <div className="space-y-2.5">
          <div className="w-full h-3.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
            <div
              style={{ width: `${(stats.pass / stats.total) * 100}%` }}
              className="h-full bg-emerald-500 transition-all duration-300"
              title={`Başarılı: ${stats.pass}`}
            />
            <div
              style={{ width: `${(stats.fail / stats.total) * 100}%` }}
              className="h-full bg-rose-500 transition-all duration-300"
              title={`Hatalı: ${stats.fail}`}
            />
            <div
              style={{ width: `${(stats.skip / stats.total) * 100}%` }}
              className="h-full bg-amber-400 transition-all duration-300"
              title={`Atlandı: ${stats.skip}`}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between">
              <span className="font-bold text-emerald-700 dark:text-emerald-400">Başarılı</span>
              <span className="font-black text-emerald-700 dark:text-emerald-300">
                {stats.pass} (%{stats.passPct})
              </span>
            </div>
            <div className="px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-between">
              <span className="font-bold text-rose-700 dark:text-rose-400">Hatalı</span>
              <span className="font-black text-rose-700 dark:text-rose-300">{stats.fail}</span>
            </div>
            <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-between">
              <span className="font-bold text-amber-700 dark:text-amber-400">Atlandı</span>
              <span className="font-black text-amber-700 dark:text-amber-300">{stats.skip}</span>
            </div>
            <div className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <span className="font-bold text-slate-600 dark:text-slate-300">Bekleyen</span>
              <span className="font-black text-slate-900 dark:text-white">{stats.pending}</span>
            </div>
          </div>
        </div>

        {/* Optional Quick Health Check Banner */}
        {Array.isArray(quickChecks) && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            {quickSummary && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                <span>
                  Otomatik Regresyon &amp; Sağlık Özeti: {quickSummary.pass}/{quickSummary.total} Başarılı
                  {quickSummary.warn > 0 ? ` • ${quickSummary.warn} Uyarı` : ""}
                  {quickSummary.fail > 0 ? ` • ${quickSummary.fail} Hata` : ""}
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  Toplam süre: {quickSummary.duration_ms} ms
                </span>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {quickChecks.map((ck, i) => (
                <div
                  key={ck.id || i}
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-2 text-[11px]"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-800 dark:text-slate-200 truncate">{ck.name}</div>
                    <div className="text-slate-500 truncate" title={ck.detail}>{ck.detail}</div>
                  </div>
                  <div className="flex flex-col items-end gap-0.5 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                        ck.status === "pass"
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          : ck.status === "fail"
                            ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                            : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      {ck.status === "pass" ? "OK" : ck.status === "fail" ? "HATA" : "UYARI"}
                    </span>
                    {typeof ck.duration_ms === "number" && (
                      <span className="text-[9px] font-mono text-slate-400">{ck.duration_ms}ms</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Main 2-Column Interactive Runner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT: Module & Test Navigator */}
        <div className={"lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border shadow-sm overflow-hidden " + borderLight}>
          <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 space-y-2.5">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Test ara (örn. 2FA, BLF, WhatsApp, ChanSpy)..."
                className={"w-full pl-8 pr-3 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 " + ring}
              />
            </div>
            <div className="flex items-center gap-1.5">
              {[
                { id: "all", label: `Tümü (${stats.total})` },
                { id: "pending", label: `Kalan (${stats.pending})` },
                { id: "fail", label: `Hatalı (${stats.fail})` },
                { id: "pass", label: `Geçen (${stats.pass})` }
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilterMode(f.id)}
                  className={
                    "flex-1 py-1 rounded-lg text-[10px] font-extrabold transition-colors " +
                    (filterMode === f.id
                      ? `${bg} text-white`
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700")
                  }
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[600px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
            {UAT_MODULES.map((mod) => {
              const modDone = mod.tests.filter((t) => results[t.id]?.status && results[t.id]?.status !== "pending").length;
              const modFail = mod.tests.filter((t) => results[t.id]?.status === "fail").length;
              const modPct = Math.round((modDone / mod.tests.length) * 100);
              const q = searchQuery.trim().toLowerCase();
              const visibleTests = mod.tests.filter((t) => {
                const st = results[t.id]?.status || "pending";
                if (filterMode !== "all" && st !== filterMode) return false;
                if (q && !(`${t.id} ${t.title} ${t.steps} ${mod.title}`).toLowerCase().includes(q)) return false;
                return true;
              });
              if (visibleTests.length === 0 && (q || filterMode !== "all")) return null;
              const isOpen = expandedMod === mod.id || Boolean(q) || filterMode !== "all";

              return (
                <div key={mod.id}>
                  <button
                    type="button"
                    onClick={() => setExpandedMod(isOpen ? "" : mod.id)}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100 truncate">
                        {mod.title}
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            style={{ width: `${modPct}%` }}
                            className={`h-full ${modFail > 0 ? "bg-rose-500" : modPct === 100 ? "bg-emerald-500" : bg}`}
                          />
                        </div>
                        <span className="text-[10px] font-bold text-slate-500 shrink-0">
                          {modDone}/{mod.tests.length} (%{modPct})
                        </span>
                      </div>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="bg-slate-50/50 dark:bg-slate-950/30 px-2 pb-2 space-y-1">
                      {visibleTests.map((t) => {
                        const st = results[t.id]?.status || "pending";
                        const isCur = t.id === currentTest.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => selectTest(t.id)}
                            className={
                              "w-full px-2.5 py-2 rounded-xl text-left flex items-center gap-2 text-xs transition-all border " +
                              (isCur
                                ? `${lightBg} ${text} border-primary/30 font-extrabold shadow-2xs`
                                : "border-transparent text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800/70")
                            }
                          >
                            {st === "pass" ? (
                              <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />
                            ) : st === "fail" ? (
                              <XCircle size={14} className="text-rose-500 shrink-0" />
                            ) : st === "skip" ? (
                              <SkipForward size={14} className="text-amber-500 shrink-0" />
                            ) : (
                              <Circle size={14} className="text-slate-300 dark:text-slate-600 shrink-0" />
                            )}
                            <span className="font-mono text-[10px] opacity-70 shrink-0">{t.id}</span>
                            <span className="truncate flex-1">{t.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT: Focused Step-by-Step Active Test Runner Card */}
        <div className={"lg:col-span-7 p-6 rounded-2xl bg-white dark:bg-slate-900 border shadow-sm space-y-5 " + borderLight}>
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <span className={"px-2.5 py-1 rounded-lg font-mono text-xs font-black " + lightBg + " " + text}>
                {currentTest.id}
              </span>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                Adım {currentIdx + 1} / {FLAT_TESTS.length}
              </span>
              <span className="text-xs text-slate-400">•</span>
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                {currentTest.moduleTitle}
              </span>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold border ${
                (STATUS_BADGE[currentEntry.status] || STATUS_BADGE.pending).cls
              }`}
            >
              {(STATUS_BADGE[currentEntry.status] || STATUS_BADGE.pending).label}
            </span>
          </div>

          <div className="space-y-4">
            <h4 className="text-lg font-black text-slate-900 dark:text-white leading-snug">
              {currentTest.title}
            </h4>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 space-y-1.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Sparkles size={13} className={text} />
                Ne Yapılacak (Test Adımı)
              </div>
              <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed font-medium">
                {currentTest.steps}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 space-y-1.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 size={13} />
                Beklenen Sonuç (Başarı Kriteri)
              </div>
              <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed font-medium">
                {currentTest.expected}
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  Test Notu / Tespit Edilen Hata Detayı
                </label>
                {canWrite && (
                  <button
                    type="button"
                    onClick={saveNoteOnly}
                    className={"text-[11px] font-bold hover:underline " + text}
                  >
                    Sadece Notu Kaydet
                  </button>
                )}
              </div>
              <textarea
                rows={3}
                disabled={!canWrite}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Her şey yolundaysa boş bırakabilirsiniz. Hata varsa burada not alın (örn. '32. sn ses kesildi', 'buton tıklanmıyor')..."
                className={"w-full px-3.5 py-2.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 " + ring}
              />
            </div>
          </div>

          {/* Wizard Navigation & Verdict Actions */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => selectTest(FLAT_TESTS[currentIdx - 1].id)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
              >
                <ChevronLeft size={15} />
                <span>Önceki</span>
              </button>
              <button
                type="button"
                disabled={currentIdx >= FLAT_TESTS.length - 1}
                onClick={() => selectTest(FLAT_TESTS[currentIdx + 1].id)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
              >
                <span>İleri</span>
                <ChevronRight size={15} />
              </button>
            </div>

            {canWrite && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => markAndAdvance("skip")}
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-bold"
                >
                  <SkipForward size={14} />
                  <span>Atla &amp; İleri</span>
                </button>
                <button
                  type="button"
                  onClick={() => markAndAdvance("fail")}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm"
                >
                  <XCircle size={14} />
                  <span>Hatalı &amp; İleri</span>
                </button>
                <button
                  type="button"
                  onClick={() => markAndAdvance("pass")}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-sm"
                >
                  <CheckCircle2 size={15} />
                  <span>Başarılı &amp; İleri →</span>
                </button>
              </div>
            )}
          </div>

          <div className="text-[11px] text-slate-400 flex items-center justify-between pt-1">
            <span>
              Gizli JS/API hatalarını kontrol etmek için: Sistem Ayarları → Merkezi Hata Yönetimi
            </span>
            <button
              type="button"
              onClick={() =>
                window.dispatchEvent(
                  new CustomEvent("SWITCH_SETTINGS_SUBTAB", { detail: { subTab: "error-center" } })
                )
              }
              className={"inline-flex items-center gap-1 font-bold hover:underline " + text}
            >
              <span>Hata Merkezini Aç</span>
              <ExternalLink size={11} />
            </button>
          </div>
        </div>
      </div>

      {/* CUSTOM RESET CONFIRMATION MODAL (NEVER browser confirm()) */}
      {confirmResetOpen && (
        <div className="fixed inset-0 z-[125] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 transition-opacity">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 text-center space-y-4">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-500/15 flex items-center justify-center relative">
              <span className="absolute inset-0 rounded-2xl bg-rose-500/20 animate-ping opacity-30" />
              <AlertTriangle size={28} className="text-rose-600 dark:text-rose-400 relative" />
            </div>
            <div>
              <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                Tüm Test İlerlemesini Sıfırla
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                İşaretlediğiniz tüm başarılı/hatalı durumları ve notlar silinecektir. Bu işlem geri alınamaz.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                className="flex-1 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-sm"
              >
                Sil
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
