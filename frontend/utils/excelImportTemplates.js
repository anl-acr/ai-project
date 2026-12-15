/**
 * Merkezi Excel İçe Aktarma (Import) Şablon Tanımları & Örnek Dosya Üreticisi.
 * Her şablonun sütun adları ilgili panelin handleImportExcel ayrıştırıcısıyla birebir uyumludur.
 */
import ExcelJS from "exceljs";

export const EXCEL_IMPORT_TEMPLATES = {
  users: {
    key: "users",
    title: "Kullanıcılar / Dahililer İçe Aktarma",
    subtitle: "Toplu kullanıcı ve dahili hesaplarını Excel (.xlsx) dosyasından sisteme aktarın.",
    sheetName: "Kullanicilar",
    fileName: "Ornek_Kullanicilar.xlsx",
    acceptedFormats: ".xlsx",
    notes: [
      "Aynı 'Kullanıcı Adı / E-Posta' veya 'Dahili Numara' sistemde mevcutsa kayıt güncellenir, yoksa yeni kullanıcı oluşturulur.",
      "Yeni oluşturulan kullanıcılarda 'Şifre' sütunu boş bırakılırsa varsayılan olarak 123456 atanır.",
      "Rol, Lokasyon ve Departman değerleri sistemde tanımlı isimlerle eşleştirilir."
    ],
    columns: [
      { header: "Ad Soyad", required: true, desc: "Kullanıcının tam adı ve soyadı", example: "Ahmet Yılmaz" },
      { header: "Kullanıcı Adı / E-Posta", required: true, desc: "Benzersiz giriş e-postası veya kullanıcı adı", example: "ahmet.yilmaz@sirket.com" },
      { header: "Dahili Numara", required: false, desc: "Kullanıcıya atanacak dahili numara", example: "1005" },
      { header: "Şifre", required: false, desc: "Giriş şifresi (boşsa yeni kayıtta 123456)", example: "Sifre123!" },
      { header: "Rol", required: false, desc: "Sistemde tanımlı rol adı (boşsa Standart Kullanıcı)", example: "Standart Kullanıcı" },
      { header: "Lokasyon", required: false, desc: "Sistemde tanımlı lokasyon adı", example: "Genel Merkez" },
      { header: "Departman", required: false, desc: "Sistemde tanımlı departman adı", example: "Satış" },
      { header: "Aktif", required: false, desc: "Hesap aktifliği: Evet veya Hayır (varsayılan: Evet)", example: "Evet" },
      { header: "Ses Kayıt", required: false, desc: "Çağrı ses kaydı: Evet veya Hayır (varsayılan: Evet)", example: "Evet" }
    ],
    sampleRows: [
      {
        "Ad Soyad": "Ahmet Yılmaz",
        "Kullanıcı Adı / E-Posta": "ahmet.yilmaz@sirket.com",
        "Dahili Numara": "1005",
        "Şifre": "Sifre123!",
        "Rol": "Standart Kullanıcı",
        "Lokasyon": "Genel Merkez",
        "Departman": "Satış",
        "Aktif": "Evet",
        "Ses Kayıt": "Evet"
      },
      {
        "Ad Soyad": "Ayşe Demir",
        "Kullanıcı Adı / E-Posta": "ayse.demir@sirket.com",
        "Dahili Numara": "1006",
        "Şifre": "",
        "Rol": "Standart Kullanıcı",
        "Lokasyon": "Genel Merkez",
        "Departman": "Teknik Destek",
        "Aktif": "Evet",
        "Ses Kayıt": "Evet"
      }
    ]
  },

  contacts: {
    key: "contacts",
    title: "Rehber (Kişiler) İçe Aktarma",
    subtitle: "Müşteri ve kurum rehber kayıtlarını Excel (.xlsx) dosyasından toplu olarak aktarın.",
    sheetName: "Rehber",
    fileName: "Ornek_Rehber.xlsx",
    acceptedFormats: ".xlsx",
    notes: [
      "Aynı 'Telefon Numarası' rehberde zaten kayıtlıysa mevcut kişinin bilgileri güncellenir.",
      "İsteğe bağlı olarak 'Ad' ve 'Soyad' yerine tek sütun halinde 'Ad Soyad' başlığı da kullanılabilir."
    ],
    columns: [
      { header: "Ad", required: true, desc: "Kişinin adı (veya Ad Soyad sütunu)", example: "Mehmet" },
      { header: "Soyad", required: false, desc: "Kişinin soyadı (boş bırakılırsa '-' yazılır)", example: "Kaya" },
      { header: "Telefon Numarası", required: true, desc: "Kişinin telefon numarası (benzersiz eşleşme alanı)", example: "05321112233" },
      { header: "E-posta", required: false, desc: "Kişinin e-posta adresi", example: "mehmet.kaya@firma.com" }
    ],
    sampleRows: [
      {
        "Ad": "Mehmet",
        "Soyad": "Kaya",
        "Telefon Numarası": "05321112233",
        "E-posta": "mehmet.kaya@firma.com"
      },
      {
        "Ad": "Zeynep",
        "Soyad": "Arslan",
        "Telefon Numarası": "02124445566",
        "E-posta": "zeynep@ornek.com"
      }
    ]
  },

  queues: {
    key: "queues",
    title: "Çağrı Kuyrukları (ACD) İçe Aktarma",
    subtitle: "Çağrı merkezi kuyruklarını ve temsilci atamalarını Excel (.xlsx) dosyasından aktarın.",
    sheetName: "Kuyruklar",
    fileName: "Ornek_Kuyruklar.xlsx",
    acceptedFormats: ".xlsx",
    notes: [
      "Aynı 'Kuyruk No' veya 'Kuyruk Adı' mevcutsa ilgili kuyruk güncellenir.",
      "Temsilciler ve Yöneticiler sütununda birden fazla kişi virgül (,) ile ayrılmalı ve sistemdeki 'Ad Soyad' ile eşleşmelidir.",
      "Strateji değerleri: ringall, rrmemory, leastrecent, fewestcalls, random, linear."
    ],
    columns: [
      { header: "Kuyruk No", required: true, desc: "Kuyruk dahili numarası", example: "2001" },
      { header: "Kuyruk Adı", required: true, desc: "Kuyruğun görünen adı", example: "Müşteri Hizmetleri" },
      { header: "Strateji", required: false, desc: "Çaldırma stratejisi (ringall, rrmemory, leastrecent vb.)", example: "ringall" },
      { header: "Temsilciler", required: false, desc: "Virgülle ayrılmış temsilci Ad Soyad listesi", example: "Ahmet Yılmaz, Ayşe Demir" },
      { header: "Yöneticiler", required: false, desc: "Virgülle ayrılmış süpervizör Ad Soyad listesi", example: "Ahmet Yılmaz" },
      { header: "Aktif", required: false, desc: "Evet veya Hayır", example: "Evet" },
      { header: "Sıra Anonsu", required: false, desc: "Bekleyene sıra numarası anonsu: Evet veya Hayır", example: "Evet" },
      { header: "Müzik Sınıfı", required: false, desc: "Bekleme müziği sınıf adı (varsayılan: default)", example: "default" }
    ],
    sampleRows: [
      {
        "Kuyruk No": "2001",
        "Kuyruk Adı": "Müşteri Hizmetleri",
        "Strateji": "ringall",
        "Temsilciler": "Ahmet Yılmaz, Ayşe Demir",
        "Yöneticiler": "Ahmet Yılmaz",
        "Aktif": "Evet",
        "Sıra Anonsu": "Evet",
        "Müzik Sınıfı": "default"
      },
      {
        "Kuyruk No": "2002",
        "Kuyruk Adı": "Teknik Destek",
        "Strateji": "rrmemory",
        "Temsilciler": "Ayşe Demir",
        "Yöneticiler": "",
        "Aktif": "Evet",
        "Sıra Anonsu": "Hayır",
        "Müzik Sınıfı": "default"
      }
    ]
  },

  autoprovision: {
    key: "autoprovision",
    title: "Oto-Provizyon (IP Telefonlar) İçe Aktarma",
    subtitle: "IP masa telefonlarını MAC adresleriyle kullanıcılara toplu olarak eşleştirin.",
    sheetName: "OtoProvizyon",
    fileName: "Ornek_Oto_Provizyon.xlsx",
    acceptedFormats: ".xlsx",
    notes: [
      "'Marka' boş bırakılırsa MAC adresinin üretici OUI önekinden otomatik algılanır.",
      "'Model' alanına AUTO yazabilir veya boş bırakabilirsiniz; cihaz ilk bağlandığında gerçek model otomatik kilitlenir.",
      "'Atanan Kullanıcı' alanına dahili numara (örn. 1000) veya tam ad yazabilirsiniz."
    ],
    columns: [
      { header: "MAC Adresi", required: true, desc: "12 haneli cihaz MAC adresi (iki noktalı veya düz)", example: "80:5e:c0:11:22:33" },
      { header: "Atanan Kullanıcı", required: true, desc: "Kullanıcının dahili numarası veya Ad Soyad bilgisi", example: "1000" },
      { header: "Marka", required: false, desc: "Üretici adı (Yealink, Fanvil, Grandstream, Cisco vb.)", example: "Yealink" },
      { header: "Model", required: false, desc: "Cihaz modeli (veya otomatik tanıma için AUTO)", example: "T46U" },
      { header: "IP Adresi", required: false, desc: "Cihazın yerel/sabit IP adresi (opsiyonel)", example: "192.168.1.55" },
      { header: "Ağ Modu", required: false, desc: "lan veya wan (varsayılan: lan)", example: "lan" },
      { header: "Şablon", required: false, desc: "Sistemde tanımlı provizyon şablon adı", example: "" }
    ],
    sampleRows: [
      {
        "MAC Adresi": "80:5e:c0:11:22:33",
        "Atanan Kullanıcı": "1000",
        "Marka": "Yealink",
        "Model": "T46U",
        "IP Adresi": "192.168.1.55",
        "Ağ Modu": "lan",
        "Şablon": ""
      },
      {
        "MAC Adresi": "0c:38:3e:44:55:66",
        "Atanan Kullanıcı": "1001",
        "Marka": "Fanvil",
        "Model": "AUTO",
        "IP Adresi": "",
        "Ağ Modu": "lan",
        "Şablon": ""
      }
    ]
  },

  blacklist_numbers: {
    key: "blacklist_numbers",
    title: "Kara Liste (Engelli Numara / E-Posta) İçe Aktarma",
    subtitle: "Engellenecek telefon numaralarını veya e-posta adreslerini Excel (.xlsx) dosyasından aktarın.",
    sheetName: "KaraListe",
    fileName: "Ornek_Kara_Liste.xlsx",
    acceptedFormats: ".xlsx",
    notes: [
      "Sistemde zaten engelli olan kayıtlar tekrar eklenmez (otomatik tekilleştirilir).",
      "'Tür' sütunu boş bırakılırsa değer '@' içeriyorsa E-Posta, aksi halde Telefon olarak algılanır."
    ],
    columns: [
      { header: "Tür", required: false, desc: "Telefon veya E-Posta (boşsa değerden otomatik algılanır)", example: "Telefon" },
      { header: "Engellenen Değer", required: true, desc: "Engellenecek telefon numarası veya e-posta adresi", example: "905551112233" },
      { header: "Engelleme Nedeni", required: false, desc: "Engelleme açıklaması (boşsa Excel İçe Aktarım)", example: "Spam / İstenmeyen Arama" }
    ],
    sampleRows: [
      {
        "Tür": "Telefon",
        "Engellenen Değer": "905551112233",
        "Engelleme Nedeni": "Spam / İstenmeyen Arama"
      },
      {
        "Tür": "E-Posta",
        "Engellenen Değer": "spam@ornek.com",
        "Engelleme Nedeni": "İstenmeyen E-Posta"
      }
    ]
  },

  blacklist_words: {
    key: "blacklist_words",
    title: "Yasaklı Kelimeler İçe Aktarma",
    subtitle: "Yapay zeka ve sohbet/çağrı filtreleri için yasaklı kelime listesini Excel (.xlsx) ile yükleyin.",
    sheetName: "YasakliKelimeler",
    fileName: "Ornek_Yasakli_Kelimeler.xlsx",
    acceptedFormats: ".xlsx",
    notes: [
      "Her satıra bir yasaklı kelime veya kısa ifade yazın.",
      "Sistemde zaten tanımlı olan kelimeler atlanır."
    ],
    columns: [
      { header: "Yasaklı Kelime / Cümle", required: true, desc: "Tespit edilecek yasaklı kelime veya ifade", example: "uygunsuz_ornek_kelime" }
    ],
    sampleRows: [
      { "Yasaklı Kelime / Cümle": "ornek_yasakli_kelime_1" },
      { "Yasaklı Kelime / Cümle": "ornek_yasakli_ifade_2" }
    ]
  },

  call_pickup_groups: {
    key: "call_pickup_groups",
    title: "Çağrı Toplama Grupları İçe Aktarma",
    subtitle: "Çağrı toplama (Call Pickup) gruplarını ve bildirim ayarlarını Excel (.xlsx) ile içe aktarın.",
    sheetName: "CagriToplamaGruplari",
    fileName: "Ornek_Cagri_Toplama_Gruplari.xlsx",
    acceptedFormats: ".xlsx",
    notes: [
      "Aynı 'Grup Adı' mevcutsa grup güncellenir.",
      "'Aboneler' sütununda dahili numaralar, kullanıcı adları veya [Abone Grubu: Grup Adı] virgülle ayrılabilir."
    ],
    columns: [
      { header: "Grup Adı", required: true, desc: "Çağrı toplama grubunun adı", example: "Satış Toplama Grubu" },
      { header: "Aboneler", required: false, desc: "Virgülle ayrılmış dahili no, Ad Soyad veya [Abone Grubu: Ad]", example: "1000, 1001" },
      { header: "Görsel Bildirim", required: false, desc: "Ekranda çağrı toplama uyarısı: Evet / Hayır", example: "Evet" },
      { header: "Sesli Bildirim (Bip)", required: false, desc: "Sesli uyarı tonu: Evet / Hayır", example: "Hayır" },
      { header: "Uyarı Gecikmesi (sn)", required: false, desc: "0 ile 30 arası saniye değeri (varsayılan: 5)", example: "5" }
    ],
    sampleRows: [
      {
        "Grup Adı": "Satış Toplama Grubu",
        "Aboneler": "1000, 1001",
        "Görsel Bildirim": "Evet",
        "Sesli Bildirim (Bip)": "Hayır",
        "Uyarı Gecikmesi (sn)": "5"
      },
      {
        "Grup Adı": "Destek Toplama Grubu",
        "Aboneler": "[Abone Grubu: Teknik Destek]",
        "Görsel Bildirim": "Evet",
        "Sesli Bildirim (Bip)": "Evet",
        "Uyarı Gecikmesi (sn)": "3"
      }
    ]
  },

  conferences: {
    key: "conferences",
    title: "Konferans Odaları İçe Aktarma",
    subtitle: "Sesli konferans odalarını ve katılımcı listelerini Excel (.xlsx) dosyasından aktarın.",
    sheetName: "KonferansOdalari",
    fileName: "Ornek_Konferans_Odalari.xlsx",
    acceptedFormats: ".xlsx",
    notes: [
      "Aynı 'Oda No' mevcutsa ilgili konferans odası güncellenir.",
      "Dahili katılımcıları dahili no veya Ad Soyad olarak virgülle ayırabilirsiniz."
    ],
    columns: [
      { header: "Oda No", required: true, desc: "Konferans odası dahili numarası", example: "8001" },
      { header: "Oda Adı", required: true, desc: "Konferans odasının görünen adı", example: "Yönetim Kurulu Odası" },
      { header: "Dahili Katılımcılar", required: false, desc: "Virgülle ayrılmış dahili no veya Ad Soyad", example: "1000, 1001" },
      { header: "Harici Numaralar", required: false, desc: "Virgülle ayrılmış dış telefon numaraları", example: "05321112233" },
      { header: "Ses Kaydı", required: false, desc: "Konferans kaydı: Evet veya Hayır", example: "Evet" }
    ],
    sampleRows: [
      {
        "Oda No": "8001",
        "Oda Adı": "Yönetim Kurulu Odası",
        "Dahili Katılımcılar": "1000, 1001",
        "Harici Numaralar": "05321112233",
        "Ses Kaydı": "Evet"
      },
      {
        "Oda No": "8002",
        "Oda Adı": "Haftalık Proje Toplantısı",
        "Dahili Katılımcılar": "1000",
        "Harici Numaralar": "",
        "Ses Kaydı": "Hayır"
      }
    ]
  },

  inbound_rules: {
    key: "inbound_rules",
    title: "Gelen Arama Kuralları İçe Aktarma",
    subtitle: "Dış hatlardan gelen çağrıların yönlendirme kurallarını Excel (.xlsx) ile toplu yükleyin.",
    sheetName: "GelenAramaKurallari",
    fileName: "Ornek_Gelen_Arama_Kurallari.xlsx",
    acceptedFormats: ".xlsx",
    notes: [
      "Aynı 'Kural Adı' mevcutsa kural güncellenir.",
      "'Hedef Türü' için Kullanıcı, Kuyruk, Çalma Grubu, Çağrı Akışı, Trunk veya Acil Durum yazabilirsiniz.",
      "'DID Eşleşme Modu': all (tüm DID'ler), exact (tam eşleşme), prefix (önek) veya range (aralık)."
    ],
    columns: [
      { header: "Kural Adı", required: true, desc: "Gelen arama kuralının adı", example: "Ana Hat IVR Yönlendirme" },
      { header: "Dış Hatlar", required: false, desc: "Virgülle ayrılmış SIP Trunk adları", example: "908503607390" },
      { header: "DID Eşleşme Modu", required: false, desc: "all, exact, prefix veya range (varsayılan: all)", example: "exact" },
      { header: "DID Desenleri", required: false, desc: "Virgülle ayrılmış DID numaraları", example: "908503607390" },
      { header: "Hedef Türü", required: false, desc: "Kullanıcı, Kuyruk, Çalma Grubu, Çağrı Akışı, Trunk", example: "Kuyruk" },
      { header: "Hedef", required: false, desc: "Hedef dahili, kuyruk adı/no veya çağrı akışı adı", example: "2001" },
      { header: "Çıkış DID Eşitle", required: false, desc: "Evet veya Hayır", example: "Hayır" }
    ],
    sampleRows: [
      {
        "Kural Adı": "Ana Hat Karşılama",
        "Dış Hatlar": "Operator_Trunk",
        "DID Eşleşme Modu": "exact",
        "DID Desenleri": "908503607390",
        "Hedef Türü": "Kuyruk",
        "Hedef": "2001",
        "Çıkış DID Eşitle": "Hayır"
      },
      {
        "Kural Adı": "Direkt Yönetici Hattı",
        "Dış Hatlar": "Operator_Trunk",
        "DID Eşleşme Modu": "exact",
        "DID Desenleri": "908503607391",
        "Hedef Türü": "Kullanıcı",
        "Hedef": "1000",
        "Çıkış DID Eşitle": "Evet"
      }
    ]
  },

  outbound_rules: {
    key: "outbound_rules",
    title: "Giden Arama Kuralları İçe Aktarma",
    subtitle: "Dış hat arama kurallarını, desenleri ve abone izinlerini Excel (.xlsx) ile toplu aktarın.",
    sheetName: "GidenAramaKurallari",
    fileName: "Ornek_Giden_Arama_Kurallari.xlsx",
    acceptedFormats: ".xlsx",
    notes: [
      "Aynı 'Kural Adı' mevcutsa ilgili kural güncellenir.",
      "'Desenler' boş bırakılırsa varsayılan olarak tüm numaralar (X.) tanımlanır.",
      "'İzin Verilen Aboneler' boş bırakılırsa kural tüm aboneler için geçerli olur; belirli grup için [Abone Grubu: Grup Adı] yazılabilir."
    ],
    columns: [
      { header: "Kural Adı", required: true, desc: "Giden arama kuralının adı", example: "GSM ve Şehir İçi Çıkış" },
      { header: "Desenler", required: false, desc: "Virgülle ayrılmış Asterisk arama desenleri", example: "05XXXXXXXXX, 0212XXXXXXX" },
      { header: "Dış Hatlar", required: false, desc: "Virgülle ayrılmış SIP Trunk adları", example: "Operator_Trunk" },
      { header: "Arayan Numara (Caller ID)", required: false, desc: "Dış aramada gösterilecek numara", example: "908503607390" },
      { header: "İzin Verilen Aboneler", required: false, desc: "Virgülle ayrılmış dahili, Ad Soyad veya [Abone Grubu: Ad]", example: "1000, 1001" }
    ],
    sampleRows: [
      {
        "Kural Adı": "GSM ve Sabit Hatlar",
        "Desenler": "05XXXXXXXXX, 02XXXXXXXXX, 03XXXXXXXXX",
        "Dış Hatlar": "Operator_Trunk",
        "Arayan Numara (Caller ID)": "908503607390",
        "İzin Verilen Aboneler": ""
      },
      {
        "Kural Adı": "Yönetici Uluslararası",
        "Desenler": "00X.",
        "Dış Hatlar": "Operator_Trunk",
        "Arayan Numara (Caller ID)": "908503607390",
        "İzin Verilen Aboneler": "1000"
      }
    ]
  },

  trunks: {
    key: "trunks",
    title: "Dış Hatlar (SIP Trunk) İçe Aktarma",
    subtitle: "Operatör SIP Trunk tanımlarını ve paket bilgilerini Excel (.xlsx) dosyasından toplu ekleyin.",
    sheetName: "DisHatlar",
    fileName: "Ornek_Dis_Hatlar.xlsx",
    acceptedFormats: ".xlsx",
    notes: [
      "Aynı 'Hat Adı' mevcutsa ilgili dış hat kaydı güncellenir.",
      "'Tür' için register, peer veya account; 'Protokol' için udp, tcp veya tls değerlerini kullanın.",
      "İçe aktarma sonrası Asterisk PJSIP yapılandırması otomatik senkronize edilir."
    ],
    columns: [
      { header: "Hat Adı", required: true, desc: "Dış hattın benzersiz adı", example: "Operator_Trunk_1" },
      { header: "Tür", required: false, desc: "register, peer veya account (varsayılan: register)", example: "register" },
      { header: "Protokol", required: false, desc: "udp, tcp veya tls (varsayılan: udp)", example: "udp" },
      { header: "Sunucu (Host)", required: true, desc: "Operatör SIP sunucu IP veya alan adı", example: "sip.operator.com.tr" },
      { header: "Port", required: false, desc: "SIP portu (varsayılan: 5060)", example: "5060" },
      { header: "Kullanıcı Adı", required: false, desc: "SIP Auth kullanıcı adı", example: "908503607390" },
      { header: "Şifre", required: false, desc: "SIP Auth şifresi", example: "SipGizliSifre99" },
      { header: "Caller ID (DID)", required: false, desc: "Hattın DID / çıkış numarası", example: "908503607390" },
      { header: "Codec", required: false, desc: "Virgülle ayrılmış ses kodekleri", example: "alaw,ulaw,g722,g729" },
      { header: "Aktif", required: false, desc: "Evet veya Hayır (varsayılan: Evet)", example: "Evet" },
      { header: "Aylık Paket (dk)", required: false, desc: "Aylık dakika kotası (takipsiz için 0)", example: "10000" },
      { header: "Yenilenme Günü", required: false, desc: "Fatura / paket yenileme günü (1–31)", example: "1" },
      { header: "Ücretlendirme Periyodu (sn)", required: false, desc: "Operatör periyodu (varsayılan: 60)", example: "60" }
    ],
    sampleRows: [
      {
        "Hat Adı": "Operator_Trunk_1",
        "Tür": "register",
        "Protokol": "udp",
        "Sunucu (Host)": "sip.operator.com.tr",
        "Port": "5060",
        "Kullanıcı Adı": "908503607390",
        "Şifre": "SipGizliSifre99",
        "Caller ID (DID)": "908503607390",
        "Codec": "alaw,ulaw,g722,g729",
        "Aktif": "Evet",
        "Aylık Paket (dk)": "10000",
        "Yenilenme Günü": "1",
        "Ücretlendirme Periyodu (sn)": "60"
      }
    ]
  },

  speed_dials: {
    key: "speed_dials",
    title: "Hızlı Arama (Kısa Kodlar) İçe Aktarma",
    subtitle: "Kısa kod ile dış numara eşleştirmelerini Excel (.xlsx) dosyasından toplu yükleyin.",
    sheetName: "HizliArama",
    fileName: "Ornek_Hizli_Arama.xlsx",
    acceptedFormats: ".xlsx",
    notes: [
      "Aynı 'Kısa Kod' mevcutsa mevcut hızlı arama kaydı güncellenir.",
      "'Kısa Kod' alanı yalnızca rakamlardan oluşmalıdır."
    ],
    columns: [
      { header: "Kısa Kod", required: true, desc: "Çevrilecek rakamsal kısa kod", example: "101" },
      { header: "Uzun Numara", required: true, desc: "Yönlendirilecek gerçek telefon numarası", example: "05321112233" },
      { header: "Açıklama", required: false, desc: "Hızlı arama açıklaması", example: "Genel Müdür Cep" }
    ],
    sampleRows: [
      {
        "Kısa Kod": "101",
        "Uzun Numara": "05321112233",
        "Açıklama": "Genel Müdür Cep"
      },
      {
        "Kısa Kod": "102",
        "Uzun Numara": "02124445566",
        "Açıklama": "İstanbul Şube Santral"
      }
    ]
  },

  subscriber_groups: {
    key: "subscriber_groups",
    title: "Abone Grupları / Departmanlar İçe Aktarma",
    subtitle: "Abone gruplarını ve üye dahilileri Excel (.xlsx) dosyasından toplu olarak aktarın.",
    sheetName: "AboneGruplari",
    fileName: "Ornek_Abone_Gruplari.xlsx",
    acceptedFormats: ".xlsx",
    notes: [
      "Aynı 'Grup Adı' mevcutsa üye listesi güncellenir.",
      "'Aboneler' sütununda dahili numaraları veya kullanıcı Ad Soyad bilgilerini virgülle ayırarak yazabilirsiniz."
    ],
    columns: [
      { header: "Grup Adı", required: true, desc: "Abone grubu / departman adı", example: "Satış Departmanı" },
      { header: "Aboneler", required: false, desc: "Virgülle ayrılmış dahili numaralar veya Ad Soyad listesi", example: "1000, 1001" }
    ],
    sampleRows: [
      {
        "Grup Adı": "Satış Departmanı",
        "Aboneler": "1000, 1001"
      },
      {
        "Grup Adı": "Teknik Destek",
        "Aboneler": "1002, 1003"
      }
    ]
  }
};

function sanitizeSheetName(name) {
  const clean = String(name || "Veri")
    .replace(/[\\/?*[\]:]/g, " ")
    .trim();
  return (clean || "Veri").slice(0, 31);
}

/**
 * Seçilen ekran şablonu için stilize, doğrudan doldurulup import edilebilecek örnek .xlsx dosyasını indirir.
 * Sayfa 1: Gerçek veri sütunları + örnek satırlar (import doğrudan bu sayfayı okur).
 * Sayfa 2: Sütun açıklamaları ve zorunluluk rehberi (import sırasında yoksayılır).
 */
export async function downloadExcelImportTemplate(templateOrKey) {
  const tpl =
    typeof templateOrKey === "string"
      ? EXCEL_IMPORT_TEMPLATES[templateOrKey]
      : templateOrKey;
  if (!tpl) return;

  const wb = new ExcelJS.Workbook();
  wb.creator = "Nornia Akıllı İletişim Platformu";
  wb.created = new Date();

  // Sheet 1: Data template ready to fill & import directly
  const ws = wb.addWorksheet(sanitizeSheetName(tpl.sheetName || "Veri"));
  const cols = tpl.columns || [];

  ws.columns = cols.map((c) => {
    const maxLen = Math.max(
      String(c.header || "").length,
      String(c.example || "").length,
      14
    );
    return {
      header: c.header,
      key: c.header,
      width: Math.min(44, maxLen + 6)
    };
  });

  // Format header row
  const headerRow = ws.getRow(1);
  headerRow.height = 24;
  headerRow.eachCell((cell, colIdx) => {
    const colDef = cols[colIdx - 1];
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: colDef?.required ? "FF0F172A" : "FF334155" }
    };
    cell.alignment = { vertical: "middle", horizontal: "left" };
    cell.border = {
      bottom: { style: "thin", color: { argb: "FF94A3B8" } }
    };
  });

  // Add sample rows with text format (@) so leading zeros / phone numbers / MACs are preserved
  (tpl.sampleRows || []).forEach((rowObj) => {
    const added = ws.addRow(rowObj);
    added.height = 20;
    added.eachCell({ includeEmpty: true }, (cell) => {
      cell.numFmt = "@";
      cell.alignment = { vertical: "middle", horizontal: "left" };
      cell.font = { size: 10, color: { argb: "FF1E293B" } };
    });
  });

  // Pre-format next 20 empty rows as text (@) for user convenience
  for (let i = 0; i < 20; i += 1) {
    const emptyRow = ws.getRow(ws.rowCount + 1);
    for (let c = 1; c <= cols.length; c += 1) {
      emptyRow.getCell(c).numFmt = "@";
    }
  }

  ws.views = [{ state: "frozen", ySplit: 1 }];

  // Sheet 2: Column Guide (ignored by readExcelFileToJson which only reads worksheets[0])
  const guide = wb.addWorksheet("Sutun_Aciklamalari");
  guide.columns = [
    { header: "Sütun Adı", key: "header", width: 28 },
    { header: "Durum", key: "status", width: 14 },
    { header: "Açıklama", key: "desc", width: 54 },
    { header: "Örnek Değer", key: "example", width: 30 }
  ];
  const gHeader = guide.getRow(1);
  gHeader.height = 22;
  gHeader.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } };
    cell.alignment = { vertical: "middle", horizontal: "left" };
  });

  cols.forEach((c) => {
    const r = guide.addRow({
      header: c.header,
      status: c.required ? "Zorunlu" : "Opsiyonel",
      desc: c.desc || "",
      example: c.example || ""
    });
    r.getCell(2).font = {
      bold: Boolean(c.required),
      color: { argb: c.required ? "FFB91C1C" : "FF475569" }
    };
  });

  if (Array.isArray(tpl.notes) && tpl.notes.length > 0) {
    guide.addRow({});
    const noteTitle = guide.addRow({ header: "Önemli Notlar" });
    noteTitle.getCell(1).font = { bold: true, size: 10, color: { argb: "FF0F172A" } };
    tpl.notes.forEach((n, idx) => {
      guide.addRow({ header: `${idx + 1}.`, desc: n });
    });
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = tpl.fileName || "Ornek_Ice_Aktarim.xlsx";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
