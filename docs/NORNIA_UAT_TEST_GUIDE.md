# Nornia Enterprise PBX — Müşteri Teslimi Öncesi Master Test Kılavuzu (UAT)

> Bu kılavuz, müşteri kurulumlarından önce tek bir sürpriz hata bile kalmaması için hazırlanmıştır.
> Önce sunucuda otomatik **Preflight QA** scriptini çalıştırın:
> ```bash
> python3 /opt/ai-project/backend/scripts/preflight_qa.py \
>   --user admin --password "ADMIN_SIFRENIZ" \
>   --report /tmp/nornia_qa_raporu.md
> ```
> Ardından aşağıdaki 14 modülü sırayla test edin. Tur sonunda **Sistem Ayarları → Bakım & Sistem → Merkezi Hata Yönetimi** ekranında **0 Açık Hata** kaldığını doğrulayın.

---

## 1. Giriş, Güvenlik, 2FA & Oturum Yönetimi
- [ ] `UAT-01.1` Yanlış şifre ile 5 kez giriş dene → Rate limit / lockout çalışır.
- [ ] `UAT-01.2` Doğru giriş + F5 → Oturum korunur.
- [ ] `UAT-01.3` Google/Microsoft Authenticator 2FA kurulumu + ikinci giriş testi.
- [ ] `UAT-01.4` E-Posta 2FA kodu alımı ve doğrulaması.
- [ ] `UAT-01.5` Parolamı Unuttum e-postası, link domain doğrulaması ve yeni şifreyle giriş.
- [ ] `UAT-01.6` Cihaz Kilidi (Trusted Device) aktifken farklı tarayıcıdan giriş engeli + `DEVICE_KEY_BLOCKED` logu.
- [ ] `UAT-01.7` KVKK ilk giriş onay popup'ı ve log kaydı.
- [ ] `UAT-01.8` Logout sonrası eski NSESS token ile API çağrısı → `401 Unauthorized`.

## 2. Roller (RBAC) & Çoklu Müşteri (Multi-Tenant)
- [ ] `UAT-02.1` Kısıtlı özel rol (yalnızca `call_panel`, `contacts:read`, `reports_cdr`) → yetkisiz menüler gizli.
- [ ] `UAT-02.2` Şef rolüne `security:read` / `logs:access` ver → `call-center`'a atmadan açılır.
- [ ] `UAT-02.3` Tenant B oluştur → Tenant A verileri ve altyapı sekmeleri (`SSH`, `Backup`, `Rate Limit`, `RAS`) görünmez.
- [ ] `UAT-02.4` Tenant B ile `/api/settings/ras/status` veya `/api/federation/sites` → `403 Forbidden`.
- [ ] `UAT-02.5` Eşzamanlı çağrı/dahili lisans limit aşımı engeli.

## 3. Temel Ses, SIP Trunk, Web Phone & Çağrı Kontrolü
- [ ] `UAT-03.1` Dahili → Dahili çift yönlü ses ve CallerID.
- [ ] `UAT-03.2` Dışarıdan gelen arama (32 sn+ kopma testi & çift yönlü ses).
- [ ] `UAT-03.3` Dışarıya giden GSM/sabit arama + doğru CallerID.
- [ ] `UAT-03.4` Hold (Bekletme) & Bekletme Müziği (MoH) + geri alma.
- [ ] `UAT-03.5` Kör Aktarma (Blind Transfer).
- [ ] `UAT-03.6` Danışmalı Aktarma (Attended Transfer).
- [ ] `UAT-03.7` 3'lü Konferans ve Konferans Odası (ekle/çıkar/sustur).
- [ ] `UAT-03.8` Çağrı Toplama (`*8` / Pickup grubu).
- [ ] `UAT-03.9` Web Phone logout sonrası LED anlık çevrimdışı güncellemesi.
- [ ] `UAT-03.10` Dış IVR sisteminde DTMF (`1`, `2`, `#`) algılama testi.

## 4. IP Telefonlar & Oto-Provizyon
- [ ] `UAT-04.1` Yeni MAC ekle → TFTP/HTTP ile otomatik kayıt & TFTP canlı loglarında `200 OK`.
- [ ] `UAT-04.2` BLF LED durumu ve hızlı arama tuşları.
- [ ] `UAT-04.3` XML Kurumsal Rehber listeleme.
- [ ] `UAT-04.4` UTC+3 saat/NTP ve Türkçe menü.
- [ ] `UAT-04.5` Hızlı Gönder (Check-Sync) ve Reboot.
- [ ] `UAT-04.6` TFTP Dizini dosya silme ve TFTP log temizleme (hatasız).
- [ ] `UAT-04.7` Hot-Desking oturum açma/kapatma.

## 5. CallFlow, Yönlendirme, Mesai & Kara Liste
- [ ] `UAT-05.1` Mesai içi / mesai dışı / resmi tatil dallanması.
- [ ] `UAT-05.2` CallFlow IVR anons + TTS sesli okuma + DTMF dallanma.
- [ ] `UAT-05.3` Her Zaman / Meşgul / Cevapsız GSM yönlendirme + timeout.
- [ ] `UAT-05.4` Sticky Agent (son görüştüğü temsilciye yönlendirme).
- [ ] `UAT-05.5` Sesli Posta (Voicemail) kayıt, dinleme ve e-posta bildirimi.
- [ ] `UAT-05.6` Kara Liste engelleme (test sonrası numarayı silin).

## 6. Çağrı Merkezi, Kuyruk (ACD), Mola & Süpervizör
- [ ] `UAT-06.1` Kuyruk giriş/çıkış, strateji ve Wallboard canlı yansıması.
- [ ] `UAT-06.2` Mola başlat/bitir ve Puantaj raporuna yansıma.
- [ ] `UAT-06.3` Süpervizör Dinle / Fısılda / Araya Gir (Web + Masa Telefonu ChanSpy).
- [ ] `UAT-06.4` Canlı çağrı izleme ekranından aktarma / sonlandırma.
- [ ] `UAT-06.5` Geri Arama (Callback) ve cevapsız çağrı sahiplenme.

## 7. Yapay Zeka (AI Asistan, RAG & Senaryolar)
- [ ] `UAT-07.1` AI sesli karşılama, gürültüde kesilmeme ve barge-in.
- [ ] `UAT-07.2` RAG bilgi bankasına belge yükleyip sesli soru sorma.
- [ ] `UAT-07.3` İsimle dahiliye transfer (`[ACTION: TRANSFER:...]`).
- [ ] `UAT-07.4` AI randevu oluşturma (Takvime düşer) ve müşteri sorgulama.
- [ ] `UAT-07.5` Çağrı sonu transkript, duygu analizi ve QA puanı.
- [ ] `UAT-07.6` Canlı pano WebSocket kopunca otomatik yeniden bağlanma.

## 8. Omnichannel (WhatsApp, Telegram, Meta, E-Posta)
- [ ] `UAT-08.1` WhatsApp yeni oturum 3 butonlu karşılama menüsü.
- [ ] `UAT-08.2` Canlı temsilci devri ve çift yönlü mesajlaşma.
- [ ] `UAT-08.3` Cevapsız çağrı sonrası otomatik WhatsApp mesajı.
- [ ] `UAT-08.4` Toplu WhatsApp CSV yükleme ve gönderim.
- [ ] `UAT-08.5` Hızlı cevaplar ve tek tıkla rehbere kaydetme.
- [ ] `UAT-08.6` SMTP bildirim ve IMAP gelen kutusu senkronizasyonu.

## 9. Raporlar, Ses Kayıtları & Dışa Aktarım
- [ ] `UAT-09.1` CDR filtreleme, waveform dinleme ve kayıt indirme.
- [ ] `UAT-09.2` Kurumsal raporlar (Kuyruk SLA, Mola/Puantaj, MOS, Sesli Posta, Konferans).
- [ ] `UAT-09.3` 5 analitik rapor (A/B, Çile, Sadakat, Sessizlik, CEO Özet) — sıfır çağrıda gerçek `0`.
- [ ] `UAT-09.4` Zamanlanmış rapor "Şimdi Çalıştır" e-posta teslimi.
- [ ] `UAT-09.5` Olay Günlükleri (Audit Log) CSV / JSON dışa aktarımı.

## 10. Dialer, CRM & Harici API
- [ ] `UAT-10.1` Dialer kampanya oluşturma, numara yükleme, AMI Originate başlatma ve duraklatma.
- [ ] `UAT-10.2` Hazır CRM canlı HTTP bağlantı testi.
- [ ] `UAT-10.3` Harici REST API token oluşturma, `/api/v1/status` testi ve kapsam kısıtlama.
- [ ] `UAT-10.4` Evrensel API canlı log akışı.

## 11. API Hız Limiti & Merkezi Hata Yönetimi
- [ ] `UAT-11.1` Rate Limit Kural Simülatörü (`/api/auth/login` vs `/api/calls/register`).
- [ ] `UAT-11.2` Özel kural ekle/düzenle/sil (Custom Delete Modal).
- [ ] `UAT-11.3` Test IP karantina & engel kaldırma.
- [ ] `UAT-11.4` Error Center Test Hatası → Stack Trace → Çözüldü → Temizle.
- [ ] `UAT-11.5` Tüm ekran gezintisi sonunda Error Center'da **0 açık hata**.

## 12. Ek Modüller (Otel PMS, Acil Durum, Toplu Konfigürasyon)
- [ ] `UAT-12.1` Otel PMS Check-In/Out, `*71-*74` Kat Hizmetleri, `*55` AI Uyandırma, Folio.
- [ ] `UAT-12.2` Acil Durum Bildirim Merkezi test alarmı + DTMF + e-posta.
- [ ] `UAT-12.3` Toplu Konfigürasyon (Bulk Config) güncellemesi.

## 13. Görsel, Tema (Gece/Gündüz) & Responsive
- [ ] `UAT-13.1` Gece (Dark) ve Gündüz (Light) modda kontrast/kenarlık kontrolü.
- [ ] `UAT-13.2` Dinamik tema rengi değişimi tüm ekranlarda tutarlı.
- [ ] `UAT-13.3` Türkçe URL slug + F5 sayfa yenileme.
- [ ] `UAT-13.4` Dar ekran (1280px / tablet) tablo kaydırma kontrolü.

## 14. Yedekleme & Elektrik Kesintisi (`reboot`) Dayanıklılığı
- [ ] `UAT-14.1` Tam sistem yedeği alma ve indirme.
- [ ] `UAT-14.2` Geri yükleme noktası oluşturma.
- [ ] `UAT-14.3` `reboot` sonrası tüm servislerin (`asterisk`, `postgresql`, `redis`, `nginx`, `pm2`, `TFTP`, `RAS`) otomatik açılması.
- [ ] `UAT-14.4` Reboot sonrası `preflight_qa.py` tekrar `FAIL=0`.
