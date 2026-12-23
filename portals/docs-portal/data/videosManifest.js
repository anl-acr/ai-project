/**
 * Nornia Dokümantasyon Portalı — Eğitim Videoları Kataloğu (TR & EN)
 * -------------------------------------------------------------------
 * MP4 dosyaları Git'e dahil edilmez; panel sunucusunda
 * `/var/www/nornia-docs/videos/{tr,en}/<slug>.mp4` dizininden statik olarak sunulur.
 * `scripts/portals/render_studio_videos.py` tarafından otomatik güncellenir.
 */

export const TRAINING_VIDEOS = {
  "kurulum-dokumani": {
    "slug": "kurulum-dokumani",
    "poster": "/screenshots/kurulum-dokumani.png",
    "tr": {
      "src": "/videos/tr/kurulum-dokumani.mp4",
      "downloadName": "nornia-kurulum-dokumani-tr.mp4",
      "title": "Nornia Kurulumu: Çevrimdışı ISO, Hesaplayıcı & Script",
      "description": "Nornia sunucusunu çevrimdışı ISO veya Ubuntu 24.04 scripti ile kurmayı ve kaynak hesaplamayı öğrenin.",
      "duration": "54 sn",
      "sizeMb": "2.0 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/kurulum-dokumani.mp4",
      "downloadName": "nornia-kurulum-dokumani-en.mp4",
      "title": "Nornia Installation: Offline ISO, Sizing & Script",
      "description": "Learn how to size server resources and deploy Nornia via air-gapped ISO or Ubuntu 24.04 script.",
      "duration": "46 sec",
      "sizeMb": "1.9 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "ilk-kurulum-sihirbazi": {
    "slug": "ilk-kurulum-sihirbazi",
    "poster": "/screenshots/setup-01-network.jpg",
    "tr": {
      "src": "/videos/tr/ilk-kurulum-sihirbazi.mp4",
      "downloadName": "nornia-ilk-kurulum-sihirbazi-tr.mp4",
      "title": "İlk Kurulum Sihirbazı (/setup): 6 Adımda Hazırlık",
      "description": "Tarayıcı üzerinden açılan 6 adımlı sihirbazla ağ, lisans, alan adı ve numara planını tanımlayın.",
      "duration": "56 sn",
      "sizeMb": "1.6 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/ilk-kurulum-sihirbazi.mp4",
      "downloadName": "nornia-ilk-kurulum-sihirbazi-en.mp4",
      "title": "Initial Setup Wizard (/setup): 6-Step Configuration",
      "description": "Configure static IP, NAT, license, domain, numbering plan, and admin user in six browser steps.",
      "duration": "50 sec",
      "sizeMb": "1.4 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "masaustu-mobil-ve-webphone": {
    "slug": "uygulama-runa-masaustu-egitimi",
    "poster": "/screenshots/apps/runa-desktop-overview.jpg",
    "defaultIndex": 0,
    "playlist": [
      {
        "slug": "uygulama-runa-masaustu-egitimi",
        "platform": "desktop",
        "badge": "RUNA MASAÜSTÜ • EĞİTİM",
        "tabLabel": "RUNA Masaüstü (Win/Mac)",
        "tabLabelEn": "RUNA Desktop (Win/Mac)",
        "poster": "/screenshots/apps/runa-desktop-overview.jpg",
        "tr": {
          "slug": "uygulama-runa-masaustu-egitimi",
          "lang": "tr",
          "src": "/videos/tr/uygulama-runa-masaustu-egitimi.mp4",
          "downloadName": "nornia-uygulama-runa-masaustu-egitimi-tr.mp4",
          "title": "RUNA Masaüstü Uygulaması Eğitimi",
          "description": "RUNA Masaüstü (Windows & macOS) kurulumu, giriş ve Magic Link, offline koruma, sistem tepsisi, 3 ses aygıtı, aktif çağrı ve profil ayarları.",
          "duration": "03:53",
          "sizeMb": "5.3 MB",
          "chapters": [
            {
              "timeSec": 3,
              "timeStr": "00:03",
              "label": "İndirme & Kurulum"
            },
            {
              "timeSec": 23,
              "timeStr": "00:23",
              "label": "Masaüstü Giriş & Magic Link"
            },
            {
              "timeSec": 53,
              "timeStr": "00:53",
              "label": "Kesinti Koruması & Sistem Tepsisi"
            },
            {
              "timeSec": 88,
              "timeStr": "01:28",
              "label": "RUNA Masaüstü Arayüzü & Menüler"
            },
            {
              "timeSec": 115,
              "timeStr": "01:55",
              "label": "Arama Yapma & Gelen Çağrı"
            },
            {
              "timeSec": 142,
              "timeStr": "02:22",
              "label": "Aktif Görüşme Kontrolleri"
            },
            {
              "timeSec": 159,
              "timeStr": "02:39",
              "label": "Transfer, Konferans & Çift Hat"
            },
            {
              "timeSec": 178,
              "timeStr": "02:58",
              "label": "Canlı Çeviri, ACW & Call Flip (*11)"
            },
            {
              "timeSec": 203,
              "timeStr": "03:23",
              "label": "Profil Ayarları & Güvenli Çıkış"
            }
          ]
        },
        "en": {
          "slug": "uygulama-runa-masaustu-egitimi",
          "lang": "en",
          "src": "/videos/en/uygulama-runa-masaustu-egitimi.mp4",
          "downloadName": "nornia-uygulama-runa-masaustu-egitimi-en.mp4",
          "title": "RUNA Desktop App Guide (Windows & macOS)",
          "description": "Setup, Magic Link sign-in, offline recovery, system tray, 3 independent audio devices, USB WebHID headsets, active calls, and profile settings.",
          "duration": "03:27",
          "sizeMb": "4.9 MB",
          "chapters": [
            {
              "timeSec": 3,
              "timeStr": "00:03",
              "label": "Download & Installation"
            },
            {
              "timeSec": 18,
              "timeStr": "00:18",
              "label": "Desktop Sign-In & Magic Link"
            },
            {
              "timeSec": 45,
              "timeStr": "00:45",
              "label": "Offline Recovery & System Tray"
            },
            {
              "timeSec": 75,
              "timeStr": "01:15",
              "label": "RUNA Desktop Workspace & Tabs"
            },
            {
              "timeSec": 98,
              "timeStr": "01:38",
              "label": "Placing & Answering Calls"
            },
            {
              "timeSec": 123,
              "timeStr": "02:03",
              "label": "Active Call Controls"
            },
            {
              "timeSec": 138,
              "timeStr": "02:18",
              "label": "Transfer, Conference & Dual Line"
            },
            {
              "timeSec": 155,
              "timeStr": "02:35",
              "label": "Live Translation, ACW & Call Flip"
            },
            {
              "timeSec": 179,
              "timeStr": "02:59",
              "label": "Profile Settings & Safe Sign Out"
            }
          ]
        }
      },
      {
        "slug": "uygulama-runa-mobil-egitimi",
        "platform": "mobile",
        "badge": "RUNA MOBİL • EĞİTİM",
        "tabLabel": "RUNA Mobil (iOS/Android)",
        "tabLabelEn": "RUNA Mobile (iOS/Android)",
        "poster": "/screenshots/apps/runa-mobile-overview.jpg",
        "tr": {
          "slug": "uygulama-runa-mobil-egitimi",
          "lang": "tr",
          "src": "/videos/tr/uygulama-runa-mobil-egitimi.mp4",
          "downloadName": "nornia-uygulama-runa-mobil-egitimi-tr.mp4",
          "title": "RUNA Mobil Uygulaması Eğitimi",
          "description": "RUNA Mobil (iOS & Android) kurulumu, gerçek giriş ve QR eşleştirme, canlı mobil arayüz, aktif çağrı, transfer, Daha Fazlası, profiller ve güvenli çıkış.",
          "duration": "03:04",
          "sizeMb": "3.2 MB",
          "chapters": [
            {
              "timeSec": 3,
              "timeStr": "00:03",
              "label": "Kurulum, Giriş & QR Eşleştirme"
            },
            {
              "timeSec": 34,
              "timeStr": "00:34",
              "label": "Telefon Tuş Takımı & Alt Menü"
            },
            {
              "timeSec": 53,
              "timeStr": "00:53",
              "label": "Geçmiş, Rehber & Sohbet"
            },
            {
              "timeSec": 82,
              "timeStr": "01:22",
              "label": "Gelen Çağrı & Aktif Görüşme"
            },
            {
              "timeSec": 117,
              "timeStr": "01:57",
              "label": "Mobilde Transfer, 2. Hat & Çeviri"
            },
            {
              "timeSec": 146,
              "timeStr": "02:26",
              "label": "Daha Fazlası, Profiller & Güvenli Çıkış"
            }
          ]
        },
        "en": {
          "slug": "uygulama-runa-mobil-egitimi",
          "lang": "en",
          "src": "/videos/en/uygulama-runa-mobil-egitimi.mp4",
          "downloadName": "nornia-uygulama-runa-mobil-egitimi-en.mp4",
          "title": "RUNA Mobile App Guide (iOS & Android)",
          "description": "Mobile installation, permissions, 3-second QR pairing, live mobile keypad, calls, transfers, More menu, profiles, and safe sign-out.",
          "duration": "02:35",
          "sizeMb": "2.8 MB",
          "chapters": [
            {
              "timeSec": 3,
              "timeStr": "00:03",
              "label": "Setup, Sign-In & QR Pairing"
            },
            {
              "timeSec": 30,
              "timeStr": "00:30",
              "label": "Mobile Keypad & Bottom Navigation"
            },
            {
              "timeSec": 49,
              "timeStr": "00:49",
              "label": "History, Directory & Chat"
            },
            {
              "timeSec": 72,
              "timeStr": "01:12",
              "label": "Incoming & Active Mobile Calls"
            },
            {
              "timeSec": 99,
              "timeStr": "01:39",
              "label": "Mobile Transfer, 2nd Line & Translation"
            },
            {
              "timeSec": 123,
              "timeStr": "02:03",
              "label": "More Menu, Profiles & Safe Sign Out"
            }
          ]
        }
      },
      {
        "slug": "uygulama-web-telefon-egitimi",
        "platform": "webphone",
        "badge": "WEB TELEFON • EĞİTİM",
        "tabLabel": "Web Telefon",
        "tabLabelEn": "Web Phone",
        "poster": "/screenshots/tabs/call-panel/active/03-aktif-gorusme.jpg",
        "tr": {
          "slug": "uygulama-web-telefon-egitimi",
          "lang": "tr",
          "src": "/videos/tr/uygulama-web-telefon-egitimi.mp4",
          "downloadName": "nornia-uygulama-web-telefon-egitimi-tr.mp4",
          "title": "Web Telefon ve Çağrı Paneli Eğitimi",
          "description": "Giriş ekranı, tüm Çağrı Paneli menüleri, aktif çağrı, transfer, konferans, canlı çeviri, PiP, ACW ve 11 Profil Ayarı sekmesinin adım adım anlatımı.",
          "duration": "08:38",
          "sizeMb": "12.3 MB",
          "chapters": [
            {
              "timeSec": 3,
              "timeStr": "00:03",
              "label": "Web Giriş (Login)"
            },
            {
              "timeSec": 35,
              "timeStr": "00:35",
              "label": "Pano & Temsilci Oturumu"
            },
            {
              "timeSec": 67,
              "timeStr": "01:07",
              "label": "Temsilciler, Hızlı Arama & Kayıp Çağrı"
            },
            {
              "timeSec": 106,
              "timeStr": "01:46",
              "label": "Rehber, Geçmiş, Sesli Posta, Sohbet & Masa Telefonu"
            },
            {
              "timeSec": 158,
              "timeStr": "02:38",
              "label": "Web Telefon & Sistem Kontrolü"
            },
            {
              "timeSec": 190,
              "timeStr": "03:10",
              "label": "Gelen Çağrı Ekranı"
            },
            {
              "timeSec": 214,
              "timeStr": "03:34",
              "label": "Aktif Görüşme Kontrolleri"
            },
            {
              "timeSec": 264,
              "timeStr": "04:24",
              "label": "Kör & Danışmalı Transfer"
            },
            {
              "timeSec": 292,
              "timeStr": "04:52",
              "label": "3'lü Konferans & Çift Hat"
            },
            {
              "timeSec": 314,
              "timeStr": "05:14",
              "label": "Canlı AI Çeviri"
            },
            {
              "timeSec": 338,
              "timeStr": "05:38",
              "label": "Ses İzi, SOS & Yüzen PiP"
            },
            {
              "timeSec": 361,
              "timeStr": "06:01",
              "label": "ACW & Görüşme Notu"
            },
            {
              "timeSec": 386,
              "timeStr": "06:26",
              "label": "Avatar & Profil Ayarları (1-4)"
            },
            {
              "timeSec": 440,
              "timeStr": "07:20",
              "label": "Profil Ayarları (5-8)"
            },
            {
              "timeSec": 477,
              "timeStr": "07:57",
              "label": "Profil Ayarları (9-11) & Çıkış"
            }
          ]
        },
        "en": {
          "slug": "uygulama-web-telefon-egitimi",
          "lang": "en",
          "src": "/videos/en/uygulama-web-telefon-egitimi.mp4",
          "downloadName": "nornia-uygulama-web-telefon-egitimi-en.mp4",
          "title": "Web Phone & Agent Call Panel Guide",
          "description": "Step-by-step walkthrough of sign-in, all Call Panel tabs, active calls, transfers, conferencing, live translation, PiP, ACW, and all 11 Profile Settings tabs.",
          "duration": "07:09",
          "sizeMb": "10.2 MB",
          "chapters": [
            {
              "timeSec": 3,
              "timeStr": "00:03",
              "label": "Web Sign-In (Login)"
            },
            {
              "timeSec": 32,
              "timeStr": "00:32",
              "label": "Dashboard & Agent Session"
            },
            {
              "timeSec": 61,
              "timeStr": "01:01",
              "label": "Agents, Speed Dial & Missed Calls"
            },
            {
              "timeSec": 89,
              "timeStr": "01:29",
              "label": "Directory, History, Voicemail, Chat & Desk Phone"
            },
            {
              "timeSec": 129,
              "timeStr": "02:09",
              "label": "Web Phone Idle & Diagnostics"
            },
            {
              "timeSec": 156,
              "timeStr": "02:36",
              "label": "Incoming Call Screen"
            },
            {
              "timeSec": 173,
              "timeStr": "02:53",
              "label": "Active Call Controls"
            },
            {
              "timeSec": 213,
              "timeStr": "03:33",
              "label": "Blind & Attended Transfer"
            },
            {
              "timeSec": 236,
              "timeStr": "03:56",
              "label": "3-Way Conference & Dual Line"
            },
            {
              "timeSec": 255,
              "timeStr": "04:15",
              "label": "Live AI Translation"
            },
            {
              "timeSec": 276,
              "timeStr": "04:36",
              "label": "Voiceprint, SOS & Floating PiP"
            },
            {
              "timeSec": 297,
              "timeStr": "04:57",
              "label": "ACW & Call Wrap-Up Notes"
            },
            {
              "timeSec": 317,
              "timeStr": "05:17",
              "label": "Avatar & Profile Settings (1-4)"
            },
            {
              "timeSec": 363,
              "timeStr": "06:03",
              "label": "Profile Settings (5-8)"
            },
            {
              "timeSec": 393,
              "timeStr": "06:33",
              "label": "Profile Settings (9-11) & Sign Out"
            }
          ]
        }
      }
    ],
    "tr": {
      "slug": "uygulama-runa-masaustu-egitimi",
      "lang": "tr",
      "src": "/videos/tr/uygulama-runa-masaustu-egitimi.mp4",
      "downloadName": "nornia-uygulama-runa-masaustu-egitimi-tr.mp4",
      "title": "RUNA Masaüstü Uygulaması Eğitimi",
      "description": "RUNA Masaüstü (Windows & macOS) kurulumu, giriş ve Magic Link, offline koruma, sistem tepsisi, 3 ses aygıtı, aktif çağrı ve profil ayarları.",
      "duration": "03:53",
      "sizeMb": "5.3 MB",
      "chapters": [
        {
          "timeSec": 3,
          "timeStr": "00:03",
          "label": "İndirme & Kurulum"
        },
        {
          "timeSec": 23,
          "timeStr": "00:23",
          "label": "Masaüstü Giriş & Magic Link"
        },
        {
          "timeSec": 53,
          "timeStr": "00:53",
          "label": "Kesinti Koruması & Sistem Tepsisi"
        },
        {
          "timeSec": 88,
          "timeStr": "01:28",
          "label": "RUNA Masaüstü Arayüzü & Menüler"
        },
        {
          "timeSec": 115,
          "timeStr": "01:55",
          "label": "Arama Yapma & Gelen Çağrı"
        },
        {
          "timeSec": 142,
          "timeStr": "02:22",
          "label": "Aktif Görüşme Kontrolleri"
        },
        {
          "timeSec": 159,
          "timeStr": "02:39",
          "label": "Transfer, Konferans & Çift Hat"
        },
        {
          "timeSec": 178,
          "timeStr": "02:58",
          "label": "Canlı Çeviri, ACW & Call Flip (*11)"
        },
        {
          "timeSec": 203,
          "timeStr": "03:23",
          "label": "Profil Ayarları & Güvenli Çıkış"
        }
      ]
    },
    "en": {
      "slug": "uygulama-runa-masaustu-egitimi",
      "lang": "en",
      "src": "/videos/en/uygulama-runa-masaustu-egitimi.mp4",
      "downloadName": "nornia-uygulama-runa-masaustu-egitimi-en.mp4",
      "title": "RUNA Desktop App Guide (Windows & macOS)",
      "description": "Setup, Magic Link sign-in, offline recovery, system tray, 3 independent audio devices, USB WebHID headsets, active calls, and profile settings.",
      "duration": "03:27",
      "sizeMb": "4.9 MB",
      "chapters": [
        {
          "timeSec": 3,
          "timeStr": "00:03",
          "label": "Download & Installation"
        },
        {
          "timeSec": 18,
          "timeStr": "00:18",
          "label": "Desktop Sign-In & Magic Link"
        },
        {
          "timeSec": 45,
          "timeStr": "00:45",
          "label": "Offline Recovery & System Tray"
        },
        {
          "timeSec": 75,
          "timeStr": "01:15",
          "label": "RUNA Desktop Workspace & Tabs"
        },
        {
          "timeSec": 98,
          "timeStr": "01:38",
          "label": "Placing & Answering Calls"
        },
        {
          "timeSec": 123,
          "timeStr": "02:03",
          "label": "Active Call Controls"
        },
        {
          "timeSec": 138,
          "timeStr": "02:18",
          "label": "Transfer, Conference & Dual Line"
        },
        {
          "timeSec": 155,
          "timeStr": "02:35",
          "label": "Live Translation, ACW & Call Flip"
        },
        {
          "timeSec": 179,
          "timeStr": "02:59",
          "label": "Profile Settings & Safe Sign Out"
        }
      ]
    }
  },
  "kisisel-profil-ve-ust-cubuk": {
    "slug": "kisisel-profil-ve-ust-cubuk",
    "poster": "/screenshots/tabs/profile/00-avatar-dropdown.jpg",
    "tr": {
      "src": "/videos/tr/kisisel-profil-ve-ust-cubuk.mp4",
      "downloadName": "nornia-kisisel-profil-ve-ust-cubuk-tr.mp4",
      "title": "Üst Çubuk, Global Arama (Ctrl+K) & Profil Ayarları",
      "description": "Ctrl+K global aramayı, hızlı profil geçişini ve 11 sekmeli kişisel profil ayarlarını yönetin.",
      "duration": "56 sn",
      "sizeMb": "1.4 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/kisisel-profil-ve-ust-cubuk.mp4",
      "downloadName": "nornia-kisisel-profil-ve-ust-cubuk-en.mp4",
      "title": "Top Bar, Global Search (Ctrl+K) & Profile Settings",
      "description": "Navigate faster with Ctrl+K search, switch active profiles, and manage 11 personal settings tabs.",
      "duration": "48 sec",
      "sizeMb": "1.3 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "temsilci-cagri-paneli-kilavuzu": {
    "slug": "uygulama-web-telefon-egitimi",
    "poster": "/screenshots/tabs/call-panel/active/03-aktif-gorusme.jpg",
    "defaultIndex": 0,
    "playlist": [
      {
        "slug": "uygulama-web-telefon-egitimi",
        "platform": "webphone",
        "badge": "WEB TELEFON • EĞİTİM",
        "tabLabel": "Web Telefon",
        "tabLabelEn": "Web Phone",
        "poster": "/screenshots/tabs/call-panel/active/03-aktif-gorusme.jpg",
        "tr": {
          "slug": "uygulama-web-telefon-egitimi",
          "lang": "tr",
          "src": "/videos/tr/uygulama-web-telefon-egitimi.mp4",
          "downloadName": "nornia-uygulama-web-telefon-egitimi-tr.mp4",
          "title": "Web Telefon ve Çağrı Paneli Eğitimi",
          "description": "Giriş ekranı, tüm Çağrı Paneli menüleri, aktif çağrı, transfer, konferans, canlı çeviri, PiP, ACW ve 11 Profil Ayarı sekmesinin adım adım anlatımı.",
          "duration": "08:38",
          "sizeMb": "12.3 MB",
          "chapters": [
            {
              "timeSec": 3,
              "timeStr": "00:03",
              "label": "Web Giriş (Login)"
            },
            {
              "timeSec": 35,
              "timeStr": "00:35",
              "label": "Pano & Temsilci Oturumu"
            },
            {
              "timeSec": 67,
              "timeStr": "01:07",
              "label": "Temsilciler, Hızlı Arama & Kayıp Çağrı"
            },
            {
              "timeSec": 106,
              "timeStr": "01:46",
              "label": "Rehber, Geçmiş, Sesli Posta, Sohbet & Masa Telefonu"
            },
            {
              "timeSec": 158,
              "timeStr": "02:38",
              "label": "Web Telefon & Sistem Kontrolü"
            },
            {
              "timeSec": 190,
              "timeStr": "03:10",
              "label": "Gelen Çağrı Ekranı"
            },
            {
              "timeSec": 214,
              "timeStr": "03:34",
              "label": "Aktif Görüşme Kontrolleri"
            },
            {
              "timeSec": 264,
              "timeStr": "04:24",
              "label": "Kör & Danışmalı Transfer"
            },
            {
              "timeSec": 292,
              "timeStr": "04:52",
              "label": "3'lü Konferans & Çift Hat"
            },
            {
              "timeSec": 314,
              "timeStr": "05:14",
              "label": "Canlı AI Çeviri"
            },
            {
              "timeSec": 338,
              "timeStr": "05:38",
              "label": "Ses İzi, SOS & Yüzen PiP"
            },
            {
              "timeSec": 361,
              "timeStr": "06:01",
              "label": "ACW & Görüşme Notu"
            },
            {
              "timeSec": 386,
              "timeStr": "06:26",
              "label": "Avatar & Profil Ayarları (1-4)"
            },
            {
              "timeSec": 440,
              "timeStr": "07:20",
              "label": "Profil Ayarları (5-8)"
            },
            {
              "timeSec": 477,
              "timeStr": "07:57",
              "label": "Profil Ayarları (9-11) & Çıkış"
            }
          ]
        },
        "en": {
          "slug": "uygulama-web-telefon-egitimi",
          "lang": "en",
          "src": "/videos/en/uygulama-web-telefon-egitimi.mp4",
          "downloadName": "nornia-uygulama-web-telefon-egitimi-en.mp4",
          "title": "Web Phone & Agent Call Panel Guide",
          "description": "Step-by-step walkthrough of sign-in, all Call Panel tabs, active calls, transfers, conferencing, live translation, PiP, ACW, and all 11 Profile Settings tabs.",
          "duration": "07:09",
          "sizeMb": "10.2 MB",
          "chapters": [
            {
              "timeSec": 3,
              "timeStr": "00:03",
              "label": "Web Sign-In (Login)"
            },
            {
              "timeSec": 32,
              "timeStr": "00:32",
              "label": "Dashboard & Agent Session"
            },
            {
              "timeSec": 61,
              "timeStr": "01:01",
              "label": "Agents, Speed Dial & Missed Calls"
            },
            {
              "timeSec": 89,
              "timeStr": "01:29",
              "label": "Directory, History, Voicemail, Chat & Desk Phone"
            },
            {
              "timeSec": 129,
              "timeStr": "02:09",
              "label": "Web Phone Idle & Diagnostics"
            },
            {
              "timeSec": 156,
              "timeStr": "02:36",
              "label": "Incoming Call Screen"
            },
            {
              "timeSec": 173,
              "timeStr": "02:53",
              "label": "Active Call Controls"
            },
            {
              "timeSec": 213,
              "timeStr": "03:33",
              "label": "Blind & Attended Transfer"
            },
            {
              "timeSec": 236,
              "timeStr": "03:56",
              "label": "3-Way Conference & Dual Line"
            },
            {
              "timeSec": 255,
              "timeStr": "04:15",
              "label": "Live AI Translation"
            },
            {
              "timeSec": 276,
              "timeStr": "04:36",
              "label": "Voiceprint, SOS & Floating PiP"
            },
            {
              "timeSec": 297,
              "timeStr": "04:57",
              "label": "ACW & Call Wrap-Up Notes"
            },
            {
              "timeSec": 317,
              "timeStr": "05:17",
              "label": "Avatar & Profile Settings (1-4)"
            },
            {
              "timeSec": 363,
              "timeStr": "06:03",
              "label": "Profile Settings (5-8)"
            },
            {
              "timeSec": 393,
              "timeStr": "06:33",
              "label": "Profile Settings (9-11) & Sign Out"
            }
          ]
        }
      },
      {
        "slug": "uygulama-runa-masaustu-egitimi",
        "platform": "desktop",
        "badge": "RUNA MASAÜSTÜ • EĞİTİM",
        "tabLabel": "RUNA Masaüstü (Win/Mac)",
        "tabLabelEn": "RUNA Desktop (Win/Mac)",
        "poster": "/screenshots/apps/runa-desktop-overview.jpg",
        "tr": {
          "slug": "uygulama-runa-masaustu-egitimi",
          "lang": "tr",
          "src": "/videos/tr/uygulama-runa-masaustu-egitimi.mp4",
          "downloadName": "nornia-uygulama-runa-masaustu-egitimi-tr.mp4",
          "title": "RUNA Masaüstü Uygulaması Eğitimi",
          "description": "RUNA Masaüstü (Windows & macOS) kurulumu, giriş ve Magic Link, offline koruma, sistem tepsisi, 3 ses aygıtı, aktif çağrı ve profil ayarları.",
          "duration": "03:53",
          "sizeMb": "5.3 MB",
          "chapters": [
            {
              "timeSec": 3,
              "timeStr": "00:03",
              "label": "İndirme & Kurulum"
            },
            {
              "timeSec": 23,
              "timeStr": "00:23",
              "label": "Masaüstü Giriş & Magic Link"
            },
            {
              "timeSec": 53,
              "timeStr": "00:53",
              "label": "Kesinti Koruması & Sistem Tepsisi"
            },
            {
              "timeSec": 88,
              "timeStr": "01:28",
              "label": "RUNA Masaüstü Arayüzü & Menüler"
            },
            {
              "timeSec": 115,
              "timeStr": "01:55",
              "label": "Arama Yapma & Gelen Çağrı"
            },
            {
              "timeSec": 142,
              "timeStr": "02:22",
              "label": "Aktif Görüşme Kontrolleri"
            },
            {
              "timeSec": 159,
              "timeStr": "02:39",
              "label": "Transfer, Konferans & Çift Hat"
            },
            {
              "timeSec": 178,
              "timeStr": "02:58",
              "label": "Canlı Çeviri, ACW & Call Flip (*11)"
            },
            {
              "timeSec": 203,
              "timeStr": "03:23",
              "label": "Profil Ayarları & Güvenli Çıkış"
            }
          ]
        },
        "en": {
          "slug": "uygulama-runa-masaustu-egitimi",
          "lang": "en",
          "src": "/videos/en/uygulama-runa-masaustu-egitimi.mp4",
          "downloadName": "nornia-uygulama-runa-masaustu-egitimi-en.mp4",
          "title": "RUNA Desktop App Guide (Windows & macOS)",
          "description": "Setup, Magic Link sign-in, offline recovery, system tray, 3 independent audio devices, USB WebHID headsets, active calls, and profile settings.",
          "duration": "03:27",
          "sizeMb": "4.9 MB",
          "chapters": [
            {
              "timeSec": 3,
              "timeStr": "00:03",
              "label": "Download & Installation"
            },
            {
              "timeSec": 18,
              "timeStr": "00:18",
              "label": "Desktop Sign-In & Magic Link"
            },
            {
              "timeSec": 45,
              "timeStr": "00:45",
              "label": "Offline Recovery & System Tray"
            },
            {
              "timeSec": 75,
              "timeStr": "01:15",
              "label": "RUNA Desktop Workspace & Tabs"
            },
            {
              "timeSec": 98,
              "timeStr": "01:38",
              "label": "Placing & Answering Calls"
            },
            {
              "timeSec": 123,
              "timeStr": "02:03",
              "label": "Active Call Controls"
            },
            {
              "timeSec": 138,
              "timeStr": "02:18",
              "label": "Transfer, Conference & Dual Line"
            },
            {
              "timeSec": 155,
              "timeStr": "02:35",
              "label": "Live Translation, ACW & Call Flip"
            },
            {
              "timeSec": 179,
              "timeStr": "02:59",
              "label": "Profile Settings & Safe Sign Out"
            }
          ]
        }
      },
      {
        "slug": "uygulama-runa-mobil-egitimi",
        "platform": "mobile",
        "badge": "RUNA MOBİL • EĞİTİM",
        "tabLabel": "RUNA Mobil (iOS/Android)",
        "tabLabelEn": "RUNA Mobile (iOS/Android)",
        "poster": "/screenshots/apps/runa-mobile-overview.jpg",
        "tr": {
          "slug": "uygulama-runa-mobil-egitimi",
          "lang": "tr",
          "src": "/videos/tr/uygulama-runa-mobil-egitimi.mp4",
          "downloadName": "nornia-uygulama-runa-mobil-egitimi-tr.mp4",
          "title": "RUNA Mobil Uygulaması Eğitimi",
          "description": "RUNA Mobil (iOS & Android) kurulumu, gerçek giriş ve QR eşleştirme, canlı mobil arayüz, aktif çağrı, transfer, Daha Fazlası, profiller ve güvenli çıkış.",
          "duration": "03:04",
          "sizeMb": "3.2 MB",
          "chapters": [
            {
              "timeSec": 3,
              "timeStr": "00:03",
              "label": "Kurulum, Giriş & QR Eşleştirme"
            },
            {
              "timeSec": 34,
              "timeStr": "00:34",
              "label": "Telefon Tuş Takımı & Alt Menü"
            },
            {
              "timeSec": 53,
              "timeStr": "00:53",
              "label": "Geçmiş, Rehber & Sohbet"
            },
            {
              "timeSec": 82,
              "timeStr": "01:22",
              "label": "Gelen Çağrı & Aktif Görüşme"
            },
            {
              "timeSec": 117,
              "timeStr": "01:57",
              "label": "Mobilde Transfer, 2. Hat & Çeviri"
            },
            {
              "timeSec": 146,
              "timeStr": "02:26",
              "label": "Daha Fazlası, Profiller & Güvenli Çıkış"
            }
          ]
        },
        "en": {
          "slug": "uygulama-runa-mobil-egitimi",
          "lang": "en",
          "src": "/videos/en/uygulama-runa-mobil-egitimi.mp4",
          "downloadName": "nornia-uygulama-runa-mobil-egitimi-en.mp4",
          "title": "RUNA Mobile App Guide (iOS & Android)",
          "description": "Mobile installation, permissions, 3-second QR pairing, live mobile keypad, calls, transfers, More menu, profiles, and safe sign-out.",
          "duration": "02:35",
          "sizeMb": "2.8 MB",
          "chapters": [
            {
              "timeSec": 3,
              "timeStr": "00:03",
              "label": "Setup, Sign-In & QR Pairing"
            },
            {
              "timeSec": 30,
              "timeStr": "00:30",
              "label": "Mobile Keypad & Bottom Navigation"
            },
            {
              "timeSec": 49,
              "timeStr": "00:49",
              "label": "History, Directory & Chat"
            },
            {
              "timeSec": 72,
              "timeStr": "01:12",
              "label": "Incoming & Active Mobile Calls"
            },
            {
              "timeSec": 99,
              "timeStr": "01:39",
              "label": "Mobile Transfer, 2nd Line & Translation"
            },
            {
              "timeSec": 123,
              "timeStr": "02:03",
              "label": "More Menu, Profiles & Safe Sign Out"
            }
          ]
        }
      }
    ],
    "tr": {
      "slug": "uygulama-web-telefon-egitimi",
      "lang": "tr",
      "src": "/videos/tr/uygulama-web-telefon-egitimi.mp4",
      "downloadName": "nornia-uygulama-web-telefon-egitimi-tr.mp4",
      "title": "Web Telefon ve Çağrı Paneli Eğitimi",
      "description": "Giriş ekranı, tüm Çağrı Paneli menüleri, aktif çağrı, transfer, konferans, canlı çeviri, PiP, ACW ve 11 Profil Ayarı sekmesinin adım adım anlatımı.",
      "duration": "08:38",
      "sizeMb": "12.3 MB",
      "chapters": [
        {
          "timeSec": 3,
          "timeStr": "00:03",
          "label": "Web Giriş (Login)"
        },
        {
          "timeSec": 35,
          "timeStr": "00:35",
          "label": "Pano & Temsilci Oturumu"
        },
        {
          "timeSec": 67,
          "timeStr": "01:07",
          "label": "Temsilciler, Hızlı Arama & Kayıp Çağrı"
        },
        {
          "timeSec": 106,
          "timeStr": "01:46",
          "label": "Rehber, Geçmiş, Sesli Posta, Sohbet & Masa Telefonu"
        },
        {
          "timeSec": 158,
          "timeStr": "02:38",
          "label": "Web Telefon & Sistem Kontrolü"
        },
        {
          "timeSec": 190,
          "timeStr": "03:10",
          "label": "Gelen Çağrı Ekranı"
        },
        {
          "timeSec": 214,
          "timeStr": "03:34",
          "label": "Aktif Görüşme Kontrolleri"
        },
        {
          "timeSec": 264,
          "timeStr": "04:24",
          "label": "Kör & Danışmalı Transfer"
        },
        {
          "timeSec": 292,
          "timeStr": "04:52",
          "label": "3'lü Konferans & Çift Hat"
        },
        {
          "timeSec": 314,
          "timeStr": "05:14",
          "label": "Canlı AI Çeviri"
        },
        {
          "timeSec": 338,
          "timeStr": "05:38",
          "label": "Ses İzi, SOS & Yüzen PiP"
        },
        {
          "timeSec": 361,
          "timeStr": "06:01",
          "label": "ACW & Görüşme Notu"
        },
        {
          "timeSec": 386,
          "timeStr": "06:26",
          "label": "Avatar & Profil Ayarları (1-4)"
        },
        {
          "timeSec": 440,
          "timeStr": "07:20",
          "label": "Profil Ayarları (5-8)"
        },
        {
          "timeSec": 477,
          "timeStr": "07:57",
          "label": "Profil Ayarları (9-11) & Çıkış"
        }
      ]
    },
    "en": {
      "slug": "uygulama-web-telefon-egitimi",
      "lang": "en",
      "src": "/videos/en/uygulama-web-telefon-egitimi.mp4",
      "downloadName": "nornia-uygulama-web-telefon-egitimi-en.mp4",
      "title": "Web Phone & Agent Call Panel Guide",
      "description": "Step-by-step walkthrough of sign-in, all Call Panel tabs, active calls, transfers, conferencing, live translation, PiP, ACW, and all 11 Profile Settings tabs.",
      "duration": "07:09",
      "sizeMb": "10.2 MB",
      "chapters": [
        {
          "timeSec": 3,
          "timeStr": "00:03",
          "label": "Web Sign-In (Login)"
        },
        {
          "timeSec": 32,
          "timeStr": "00:32",
          "label": "Dashboard & Agent Session"
        },
        {
          "timeSec": 61,
          "timeStr": "01:01",
          "label": "Agents, Speed Dial & Missed Calls"
        },
        {
          "timeSec": 89,
          "timeStr": "01:29",
          "label": "Directory, History, Voicemail, Chat & Desk Phone"
        },
        {
          "timeSec": 129,
          "timeStr": "02:09",
          "label": "Web Phone Idle & Diagnostics"
        },
        {
          "timeSec": 156,
          "timeStr": "02:36",
          "label": "Incoming Call Screen"
        },
        {
          "timeSec": 173,
          "timeStr": "02:53",
          "label": "Active Call Controls"
        },
        {
          "timeSec": 213,
          "timeStr": "03:33",
          "label": "Blind & Attended Transfer"
        },
        {
          "timeSec": 236,
          "timeStr": "03:56",
          "label": "3-Way Conference & Dual Line"
        },
        {
          "timeSec": 255,
          "timeStr": "04:15",
          "label": "Live AI Translation"
        },
        {
          "timeSec": 276,
          "timeStr": "04:36",
          "label": "Voiceprint, SOS & Floating PiP"
        },
        {
          "timeSec": 297,
          "timeStr": "04:57",
          "label": "ACW & Call Wrap-Up Notes"
        },
        {
          "timeSec": 317,
          "timeStr": "05:17",
          "label": "Avatar & Profile Settings (1-4)"
        },
        {
          "timeSec": 363,
          "timeStr": "06:03",
          "label": "Profile Settings (5-8)"
        },
        {
          "timeSec": 393,
          "timeStr": "06:33",
          "label": "Profile Settings (9-11) & Sign Out"
        }
      ]
    }
  },
  "temsilci-cagri-paneli": {
    "slug": "temsilci-cagri-paneli",
    "poster": "/screenshots/tabs/call-panel/active/01-session-mola-dropdown.jpg",
    "tr": {
      "src": "/videos/tr/temsilci-cagri-paneli.mp4",
      "downloadName": "nornia-temsilci-cagri-paneli-tr.mp4",
      "title": "Temsilci Çağrı Paneli: Oturum Giriş/Çıkış & Mola",
      "description": "Kuyruk oturumu açmayı, müsait veya mola durumuna geçmeyi ve mola onay talebini öğrenin.",
      "duration": "54 sn",
      "sizeMb": "1.2 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/temsilci-cagri-paneli.mp4",
      "downloadName": "nornia-temsilci-cagri-paneli-en.mp4",
      "title": "Agent Call Panel: Queue Login, Status & Break Control",
      "description": "Manage queue sign-in, Available and Break states, live timers, and supervisor break approvals.",
      "duration": "43 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "cagri-paneli-pano": {
    "slug": "cagri-paneli-pano",
    "poster": "/screenshots/tabs/call-panel/01-pano.jpg",
    "tr": {
      "src": "/videos/tr/cagri-paneli-pano.mp4",
      "downloadName": "nornia-cagri-paneli-pano-tr.mp4",
      "title": "Çağrı Paneli — Sekme 1: Pano (Günlük Performans)",
      "description": "Temsilcinin bugünkü gelen, giden, cevapsız çağrı ve mola sürelerini izlediği kişisel özet ekranı.",
      "duration": "56 sn",
      "sizeMb": "1.2 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/cagri-paneli-pano.mp4",
      "downloadName": "nornia-cagri-paneli-pano-en.mp4",
      "title": "Call Panel — Tab 1: Dashboard (Daily Performance)",
      "description": "Track your personal inbound, outbound, missed calls, and daily break usage in real time.",
      "duration": "45 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "cagri-paneli-web-telefon-aktif-cagri": {
    "slug": "uygulama-web-telefon-egitimi",
    "poster": "/screenshots/tabs/call-panel/active/03-aktif-gorusme.jpg",
    "defaultIndex": 0,
    "playlist": [
      {
        "slug": "uygulama-web-telefon-egitimi",
        "platform": "webphone",
        "badge": "WEB TELEFON • EĞİTİM",
        "tabLabel": "Web Telefon",
        "tabLabelEn": "Web Phone",
        "poster": "/screenshots/tabs/call-panel/active/03-aktif-gorusme.jpg",
        "tr": {
          "slug": "uygulama-web-telefon-egitimi",
          "lang": "tr",
          "src": "/videos/tr/uygulama-web-telefon-egitimi.mp4",
          "downloadName": "nornia-uygulama-web-telefon-egitimi-tr.mp4",
          "title": "Web Telefon ve Çağrı Paneli Eğitimi",
          "description": "Giriş ekranı, tüm Çağrı Paneli menüleri, aktif çağrı, transfer, konferans, canlı çeviri, PiP, ACW ve 11 Profil Ayarı sekmesinin adım adım anlatımı.",
          "duration": "08:38",
          "sizeMb": "12.3 MB",
          "chapters": [
            {
              "timeSec": 3,
              "timeStr": "00:03",
              "label": "Web Giriş (Login)"
            },
            {
              "timeSec": 35,
              "timeStr": "00:35",
              "label": "Pano & Temsilci Oturumu"
            },
            {
              "timeSec": 67,
              "timeStr": "01:07",
              "label": "Temsilciler, Hızlı Arama & Kayıp Çağrı"
            },
            {
              "timeSec": 106,
              "timeStr": "01:46",
              "label": "Rehber, Geçmiş, Sesli Posta, Sohbet & Masa Telefonu"
            },
            {
              "timeSec": 158,
              "timeStr": "02:38",
              "label": "Web Telefon & Sistem Kontrolü"
            },
            {
              "timeSec": 190,
              "timeStr": "03:10",
              "label": "Gelen Çağrı Ekranı"
            },
            {
              "timeSec": 214,
              "timeStr": "03:34",
              "label": "Aktif Görüşme Kontrolleri"
            },
            {
              "timeSec": 264,
              "timeStr": "04:24",
              "label": "Kör & Danışmalı Transfer"
            },
            {
              "timeSec": 292,
              "timeStr": "04:52",
              "label": "3'lü Konferans & Çift Hat"
            },
            {
              "timeSec": 314,
              "timeStr": "05:14",
              "label": "Canlı AI Çeviri"
            },
            {
              "timeSec": 338,
              "timeStr": "05:38",
              "label": "Ses İzi, SOS & Yüzen PiP"
            },
            {
              "timeSec": 361,
              "timeStr": "06:01",
              "label": "ACW & Görüşme Notu"
            },
            {
              "timeSec": 386,
              "timeStr": "06:26",
              "label": "Avatar & Profil Ayarları (1-4)"
            },
            {
              "timeSec": 440,
              "timeStr": "07:20",
              "label": "Profil Ayarları (5-8)"
            },
            {
              "timeSec": 477,
              "timeStr": "07:57",
              "label": "Profil Ayarları (9-11) & Çıkış"
            }
          ]
        },
        "en": {
          "slug": "uygulama-web-telefon-egitimi",
          "lang": "en",
          "src": "/videos/en/uygulama-web-telefon-egitimi.mp4",
          "downloadName": "nornia-uygulama-web-telefon-egitimi-en.mp4",
          "title": "Web Phone & Agent Call Panel Guide",
          "description": "Step-by-step walkthrough of sign-in, all Call Panel tabs, active calls, transfers, conferencing, live translation, PiP, ACW, and all 11 Profile Settings tabs.",
          "duration": "07:09",
          "sizeMb": "10.2 MB",
          "chapters": [
            {
              "timeSec": 3,
              "timeStr": "00:03",
              "label": "Web Sign-In (Login)"
            },
            {
              "timeSec": 32,
              "timeStr": "00:32",
              "label": "Dashboard & Agent Session"
            },
            {
              "timeSec": 61,
              "timeStr": "01:01",
              "label": "Agents, Speed Dial & Missed Calls"
            },
            {
              "timeSec": 89,
              "timeStr": "01:29",
              "label": "Directory, History, Voicemail, Chat & Desk Phone"
            },
            {
              "timeSec": 129,
              "timeStr": "02:09",
              "label": "Web Phone Idle & Diagnostics"
            },
            {
              "timeSec": 156,
              "timeStr": "02:36",
              "label": "Incoming Call Screen"
            },
            {
              "timeSec": 173,
              "timeStr": "02:53",
              "label": "Active Call Controls"
            },
            {
              "timeSec": 213,
              "timeStr": "03:33",
              "label": "Blind & Attended Transfer"
            },
            {
              "timeSec": 236,
              "timeStr": "03:56",
              "label": "3-Way Conference & Dual Line"
            },
            {
              "timeSec": 255,
              "timeStr": "04:15",
              "label": "Live AI Translation"
            },
            {
              "timeSec": 276,
              "timeStr": "04:36",
              "label": "Voiceprint, SOS & Floating PiP"
            },
            {
              "timeSec": 297,
              "timeStr": "04:57",
              "label": "ACW & Call Wrap-Up Notes"
            },
            {
              "timeSec": 317,
              "timeStr": "05:17",
              "label": "Avatar & Profile Settings (1-4)"
            },
            {
              "timeSec": 363,
              "timeStr": "06:03",
              "label": "Profile Settings (5-8)"
            },
            {
              "timeSec": 393,
              "timeStr": "06:33",
              "label": "Profile Settings (9-11) & Sign Out"
            }
          ]
        }
      },
      {
        "slug": "uygulama-runa-masaustu-egitimi",
        "platform": "desktop",
        "badge": "RUNA MASAÜSTÜ • EĞİTİM",
        "tabLabel": "RUNA Masaüstü (Win/Mac)",
        "tabLabelEn": "RUNA Desktop (Win/Mac)",
        "poster": "/screenshots/apps/runa-desktop-overview.jpg",
        "tr": {
          "slug": "uygulama-runa-masaustu-egitimi",
          "lang": "tr",
          "src": "/videos/tr/uygulama-runa-masaustu-egitimi.mp4",
          "downloadName": "nornia-uygulama-runa-masaustu-egitimi-tr.mp4",
          "title": "RUNA Masaüstü Uygulaması Eğitimi",
          "description": "RUNA Masaüstü (Windows & macOS) kurulumu, giriş ve Magic Link, offline koruma, sistem tepsisi, 3 ses aygıtı, aktif çağrı ve profil ayarları.",
          "duration": "03:53",
          "sizeMb": "5.3 MB",
          "chapters": [
            {
              "timeSec": 3,
              "timeStr": "00:03",
              "label": "İndirme & Kurulum"
            },
            {
              "timeSec": 23,
              "timeStr": "00:23",
              "label": "Masaüstü Giriş & Magic Link"
            },
            {
              "timeSec": 53,
              "timeStr": "00:53",
              "label": "Kesinti Koruması & Sistem Tepsisi"
            },
            {
              "timeSec": 88,
              "timeStr": "01:28",
              "label": "RUNA Masaüstü Arayüzü & Menüler"
            },
            {
              "timeSec": 115,
              "timeStr": "01:55",
              "label": "Arama Yapma & Gelen Çağrı"
            },
            {
              "timeSec": 142,
              "timeStr": "02:22",
              "label": "Aktif Görüşme Kontrolleri"
            },
            {
              "timeSec": 159,
              "timeStr": "02:39",
              "label": "Transfer, Konferans & Çift Hat"
            },
            {
              "timeSec": 178,
              "timeStr": "02:58",
              "label": "Canlı Çeviri, ACW & Call Flip (*11)"
            },
            {
              "timeSec": 203,
              "timeStr": "03:23",
              "label": "Profil Ayarları & Güvenli Çıkış"
            }
          ]
        },
        "en": {
          "slug": "uygulama-runa-masaustu-egitimi",
          "lang": "en",
          "src": "/videos/en/uygulama-runa-masaustu-egitimi.mp4",
          "downloadName": "nornia-uygulama-runa-masaustu-egitimi-en.mp4",
          "title": "RUNA Desktop App Guide (Windows & macOS)",
          "description": "Setup, Magic Link sign-in, offline recovery, system tray, 3 independent audio devices, USB WebHID headsets, active calls, and profile settings.",
          "duration": "03:27",
          "sizeMb": "4.9 MB",
          "chapters": [
            {
              "timeSec": 3,
              "timeStr": "00:03",
              "label": "Download & Installation"
            },
            {
              "timeSec": 18,
              "timeStr": "00:18",
              "label": "Desktop Sign-In & Magic Link"
            },
            {
              "timeSec": 45,
              "timeStr": "00:45",
              "label": "Offline Recovery & System Tray"
            },
            {
              "timeSec": 75,
              "timeStr": "01:15",
              "label": "RUNA Desktop Workspace & Tabs"
            },
            {
              "timeSec": 98,
              "timeStr": "01:38",
              "label": "Placing & Answering Calls"
            },
            {
              "timeSec": 123,
              "timeStr": "02:03",
              "label": "Active Call Controls"
            },
            {
              "timeSec": 138,
              "timeStr": "02:18",
              "label": "Transfer, Conference & Dual Line"
            },
            {
              "timeSec": 155,
              "timeStr": "02:35",
              "label": "Live Translation, ACW & Call Flip"
            },
            {
              "timeSec": 179,
              "timeStr": "02:59",
              "label": "Profile Settings & Safe Sign Out"
            }
          ]
        }
      },
      {
        "slug": "uygulama-runa-mobil-egitimi",
        "platform": "mobile",
        "badge": "RUNA MOBİL • EĞİTİM",
        "tabLabel": "RUNA Mobil (iOS/Android)",
        "tabLabelEn": "RUNA Mobile (iOS/Android)",
        "poster": "/screenshots/apps/runa-mobile-overview.jpg",
        "tr": {
          "slug": "uygulama-runa-mobil-egitimi",
          "lang": "tr",
          "src": "/videos/tr/uygulama-runa-mobil-egitimi.mp4",
          "downloadName": "nornia-uygulama-runa-mobil-egitimi-tr.mp4",
          "title": "RUNA Mobil Uygulaması Eğitimi",
          "description": "RUNA Mobil (iOS & Android) kurulumu, gerçek giriş ve QR eşleştirme, canlı mobil arayüz, aktif çağrı, transfer, Daha Fazlası, profiller ve güvenli çıkış.",
          "duration": "03:04",
          "sizeMb": "3.2 MB",
          "chapters": [
            {
              "timeSec": 3,
              "timeStr": "00:03",
              "label": "Kurulum, Giriş & QR Eşleştirme"
            },
            {
              "timeSec": 34,
              "timeStr": "00:34",
              "label": "Telefon Tuş Takımı & Alt Menü"
            },
            {
              "timeSec": 53,
              "timeStr": "00:53",
              "label": "Geçmiş, Rehber & Sohbet"
            },
            {
              "timeSec": 82,
              "timeStr": "01:22",
              "label": "Gelen Çağrı & Aktif Görüşme"
            },
            {
              "timeSec": 117,
              "timeStr": "01:57",
              "label": "Mobilde Transfer, 2. Hat & Çeviri"
            },
            {
              "timeSec": 146,
              "timeStr": "02:26",
              "label": "Daha Fazlası, Profiller & Güvenli Çıkış"
            }
          ]
        },
        "en": {
          "slug": "uygulama-runa-mobil-egitimi",
          "lang": "en",
          "src": "/videos/en/uygulama-runa-mobil-egitimi.mp4",
          "downloadName": "nornia-uygulama-runa-mobil-egitimi-en.mp4",
          "title": "RUNA Mobile App Guide (iOS & Android)",
          "description": "Mobile installation, permissions, 3-second QR pairing, live mobile keypad, calls, transfers, More menu, profiles, and safe sign-out.",
          "duration": "02:35",
          "sizeMb": "2.8 MB",
          "chapters": [
            {
              "timeSec": 3,
              "timeStr": "00:03",
              "label": "Setup, Sign-In & QR Pairing"
            },
            {
              "timeSec": 30,
              "timeStr": "00:30",
              "label": "Mobile Keypad & Bottom Navigation"
            },
            {
              "timeSec": 49,
              "timeStr": "00:49",
              "label": "History, Directory & Chat"
            },
            {
              "timeSec": 72,
              "timeStr": "01:12",
              "label": "Incoming & Active Mobile Calls"
            },
            {
              "timeSec": 99,
              "timeStr": "01:39",
              "label": "Mobile Transfer, 2nd Line & Translation"
            },
            {
              "timeSec": 123,
              "timeStr": "02:03",
              "label": "More Menu, Profiles & Safe Sign Out"
            }
          ]
        }
      }
    ],
    "tr": {
      "slug": "uygulama-web-telefon-egitimi",
      "lang": "tr",
      "src": "/videos/tr/uygulama-web-telefon-egitimi.mp4",
      "downloadName": "nornia-uygulama-web-telefon-egitimi-tr.mp4",
      "title": "Web Telefon ve Çağrı Paneli Eğitimi",
      "description": "Giriş ekranı, tüm Çağrı Paneli menüleri, aktif çağrı, transfer, konferans, canlı çeviri, PiP, ACW ve 11 Profil Ayarı sekmesinin adım adım anlatımı.",
      "duration": "08:38",
      "sizeMb": "12.3 MB",
      "chapters": [
        {
          "timeSec": 3,
          "timeStr": "00:03",
          "label": "Web Giriş (Login)"
        },
        {
          "timeSec": 35,
          "timeStr": "00:35",
          "label": "Pano & Temsilci Oturumu"
        },
        {
          "timeSec": 67,
          "timeStr": "01:07",
          "label": "Temsilciler, Hızlı Arama & Kayıp Çağrı"
        },
        {
          "timeSec": 106,
          "timeStr": "01:46",
          "label": "Rehber, Geçmiş, Sesli Posta, Sohbet & Masa Telefonu"
        },
        {
          "timeSec": 158,
          "timeStr": "02:38",
          "label": "Web Telefon & Sistem Kontrolü"
        },
        {
          "timeSec": 190,
          "timeStr": "03:10",
          "label": "Gelen Çağrı Ekranı"
        },
        {
          "timeSec": 214,
          "timeStr": "03:34",
          "label": "Aktif Görüşme Kontrolleri"
        },
        {
          "timeSec": 264,
          "timeStr": "04:24",
          "label": "Kör & Danışmalı Transfer"
        },
        {
          "timeSec": 292,
          "timeStr": "04:52",
          "label": "3'lü Konferans & Çift Hat"
        },
        {
          "timeSec": 314,
          "timeStr": "05:14",
          "label": "Canlı AI Çeviri"
        },
        {
          "timeSec": 338,
          "timeStr": "05:38",
          "label": "Ses İzi, SOS & Yüzen PiP"
        },
        {
          "timeSec": 361,
          "timeStr": "06:01",
          "label": "ACW & Görüşme Notu"
        },
        {
          "timeSec": 386,
          "timeStr": "06:26",
          "label": "Avatar & Profil Ayarları (1-4)"
        },
        {
          "timeSec": 440,
          "timeStr": "07:20",
          "label": "Profil Ayarları (5-8)"
        },
        {
          "timeSec": 477,
          "timeStr": "07:57",
          "label": "Profil Ayarları (9-11) & Çıkış"
        }
      ]
    },
    "en": {
      "slug": "uygulama-web-telefon-egitimi",
      "lang": "en",
      "src": "/videos/en/uygulama-web-telefon-egitimi.mp4",
      "downloadName": "nornia-uygulama-web-telefon-egitimi-en.mp4",
      "title": "Web Phone & Agent Call Panel Guide",
      "description": "Step-by-step walkthrough of sign-in, all Call Panel tabs, active calls, transfers, conferencing, live translation, PiP, ACW, and all 11 Profile Settings tabs.",
      "duration": "07:09",
      "sizeMb": "10.2 MB",
      "chapters": [
        {
          "timeSec": 3,
          "timeStr": "00:03",
          "label": "Web Sign-In (Login)"
        },
        {
          "timeSec": 32,
          "timeStr": "00:32",
          "label": "Dashboard & Agent Session"
        },
        {
          "timeSec": 61,
          "timeStr": "01:01",
          "label": "Agents, Speed Dial & Missed Calls"
        },
        {
          "timeSec": 89,
          "timeStr": "01:29",
          "label": "Directory, History, Voicemail, Chat & Desk Phone"
        },
        {
          "timeSec": 129,
          "timeStr": "02:09",
          "label": "Web Phone Idle & Diagnostics"
        },
        {
          "timeSec": 156,
          "timeStr": "02:36",
          "label": "Incoming Call Screen"
        },
        {
          "timeSec": 173,
          "timeStr": "02:53",
          "label": "Active Call Controls"
        },
        {
          "timeSec": 213,
          "timeStr": "03:33",
          "label": "Blind & Attended Transfer"
        },
        {
          "timeSec": 236,
          "timeStr": "03:56",
          "label": "3-Way Conference & Dual Line"
        },
        {
          "timeSec": 255,
          "timeStr": "04:15",
          "label": "Live AI Translation"
        },
        {
          "timeSec": 276,
          "timeStr": "04:36",
          "label": "Voiceprint, SOS & Floating PiP"
        },
        {
          "timeSec": 297,
          "timeStr": "04:57",
          "label": "ACW & Call Wrap-Up Notes"
        },
        {
          "timeSec": 317,
          "timeStr": "05:17",
          "label": "Avatar & Profile Settings (1-4)"
        },
        {
          "timeSec": 363,
          "timeStr": "06:03",
          "label": "Profile Settings (5-8)"
        },
        {
          "timeSec": 393,
          "timeStr": "06:33",
          "label": "Profile Settings (9-11) & Sign Out"
        }
      ]
    }
  },
  "cagri-paneli-temsilciler": {
    "slug": "cagri-paneli-temsilciler",
    "poster": "/screenshots/tabs/call-panel/03-temsilciler.jpg",
    "tr": {
      "src": "/videos/tr/cagri-paneli-temsilciler.mp4",
      "downloadName": "nornia-cagri-paneli-temsilciler-tr.mp4",
      "title": "Çağrı Paneli — Sekme 3: Temsilciler (Ekip BLF)",
      "description": "Ekip arkadaşlarınızın anlık müsaitlik ve meşguliyetini görün, tek tıkla arayın veya çağrı aktarın.",
      "duration": "52 sn",
      "sizeMb": "1.1 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/cagri-paneli-temsilciler.mp4",
      "downloadName": "nornia-cagri-paneli-temsilciler-en.mp4",
      "title": "Call Panel — Tab 3: Agents (Live Team BLF & Transfer)",
      "description": "View teammates' live availability, filter by queue, and place calls or transfer in one click.",
      "duration": "43 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "cagri-paneli-hizli-arama": {
    "slug": "cagri-paneli-hizli-arama",
    "poster": "/screenshots/tabs/call-panel/04-hizli-arama.jpg",
    "tr": {
      "src": "/videos/tr/cagri-paneli-hizli-arama.mp4",
      "downloadName": "nornia-cagri-paneli-hizli-arama-tr.mp4",
      "title": "Çağrı Paneli — Sekme 4: Hızlı Arama (Speed Dial)",
      "description": "Sık aranan tedarikçi, şube ve servis numaralarını kısa kodlu kartlardan tek tıkla arayın.",
      "duration": "53 sn",
      "sizeMb": "1.1 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/cagri-paneli-hizli-arama.mp4",
      "downloadName": "nornia-cagri-paneli-hizli-arama-en.mp4",
      "title": "Call Panel — Tab 4: Speed Dial Cards",
      "description": "Dial frequent external partners, branches, and vendors in one click from short-code cards.",
      "duration": "43 sec",
      "sizeMb": "0.9 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "cagri-paneli-kayip-cagri": {
    "slug": "cagri-paneli-kayip-cagri",
    "poster": "/screenshots/tabs/call-panel/05-kayip-cagri.jpg",
    "tr": {
      "src": "/videos/tr/cagri-paneli-kayip-cagri.mp4",
      "downloadName": "nornia-cagri-paneli-kayip-cagri-tr.mp4",
      "title": "Çağrı Paneli — Sekme 5: Kayıp Çağrı & Hatırlatıcı",
      "description": "Cevapsız çağrıları Üzerime Al kilidiyle çakışmadan yönetin ve ileri tarihli geri arama planlayın.",
      "duration": "57 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/cagri-paneli-kayip-cagri.mp4",
      "downloadName": "nornia-cagri-paneli-kayip-cagri-en.mp4",
      "title": "Call Panel — Tab 5: Missed Calls & Callbacks",
      "description": "Claim missed calls without team overlap, inspect Customer 360, and schedule callback reminders.",
      "duration": "47 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "cagri-paneli-rehber": {
    "slug": "cagri-paneli-rehber",
    "poster": "/screenshots/tabs/call-panel/06-rehber.jpg",
    "tr": {
      "src": "/videos/tr/cagri-paneli-rehber.mp4",
      "downloadName": "nornia-cagri-paneli-rehber-tr.mp4",
      "title": "Çağrı Paneli — Sekme 6: Rehber & Favoriler",
      "description": "Şirket içi dahilileri ve müşterileri arayın, favori listesi oluşturun ve tek tıkla transfer edin.",
      "duration": "54 sn",
      "sizeMb": "1.1 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/cagri-paneli-rehber.mp4",
      "downloadName": "nornia-cagri-paneli-rehber-en.mp4",
      "title": "Call Panel — Tab 6: Directory & Favorites",
      "description": "Search extensions and customers across five views, pin favorites, and transfer active calls.",
      "duration": "49 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "cagri-paneli-cagri-gecmisi": {
    "slug": "cagri-paneli-cagri-gecmisi",
    "poster": "/screenshots/tabs/call-panel/07-cagri-gecmisi.jpg",
    "tr": {
      "src": "/videos/tr/cagri-paneli-cagri-gecmisi.mp4",
      "downloadName": "nornia-cagri-paneli-cagri-gecmisi-tr.mp4",
      "title": "Çağrı Paneli — Sekme 7: Çağrı Geçmişi & Transkript",
      "description": "Kişisel çağrı kayıtlarınızı filtreleyin, yetkinize göre ses kaydı dinleyin ve transkript okuyun.",
      "duration": "58 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/cagri-paneli-cagri-gecmisi.mp4",
      "downloadName": "nornia-cagri-paneli-cagri-gecmisi-en.mp4",
      "title": "Call Panel — Tab 7: Call History & Transcripts",
      "description": "Filter personal CDR logs, play call recordings, and copy transcripts based on your role permissions.",
      "duration": "43 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "cagri-paneli-sesli-posta": {
    "slug": "cagri-paneli-sesli-posta",
    "poster": "/screenshots/tabs/call-panel/08-sesli-posta.jpg",
    "tr": {
      "src": "/videos/tr/cagri-paneli-sesli-posta.mp4",
      "downloadName": "nornia-cagri-paneli-sesli-posta-tr.mp4",
      "title": "Çağrı Paneli — Sekme 8: Sesli Posta (Görsel Oynatıcı)",
      "description": "Dahilinize bırakılan sesli mesajları ekrandan dinleyin, WAV olarak indirin ve tek tıkla dönün.",
      "duration": "56 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/cagri-paneli-sesli-posta.mp4",
      "downloadName": "nornia-cagri-paneli-sesli-posta-en.mp4",
      "title": "Call Panel — Tab 8: Visual Voicemail Player",
      "description": "Listen to extension voicemails visually, download .WAV files, and return calls in one click.",
      "duration": "43 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "cagri-paneli-sohbet": {
    "slug": "cagri-paneli-sohbet",
    "poster": "/screenshots/tabs/call-panel/09-sohbet.jpg",
    "tr": {
      "src": "/videos/tr/cagri-paneli-sohbet.mp4",
      "downloadName": "nornia-cagri-paneli-sohbet-tr.mp4",
      "title": "Çağrı Paneli — Sekme 9: Sohbet (Omnichannel & Ekip)",
      "description": "WhatsApp, Telegram, Meta ve e-posta sohbetlerini devralın; ekip arkadaşlarınızla anlık yazışın.",
      "duration": "53 sn",
      "sizeMb": "1.1 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/cagri-paneli-sohbet.mp4",
      "downloadName": "nornia-cagri-paneli-sohbet-en.mp4",
      "title": "Call Panel — Tab 9: Chat (Omnichannel & Team)",
      "description": "Take over WhatsApp, Telegram, Meta, and email chats from AI and message teammates internally.",
      "duration": "43 sec",
      "sizeMb": "0.9 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "cagri-paneli-masa-telefonum": {
    "slug": "cagri-paneli-masa-telefonum",
    "poster": "/screenshots/tabs/call-panel/deep/deskphone-visual-simulator.jpg",
    "tr": {
      "src": "/videos/tr/cagri-paneli-masa-telefonum.mp4",
      "downloadName": "nornia-cagri-paneli-masa-telefonum-tr.mp4",
      "title": "Çağrı Paneli — Sekme 10: Masa Telefonum (BLF Stüdyosu)",
      "description": "Yealink, Grandstream, Fanvil ve Cisco telefon tuşlarını canlı görsel önizlemeden programlayın.",
      "duration": "1 dk 0 sn",
      "sizeMb": "1.5 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/cagri-paneli-masa-telefonum.mp4",
      "downloadName": "nornia-cagri-paneli-masa-telefonum-en.mp4",
      "title": "Call Panel — Tab 10: My Desk Phone (Visual Designer)",
      "description": "Configure Yealink, Grandstream, Fanvil, and Cisco BLF keys and ringtones on a live visual preview.",
      "duration": "42 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "santral-panosu": {
    "slug": "santral-panosu",
    "poster": "/screenshots/00-pbx-dashboard.jpg",
    "tr": {
      "src": "/videos/tr/santral-panosu.mp4",
      "downloadName": "nornia-santral-panosu-tr.mp4",
      "title": "Santral Panosu: Kapasite, Abone & Ağ Sağlığı",
      "description": "Eş zamanlı çağrı kapasitesini, abone ve dış hat durumunu 4 saniyelik canlı telemetriyle izleyin.",
      "duration": "53 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/santral-panosu.mp4",
      "downloadName": "nornia-santral-panosu-en.mp4",
      "title": "PBX Dashboard: Capacity, Extensions & Network Health",
      "description": "Monitor concurrent channel usage, SIP trunks, extension status, and server health every 4 seconds.",
      "duration": "47 sec",
      "sizeMb": "1.2 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "gercek-zamanli-ai-pano": {
    "slug": "gercek-zamanli-ai-pano",
    "poster": "/screenshots/02-dashboard.jpg",
    "tr": {
      "src": "/videos/tr/gercek-zamanli-ai-pano.mp4",
      "downloadName": "nornia-gercek-zamanli-ai-pano-tr.mp4",
      "title": "Gerçek Zamanlı AI Pano: KPI, Duygu & Kriz Radarı",
      "description": "AI karşılama oranını, canlı duygu dağılımını ve Kriz Radarını yönetici panosundan takip edin.",
      "duration": "57 sn",
      "sizeMb": "1.4 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/gercek-zamanli-ai-pano.mp4",
      "downloadName": "nornia-gercek-zamanli-ai-pano-en.mp4",
      "title": "Real-Time AI Dashboard: KPIs, Sentiment & Crisis Radar",
      "description": "Track AI resolution rate, live sentiment distribution, SLA metrics, and Crisis Radar alerts.",
      "duration": "46 sec",
      "sizeMb": "1.2 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "canli-izleme-paneli": {
    "slug": "canli-izleme-paneli",
    "poster": "/screenshots/03-wallboard.jpg",
    "tr": {
      "src": "/videos/tr/canli-izleme-paneli.mp4",
      "downloadName": "nornia-canli-izleme-paneli-tr.mp4",
      "title": "Canlı İzleme Paneli (Wallboard) & TV Kiosk Modu",
      "description": "Sürükle-bırak Wallboard düzeni, kuyruk SLA alarmları, temsilci transfer sayaçları ve kriz aksiyonları.",
      "duration": "58 sn",
      "sizeMb": "1.1 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/canli-izleme-paneli.mp4",
      "downloadName": "nornia-canli-izleme-paneli-en.mp4",
      "title": "Live Wallboard Panel & TV Kiosk Operations",
      "description": "Manage drag-and-drop Wallboard layouts, SLA alarms, clickable transfer stats, and queue overflows.",
      "duration": "50 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "canli-cagri-izleme": {
    "slug": "canli-cagri-izleme",
    "poster": "/screenshots/04-realtime-calls.jpg",
    "tr": {
      "src": "/videos/tr/canli-cagri-izleme.mp4",
      "downloadName": "nornia-canli-cagri-izleme-tr.mp4",
      "title": "Canlı Çağrı İzleme: Listen, Whisper & Barge-In",
      "description": "Aktif çağrıları izleyin; sessiz dinleme, fısıldama, araya girme ve mola onayı müdahalesi yapın.",
      "duration": "55 sn",
      "sizeMb": "1.2 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/canli-cagri-izleme.mp4",
      "downloadName": "nornia-canli-cagri-izleme-en.mp4",
      "title": "Live Call Monitoring: Listen, Whisper & Barge-In",
      "description": "Monitor active channels in real time with Silent Listen, Whisper coaching, Barge-In, and break approvals.",
      "duration": "49 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "ortak-gelen-kutusu": {
    "slug": "ortak-gelen-kutusu",
    "poster": "/screenshots/05-omnichannel.jpg",
    "tr": {
      "src": "/videos/tr/ortak-gelen-kutusu.mp4",
      "downloadName": "nornia-ortak-gelen-kutusu-tr.mp4",
      "title": "Ortak Gelen Kutusu (Omnichannel) Yönetimi",
      "description": "WhatsApp, web sohbet, Telegram, Meta ve e-posta yazışmalarını tek ekranda yönetip bot-temsilci devrini kontrol edin.",
      "duration": "55 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/ortak-gelen-kutusu.mp4",
      "downloadName": "nornia-ortak-gelen-kutusu-en.mp4",
      "title": "Omnichannel Unified Inbox Management",
      "description": "Manage WhatsApp, web chat, Telegram, Meta, and email conversations in one screen with seamless bot-to-agent handoff.",
      "duration": "47 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "api-butce-ve-tuketim": {
    "slug": "api-butce-ve-tuketim",
    "poster": "/screenshots/06-api-budgets.jpg",
    "tr": {
      "src": "/videos/tr/api-butce-ve-tuketim.mp4",
      "downloadName": "nornia-api-butce-ve-tuketim-tr.mp4",
      "title": "API Bütçe ve Tüketim Takibi",
      "description": "Gemini, OpenAI, ElevenLabs, Deepgram ve Groq kullanımını, maliyetleri ve aylık bütçe limitlerini kontrol edin.",
      "duration": "55 sn",
      "sizeMb": "1.8 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/api-butce-ve-tuketim.mp4",
      "downloadName": "nornia-api-butce-ve-tuketim-en.mp4",
      "title": "API Budget & Usage Tracking",
      "description": "Monitor token consumption, estimated costs, and monthly spending caps across Gemini, OpenAI, ElevenLabs, Deepgram, and Groq.",
      "duration": "47 sec",
      "sizeMb": "1.6 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "ai-konfigurasyon-asistani": {
    "slug": "ai-konfigurasyon-asistani",
    "poster": "/screenshots/07-ai-config-assistant.jpg",
    "tr": {
      "src": "/videos/tr/ai-konfigurasyon-asistani.mp4",
      "downloadName": "nornia-ai-konfigurasyon-asistani-tr.mp4",
      "title": "AI Konfigürasyon Asistanı ile Yönetim",
      "description": "Menülerde gezinmeden Türkçe yazarak veya sesli dikteyle santral ayarlarını planlayın, önizleyin ve güvenle uygulayın.",
      "duration": "51 sn",
      "sizeMb": "1.5 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/ai-konfigurasyon-asistani.mp4",
      "downloadName": "nornia-ai-konfigurasyon-asistani-en.mp4",
      "title": "AI Configuration Assistant",
      "description": "Configure PBX settings using plain text or voice dictation with pre-apply diff previews and one-click rollback.",
      "duration": "45 sec",
      "sizeMb": "1.4 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "ai-temsilcileri": {
    "slug": "ai-temsilcileri",
    "poster": "/screenshots/08-ai-agents.jpg",
    "tr": {
      "src": "/videos/tr/ai-temsilcileri.mp4",
      "downloadName": "nornia-ai-temsilcileri-tr.mp4",
      "title": "AI Temsilcileri & Görsel Senaryo Editörü",
      "description": "Çağrıları doğal sesle karşılayan, isimle transfer yapan ve görsel senaryo editörüyle kurgulanan sesli AI asistanları yönetin.",
      "duration": "59 sn",
      "sizeMb": "1.4 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/ai-temsilcileri.mp4",
      "downloadName": "nornia-ai-temsilcileri-en.mp4",
      "title": "AI Voice Agents & Visual Scenario Editor",
      "description": "Configure conversational voice AI agents with visual dialogue flows, live test studio, and smart directory transfers.",
      "duration": "51 sec",
      "sizeMb": "1.2 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "ai-kalite-triyaj": {
    "slug": "ai-kalite-triyaj",
    "poster": "/screenshots/qa-triage.jpg",
    "tr": {
      "src": "/videos/tr/ai-kalite-triyaj.mp4",
      "downloadName": "nornia-ai-kalite-triyaj-tr.mp4",
      "title": "AI Kalite Triyaj & Anomali Merkezi",
      "description": "Yüksek hacimli çağrılarda sorunsuz görüşmeleri eleyip yalnızca riskli ve şikayet içeren çağrıları süpervizöre sunun.",
      "duration": "56 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/ai-kalite-triyaj.mp4",
      "downloadName": "nornia-ai-kalite-triyaj-en.mp4",
      "title": "AI Quality Triage & Anomaly Center",
      "description": "Filter out routine calls at scale and surface only high-risk, complaint, or policy-breach calls to supervisors.",
      "duration": "49 sec",
      "sizeMb": "1.2 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "omnichannel-chatbot": {
    "slug": "omnichannel-chatbot",
    "poster": "/screenshots/chatbot/01-studio-flow-simulator.jpg",
    "tr": {
      "src": "/videos/tr/omnichannel-chatbot.mp4",
      "downloadName": "nornia-omnichannel-chatbot-tr.mp4",
      "title": "Omnichannel Chatbot Stüdyosu & Web Widget",
      "description": "WhatsApp, web sohbet ve sosyal kanallar için hibrit AI akış botları tasarlayıp canlı simülatörde test edin.",
      "duration": "53 sn",
      "sizeMb": "1.4 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/omnichannel-chatbot.mp4",
      "downloadName": "nornia-omnichannel-chatbot-en.mp4",
      "title": "Omnichannel Chatbot Studio & Web Widget",
      "description": "Design hybrid button-flow and RAG AI chatbots across six channels and test them in a live simulator.",
      "duration": "47 sec",
      "sizeMb": "1.3 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "bilgi-bankasi-rag": {
    "slug": "bilgi-bankasi-rag",
    "poster": "/screenshots/09-rag-kb.jpg",
    "tr": {
      "src": "/videos/tr/bilgi-bankasi-rag.mp4",
      "downloadName": "nornia-bilgi-bankasi-rag-tr.mp4",
      "title": "Bilgi Bankası (RAG) & Web Tarayıcı",
      "description": "PDF, web sitesi ve SSS içeriklerini indeksleyerek sesli ve yazılı asistanların doğru yanıt vermesini sağlayın.",
      "duration": "55 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/bilgi-bankasi-rag.mp4",
      "downloadName": "nornia-bilgi-bankasi-rag-en.mp4",
      "title": "Knowledge Base (RAG) & Web Crawler",
      "description": "Index PDFs, websites, and FAQs so voice and chat AI agents answer accurately from your company knowledge.",
      "duration": "49 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "kural-ve-senaryo-editoru": {
    "slug": "kural-ve-senaryo-editoru",
    "poster": "/screenshots/10-rule-editor.jpg",
    "tr": {
      "src": "/videos/tr/kural-ve-senaryo-editoru.mp4",
      "downloadName": "nornia-kural-ve-senaryo-editoru-tr.mp4",
      "title": "Kural & Senaryo Editörü (Guardrails)",
      "description": "Görüşme iş kurallarını, yasaklı kelimeleri ve kritik ifade anında çalışacak eskalasyon aksiyonlarını tanımlayın.",
      "duration": "54 sn",
      "sizeMb": "1.2 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/kural-ve-senaryo-editoru.mp4",
      "downloadName": "nornia-kural-ve-senaryo-editoru-en.mp4",
      "title": "Rule & Guardrail Editor",
      "description": "Define compliance guardrails, blocked words, and real-time escalation triggers for AI and human conversations.",
      "duration": "43 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "kullanicilar": {
    "slug": "kullanicilar",
    "poster": "/screenshots/11-users.jpg",
    "tr": {
      "src": "/videos/tr/kullanicilar.mp4",
      "downloadName": "nornia-kullanicilar-tr.mp4",
      "title": "Kullanıcılar & Dahili Abone Yönetimi",
      "description": "Dahili numaralar, PJSIP şifreleri, 3 seviyeli yönlendirme, BLF tuşları, ses kaydı ve 2FA güvenliğini yönetin.",
      "duration": "57 sn",
      "sizeMb": "1.4 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/kullanicilar.mp4",
      "downloadName": "nornia-kullanicilar-en.mp4",
      "title": "Users & Extension Management",
      "description": "Manage user accounts, SIP extensions, three-level call forwarding, BLF keys, recording rules, and 2FA security.",
      "duration": "51 sec",
      "sizeMb": "1.3 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "anons-yonetimi": {
    "slug": "anons-yonetimi",
    "poster": "/screenshots/12-announcements.jpg",
    "tr": {
      "src": "/videos/tr/anons-yonetimi.mp4",
      "downloadName": "nornia-anons-yonetimi-tr.mp4",
      "title": "Anons Yönetimi & Yapay Zeka TTS Stüdyosu",
      "description": "Karşılama, KVKK ve bekleme müziklerini yükleyin veya bulut ve yerel TTS ile stüdyo anonsu üretin.",
      "duration": "56 sn",
      "sizeMb": "1.5 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/anons-yonetimi.mp4",
      "downloadName": "nornia-anons-yonetimi-en.mp4",
      "title": "Announcements & AI TTS Voice Studio",
      "description": "Upload IVR greetings, KVKK notices, and hold music, or synthesize natural prompts with cloud and local TTS.",
      "duration": "50 sec",
      "sizeMb": "1.3 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "acd-kuyruk": {
    "slug": "acd-kuyruk",
    "poster": "/screenshots/13-acd-queues.jpg",
    "tr": {
      "src": "/videos/tr/acd-kuyruk.mp4",
      "downloadName": "nornia-acd-kuyruk-tr.mp4",
      "title": "ACD Kuyruk Yönetimi (SLA, RONA & AI Havuzu)",
      "description": "Gelen çağrıları 5 dağıtım stratejisi, Penalty, RONA, akıllı ACW ve AI slot havuzuyla temsilcilere dağıtın.",
      "duration": "53 sn",
      "sizeMb": "1.1 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/acd-kuyruk.mp4",
      "downloadName": "nornia-acd-kuyruk-en.mp4",
      "title": "ACD Queue Management (SLA, RONA & AI Pool)",
      "description": "Distribute inbound calls using five ring strategies, tiered penalties, RONA protection, smart ACW, and AI slots.",
      "duration": "49 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "calma-gruplari": {
    "slug": "calma-gruplari",
    "poster": "/screenshots/calma-gruplari.jpg",
    "tr": {
      "src": "/videos/tr/calma-gruplari.mp4",
      "downloadName": "nornia-calma-gruplari-tr.mp4",
      "title": "Çalma Grupları (Ring Groups) Yönetimi",
      "description": "Kuyruk kurmadan ofis ve departman telefonlarını eş zamanlı, sıralı veya dairesel stratejiyle çaldırın.",
      "duration": "52 sn",
      "sizeMb": "1.1 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/calma-gruplari.mp4",
      "downloadName": "nornia-calma-gruplari-en.mp4",
      "title": "Ring Groups Management",
      "description": "Group office teams under one number using simultaneous, hunt, or round-robin ringing without queue login.",
      "duration": "47 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "oto-provizyon": {
    "slug": "oto-provizyon",
    "poster": "/screenshots/14-autoprovision.jpg",
    "tr": {
      "src": "/videos/tr/oto-provizyon.mp4",
      "downloadName": "nornia-oto-provizyon-tr.mp4",
      "title": "Oto Provizyon & IP Telefon Kurulumu",
      "description": "Yealink, Fanvil, Grandstream ve Cisco IP telefonları MAC adresiyle otomatik kurun ve firmware güncelleyin.",
      "duration": "55 sn",
      "sizeMb": "1.4 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/oto-provizyon.mp4",
      "downloadName": "nornia-oto-provizyon-en.mp4",
      "title": "Auto-Provisioning & IP Phone Setup",
      "description": "Automatically provision Yealink, Fanvil, Grandstream, and Cisco phones by MAC address and manage firmware.",
      "duration": "49 sec",
      "sizeMb": "1.4 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "giden-arama-kurali": {
    "slug": "giden-arama-kurali",
    "poster": "/screenshots/15-outbound-rules.jpg",
    "tr": {
      "src": "/videos/tr/giden-arama-kurali.mp4",
      "downloadName": "nornia-giden-arama-kurali-tr.mp4",
      "title": "Giden Arama Kuralı (Outbound Routing & LCR)",
      "description": "Dış aramaların hangi SIP Trunk, numara dönüşümü, CallerID ve yedek hat sırasıyla çıkacağını belirleyin.",
      "duration": "54 sn",
      "sizeMb": "1.1 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/giden-arama-kurali.mp4",
      "downloadName": "nornia-giden-arama-kurali-en.mp4",
      "title": "Outbound Routing & LCR Rules",
      "description": "Control trunk selection, number Strip/Prepend formatting, CallerID overrides, failover trunks, and toll-fraud rules.",
      "duration": "52 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "gelen-arama-kurali": {
    "slug": "gelen-arama-kurali",
    "poster": "/screenshots/16-inbound-rules.jpg",
    "tr": {
      "src": "/videos/tr/gelen-arama-kurali.mp4",
      "downloadName": "nornia-gelen-arama-kurali-tr.mp4",
      "title": "Gelen Arama Kuralı (Inbound DID Routing)",
      "description": "Dış hat numaralarınıza gelen çağrıları IVR, kuyruk, AI asistan veya VIP dahiliye yönlendirin.",
      "duration": "53 sn",
      "sizeMb": "1.1 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/gelen-arama-kurali.mp4",
      "downloadName": "nornia-gelen-arama-kurali-en.mp4",
      "title": "Inbound Routing (DID & VIP Routing)",
      "description": "Route incoming DID calls to CallFlows, queues, AI assistants, or VIP extensions by caller ID and schedule.",
      "duration": "49 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "cagri-toplama-grubu": {
    "slug": "cagri-toplama-grubu",
    "poster": "/screenshots/17-call-pickup-groups.jpg",
    "tr": {
      "src": "/videos/tr/cagri-toplama-grubu.mp4",
      "downloadName": "nornia-cagri-toplama-grubu-tr.mp4",
      "title": "Çağrı Toplama Grubu (Call Pickup)",
      "description": "Ekip arkadaşlarınızın çalan telefonlarını *8, BLF tuşu veya tek tık uyarısıyla kendi hattınıza çekin.",
      "duration": "53 sn",
      "sizeMb": "1.1 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/cagri-toplama-grubu.mp4",
      "downloadName": "nornia-cagri-toplama-grubu-en.mp4",
      "title": "Call Pickup Groups (*8 & Visual Alerts)",
      "description": "Let teammates pick up ringing desk or softphone calls via *8, BLF keys, or delayed pop-up alerts.",
      "duration": "46 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "abone-grubu": {
    "slug": "abone-grubu",
    "poster": "/screenshots/18-subscriber-groups.jpg",
    "tr": {
      "src": "/videos/tr/abone-grubu.mp4",
      "downloadName": "nornia-abone-grubu-tr.mp4",
      "title": "Abone Grubu (Yetki Sınıfı & CoS Yönetimi)",
      "description": "Kullanıcıları yetki gruplarına ayırarak yurtiçi, GSM ve uluslararası dış arama izinlerini topluca yönetin.",
      "duration": "51 sn",
      "sizeMb": "1.0 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/abone-grubu.mp4",
      "downloadName": "nornia-abone-grubu-en.mp4",
      "title": "Subscriber Groups (Class of Service)",
      "description": "Segment users into Class of Service groups to control internal, national, mobile, and international dialing.",
      "duration": "45 sec",
      "sizeMb": "0.9 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "toplu-konfigurasyon": {
    "slug": "toplu-konfigurasyon",
    "poster": "/screenshots/19-bulk-config.jpg",
    "tr": {
      "src": "/videos/tr/toplu-konfigurasyon.mp4",
      "downloadName": "nornia-toplu-konfigurasyon-tr.mp4",
      "title": "Toplu Konfigürasyon (Bulk Config & Undo)",
      "description": "Çok sayıda kullanıcı, kuyruk ve kuralı kapsam filtreleriyle tek seferde güncelleyin; hatada geri alın.",
      "duration": "53 sn",
      "sizeMb": "1.2 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/toplu-konfigurasyon.mp4",
      "downloadName": "nornia-toplu-konfigurasyon-en.mp4",
      "title": "Bulk Configuration & Instant Undo",
      "description": "Update multiple users, queues, and routing rules using scope filters with preview and one-click undo.",
      "duration": "47 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rehber": {
    "slug": "rehber",
    "poster": "/screenshots/20-contacts.jpg",
    "tr": {
      "src": "/videos/tr/rehber.mp4",
      "downloadName": "nornia-rehber-tr.mp4",
      "title": "Rehber & Müşteri 360° Kartları",
      "description": "Müşteri numaralarını yönetip CallerID eşleşmesi, XML masa telefonu rehberi ve 360° geçmişini görün.",
      "duration": "54 sn",
      "sizeMb": "1.2 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rehber.mp4",
      "downloadName": "nornia-rehber-en.mp4",
      "title": "Contacts & Customer 360° Profiles",
      "description": "Centralize customer numbers for CallerID lookup, XML desk-phone directories, VIP routing, and 360° history.",
      "duration": "50 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "dis-hat-tanimi": {
    "slug": "dis-hat-tanimi",
    "poster": "/screenshots/21-trunks.jpg",
    "tr": {
      "src": "/videos/tr/dis-hat-tanimi.mp4",
      "downloadName": "nornia-dis-hat-tanimi-tr.mp4",
      "title": "Dış Hat Tanımı (SIP Trunk, /30 VLAN & Tünel)",
      "description": "SIP Trunk bağlantıları, kanal limitleri, dakika paketleri, /30 VLAN ve Nornia tünel Proxy'yi yönetin.",
      "duration": "54 sn",
      "sizeMb": "1.2 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/dis-hat-tanimi.mp4",
      "downloadName": "nornia-dis-hat-tanimi-en.mp4",
      "title": "SIP Trunk Setup (Packages, /30 VLAN & Tunnel)",
      "description": "Configure VoIP SIP trunks, channel limits, minute packages, /30 VLAN routing, and Nornia Tunnel Proxy.",
      "duration": "54 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "konferans": {
    "slug": "konferans",
    "poster": "/screenshots/22-conferences.jpg",
    "tr": {
      "src": "/videos/tr/konferans.mp4",
      "downloadName": "nornia-konferans-tr.mp4",
      "title": "Konferans Odaları ve Sesli Toplantı Yönetimi",
      "description": "Şirket içi ve dış katılımcılar için PIN korumalı, moderatör kontrollü ve ses kayıtlı sesli konferans odalarını yönetin.",
      "duration": "55 sn",
      "sizeMb": "1.1 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/konferans.mp4",
      "downloadName": "nornia-konferans-en.mp4",
      "title": "Conference Rooms and Audio Meeting Management",
      "description": "Manage PIN-protected, moderator-controlled audio conference rooms with live participant controls and WAV call recording.",
      "duration": "48 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "acil-durum-bildirim-merkezi": {
    "slug": "acil-durum-bildirim-merkezi",
    "poster": "/screenshots/emergency-alerts/01-live-dashboard.jpg",
    "tr": {
      "src": "/videos/tr/acil-durum-bildirim-merkezi.mp4",
      "downloadName": "nornia-acil-durum-bildirim-merkezi-tr.mp4",
      "title": "Acil Durum Bildirim Merkezi ve Toplu Uyarılar",
      "description": "Tek numarayla tüm dahili ve cep telefonlarını eşzamanlı arayıp anons dinleten ve DTMF onayı toplayan acil bildirim sistemi.",
      "duration": "53 sn",
      "sizeMb": "1.2 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/acil-durum-bildirim-merkezi.mp4",
      "downloadName": "nornia-acil-durum-bildirim-merkezi-en.mp4",
      "title": "Emergency Notification Center and Mass Alerts",
      "description": "Simultaneously dial extensions and mobile numbers with a single code, play announcements, and track live DTMF confirmations.",
      "duration": "51 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "hizli-arama": {
    "slug": "hizli-arama",
    "poster": "/screenshots/23-speed-dial.jpg",
    "tr": {
      "src": "/videos/tr/hizli-arama.mp4",
      "downloadName": "nornia-hizli-arama-tr.mp4",
      "title": "Hızlı Arama ve Kısa Kod Yönetimi",
      "description": "Sık aranan firma, şube ve destek hatlarına kısa kodlar tanımlayarak tüm telefonlardan tek adımda arama yapın.",
      "duration": "53 sn",
      "sizeMb": "1.0 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/hizli-arama.mp4",
      "downloadName": "nornia-hizli-arama-en.mp4",
      "title": "Speed Dial and Short Code Management",
      "description": "Assign short codes to frequently dialed branches, partners, and support lines for instant calling across every phone.",
      "duration": "45 sec",
      "sizeMb": "0.9 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "numara-engelleme": {
    "slug": "numara-engelleme",
    "poster": "/screenshots/24-blacklist.jpg",
    "tr": {
      "src": "/videos/tr/numara-engelleme.mp4",
      "downloadName": "nornia-numara-engelleme-tr.mp4",
      "title": "Numara Engelleme ve Kara Liste Yönetimi",
      "description": "Spam ve yetkisiz aramaları numara veya önek bazında engelleyin; yasaklı ifadelerle AI suistimal koruması kurun.",
      "duration": "53 sn",
      "sizeMb": "1.1 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/numara-engelleme.mp4",
      "downloadName": "nornia-numara-engelleme-en.mp4",
      "title": "Number Blocking and Blacklist Protection",
      "description": "Block spam callers and unauthorized outbound numbers by exact match or prefix, and configure blocked phrases for AI abuse protection.",
      "duration": "42 sec",
      "sizeMb": "0.9 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "arama-akis-yonetimi": {
    "slug": "arama-akis-yonetimi",
    "poster": "/screenshots/26-call-flow.jpg",
    "tr": {
      "src": "/videos/tr/arama-akis-yonetimi.mp4",
      "downloadName": "nornia-arama-akis-yonetimi-tr.mp4",
      "title": "Arama Akış Yönetimi ve Görsel CallFlow Editörü",
      "description": "Gelen çağrıları mesai kontrolü, IVR tuşlama, API sorgusu, AI asistan ve kuyruklarla sürükle-bırak tuvalde tasarlayın.",
      "duration": "57 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/arama-akis-yonetimi.mp4",
      "downloadName": "nornia-arama-akis-yonetimi-en.mp4",
      "title": "Visual CallFlow Designer and IVR Builder",
      "description": "Design inbound call journeys on a drag-and-drop canvas combining work-hour checks, IVR menus, API lookups, AI agents, and queues.",
      "duration": "50 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "mesai-ve-resmi-tatiller": {
    "slug": "mesai-ve-resmi-tatiller",
    "poster": "/screenshots/27-work-hours.jpg",
    "tr": {
      "src": "/videos/tr/mesai-ve-resmi-tatiller.mp4",
      "downloadName": "nornia-mesai-ve-resmi-tatiller-tr.mp4",
      "title": "Mesai Saatleri ve Resmi Tatil Takvimi",
      "description": "Haftalık çalışma saatleri, öğle araları ve resmi tatilleri tanımlayarak sesli santral ve WhatsApp AI akışlarını yönetin.",
      "duration": "53 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/mesai-ve-resmi-tatiller.mp4",
      "downloadName": "nornia-mesai-ve-resmi-tatiller-en.mp4",
      "title": "Business Hours and Public Holiday Schedule",
      "description": "Define weekly schedules, breaks, and public holidays from one calendar to control PBX routing, voice AI, and WhatsApp responses.",
      "duration": "47 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "dis-arama-dialer": {
    "slug": "dis-arama-dialer",
    "poster": "/screenshots/28-dialer.jpg",
    "tr": {
      "src": "/videos/tr/dis-arama-dialer.mp4",
      "downloadName": "nornia-dis-arama-dialer-tr.mp4",
      "title": "Otomatik Dış Arama ve Dialer Kampanyaları",
      "description": "Müşteri listelerini otomatik arayıp açılan çağrıları AI asistana, kuyruğa veya anonsa yönlendiren kampanya modülü.",
      "duration": "56 sn",
      "sizeMb": "1.2 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/dis-arama-dialer.mp4",
      "downloadName": "nornia-dis-arama-dialer-en.mp4",
      "title": "Automated Outbound Dialer and Campaigns",
      "description": "Automatically dial customer lists for reminders, surveys, or sales and route answered calls to AI agents, queues, or announcements.",
      "duration": "47 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "randevu-takvimi": {
    "slug": "randevu-takvimi",
    "poster": "/screenshots/29-calendar.jpg",
    "tr": {
      "src": "/videos/tr/randevu-takvimi.mp4",
      "downloadName": "nornia-randevu-takvimi-tr.mp4",
      "title": "Randevu Takvimi ve AI Randevu Yönetimi",
      "description": "AI asistanların, WhatsApp botlarının ve temsilcilerin aldığı randevuları çakışma kontrolü ve dışa aktarımla yönetin.",
      "duration": "54 sn",
      "sizeMb": "1.1 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/randevu-takvimi.mp4",
      "downloadName": "nornia-randevu-takvimi-en.mp4",
      "title": "Appointment Calendar and AI Booking Sync",
      "description": "Manage bookings created by voice AI agents, WhatsApp bots, and staff with conflict checks, one-click calling, and ICS/Excel export.",
      "duration": "47 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "zamanlanmis-raporlar": {
    "slug": "zamanlanmis-raporlar",
    "poster": "/screenshots/25-scheduled-reports.jpg",
    "tr": {
      "src": "/videos/tr/zamanlanmis-raporlar.mp4",
      "downloadName": "nornia-zamanlanmis-raporlar-tr.mp4",
      "title": "Zamanlanmış Raporlar ve Otomatik E-Posta",
      "description": "CDR, kuyruk, cevapsız çağrı ve performans raporlarını belirlenen saatlerde PDF veya Excel olarak otomatik e-postalayın.",
      "duration": "56 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/zamanlanmis-raporlar.mp4",
      "downloadName": "nornia-zamanlanmis-raporlar-en.mp4",
      "title": "Scheduled Reports and Automated Email Delivery",
      "description": "Automatically deliver CDR, missed call, queue, and performance reports as PDF or Excel attachments on a recurring schedule.",
      "duration": "49 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-pano": {
    "slug": "rapor-pano",
    "poster": "/screenshots/reports/rapor-pano.jpg",
    "tr": {
      "src": "/videos/tr/rapor-pano.mp4",
      "downloadName": "nornia-rapor-pano-tr.mp4",
      "title": "Rapor Panosu ve Genel Çağrı Özet Kokpiti",
      "description": "Seçilen tarih aralığındaki gelen, giden, dahili ve cevaplanan çağrıları KPI kartları ve trend grafikleriyle inceleyin.",
      "duration": "56 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-pano.mp4",
      "downloadName": "nornia-rapor-pano-en.mp4",
      "title": "Reports Dashboard and Call Summary Cockpit",
      "description": "Review inbound, outbound, internal, answered, and missed calls across any date range with summary KPI cards and traffic trend charts.",
      "duration": "46 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-cdr": {
    "slug": "rapor-cdr",
    "poster": "/screenshots/reports/rapor-cdr.jpg",
    "tr": {
      "src": "/videos/tr/rapor-cdr.mp4",
      "downloadName": "nornia-rapor-cdr-tr.mp4",
      "title": "CDR Çağrı Kayıtları ve Otomatik Sorun Teşhisi",
      "description": "Tüm çağrı bacaklarını, ses kalitesini, saniye saniye kronolojiyi, SIP/PCAP izini ve iki katmanlı otomatik teşhisi inceleyin.",
      "duration": "56 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-cdr.mp4",
      "downloadName": "nornia-rapor-cdr-en.mp4",
      "title": "CDR Call Detail Records and Auto-Diagnostics",
      "description": "Inspect call legs, dual-leg RTP audio quality, step-by-step chronology, SIP/PCAP traces, and two-tier automated fault diagnostics.",
      "duration": "54 sec",
      "sizeMb": "1.2 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-abone-ozeti": {
    "slug": "rapor-abone-ozeti",
    "poster": "/screenshots/reports/rapor-abone-ozeti.jpg",
    "tr": {
      "src": "/videos/tr/rapor-abone-ozeti.mp4",
      "downloadName": "nornia-rapor-abone-ozeti-tr.mp4",
      "title": "Abone Çağrı Özeti ve Pasif Dahililer Raporu",
      "description": "Her dahili abonenin gelen, giden ve dahili çağrı dağılımını inceleyin; hiç kullanılmayan pasif hatları kolayca tespit edin.",
      "duration": "57 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-abone-ozeti.mp4",
      "downloadName": "nornia-rapor-abone-ozeti-en.mp4",
      "title": "Extension Call Summary and Inactive Lines Report",
      "description": "Measure inbound, outbound, and internal call volume per extension and identify inactive lines or disconnected SIP devices.",
      "duration": "45 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-direkt-cevapsiz": {
    "slug": "rapor-direkt-cevapsiz",
    "poster": "/screenshots/reports/rapor-direkt-cevapsiz.jpg",
    "tr": {
      "src": "/videos/tr/rapor-direkt-cevapsiz.mp4",
      "downloadName": "nornia-rapor-direkt-cevapsiz-tr.mp4",
      "title": "Direkt Cevapsız Çağrılar ve Geri Dönüş Takibi",
      "description": "Kuyruk dışı doğrudan dahililere veya çalma gruplarına düşüp cevapsız kalan aramaları 48 saatlik geri dönüş eşleşmesiyle izleyin.",
      "duration": "57 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-direkt-cevapsiz.mp4",
      "downloadName": "nornia-rapor-direkt-cevapsiz-en.mp4",
      "title": "Direct Missed Calls and Callback Tracking",
      "description": "Track unanswered calls routed directly to extensions or ring groups and verify callbacks automatically within a 48-hour window.",
      "duration": "46 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-ses-kayitlari": {
    "slug": "rapor-ses-kayitlari",
    "poster": "/screenshots/reports/rapor-ses-kayitlari.jpg",
    "tr": {
      "src": "/videos/tr/rapor-ses-kayitlari.mp4",
      "downloadName": "nornia-rapor-ses-kayitlari-tr.mp4",
      "title": "Ses Kayıtları Arşivi ve Stüdyo Dalga Oynatıcısı",
      "description": "KVKK onaylı ses kayıtlarını Stüdyo Dalga Popup Oynatıcısında çok bölümlü geçiş, çift kanal ve hız kontrolüyle dinleyin.",
      "duration": "57 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-ses-kayitlari.mp4",
      "downloadName": "nornia-rapor-ses-kayitlari-en.mp4",
      "title": "Audio Recordings Archive and Studio Waveform Player",
      "description": "Review KVKK-authorized recordings in the Studio Waveform Player with multi-segment AI/agent switching, dual RX/TX tracks, and speed controls.",
      "duration": "49 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-ses-kaydi-erisim": {
    "slug": "rapor-ses-kaydi-erisim",
    "poster": "/screenshots/reports/rapor-ses-kaydi-erisim.jpg",
    "tr": {
      "src": "/videos/tr/rapor-ses-kaydi-erisim.mp4",
      "downloadName": "nornia-rapor-ses-kaydi-erisim-tr.mp4",
      "title": "Ses Kaydı Erişim ve KVKK Denetim Raporu",
      "description": "KVKK kapsamında hangi kullanıcının, ne zaman, hangi IP'den ve hangi gerekçeyle ses kaydı dinlediğini veya indirdiğini denetleyin.",
      "duration": "1 dk 14 sn",
      "sizeMb": "3.6 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-ses-kaydi-erisim.mp4",
      "downloadName": "nornia-rapor-ses-kaydi-erisim-en.mp4",
      "title": "Recording Access Audit Report for KVKK Compliance",
      "description": "Audit which user listened to or downloaded any call recording, along with timestamps, source screens, IP addresses, and KVKK reasons.",
      "duration": "1 min 9 sec",
      "sizeMb": "3.2 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-calma-grubu": {
    "slug": "rapor-calma-grubu",
    "poster": "/screenshots/reports/rapor-calma-grubu.jpg",
    "tr": {
      "src": "/videos/tr/rapor-calma-grubu.mp4",
      "downloadName": "nornia-rapor-calma-grubu-tr.mp4",
      "title": "Çalma Grubu Performans Raporu",
      "description": "Departman çalma gruplarının cevaplama oranlarını, ortalama çalma sürelerini ve üye bazlı yanıt dağılımını izleyin.",
      "duration": "55 sn",
      "sizeMb": "1.2 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-calma-grubu.mp4",
      "downloadName": "nornia-rapor-calma-grubu-en.mp4",
      "title": "Ring Group Performance Report",
      "description": "Monitor answer rates, average ring durations, and member-level response distribution across office department ring groups.",
      "duration": "46 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-hat-kapasite": {
    "slug": "rapor-hat-kapasite",
    "poster": "/screenshots/reports/rapor-hat-kapasite.jpg",
    "tr": {
      "src": "/videos/tr/rapor-hat-kapasite.mp4",
      "downloadName": "nornia-rapor-hat-kapasite-tr.mp4",
      "title": "Hat Kapasite Raporu ve Eşzamanlı Kanal Zirvesi",
      "description": "Dış hatlarınızda ulaşılan maksimum eşzamanlı kanal zirvesini ve sözleşmeli kapasite doluluğunu izleyerek maliyeti yönetin.",
      "duration": "55 sn",
      "sizeMb": "1.2 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-hat-kapasite.mp4",
      "downloadName": "nornia-rapor-hat-kapasite-en.mp4",
      "title": "Trunk Capacity Report and Peak Concurrent Channels",
      "description": "Track peak concurrent calls across SIP trunks against contracted channel limits to avoid congestion or unnecessary channel costs.",
      "duration": "48 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-did": {
    "slug": "rapor-did",
    "poster": "/screenshots/reports/rapor-did.jpg",
    "tr": {
      "src": "/videos/tr/rapor-did.mp4",
      "downloadName": "nornia-rapor-did-tr.mp4",
      "title": "DID Numara Bazlı Hat Performans Raporu",
      "description": "Şube, marka ve reklam kampanyalarına ait dış hat numaralarının gelen çağrı, cevaplama oranı ve süresini kıyaslayın.",
      "duration": "56 sn",
      "sizeMb": "1.2 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-did.mp4",
      "downloadName": "nornia-rapor-did-en.mp4",
      "title": "DID Number Performance and Campaign Tracking",
      "description": "Compare inbound call volume, answer rates, and talk duration for every DID number across branches, brands, and marketing channels.",
      "duration": "45 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-operator-dakika": {
    "slug": "rapor-operator-dakika",
    "poster": "/screenshots/reports/rapor-operator-dakika.jpg",
    "tr": {
      "src": "/videos/tr/rapor-operator-dakika.mp4",
      "downloadName": "nornia-rapor-operator-dakika-tr.mp4",
      "title": "Operatör Dakika ve Paket Tüketim Raporu",
      "description": "Dış hatlarınızdaki aylık dakika paketlerinin fatura dönemine ve ücretlendirme periyoduna göre tüketimini anlık takip edin.",
      "duration": "56 sn",
      "sizeMb": "1.2 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-operator-dakika.mp4",
      "downloadName": "nornia-rapor-operator-dakika-en.mp4",
      "title": "Carrier Minutes and Package Consumption Report",
      "description": "Track monthly SIP trunk minute packages against billing cycles and carrier billing increments to prevent unexpected overage charges.",
      "duration": "47 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-hatali-cagri": {
    "slug": "rapor-hatali-cagri",
    "poster": "/screenshots/reports/rapor-hatali-cagri.jpg",
    "tr": {
      "src": "/videos/tr/rapor-hatali-cagri.mp4",
      "downloadName": "nornia-rapor-hatali-cagri-tr.mp4",
      "title": "Hatalı ve Eşleşmeyen Çağrı Teşhis Raporu",
      "description": "Yanlış çevrilen numaraları, yetkisiz çıkış denemelerini, eşleşmeyen DID aramalarını ve SIP red hatalarını sade nedenlerle görün.",
      "duration": "56 sn",
      "sizeMb": "1.2 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-hatali-cagri.mp4",
      "downloadName": "nornia-rapor-hatali-cagri-en.mp4",
      "title": "Invalid and Unmatched Call Diagnostics Report",
      "description": "Identify misdialed numbers, unauthorized outbound attempts, unmatched inbound DIDs, and carrier SIP rejections with plain-English fixes.",
      "duration": "48 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-ivr-terk": {
    "slug": "rapor-ivr-terk",
    "poster": "/screenshots/reports/rapor-ivr-terk.jpg",
    "tr": {
      "src": "/videos/tr/rapor-ivr-terk.mp4",
      "downloadName": "nornia-rapor-ivr-terk-tr.mp4",
      "title": "IVR Terk Oranı ve Tuşlama Dağılımı Analizi",
      "description": "Arayanların IVR menüsünde hangi tuşları seçtiğini ve hangi adımda telefonu kapattığını analiz etmenizi sağlar.",
      "duration": "47 sn",
      "sizeMb": "1.1 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-ivr-terk.mp4",
      "downloadName": "nornia-rapor-ivr-terk-en.mp4",
      "title": "IVR Drop Rate & DTMF Keypress Analytics",
      "description": "See which IVR menu keys callers press and identify the exact step or second where they abandon calls.",
      "duration": "43 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-aktarma-bekletme": {
    "slug": "rapor-aktarma-bekletme",
    "poster": "/screenshots/reports/rapor-aktarma-bekletme.jpg",
    "tr": {
      "src": "/videos/tr/rapor-aktarma-bekletme.mp4",
      "downloadName": "nornia-rapor-aktarma-bekletme-tr.mp4",
      "title": "Çağrı Aktarma ve Bekletme (Hold) Analiz Raporu",
      "description": "Temsilcilerin çağrı aktarma sıklığını ve müşteriyi bekleme müziğinde tutma sürelerini detaylı raporlar.",
      "duration": "51 sn",
      "sizeMb": "1.1 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-aktarma-bekletme.mp4",
      "downloadName": "nornia-rapor-aktarma-bekletme-en.mp4",
      "title": "Call Transfer & Hold Duration Analytics",
      "description": "Track how often agents transfer calls and measure average and peak music-on-hold durations.",
      "duration": "44 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-departman-toplama": {
    "slug": "rapor-departman-toplama",
    "poster": "/screenshots/reports/rapor-departman-toplama.jpg",
    "tr": {
      "src": "/videos/tr/rapor-departman-toplama.mp4",
      "downloadName": "nornia-rapor-departman-toplama-tr.mp4",
      "title": "Departman, Abone Grubu ve *8 Çağrı Toplama",
      "description": "Departman, abone grubu ve lokasyon çağrı performansını *8 çağrı toplama kayıtlarıyla tek ekranda sunar.",
      "duration": "49 sn",
      "sizeMb": "1.1 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-departman-toplama.mp4",
      "downloadName": "nornia-rapor-departman-toplama-en.mp4",
      "title": "Department, Group & *8 Call Pickup Report",
      "description": "Monitor inbound, outbound, and internal call performance across departments, groups, locations, and *8 pickups.",
      "duration": "47 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-yonlendirme-gsm": {
    "slug": "rapor-yonlendirme-gsm",
    "poster": "/screenshots/reports/rapor-yonlendirme-gsm.jpg",
    "tr": {
      "src": "/videos/tr/rapor-yonlendirme-gsm.mp4",
      "downloadName": "nornia-rapor-yonlendirme-gsm-tr.mp4",
      "title": "Yönlendirme (Follow-Me / GSM) Maliyet Raporu",
      "description": "Cep telefonlarına ve dış numaralara yönlendirilen çağrıların kullanıcı bazlı adet ve dakika toplamlarını sunar.",
      "duration": "51 sn",
      "sizeMb": "1.1 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-yonlendirme-gsm.mp4",
      "downloadName": "nornia-rapor-yonlendirme-gsm-en.mp4",
      "title": "Follow-Me & GSM Forwarding Cost Report",
      "description": "Track forwarded call counts and external mobile minutes per extension to control carrier forwarding expenses.",
      "duration": "45 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-voip-kalite-mos": {
    "slug": "rapor-voip-kalite-mos",
    "poster": "/screenshots/reports/rapor-voip-kalite-mos.jpg",
    "tr": {
      "src": "/videos/tr/rapor-voip-kalite-mos.mp4",
      "downloadName": "nornia-rapor-voip-kalite-mos-tr.mp4",
      "title": "VoIP & Ses Kalitesi (MOS, Jitter, Paket Kaybı)",
      "description": "MOS puanı, çift yönlü jitter, paket kaybı, NIC/tünel yolu ve tek yönlü RTP kesintilerini raporlar.",
      "duration": "48 sn",
      "sizeMb": "1.1 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-voip-kalite-mos.mp4",
      "downloadName": "nornia-rapor-voip-kalite-mos-en.mp4",
      "title": "VoIP Voice Quality: MOS, Jitter & Packet Loss",
      "description": "Diagnose MOS audio scores, bidirectional jitter, packet loss, NIC/tunnel paths, and one-way RTP issues.",
      "duration": "46 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-sesli-posta": {
    "slug": "rapor-sesli-posta",
    "poster": "/screenshots/reports/rapor-sesli-posta.jpg",
    "tr": {
      "src": "/videos/tr/rapor-sesli-posta.mp4",
      "downloadName": "nornia-rapor-sesli-posta-tr.mp4",
      "title": "Sesli Posta (Voicemail) ve Okunmamış Mesaj Takibi",
      "description": "Dahililere ve kuyruklara bırakılan sesli mesajları okunma durumuyla listeler ve tarayıcıdan dinletir.",
      "duration": "48 sn",
      "sizeMb": "1.1 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-sesli-posta.mp4",
      "downloadName": "nornia-rapor-sesli-posta-en.mp4",
      "title": "Voicemail Report & Unread Message Tracking",
      "description": "Review voicemails left for extensions and queues, monitor read status, and play recordings in your browser.",
      "duration": "43 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-konferans-kullanim": {
    "slug": "rapor-konferans-kullanim",
    "poster": "/screenshots/reports/rapor-konferans-kullanim.jpg",
    "tr": {
      "src": "/videos/tr/rapor-konferans-kullanim.mp4",
      "downloadName": "nornia-rapor-konferans-kullanim-tr.mp4",
      "title": "Konferans Odası Kullanım ve Katılımcı Raporu",
      "description": "ConfBridge odalarındaki toplantı adetlerini, katılımcı dökümlerini, süreleri ve ses kayıtlarını raporlar.",
      "duration": "48 sn",
      "sizeMb": "1.0 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-konferans-kullanim.mp4",
      "downloadName": "nornia-rapor-konferans-kullanim-en.mp4",
      "title": "Conference Room Usage & Participant Report",
      "description": "Report meeting counts, total durations, participant lists, and audio recordings across ConfBridge rooms.",
      "duration": "43 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-acil-durum-bildirim": {
    "slug": "rapor-acil-durum-bildirim",
    "poster": "/screenshots/emergency-alerts/09-report-main.jpg",
    "tr": {
      "src": "/videos/tr/rapor-acil-durum-bildirim.mp4",
      "downloadName": "nornia-rapor-acil-durum-bildirim-tr.mp4",
      "title": "Acil Durum Bildirim ve En'ler Raporu",
      "description": "Tetiklenen acil bildirim oturumlarını, kaçıncı aramada açıldığını, DTMF onaylarını ve En'ler listesini sunar.",
      "duration": "50 sn",
      "sizeMb": "1.0 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-acil-durum-bildirim.mp4",
      "downloadName": "nornia-rapor-acil-durum-bildirim-en.mp4",
      "title": "Emergency Alert & Top Responders Report",
      "description": "Audit triggered emergency sessions, per-attempt answer tracking, DTMF confirmations, and Top-5 leaderboards.",
      "duration": "44 sec",
      "sizeMb": "0.9 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-engellenen-ihlal": {
    "slug": "rapor-engellenen-ihlal",
    "poster": "/screenshots/reports/rapor-engellenen-ihlal.jpg",
    "tr": {
      "src": "/videos/tr/rapor-engellenen-ihlal.mp4",
      "downloadName": "nornia-rapor-engellenen-ihlal-tr.mp4",
      "title": "Engellenen Çağrı ve Güvenlik İhlal Raporu",
      "description": "Kara liste engellemelerini, yasaklı kelime ihlallerini ve güvenlik kalkanının durdurduğu saldırıları listeler.",
      "duration": "50 sn",
      "sizeMb": "1.1 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-engellenen-ihlal.mp4",
      "downloadName": "nornia-rapor-engellenen-ihlal-en.mp4",
      "title": "Blocked Calls & Security Violations Report",
      "description": "Consolidate blacklist rejections, forbidden-word violations, and toll-fraud attack blocks in one security log.",
      "duration": "46 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-kuyruk-bekleme": {
    "slug": "rapor-kuyruk-bekleme",
    "poster": "/screenshots/reports/rapor-kuyruk-bekleme.jpg",
    "tr": {
      "src": "/videos/tr/rapor-kuyruk-bekleme.mp4",
      "downloadName": "nornia-rapor-kuyruk-bekleme-tr.mp4",
      "title": "Kuyruk ve Bekleme Analitiği Raporu",
      "description": "Kuyruklara gelen çağrı adetlerini, terk oranlarını, ortalama ve maksimum bekleme sürelerini raporlar.",
      "duration": "48 sn",
      "sizeMb": "1.0 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-kuyruk-bekleme.mp4",
      "downloadName": "nornia-rapor-kuyruk-bekleme-en.mp4",
      "title": "Queue & Wait Time Analytics Report",
      "description": "Measure total queue arrivals, answered vs. abandoned rates, Average Speed of Answer, and peak wait times.",
      "duration": "44 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-kuyruk-sla": {
    "slug": "rapor-kuyruk-sla",
    "poster": "/screenshots/reports/rapor-kuyruk-sla.jpg",
    "tr": {
      "src": "/videos/tr/rapor-kuyruk-sla.mp4",
      "downloadName": "nornia-rapor-kuyruk-sla-tr.mp4",
      "title": "Kuyruk SLA ve Hız Dilimleri Raporu",
      "description": "Çağrıların hedef sürede yanıtlanma oranını saniye dilimlerine göre ölçer ve kurumsal SLA kanıtı sunar.",
      "duration": "50 sn",
      "sizeMb": "1.1 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-kuyruk-sla.mp4",
      "downloadName": "nornia-rapor-kuyruk-sla-en.mp4",
      "title": "Queue SLA & Answer Speed Buckets Report",
      "description": "Measure SLA compliance across 0–10s, 10–20s, 20–30s, 30–60s, and 60s+ answer and abandon intervals.",
      "duration": "45 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-kacan-cagri": {
    "slug": "rapor-kacan-cagri",
    "poster": "/screenshots/reports/rapor-kacan-cagri.jpg",
    "tr": {
      "src": "/videos/tr/rapor-kacan-cagri.mp4",
      "downloadName": "nornia-rapor-kacan-cagri-tr.mp4",
      "title": "Kaçan Çağrı Analizi ve Geri Arama Takibi",
      "description": "Cevapsız kalan çağrıları, kimin geri döndüğünü ve hâlâ bekleyen aramaları öncelikli olarak takip eder.",
      "duration": "50 sn",
      "sizeMb": "1.0 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-kacan-cagri.mp4",
      "downloadName": "nornia-rapor-kacan-cagri-en.mp4",
      "title": "Missed Call Analysis & Callback Tracking",
      "description": "Monitor abandoned and missed calls, see who returned each call, and prioritize unreturned customers.",
      "duration": "42 sec",
      "sizeMb": "0.9 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-yogunluk": {
    "slug": "rapor-yogunluk",
    "poster": "/screenshots/reports/rapor-yogunluk.jpg",
    "tr": {
      "src": "/videos/tr/rapor-yogunluk.mp4",
      "downloadName": "nornia-rapor-yogunluk-tr.mp4",
      "title": "Saatlik ve Günlük Çağrı Yoğunluğu Raporu",
      "description": "Çağrı trafiğinin hangi gün ve saat aralıklarında zirve yaptığını göstererek vardiya planlamasına rehberlik eder.",
      "duration": "48 sn",
      "sizeMb": "1.0 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-yogunluk.mp4",
      "downloadName": "nornia-rapor-yogunluk-en.mp4",
      "title": "Hourly & Daily Call Traffic Load Report",
      "description": "Visualize peak call days and hourly traffic waves to optimize agent shift scheduling and break windows.",
      "duration": "42 sec",
      "sizeMb": "0.9 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-temsilci-performans": {
    "slug": "rapor-temsilci-performans",
    "poster": "/screenshots/reports/rapor-temsilci-performans.jpg",
    "tr": {
      "src": "/videos/tr/rapor-temsilci-performans.mp4",
      "downloadName": "nornia-rapor-temsilci-performans-tr.mp4",
      "title": "Temsilci Performans & KPI Karnesi (SL, ASA, AHT)",
      "description": "Temsilcilerin çağrı adetlerini, SL uyumunu, cevaplama hızını, AHT, doluluk ve QA puanlarını karşılaştırır.",
      "duration": "50 sn",
      "sizeMb": "1.2 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-temsilci-performans.mp4",
      "downloadName": "nornia-rapor-temsilci-performans-en.mp4",
      "title": "Agent Performance & KPI Scorecard (SL, ASA, AHT)",
      "description": "Compare agent call volumes, customizable SL compliance, ASA, AHT, ACW, occupancy, and QA scores side by side.",
      "duration": "47 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-temsilci-kronolojisi": {
    "slug": "rapor-temsilci-kronolojisi",
    "poster": "/screenshots/reports/rapor-temsilci-kronolojisi.jpg",
    "tr": {
      "src": "/videos/tr/rapor-temsilci-kronolojisi.mp4",
      "downloadName": "nornia-rapor-temsilci-kronolojisi-tr.mp4",
      "title": "Temsilci Kronolojisi (Gantt Zaman Çizelgesi)",
      "description": "Temsilcilerin gün içi giriş, müsait, çağrı ve mola durumlarını saniye hassasiyetli Gantt çizelgesinde gösterir.",
      "duration": "46 sn",
      "sizeMb": "1.0 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-temsilci-kronolojisi.mp4",
      "downloadName": "nornia-rapor-temsilci-kronolojisi-en.mp4",
      "title": "Agent Timeline (Second-Level Gantt View)",
      "description": "Visualize every agent login, available, call, break, and offline transition on a color-coded intraday Gantt timeline.",
      "duration": "45 sec",
      "sizeMb": "0.9 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-mola-puantaj": {
    "slug": "rapor-mola-puantaj",
    "poster": "/screenshots/reports/rapor-mola-puantaj.jpg",
    "tr": {
      "src": "/videos/tr/rapor-mola-puantaj.mp4",
      "downloadName": "nornia-rapor-mola-puantaj-tr.mp4",
      "title": "Mola, Puantaj ve WFM Vardiya Planlayıcı",
      "description": "İlk giriş, son çıkış, net çalışma süresi, mola dağılımı ve WFM vardiya sapmalarını tek raporda toplar.",
      "duration": "52 sn",
      "sizeMb": "1.1 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-mola-puantaj.mp4",
      "downloadName": "nornia-rapor-mola-puantaj-en.mp4",
      "title": "Breaks, Attendance & WFM Shift Planner",
      "description": "Calculate first login, last logout, net work time, break limits, and WFM shift deviations with HR Excel export.",
      "duration": "46 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-temsilci-notlari": {
    "slug": "rapor-temsilci-notlari",
    "poster": "/screenshots/reports/rapor-temsilci-notlari.jpg",
    "tr": {
      "src": "/videos/tr/rapor-temsilci-notlari.mp4",
      "downloadName": "nornia-rapor-temsilci-notlari-tr.mp4",
      "title": "Temsilci Notları ve ACW Görüşme Özeti",
      "description": "Temsilcilerin görüşme notlarını, AI çağrı özetlerini ve sonuç kodlarını tek listede aramanızı sağlar.",
      "duration": "48 sn",
      "sizeMb": "1.0 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-temsilci-notlari.mp4",
      "downloadName": "nornia-rapor-temsilci-notlari-en.mp4",
      "title": "Agent Notes & ACW Call Summary Report",
      "description": "Search agent call notes, AI-generated summaries, and disposition codes across all conversations in one list.",
      "duration": "44 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-sonuc-kodlari": {
    "slug": "rapor-sonuc-kodlari",
    "poster": "/screenshots/reports/rapor-sonuc-kodlari.jpg",
    "tr": {
      "src": "/videos/tr/rapor-sonuc-kodlari.mp4",
      "downloadName": "nornia-rapor-sonuc-kodlari-tr.mp4",
      "title": "Çağrı Sonuç Kodları (Dispositions) Raporu",
      "description": "Görüşme sonlarında seçilen veya AI tarafından atanan sonuç kodlarının kuyruk ve temsilci dağılımını gösterir.",
      "duration": "48 sn",
      "sizeMb": "1.0 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-sonuc-kodlari.mp4",
      "downloadName": "nornia-rapor-sonuc-kodlari-en.mp4",
      "title": "Call Disposition Codes & Conversion Report",
      "description": "Analyze manual and AI-assigned call disposition tags across queues and agents to track conversion funnels.",
      "duration": "43 sec",
      "sizeMb": "0.9 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-anket-csat": {
    "slug": "rapor-anket-csat",
    "poster": "/screenshots/reports/rapor-anket-csat.jpg",
    "tr": {
      "src": "/videos/tr/rapor-anket-csat.mp4",
      "downloadName": "nornia-rapor-anket-csat-tr.mp4",
      "title": "Çağrı Sonu Anket Raporları (CSAT / NPS)",
      "description": "Telefon tuşları veya WhatsApp üzerinden alınan müşteri memnuniyet puanlarını kuyruk ve soru bazında listeler.",
      "duration": "47 sn",
      "sizeMb": "1.0 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-anket-csat.mp4",
      "downloadName": "nornia-rapor-anket-csat-en.mp4",
      "title": "Post-Call CSAT & NPS Survey Analytics",
      "description": "Analyze customer satisfaction scores collected via phone keypad or WhatsApp by queue, agent, and question.",
      "duration": "46 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-fcr": {
    "slug": "rapor-fcr",
    "poster": "/screenshots/reports/rapor-fcr.jpg",
    "tr": {
      "src": "/videos/tr/rapor-fcr.mp4",
      "downloadName": "nornia-rapor-fcr-tr.mp4",
      "title": "İlk Aramada Çözüm (FCR) Puan Kartı Raporu",
      "description": "Belirli zaman penceresinde tekrar aramaları inceleyerek temsilci ve kuyruk bazlı ilk aramada çözüm oranını hesaplar.",
      "duration": "48 sn",
      "sizeMb": "1.0 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-fcr.mp4",
      "downloadName": "nornia-rapor-fcr-en.mp4",
      "title": "First Call Resolution (FCR) Scorecard Report",
      "description": "Calculate agent and queue FCR rates by tracking whether the same caller contacts you again within a set window.",
      "duration": "42 sec",
      "sizeMb": "0.9 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-tekrar-arayanlar": {
    "slug": "rapor-tekrar-arayanlar",
    "poster": "/screenshots/reports/rapor-tekrar-arayanlar.jpg",
    "tr": {
      "src": "/videos/tr/rapor-tekrar-arayanlar.mp4",
      "downloadName": "nornia-rapor-tekrar-arayanlar-tr.mp4",
      "title": "Tekrar Eden Arayanlar ve Sık Arayan Analizi",
      "description": "Birden fazla kez arayan dış numaraları, risk seviyesini ve son temsilci bilgisini analiz ederek kronik sorunları hızla tespit edin.",
      "duration": "57 sn",
      "sizeMb": "1.2 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-tekrar-arayanlar.mp4",
      "downloadName": "nornia-rapor-tekrar-arayanlar-en.mp4",
      "title": "Repeat Callers & Frequent Caller Analysis",
      "description": "Identify external numbers calling multiple times, track risk levels and last agents, and resolve recurring customer issues quickly.",
      "duration": "50 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-supervizor-denetim": {
    "slug": "rapor-supervizor-denetim",
    "poster": "/screenshots/reports/rapor-supervizor-denetim.jpg",
    "tr": {
      "src": "/videos/tr/rapor-supervizor-denetim.mp4",
      "downloadName": "nornia-rapor-supervizor-denetim-tr.mp4",
      "title": "Süpervizör Dinleme ve Müdahale Denetim Raporu",
      "description": "Süpervizörlerin canlı dinleme, fısıldama, araya girme ve mola müdahalelerini iç denetim ve KVKK uyumu için kayıt altına alın.",
      "duration": "54 sn",
      "sizeMb": "1.1 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-supervizor-denetim.mp4",
      "downloadName": "nornia-rapor-supervizor-denetim-en.mp4",
      "title": "Supervisor Listening & Intervention Audit Report",
      "description": "Audit every supervisor ChanSpy listen, whisper, barge, and break intervention for full internal transparency and KVKK compliance.",
      "duration": "53 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-omnichannel-sla": {
    "slug": "rapor-omnichannel-sla",
    "poster": "/screenshots/reports/rapor-omnichannel-sla.jpg",
    "tr": {
      "src": "/videos/tr/rapor-omnichannel-sla.mp4",
      "downloadName": "nornia-rapor-omnichannel-sla-tr.mp4",
      "title": "Omnichannel Kanal ve SLA Performans Raporu",
      "description": "WhatsApp, Telegram, Meta ve e-posta oturumlarında ilk yanıt süresi, çözüm hızı ve yapay zeka devir oranlarını ölçün.",
      "duration": "59 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-omnichannel-sla.mp4",
      "downloadName": "nornia-rapor-omnichannel-sla-en.mp4",
      "title": "Omnichannel Channel & SLA Performance Report",
      "description": "Measure session volumes, first response time, resolution speed, and AI autonomous handling across WhatsApp, Telegram, Meta, and email.",
      "duration": "51 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-kampanya-geri-arama": {
    "slug": "rapor-kampanya-geri-arama",
    "poster": "/screenshots/reports/rapor-kampanya-geri-arama.jpg",
    "tr": {
      "src": "/videos/tr/rapor-kampanya-geri-arama.mp4",
      "downloadName": "nornia-rapor-kampanya-geri-arama-tr.mp4",
      "title": "Kampanya (Dialer) ve Akıllı Geri Arama Raporu",
      "description": "Otomatik dış arama kampanyalarının ulaşma yüzdelerini ve kuyruk bazlı Smart Callback geri dönüş sürelerini analiz edin.",
      "duration": "56 sn",
      "sizeMb": "1.2 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-kampanya-geri-arama.mp4",
      "downloadName": "nornia-rapor-kampanya-geri-arama-en.mp4",
      "title": "Campaign (Dialer) & Smart Callback Report",
      "description": "Analyze outbound dialer reach percentages, per-number outcome codes, and queue-based Smart Callback turnaround times.",
      "duration": "51 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "ozel-rapor-tasarimcisi": {
    "slug": "ozel-rapor-tasarimcisi",
    "poster": "/screenshots/reports/ozel-rapor-tasarimcisi.jpg",
    "tr": {
      "src": "/videos/tr/ozel-rapor-tasarimcisi.mp4",
      "downloadName": "nornia-ozel-rapor-tasarimcisi-tr.mp4",
      "title": "Özel Rapor Tasarımcısı ve AI Rapor Üretici",
      "description": "SQL yazmadan veri kaynağı ve sütun seçerek veya doğal Türkçe komutla saniyeler içinde özel raporlar ve grafikler oluşturun.",
      "duration": "58 sn",
      "sizeMb": "1.5 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/ozel-rapor-tasarimcisi.mp4",
      "downloadName": "nornia-ozel-rapor-tasarimcisi-en.mp4",
      "title": "Custom Report Builder & AI Report Generator",
      "description": "Create bespoke reports and charts without writing SQL by picking datasets and columns or describing requests in plain language.",
      "duration": "48 sec",
      "sizeMb": "1.2 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-cagri-transkripti": {
    "slug": "rapor-cagri-transkripti",
    "poster": "/screenshots/reports/rapor-cagri-transkripti.jpg",
    "tr": {
      "src": "/videos/tr/rapor-cagri-transkripti.mp4",
      "downloadName": "nornia-rapor-cagri-transkripti-tr.mp4",
      "title": "Çağrı Transkriptleri ve Tam Metin Arama",
      "description": "Konuşmacı ayrımlı görüşme dökümlerinde anahtar kelime arayın, sohbet düzeninde okuyun ve ilgili saniyeden sesi dinleyin.",
      "duration": "58 sn",
      "sizeMb": "1.4 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-cagri-transkripti.mp4",
      "downloadName": "nornia-rapor-cagri-transkripti-en.mp4",
      "title": "Call Transcripts & Full-Text Search",
      "description": "Search keywords across speaker-diarized call transcripts, read conversations in chat format, and play audio from the exact second.",
      "duration": "51 sec",
      "sizeMb": "1.2 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-duygu-analizi": {
    "slug": "rapor-duygu-analizi",
    "poster": "/screenshots/reports/rapor-duygu-analizi.jpg",
    "tr": {
      "src": "/videos/tr/rapor-duygu-analizi.mp4",
      "downloadName": "nornia-rapor-duygu-analizi-tr.mp4",
      "title": "Duygu Analizi ve Negatif Çağrı Takip Raporu",
      "description": "Görüşmelerin pozitif, nötr ve negatif duygu dağılımını temsilci ve kuyruk bazında inceleyerek memnuniyetsiz müşterileri yakalayın.",
      "duration": "56 sn",
      "sizeMb": "1.2 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-duygu-analizi.mp4",
      "downloadName": "nornia-rapor-duygu-analizi-en.mp4",
      "title": "Sentiment Analysis & Crisis Tracking Report",
      "description": "Monitor positive, neutral, and negative sentiment across agents and queues to spot dissatisfied callers and prevent churn early.",
      "duration": "54 sec",
      "sizeMb": "1.2 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-duygu-isi-haritasi": {
    "slug": "rapor-duygu-isi-haritasi",
    "poster": "/screenshots/reports/rapor-duygu-isi-haritasi.jpg",
    "tr": {
      "src": "/videos/tr/rapor-duygu-isi-haritasi.mp4",
      "downloadName": "nornia-rapor-duygu-isi-haritasi-tr.mp4",
      "title": "Duygu Durumu Isı Haritası (Gün ve Saat Matrisi)",
      "description": "Haftanın gün ve saatlerine göre müşteri memnuniyetinin düştüğü yoğunluk odaklarını renkli ısı matrisi üzerinde analiz edin.",
      "duration": "54 sn",
      "sizeMb": "1.1 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-duygu-isi-haritasi.mp4",
      "downloadName": "nornia-rapor-duygu-isi-haritasi-en.mp4",
      "title": "Sentiment Heatmap (Day & Hour Matrix)",
      "description": "Pinpoint the exact days and hours where customer satisfaction drops using a color-coded 24/7 sentiment matrix.",
      "duration": "47 sec",
      "sizeMb": "1.0 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-niyet-raporu": {
    "slug": "rapor-niyet-raporu",
    "poster": "/screenshots/reports/rapor-niyet-raporu.jpg",
    "tr": {
      "src": "/videos/tr/rapor-niyet-raporu.mp4",
      "downloadName": "nornia-rapor-niyet-raporu-tr.mp4",
      "title": "Müşteri Niyet Raporu ve Konu Sınıflandırma",
      "description": "Müşteri arama nedenlerini otomatik sınıflandırın, sektörünüze özel niyet kuralları tanımlayın ve çağrı yükünü azaltın.",
      "duration": "56 sn",
      "sizeMb": "1.2 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-niyet-raporu.mp4",
      "downloadName": "nornia-rapor-niyet-raporu-en.mp4",
      "title": "Customer Intent Report & Topic Classification",
      "description": "Automatically classify caller intents like pricing, tracking, or refunds, define custom industry rules, and target self-service gains.",
      "duration": "51 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-kalite-degerlendirmeleri": {
    "slug": "rapor-kalite-degerlendirmeleri",
    "poster": "/screenshots/reports/rapor-kalite-degerlendirmeleri.jpg",
    "tr": {
      "src": "/videos/tr/rapor-kalite-degerlendirmeleri.mp4",
      "downloadName": "nornia-rapor-kalite-degerlendirmeleri-tr.mp4",
      "title": "Kalite Değerlendirmeleri — Otomatik AI QA Puanları",
      "description": "Tüm görüşmeleri belirlenen kriterlere göre transkript üzerinden otomatik puanlayın ve temsilcilere koçluk notları üretin.",
      "duration": "58 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-kalite-degerlendirmeleri.mp4",
      "downloadName": "nornia-rapor-kalite-degerlendirmeleri-en.mp4",
      "title": "Quality Evaluations — Automated AI QA Scorecards",
      "description": "Score every completed call transcript automatically against weighted criteria, track KVKK compliance, and generate AI coaching notes.",
      "duration": "54 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-kelime-bulutu": {
    "slug": "rapor-kelime-bulutu",
    "poster": "/screenshots/reports/rapor-kelime-bulutu.jpg",
    "tr": {
      "src": "/videos/tr/rapor-kelime-bulutu.mp4",
      "downloadName": "nornia-rapor-kelime-bulutu-tr.mp4",
      "title": "Kelime Bulutu ve Konuşma Trendleri Analizi",
      "description": "Gerçek çağrı transkriptlerinde en sık geçen ürün, arıza ve şikayet kelimelerini etkileşimli kelime bulutuyla analiz edin.",
      "duration": "58 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-kelime-bulutu.mp4",
      "downloadName": "nornia-rapor-kelime-bulutu-en.mp4",
      "title": "Word Cloud & Conversation Trends Analysis",
      "description": "Visualize the most frequent product, fault, and complaint terms from live call transcripts and drill down into matching calls.",
      "duration": "50 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-musteri-cile-noktalari": {
    "slug": "rapor-musteri-cile-noktalari",
    "poster": "/screenshots/reports/rapor-musteri-cile-noktalari.jpg",
    "tr": {
      "src": "/videos/tr/rapor-musteri-cile-noktalari.mp4",
      "downloadName": "nornia-rapor-musteri-cile-noktalari-tr.mp4",
      "title": "Müşteri Çile Noktaları ve Darboğaz Radarı",
      "description": "Negatif duygu, uzun görüşme ve tekrar aramalardan yararlanarak tekrarlayan şikayet kümelerini öncelik sırasıyla listeleyin.",
      "duration": "57 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-musteri-cile-noktalari.mp4",
      "downloadName": "nornia-rapor-musteri-cile-noktalari-en.mp4",
      "title": "Customer Pain Points & Bottleneck Radar",
      "description": "Cluster negative sentiment, long calls, and repeat contacts into prioritized customer friction themes with AI improvement actions.",
      "duration": "52 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-senaryo-sadakati": {
    "slug": "rapor-senaryo-sadakati",
    "poster": "/screenshots/reports/rapor-senaryo-sadakati.jpg",
    "tr": {
      "src": "/videos/tr/rapor-senaryo-sadakati.mp4",
      "downloadName": "nornia-rapor-senaryo-sadakati-tr.mp4",
      "title": "Senaryo Sadakati ve Yasal Uyum (Compliance) Raporu",
      "description": "Karşılama, KVKK aydınlatması ve kimlik doğrulama gibi zorunlu ifadelerin görüşmelerde ne oranda uygulandığını denetleyin.",
      "duration": "56 sn",
      "sizeMb": "1.2 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-senaryo-sadakati.mp4",
      "downloadName": "nornia-rapor-senaryo-sadakati-en.mp4",
      "title": "Script Adherence & Regulatory Compliance Report",
      "description": "Measure adherence to mandatory greetings, KVKK disclosures, and identity verification steps with instant violation lists.",
      "duration": "54 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-sessizlik-soz-kesme": {
    "slug": "rapor-sessizlik-soz-kesme",
    "poster": "/screenshots/reports/rapor-sessizlik-soz-kesme.jpg",
    "tr": {
      "src": "/videos/tr/rapor-sessizlik-soz-kesme.mp4",
      "downloadName": "nornia-rapor-sessizlik-soz-kesme-tr.mp4",
      "title": "Sessizlik (Dead-Air) ve Söz Kesme Akustik Raporu",
      "description": "Ses kayıtlarındaki uzun sessizlik sürelerini ve söz kesme oranlarını ölçerek temsilci iletişim kalitesini akustik verilerle artırın.",
      "duration": "58 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-sessizlik-soz-kesme.mp4",
      "downloadName": "nornia-rapor-sessizlik-soz-kesme-en.mp4",
      "title": "Silence (Dead-Air) & Talk-Over Acoustic Report",
      "description": "Analyze audio recordings for prolonged dead-air silences and agent talk-over rates to coach smoother customer communication.",
      "duration": "53 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-ai-insan-roi": {
    "slug": "rapor-ai-insan-roi",
    "poster": "/screenshots/reports/rapor-ai-insan-roi.jpg",
    "tr": {
      "src": "/videos/tr/rapor-ai-insan-roi.mp4",
      "downloadName": "nornia-rapor-ai-insan-roi-tr.mp4",
      "title": "AI vs. İnsan Maliyet ve Tasarruf (ROI) Paneli",
      "description": "Yapay zeka asistanlarının otonom çözdüğü çağrı ve sohbetlerin sağladığı FTE iş gücü kazancını ve net mali tasarrufu hesaplayın.",
      "duration": "58 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-ai-insan-roi.mp4",
      "downloadName": "nornia-rapor-ai-insan-roi-en.mp4",
      "title": "AI vs. Human Cost & Savings (ROI) Dashboard",
      "description": "Calculate saved agent hours, FTE equivalents, and net financial return from calls and chats resolved autonomously by AI.",
      "duration": "51 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-ceo-ozeti": {
    "slug": "rapor-ceo-ozeti",
    "poster": "/screenshots/reports/rapor-ceo-ozeti.jpg",
    "tr": {
      "src": "/videos/tr/rapor-ceo-ozeti.mp4",
      "downloadName": "nornia-rapor-ceo-ozeti-tr.mp4",
      "title": "CEO Özet Raporu — Tek Sayfa Yönetici Karnesi",
      "description": "Telefon, yazılı kanallar, memnuniyet, SLA ve yapay zeka tasarruflarını üst yönetim için tek stratejik özet sayfasında birleştirin.",
      "duration": "57 sn",
      "sizeMb": "1.2 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-ceo-ozeti.mp4",
      "downloadName": "nornia-rapor-ceo-ozeti-en.mp4",
      "title": "CEO Summary Report — Executive Scorecard",
      "description": "Unify voice, omnichannel, SLA, QA, and AI cost savings into a single-page strategic scorecard ready for executive leadership.",
      "duration": "53 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-ai-randevu-rag": {
    "slug": "rapor-ai-randevu-rag",
    "poster": "/screenshots/reports/rapor-ai-randevu-rag.jpg",
    "tr": {
      "src": "/videos/tr/rapor-ai-randevu-rag.mp4",
      "downloadName": "nornia-rapor-ai-randevu-rag-tr.mp4",
      "title": "AI Randevu Dönüşümü ve RAG Bilgi Açığı Raporu",
      "description": "AI asistanların aldığı randevu başarısını ve bilgi bankasında karşılığı bulunamadığı için yanıtlanamayan soruları takip edin.",
      "duration": "59 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-ai-randevu-rag.mp4",
      "downloadName": "nornia-rapor-ai-randevu-rag-en.mp4",
      "title": "AI Appointment Conversion & RAG Gap Report",
      "description": "Track AI-booked appointment completion rates and discover unanswered customer questions missing from your RAG Knowledge Base.",
      "duration": "49 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-verimlilik-ab": {
    "slug": "rapor-verimlilik-ab",
    "poster": "/screenshots/reports/rapor-verimlilik-ab.jpg",
    "tr": {
      "src": "/videos/tr/rapor-verimlilik-ab.mp4",
      "downloadName": "nornia-rapor-verimlilik-ab-tr.mp4",
      "title": "Verimlilik Karşılaştırması — A/B Testi Paneli",
      "description": "AI asistanlar ile insan ekipleri ya da farklı senaryo ve kuyrukları konuşma süresi, çözüm ve kalite açısından kıyaslayın.",
      "duration": "59 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-verimlilik-ab.mp4",
      "downloadName": "nornia-rapor-verimlilik-ab-en.mp4",
      "title": "Efficiency Comparison — A/B Testing Dashboard",
      "description": "Compare AI agents against human teams, queues, or prompt variants on talk duration, resolution rate, and quality scores.",
      "duration": "51 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "santral-entegrasyonu-ve-nat": {
    "slug": "santral-entegrasyonu-ve-nat",
    "poster": "/screenshots/37-settings-pbx.jpg",
    "tr": {
      "src": "/videos/tr/santral-entegrasyonu-ve-nat.mp4",
      "downloadName": "nornia-santral-entegrasyonu-ve-nat-tr.mp4",
      "title": "Santral Entegrasyonu, NAT ve Numara Planı",
      "description": "Asterisk AMI bağlantısı, PJSIP NAT ve dış IP yönlendirmesi, dahili numara aralıkları ve acil durum alarmlarını yapılandırın.",
      "duration": "55 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/santral-entegrasyonu-ve-nat.mp4",
      "downloadName": "nornia-santral-entegrasyonu-ve-nat-en.mp4",
      "title": "PBX Integration, NAT & External IP, and Dial Plan",
      "description": "Configure Asterisk AMI connectivity, PJSIP NAT external IP routing, local networks, extension ranges, and emergency alerts.",
      "duration": "56 sec",
      "sizeMb": "1.2 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "zil-sesi-profilleri": {
    "slug": "zil-sesi-profilleri",
    "poster": "/screenshots/distinctive-ring/01-zil-profilleri.jpg",
    "tr": {
      "src": "/videos/tr/zil-sesi-profilleri.mp4",
      "downloadName": "nornia-zil-sesi-profilleri-tr.mp4",
      "title": "Zil Sesi Profilleri ve Farklı Zil Tanımlama",
      "description": "İç arama, dış hat, VIP müşteri, kuyruk ve acil çağrılar için SIP Alert-Info ve cihaz bazlı farklı zil profilleri atayın.",
      "duration": "55 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/zil-sesi-profilleri.mp4",
      "downloadName": "nornia-zil-sesi-profilleri-en.mp4",
      "title": "Distinctive Ringtone Profiles (Alert-Info)",
      "description": "Assign distinct ringtones via SIP Alert-Info for internal, external, VIP, queue, and urgent calls across IP phones, WebPhone, and Runa.",
      "duration": "54 sec",
      "sizeMb": "1.2 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "sunucu-ag-ve-nornia-connect": {
    "slug": "sunucu-ag-ve-nornia-connect",
    "poster": "/screenshots/38-settings-ras.jpg",
    "tr": {
      "src": "/videos/tr/sunucu-ag-ve-nornia-connect.mp4",
      "downloadName": "nornia-sunucu-ag-ve-nornia-connect-tr.mp4",
      "title": "Sunucu Ağ, Servis Yönetimi, Nornia Connect ve Web SSH",
      "description": "Netplan geri alma korumasıyla ağ kartlarını, servis denetimini, sıfır portlu Nornia Connect tünelini ve Web SSH erişimini yönetin.",
      "duration": "56 sn",
      "sizeMb": "1.5 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/sunucu-ag-ve-nornia-connect.mp4",
      "downloadName": "nornia-sunucu-ag-ve-nornia-connect-en.mp4",
      "title": "Server Network, Service Control, Nornia Connect & Web SSH",
      "description": "Manage network interfaces with Netplan rollback protection, system services, zero-port Nornia Connect tunnels, and browser-based Web SSH.",
      "duration": "50 sec",
      "sizeMb": "1.4 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "cok-subeli-santral-federation": {
    "slug": "cok-subeli-santral-federation",
    "poster": "/screenshots/39-settings-federation.jpg",
    "tr": {
      "src": "/videos/tr/cok-subeli-santral-federation.mp4",
      "downloadName": "nornia-cok-subeli-santral-federation-tr.mp4",
      "title": "Çok-Şubeli Santral Federasyonu, Şablonlar ve SSL",
      "description": "Merkez ve şube santralleri arasında Hub-Edge federasyonu, SRST yedekliliği, telefon provizyon şablonları ve SSL sertifikalarını yönetin.",
      "duration": "1 dk 0 sn",
      "sizeMb": "1.5 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/cok-subeli-santral-federation.mp4",
      "downloadName": "nornia-cok-subeli-santral-federation-en.mp4",
      "title": "Multi-Site Federation, Provisioning Templates & SSL",
      "description": "Configure Hub-and-Edge PBX federation across branches, SRST failover survivability, phone provisioning templates, and SSL certificate tracking.",
      "duration": "54 sec",
      "sizeMb": "1.3 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "roller-kvkk-ve-ldap": {
    "slug": "roller-kvkk-ve-ldap",
    "poster": "/screenshots/40-settings-roles.jpg",
    "tr": {
      "src": "/videos/tr/roller-kvkk-ve-ldap.mp4",
      "downloadName": "nornia-roller-kvkk-ve-ldap-tr.mp4",
      "title": "Roller (RBAC), KVKK Gizlilik Onayı, LDAP ve Molalar",
      "description": "Modül bazlı granüler RBAC yetki matrisini, 6698 KVKK onay takibini, Active Directory LDAP eşitlemesini ve mola tanımlarını yönetin.",
      "duration": "59 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/roller-kvkk-ve-ldap.mp4",
      "downloadName": "nornia-roller-kvkk-ve-ldap-en.mp4",
      "title": "Roles (RBAC), KVKK Consent, Active Directory & Breaks",
      "description": "Manage granular module-level RBAC permissions, KVKK privacy consent tracking, Active Directory LDAP synchronization, locations, and agent break types.",
      "duration": "52 sec",
      "sizeMb": "1.2 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "musteri-ve-lisans-yonetimi": {
    "slug": "musteri-ve-lisans-yonetimi",
    "poster": "/screenshots/41-settings-license.jpg",
    "tr": {
      "src": "/videos/tr/musteri-ve-lisans-yonetimi.mp4",
      "downloadName": "nornia-musteri-ve-lisans-yonetimi-tr.mp4",
      "title": "Müşteri (Multi-Tenant) Yönetimi ve Lisans Yenileme",
      "description": "Starter, Professional ve Enterprise paketlerini, izole çoklu müşteri yapısını ve donanım kilitli lisans anahtarı yenilemeyi yönetin.",
      "duration": "54 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/musteri-ve-lisans-yonetimi.mp4",
      "downloadName": "nornia-musteri-ve-lisans-yonetimi-en.mp4",
      "title": "Multi-Tenant Management, Hardware Lock & Licensing",
      "description": "Manage Starter, Professional, and Enterprise plans, isolated multi-tenant workspaces, and hardware-bound cryptographic license renewals.",
      "duration": "47 sec",
      "sizeMb": "1.1 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "yapay-zeka-ayar-ve-yonlendirme": {
    "slug": "yapay-zeka-ayar-ve-yonlendirme",
    "poster": "/screenshots/42-settings-ai-providers.jpg",
    "tr": {
      "src": "/videos/tr/yapay-zeka-ayar-ve-yonlendirme.mp4",
      "downloadName": "nornia-yapay-zeka-ayar-ve-yonlendirme-tr.mp4",
      "title": "Yapay Zeka Sağlayıcıları, Model Yönlendirme ve Canlı Çeviri",
      "description": "Bulut ve yerel LLM sağlayıcılarını, 11 görevli model yönlendirmeyi, Realtime çeviri motorunu, QA kurallarını ve biyometri ayarlarını yönetin.",
      "duration": "57 sn",
      "sizeMb": "1.4 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/yapay-zeka-ayar-ve-yonlendirme.mp4",
      "downloadName": "nornia-yapay-zeka-ayar-ve-yonlendirme-en.mp4",
      "title": "AI Providers, Task Routing, QA & Live Translation Settings",
      "description": "Configure cloud and local LLM providers, 11-task model routing, Classic or Realtime translation engines, QA rules, voice biometrics, and ROI metrics.",
      "duration": "51 sec",
      "sizeMb": "1.3 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "kanallar-crm-ve-dis-api": {
    "slug": "kanallar-crm-ve-dis-api",
    "poster": "/screenshots/43-settings-api-management.jpg",
    "tr": {
      "src": "/videos/tr/kanallar-crm-ve-dis-api.mp4",
      "downloadName": "nornia-kanallar-crm-ve-dis-api-tr.mp4",
      "title": "Kanallar, CRM Marketi, Evrensel ve Kurumsal Dış API",
      "description": "WhatsApp, Telegram, Meta ve e-posta kanallarını, hazır CRM bağlantılarını, Evrensel API sihirbazını ve kapsamlı dış REST API anahtarlarını yönetin.",
      "duration": "52 sn",
      "sizeMb": "1.4 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/kanallar-crm-ve-dis-api.mp4",
      "downloadName": "nornia-kanallar-crm-ve-dis-api-en.mp4",
      "title": "Channels, CRM Marketplace, Universal & External REST API",
      "description": "Manage WhatsApp, Telegram, Meta, and email channels, pre-built CRM connectors, the Universal API wizard, and scoped External API keys.",
      "duration": "50 sec",
      "sizeMb": "1.3 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "omnichannel-memnuniyet-anketi-csat": {
    "slug": "omnichannel-memnuniyet-anketi-csat",
    "poster": "/screenshots/omnichannel-csat.jpg",
    "tr": {
      "src": "/videos/tr/omnichannel-memnuniyet-anketi-csat.mp4",
      "downloadName": "nornia-omnichannel-memnuniyet-anketi-csat-tr.mp4",
      "title": "Omnichannel Memnuniyet Anketi (CSAT) Yönetimi",
      "description": "Kapanan WhatsApp, Telegram, Meta ve e-posta sohbetlerinde otomatik CSAT anketi gönderin; AI ve temsilci puanlarını karşılaştırın.",
      "duration": "56 sn",
      "sizeMb": "1.5 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/omnichannel-memnuniyet-anketi-csat.mp4",
      "downloadName": "nornia-omnichannel-memnuniyet-anketi-csat-en.mp4",
      "title": "Omnichannel Customer Satisfaction (CSAT) Surveys",
      "description": "Send automated CSAT surveys when WhatsApp, Telegram, Meta, or email chats close, alert supervisors on low scores, and compare AI versus agents.",
      "duration": "50 sec",
      "sizeMb": "1.3 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "otel-ve-pms-yonetim-merkezi": {
    "slug": "otel-ve-pms-yonetim-merkezi",
    "poster": "/screenshots/otel-pms.jpg",
    "tr": {
      "src": "/videos/tr/otel-ve-pms-yonetim-merkezi.mp4",
      "downloadName": "nornia-otel-ve-pms-yonetim-merkezi-tr.mp4",
      "title": "Otel ve PMS Yönetim Merkezi (Check-In, Uyandırma, FIAS)",
      "description": "Oda Check-In/Out hat kontrolünü, *71-*74 kat hizmetlerini, *55 AI çok dilli uyandırmayı ve ElektraWeb/FIAS PMS entegrasyonunu yönetin.",
      "duration": "54 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/otel-ve-pms-yonetim-merkezi.mp4",
      "downloadName": "nornia-otel-ve-pms-yonetim-merkezi-en.mp4",
      "title": "Hotel & PMS Hub (Check-In/Out, AI Wake-Up, FIAS)",
      "description": "Manage hotel room Check-In/Out calling, housekeeping codes, *55 AI wake-up calls, folio billing, and ElektraWeb or OPERA FIAS integration.",
      "duration": "51 sec",
      "sizeMb": "1.2 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "bakim-yedekleme-ve-kayit-saklama": {
    "slug": "bakim-yedekleme-ve-kayit-saklama",
    "poster": "/screenshots/44-settings-retention.jpg",
    "tr": {
      "src": "/videos/tr/bakim-yedekleme-ve-kayit-saklama.mp4",
      "downloadName": "nornia-bakim-yedekleme-ve-kayit-saklama-tr.mp4",
      "title": "Bakım, Yedekleme, Geri Yükleme ve Kayıt Saklama",
      "description": "NTP saat senkronizasyonu, tam sistem yedeği, anlık geri yükleme noktaları, NAS/SFTP ses arşivi, UAT ve Hata Merkezini yönetin.",
      "duration": "56 sn",
      "sizeMb": "1.4 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/bakim-yedekleme-ve-kayit-saklama.mp4",
      "downloadName": "nornia-bakim-yedekleme-ve-kayit-saklama-en.mp4",
      "title": "Maintenance, Backups, Retention, UAT & Error Center",
      "description": "Configure NTP time sync, full system backups, instant restore points, NAS/SFTP recording archiving, UAT testing, Error Center, and version logs.",
      "duration": "53 sec",
      "sizeMb": "1.3 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "sistem-panosu-ve-saglik": {
    "slug": "sistem-panosu-ve-saglik",
    "poster": "/screenshots/01-system-status.jpg",
    "tr": {
      "src": "/videos/tr/sistem-panosu-ve-saglik.mp4",
      "downloadName": "nornia-sistem-panosu-ve-saglik-tr.mp4",
      "title": "Sistem Panosu ve Sağlık İzleme (CPU, RAM, Disk, Servis)",
      "description": "Sunucunun CPU, RAM, disk, ağ trafiği metriklerini ve Asterisk, PostgreSQL, AudioSocket, Nornia Connect servis sağlıklarını canlı izleyin.",
      "duration": "55 sn",
      "sizeMb": "1.6 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/sistem-panosu-ve-saglik.mp4",
      "downloadName": "nornia-sistem-panosu-ve-saglik-en.mp4",
      "title": "System Dashboard & Health Monitoring (CPU, RAM, Services)",
      "description": "Monitor live CPU, RAM, disk, and network throughput alongside real-time health checks for Asterisk, PostgreSQL, AudioSocket, and Nornia Connect.",
      "duration": "53 sec",
      "sizeMb": "1.5 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "olay-gunlukleri": {
    "slug": "olay-gunlukleri",
    "poster": "/screenshots/45-event-logs.jpg",
    "tr": {
      "src": "/videos/tr/olay-gunlukleri.mp4",
      "downloadName": "nornia-olay-gunlukleri-tr.mp4",
      "title": "Olay Günlükleri ve Kurumsal Denetim İzi (Audit Logs)",
      "description": "Yönetici değişikliklerini, giriş denemelerini, entegrasyon hatalarını ve dışa aktarımları kullanıcı adı, gerçek IP ve diff ile denetleyin.",
      "duration": "55 sn",
      "sizeMb": "1.4 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/olay-gunlukleri.mp4",
      "downloadName": "nornia-olay-gunlukleri-en.mp4",
      "title": "Event Logs & Enterprise Audit Trail (Audit Logs)",
      "description": "Audit administrative changes, login attempts, integration errors, and exports with actor username, real client IP, and before/after diffs.",
      "duration": "48 sec",
      "sizeMb": "1.3 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "sorun-inceleme-sip-debugger": {
    "slug": "sorun-inceleme-sip-debugger",
    "poster": "/screenshots/tabs/troubleshooting/01-ping.jpg",
    "tr": {
      "src": "/videos/tr/sorun-inceleme-sip-debugger.mp4",
      "downloadName": "nornia-sorun-inceleme-sip-debugger-tr.mp4",
      "title": "Sorun İnceleme (Web sngrep, 360° Teşhis, PCAP, Ping)",
      "description": "SSH açmadan Ping, Traceroute, ham SIP yakalama, Web sngrep diyagramı, SIP ALG/NAT denetimi ve Dahili 360° Teşhis araçlarını kullanın.",
      "duration": "53 sn",
      "sizeMb": "1.1 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/sorun-inceleme-sip-debugger.mp4",
      "downloadName": "nornia-sorun-inceleme-sip-debugger-en.mp4",
      "title": "Troubleshooting (Web sngrep, 360° Diagnostics, PCAP)",
      "description": "Diagnose voice and network issues in the browser with Ping, Traceroute, SIP Capture, Web sngrep, ALG/NAT audits, and Extension 360° Diagnostics.",
      "duration": "55 sec",
      "sizeMb": "1.2 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "guvenlik-kalkani": {
    "slug": "guvenlik-kalkani",
    "poster": "/screenshots/47-security.jpg",
    "tr": {
      "src": "/videos/tr/guvenlik-kalkani.mp4",
      "downloadName": "nornia-guvenlik-kalkani-tr.mp4",
      "title": "Güvenlik Kalkanı (SIP Firewall, Fail2Ban & Anti-Fraud)",
      "description": "SIP brute-force saldırılarını, yetkisiz dış aramaları ve API tehditlerini engelleyin; Fail2Ban kara/beyaz listelerini yönetin.",
      "duration": "53 sn",
      "sizeMb": "1.6 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/guvenlik-kalkani.mp4",
      "downloadName": "nornia-guvenlik-kalkani-en.mp4",
      "title": "Security Shield (SIP Firewall, Fail2Ban & Anti-Fraud)",
      "description": "Protect your PBX against SIP brute-force attacks, toll fraud, and API abuse while managing Fail2Ban and UFW IP blocklists and whitelists.",
      "duration": "48 sec",
      "sizeMb": "1.5 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "sistem-mimarisi-ve-servis-haritasi": {
    "slug": "sistem-mimarisi-ve-servis-haritasi",
    "poster": "/screenshots/01-system-status.jpg",
    "tr": {
      "src": "/videos/tr/sistem-mimarisi-ve-servis-haritasi.mp4",
      "downloadName": "nornia-sistem-mimarisi-ve-servis-haritasi-tr.mp4",
      "title": "Sistem Mimarisi, Çalışan Servisler ve Port Haritası",
      "description": "Nginx, Next.js, FastAPI, AudioSocket, Asterisk ve PostgreSQL servis görevlerini, port haritasını ve SSH komutlarını inceleyin.",
      "duration": "1 dk 0 sn",
      "sizeMb": "1.9 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/sistem-mimarisi-ve-servis-haritasi.mp4",
      "downloadName": "nornia-sistem-mimarisi-ve-servis-haritasi-en.mp4",
      "title": "System Architecture, Core Services & Port Map",
      "description": "Review Nginx, Next.js, FastAPI, AudioSocket, Asterisk, and PostgreSQL responsibilities, port bindings, directory paths, and SSH health commands.",
      "duration": "57 sec",
      "sizeMb": "1.8 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "cagri-ve-ses-akisi-mimarisi": {
    "slug": "cagri-ve-ses-akisi-mimarisi",
    "poster": "/screenshots/tabs/troubleshooting/04-sngrep.jpg",
    "tr": {
      "src": "/videos/tr/cagri-ve-ses-akisi-mimarisi.mp4",
      "downloadName": "nornia-cagri-ve-ses-akisi-mimarisi-tr.mp4",
      "title": "Çağrı, SIP/PJSIP, WebRTC ve Ses Akışı Mimarisi",
      "description": "Gelen ve giden aramaların Asterisk PJSIP, FastAPI CallFlow, AMI, WebRTC WSS ve RTP katmanlarından geçiş yaşam döngüsünü inceleyin.",
      "duration": "1 dk 2 sn",
      "sizeMb": "1.3 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/cagri-ve-ses-akisi-mimarisi.mp4",
      "downloadName": "nornia-cagri-ve-ses-akisi-mimarisi-en.mp4",
      "title": "Call Lifecycle, SIP/PJSIP, WebRTC & Audio Architecture",
      "description": "Trace how calls flow from operators or Web Phone through Asterisk PJSIP, FastAPI CallFlow, AMI events, WebRTC WSS, and RTP media layers.",
      "duration": "1 min 0 sec",
      "sizeMb": "1.3 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "yapay-zeka-audiosocket-ve-canli-ceviri-mimarisi": {
    "slug": "yapay-zeka-audiosocket-ve-canli-ceviri-mimarisi",
    "poster": "/screenshots/08-ai-agents.jpg",
    "tr": {
      "src": "/videos/tr/yapay-zeka-audiosocket-ve-canli-ceviri-mimarisi.mp4",
      "downloadName": "nornia-yapay-zeka-audiosocket-ve-canli-ceviri-mimarisi-tr.mp4",
      "title": "Yapay Zeka Motoru: AudioSocket, RAG ve Canlı Çeviri",
      "description": "AudioSocket TCP 9092 tam çift yönlü ses akışını, pgvector RAG deposunu, asenkron araçları ve 6 dilli simultane çağrı çevirisini inceleyin.",
      "duration": "56 sn",
      "sizeMb": "1.4 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/yapay-zeka-audiosocket-ve-canli-ceviri-mimarisi.mp4",
      "downloadName": "nornia-yapay-zeka-audiosocket-ve-canli-ceviri-mimarisi-en.mp4",
      "title": "AI Engine: AudioSocket, RAG & Live Call Translation",
      "description": "Explore full-duplex AudioSocket TCP 9092 streaming, the pgvector RAG store, async action execution, and 6-language simultaneous call translation.",
      "duration": "52 sec",
      "sizeMb": "1.2 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "nornia-connect-tunel-ve-merkez-hub-mimarisi": {
    "slug": "nornia-connect-tunel-ve-merkez-hub-mimarisi",
    "poster": "/screenshots/tabs/settings/03-nornia-connect.jpg",
    "tr": {
      "src": "/videos/tr/nornia-connect-tunel-ve-merkez-hub-mimarisi.mp4",
      "downloadName": "nornia-nornia-connect-tunel-ve-merkez-hub-mimarisi-tr.mp4",
      "title": "Nornia Connect Sıfır-Port Tünel ve Merkez Hub Mimarisi",
      "description": "Port yönlendirmesi olmadan HTTPS/WSS ters tüneli, WireGuard SIP Edge, TURN rölesi ve Merkez Hub yapısını teknik düzeyde inceleyin.",
      "duration": "53 sn",
      "sizeMb": "1.6 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/nornia-connect-tunel-ve-merkez-hub-mimarisi.mp4",
      "downloadName": "nornia-nornia-connect-tunel-ve-merkez-hub-mimarisi-en.mp4",
      "title": "Nornia Connect Zero-Port Tunnel & Central Hub Architecture",
      "description": "Explore how zero-port HTTPS/WSS reverse tunnels, WireGuard SIP Edge, TURN media relays, and the Central Hub connect on-premise PBXs securely.",
      "duration": "50 sec",
      "sizeMb": "1.5 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "veritabani-coklu-kiraci-ve-guvenlik-mimarisi": {
    "slug": "veritabani-coklu-kiraci-ve-guvenlik-mimarisi",
    "poster": "/screenshots/47-security.jpg",
    "tr": {
      "src": "/videos/tr/veritabani-coklu-kiraci-ve-guvenlik-mimarisi.mp4",
      "downloadName": "nornia-veritabani-coklu-kiraci-ve-guvenlik-mimarisi-tr.mp4",
      "title": "Veritabanı (PostgreSQL 16), Multi-Tenant ve Güvenlik",
      "description": "PostgreSQL 16 veri katmanını, 15 tabloluk tenant_id izolasyonunu, omnichannel mesaj boru hattını ve katmanlı güvenlik mimarisini inceleyin.",
      "duration": "57 sn",
      "sizeMb": "1.7 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/veritabani-coklu-kiraci-ve-guvenlik-mimarisi.mp4",
      "downloadName": "nornia-veritabani-coklu-kiraci-ve-guvenlik-mimarisi-en.mp4",
      "title": "Database (PostgreSQL 16), Multi-Tenant & Security",
      "description": "Examine the PostgreSQL 16 persistence layer, 15-table tenant_id isolation, omnichannel messaging pipeline, and hardware-locked security architecture.",
      "duration": "56 sec",
      "sizeMb": "1.7 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "desktop-ve-mobil-sdk-rehberi": {
    "slug": "desktop-ve-mobil-sdk-rehberi",
    "poster": "/screenshots/desktop-ve-mobil-sdk-rehberi.png",
    "tr": {
      "src": "/videos/tr/desktop-ve-mobil-sdk-rehberi.mp4",
      "downloadName": "nornia-desktop-ve-mobil-sdk-rehberi-tr.mp4",
      "title": "Web, Desktop ve Mobil Softphone SDK Rehberi",
      "description": "Nornia'nın hazır widget, headless JavaScript, Flutter ve React Native Softphone SDK'larıyla kendi uygulamanıza WebRTC telefon ekleyin.",
      "duration": "57 sn",
      "sizeMb": "1.9 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/desktop-ve-mobil-sdk-rehberi.mp4",
      "downloadName": "nornia-desktop-ve-mobil-sdk-rehberi-en.mp4",
      "title": "Web, Desktop & Mobile Softphone SDK Guide",
      "description": "Embed calling, answering, transfers, and inbound call alerts into web, Electron, Flutter, or React Native apps with Nornia Softphone SDKs.",
      "duration": "53 sec",
      "sizeMb": "1.9 MB",
      "voice": "en-US-JennyNeural"
    }
  }
};

export function getChapterVideo(chapterId) {
  if (!chapterId) return null;
  const entry = TRAINING_VIDEOS[chapterId];
  if (!entry) return null;
  if (entry.aliasOf) {
    return TRAINING_VIDEOS[entry.aliasOf] || null;
  }
  return entry;
}

export function hasChapterVideo(chapterId) {
  return Boolean(getChapterVideo(chapterId));
}
