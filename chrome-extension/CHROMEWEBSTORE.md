# Nornia Click-to-Dial — Chrome Web Store Listing & Publishing Guide

**Last Updated:** 2026-12-24  
**Version:** 1.0.0  
**Manifest:** V3

---

## 1. Store Listing Copy

### Extension Name
`Nornia Click-to-Dial`

### Short Description (max 132 chars)
Herhangi bir web sayfasındaki, CRM veya ERP ekranındaki telefon numaralarını tek tıkla Nornia santraliniz üzerinden arayın.

### Detailed Description
Nornia Click-to-Dial, kurumsal Nornia IP Santral ve Çağrı Merkezi kullanıcılarının tarayıcıda görüntüledikleri telefon numaralarını kopyala-yapıştır yapmadan tek tıkla aramasını sağlar.

**Öne Çıkan Özellikler:**
- **Akıllı Numara Algılama:** HubSpot, Salesforce, Zoho CRM, Logo, Mikro, Paraşüt, ElektraWeb, Gmail veya herhangi bir web sayfasındaki Türkiye ve uluslararası telefon numaralarının yanına hafif bir arama düğmesi ekler.
- **Sağ Tık ile Arama:** Herhangi bir sayfadaki telefon numarasını seçip sağ tıklayarak "Nornia ile Ara" seçeneğiyle anında çağrı başlatın.
- **Çift Çalışma Modu:**
  - *Santral Originate Modu:* Nornia API anahtarınızla doğrudan santralinize bağlanır; önce kendi dahilinizi (Masa Telefonu, Web Phone, Runa Masaüstü veya Mobil) çaldırır, açtığınızda karşı tarafı arar.
  - *Hızlı Web Telefon Modu:* API anahtarı olmadan mevcut Nornia Web Telefon sekmenize numaranızı tek tıkla aktarır.
- **Site Bazlı Kontrol & Son Aramalar:** İstemediğiniz sitelerde algılamayı tek tıkla kapatın ve son aradığınız numaraları eklenti penceresinden yeniden arayın.

---

## 2. Permissions Justification (Chrome Web Store Review)

| Permission | Plain-English Justification |
|---|---|
| `contextMenus` | Adds the "Nornia ile Ara" option to the right-click menu when the user selects a phone number or right-clicks a `tel:` link. |
| `storage` | Saves the user's Nornia PBX server URL, extension number, calling preferences, site exclusion list, and recent click-to-dial history locally in Chrome storage. |
| `notifications` | Displays a clear desktop confirmation or error message after a click-to-dial call is initiated from the context menu or a web page. |
| `tabs` | Locates an already-open Nornia Web Phone tab (so it can be focused instead of opening duplicate tabs) and identifies the current website's hostname for the per-site exclusion toggle. |
| `alarms` | Automatically clears the temporary status badge (`OK` / `!`) on the extension toolbar icon a few seconds after a call attempt. |
| `host_permissions` (`https://*.nornia.com.tr/*`) | Allows the extension to send authenticated click-to-dial requests directly to Nornia Cloud PBX servers (`POST /api/v1/calls/originate`). |
| `optional_host_permissions` (`https://*/*`, `http://*/*`) | Requested only when an on-premise enterprise customer enters their own custom Nornia PBX domain in Settings and clicks Save or Test Connection. |
| `content_scripts` (`https://*/*`, `http://*/*`) | Detects phone numbers on pages the user visits (such as CRM/ERP web apps) so the user can place a call with one click. Users can disable detection globally or per website. |

---

## 3. Privacy & Data Use Disclosure

- **Data Collected:** Only the user's configured Nornia PBX server address, extension number, optional API key, and recent dialed numbers stored locally in Chrome (`chrome.storage`).
- **Data Sharing:** Zero third-party analytics, zero tracking, zero ads. Dial requests are sent exclusively to the Nornia PBX server explicitly configured by the user.
- **Privacy Policy URL:** `https://www.nornia.com.tr/gizlilik-politikasi`

---

## 4. Packaging & Local Unpacked Installation

```bash
bash scripts/build_chrome_extension.sh
```

- **Chrome Web Store ZIP:** `chrome-extension/dist/nornia-click-to-dial-v1.0.0.zip`
- **Local Test (`chrome://extensions`):** Developer mode ON → **Load unpacked** → select `chrome-extension/` directory.

---

## 5. Version History

- **1.0.0 (2026-12-24):** Initial Manifest V3 release with dual calling mode (PBX Originate API & Web Phone), smart Turkish/international phone detection, right-click dial, per-site exclusion, and recent call history.
