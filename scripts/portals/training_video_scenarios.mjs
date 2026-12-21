/**
 * Nornia Çift Dilli (TR & EN) Eğitim Videosu Senaryo Kütüphanesi
 * --------------------------------------------------------------
 * Her senaryo, canlı https://app.nornia.com.tr üzerinde gerçek tıklamalarla
 * hem Türkçe (tr-TR-EmelNeural) hem İngilizce (en-US-JennyNeural) 1440x900 HD
 * eğitim videosu üretmek için gerekli sahneleri ve aksiyonları tanımlar.
 */

export const VIDEO_SCENARIOS = {
  "rapor-ses-kaydi-erisim": {
    slug: "rapor-ses-kaydi-erisim",
    aliases: ["rapor-ses-kayitlari"],
    poster: "/screenshots/rapor-ses-kaydi-erisim.png",
    meta: {
      tr: {
        downloadName: "nornia-kvkk-ses-kaydi-erisim-raporu-tr.mp4",
        title: "KVKK Ses Kaydı Dinleme Onayı ve Erişim Raporu",
        description:
          "Ses kayıtlarına kontrollü erişim, zorunlu KVKK onay penceresi, Stüdyo Dalga Oynatıcısı ve anlık denetim raporlaması.",
        introPill: "Nornia Eğitim Serisi • Raporlar",
        introTitle: "KVKK Ses Kaydı Dinleme Onayı ve Erişim Raporu",
        introDesc:
          "Ses kayıtlarına onaylı erişim, gerekçe kaydı ve anlık KVKK denetim raporlaması"
      },
      en: {
        downloadName: "nornia-recording-access-consent-report-en.mp4",
        title: "Recording Access Consent & Audit Report",
        description:
          "Mandatory compliance consent modal before playback, Studio Waveform Player, and real-time recording access audit reporting.",
        introPill: "Nornia Training Series • Reports",
        introTitle: "Recording Access Consent & Audit Report",
        introDesc:
          "Controlled access to call recordings, mandatory consent logging, and real-time compliance reporting"
      }
    },
    scenes: [
      {
        id: "01_intro",
        startUrl: "/?tab=pbx-board",
        tr: {
          step: "Nornia Santral Panosu • Canlı Sistem",
          subtitle: "KVKK Ses Kaydı Dinleme Onayı ve Erişim Raporu",
          text: "Merhaba, Nornia eğitim serisine hoş geldiniz. Bu kısa rehberde KVKK ses kaydı dinleme onayını ve Ses Kaydı Erişim Raporunu birlikte inceleyeceğiz."
        },
        en: {
          step: "Nornia PBX Dashboard • Live System",
          subtitle: "Recording Access Consent and Compliance Audit Report",
          text: "Welcome to the Nornia training series. In this short guide, we will walk through mandatory recording playback consent and the Recording Access Audit Report."
        },
        async run({ cdp, recordFor, durMs, padMs, loc, meta, cfgLang }) {
          await cdp.eval(`
            window.__nv.cursorVisible(false);
            window.__nv.step("");
            window.__nv.card(true, ${JSON.stringify(meta.introPill)}, ${JSON.stringify(meta.introTitle)}, ${JSON.stringify(meta.introDesc)}, ${JSON.stringify(cfgLang.footer)});
            window.__nv.sub(${JSON.stringify(loc.subtitle)});
          `);
          await recordFor(durMs + padMs, [
            {
              atMs: 4200,
              run: async () => {
                await cdp.eval(`window.__nv.card(false); window.__nv.cursorVisible(true); window.__nv.step(${JSON.stringify(loc.step)}); window.__nv.moveTo(720, 440);`);
              }
            },
            {
              atMs: 7400,
              run: async () => {
                const pt = await cdp.eval(`window.__nv.rectOf("Array.from(document.querySelectorAll('aside button')).find(b => /Raporlar|Reports/i.test(b.innerText||''))")`);
                if (pt?.ok) await cdp.eval(`window.__nv.moveTo(${pt.x}, ${pt.y})`);
              }
            }
          ]);
        }
      },
      {
        id: "02_audio_list",
        navigateUrl: "/?tab=raporlar-detayli-cagri",
        tr: {
          step: "Adım 1/5 • Raporlar → Santral Raporları → CDR & Ses Kayıtları",
          subtitle: "Raporlar altındaki Ses Kayıtları ekranından tüm görüşmelere hızlıca ulaşabilirsiniz.",
          text: "Öncelikle sol menüden Raporlar altındaki Ses Kayıtları ekranına giriyoruz. Burada tüm görüşme kayıtlarını tarih, temsilci ve numara bazında filtreleyebilirsiniz."
        },
        en: {
          step: "Step 1/5 • Reports → PBX Reports → CDR & Call Recordings",
          subtitle: "Access all recorded calls quickly under Reports and filter by date, agent, or masked number.",
          text: "First, let's open the Detailed Call Records screen under Reports. From here, you can filter every recorded call by date, agent, or phone number."
        },
        async run({ cdp, recordFor, moveAndClick, sleep, durMs, padMs, loc }) {
          await cdp.eval(`
            window.__nv.cursorVisible(true);
            window.__nv.moveTo(210, 460);
            window.__nv.step(${JSON.stringify(loc.step)});
            window.__nv.sub(${JSON.stringify(loc.subtitle)});
          `);
          await recordFor(durMs + padMs, [
            {
              atMs: 2800,
              run: async () => {
                await cdp.eval(`(() => { const sc = document.querySelector('main .overflow-x-auto'); if (sc) sc.scrollLeft = sc.scrollWidth; })()`);
                await sleep(250);
                await moveAndClick(`Array.from(document.querySelectorAll('main tbody tr:first-child button')).reverse().find(b => b.offsetParent)`, 450);
              }
            },
            {
              atMs: 6500,
              run: async () => {
                await moveAndClick(`Array.from(document.querySelectorAll('button')).find(b => b.offsetParent && !b.closest('aside') && /Ses Kayıtları|Recordings/i.test((b.innerText||'').trim()))`, 450);
              }
            }
          ]);
        }
      },
      {
        id: "03_kvkk_modal",
        tr: {
          step: "Adım 2/5 • Zorunlu KVKK Ses Kaydı Dinleme Onayı",
          subtitle: "Dinle veya İndir tıklandığında zorunlu KVKK onay penceresi açılır ve gerekçe seçilebilir.",
          text: "Bir kaydı dinlemek için Dinle butonuna bastığınızda önce KVKK onay penceresi açılır. İsteğe bağlı erişim nedeni seçip Onayla ve Dinle dediğinizde onayınız güvenle kayıt altına alınır."
        },
        en: {
          step: "Step 2/5 • Mandatory Privacy & Consent Confirmation",
          subtitle: "Clicking Play or Download opens a mandatory consent dialog where users can select an access reason.",
          text: "Whenever you click Play or Download, a mandatory consent window appears first. You can optionally choose a reason such as Quality Control, and once confirmed, your access is securely logged."
        },
        async run({ cdp, recordFor, moveAndClick, durMs, padMs, loc }) {
          await cdp.eval(`
            window.__nv.step(${JSON.stringify(loc.step)});
            window.__nv.sub(${JSON.stringify(loc.subtitle)});
          `);
          await recordFor(durMs + padMs, [
            {
              atMs: 700,
              run: async () => {
                await moveAndClick(`Array.from(document.querySelectorAll('button[aria-label="Oynat"], button[aria-label="Play"]')).find(b => b.offsetParent && !b.closest('aside'))`, 450);
              }
            },
            {
              atMs: 4600,
              run: async () => {
                await moveAndClick(`Array.from(document.querySelectorAll('button')).find(b => b.offsetParent && !b.closest('aside') && /Kalite Kontrol|Quality/i.test((b.innerText||'').trim()))`, 450);
              }
            },
            {
              atMs: 8000,
              run: async () => {
                const pt = await cdp.eval(`window.__nv.rectOf("Array.from(document.querySelectorAll('button')).find(b => b.offsetParent && !b.closest('aside') && /Onayla ve Dinle|Confirm/i.test((b.innerText||'').trim()))")`);
                if (pt?.ok) await cdp.eval(`window.__nv.moveTo(${pt.x}, ${pt.y})`);
              }
            }
          ]);
        }
      },
      {
        id: "04_studio_player",
        tr: {
          step: "Adım 3/5 • Stüdyo Dalga Formu Oynatıcısı",
          subtitle: "Gerçek ses dalgası üzerinde saniyeye atlayabilir, hızı ayarlayabilir veya WAV indirebilirsiniz.",
          text: "Onayın ardından Stüdyo Dalga Oynatıcısı açılır. Gerçek ses dalgası üzerinde istediğiniz saniyeye atlayabilir, oynatma hızını artırabilir veya kaydı indirebilirsiniz."
        },
        en: {
          step: "Step 3/5 • Studio Waveform Audio Player",
          subtitle: "Seek directly on the interactive audio waveform, adjust playback speed, or export the WAV file.",
          text: "Right after confirmation, the Studio Waveform Player begins playback. You can jump to any timestamp on the waveform, adjust the playback speed, or download the recording."
        },
        async run({ cdp, recordFor, moveAndClick, durMs, padMs, loc }) {
          await cdp.eval(`
            window.__nv.step(${JSON.stringify(loc.step)});
            window.__nv.sub(${JSON.stringify(loc.subtitle)});
          `);
          await recordFor(durMs + padMs, [
            {
              atMs: 300,
              run: async () => {
                await moveAndClick(`Array.from(document.querySelectorAll('button')).find(b => b.offsetParent && !b.closest('aside') && /Onayla ve Dinle|Confirm/i.test((b.innerText||'').trim()))`, 250);
              }
            },
            {
              atMs: 3400,
              run: async () => {
                const pt = await cdp.eval(`window.__nv.rectOf("document.querySelector('canvas')")`);
                if (pt?.ok) await cdp.eval(`window.__nv.moveTo(${pt.x}, ${pt.y})`);
              }
            },
            {
              atMs: 6500,
              run: async () => {
                await moveAndClick(`Array.from(document.querySelectorAll('button')).find(b => b.offsetParent && !b.closest('aside') && /^1x$|^1\\.5x$/i.test((b.innerText||'').trim()))`, 350);
              }
            }
          ]);
        }
      },
      {
        id: "05_access_report",
        navigateUrl: "/?tab=raporlar-ses-kaydi-erisim-dinleme",
        tr: {
          step: "Adım 4/5 • Yeni Santral Raporu: Ses Kaydı Erişim & Dinleme",
          subtitle: "Kim, ne zaman, hangi IP adresinden hangi kaydı dinledi veya indirdi — tamamı burada raporlanır.",
          text: "Şimdi sol menüden Ses Kaydı Erişim ve Dinleme Raporuna geçelim. Hangi kullanıcının, hangi IP adresinden, hangi çağrı kaydını dinlediği veya indirdiği burada anlık olarak raporlanır."
        },
        en: {
          step: "Step 4/5 • PBX Report: Recording Access & Playback Audit",
          subtitle: "Track who listened to or downloaded any call recording, complete with timestamp, IP address, and user summary.",
          text: "Now let's open the Recording Access and Playback Report. Every playback and download event is recorded here in real time, including the user, IP address, call ID, and compliance reason."
        },
        async run({ cdp, recordFor, moveAndClick, durMs, padMs, loc }) {
          await cdp.eval(`
            window.__nv.cursorVisible(true);
            window.__nv.moveTo(120, 560);
            window.__nv.step(${JSON.stringify(loc.step)});
            window.__nv.sub(${JSON.stringify(loc.subtitle)});
          `);
          await recordFor(durMs + padMs, [
            {
              atMs: 2600,
              run: async () => {
                await cdp.eval(`window.__nv.moveTo(640, 445)`);
              }
            },
            {
              atMs: 6200,
              run: async () => {
                await moveAndClick(`Array.from(document.querySelectorAll('main button')).find(b => b.offsetParent && /Kullanıcı Bazlı Özet|User Summary/i.test((b.innerText||'').trim()))`, 450);
              }
            },
            {
              atMs: 9600,
              run: async () => {
                await moveAndClick(`Array.from(document.querySelectorAll('main button')).find(b => b.offsetParent && /Erişim Kayıtları|Access Logs/i.test((b.innerText||'').trim()))`, 350);
              }
            }
          ]);
        }
      },
      {
        id: "06_charts_outro",
        tr: {
          step: "Adım 5/5 • Grafik Görünümü & Excel Dışa Aktarım",
          subtitle: "Grafik görünümüyle erişim trendlerini inceleyebilir, tek tıkla Excel raporu indirebilirsiniz.",
          text: "Sağ üstteki Grafik butonuyla dinleme ve indirme dağılımını, en çok erişen kullanıcıları ve günlük trendi görebilir, tek tıkla Excel olarak dışa aktarabilirsiniz. İzlediğiniz için teşekkürler."
        },
        en: {
          step: "Step 5/5 • Visual Analytics & One-Click Excel Export",
          subtitle: "Switch to chart view to monitor daily access trends and export audit logs to Excel in one click.",
          text: "Use the Chart button at the top right to review playback and download distributions, top users, and daily trends, or export everything to Excel in a single click. Thank you for watching."
        },
        async run({ cdp, recordFor, moveAndClick, durMs, loc, cfgLang }) {
          await cdp.eval(`
            window.__nv.step(${JSON.stringify(loc.step)});
            window.__nv.sub(${JSON.stringify(loc.subtitle)});
          `);
          const scMs = durMs + 1200;
          await recordFor(scMs, [
            {
              atMs: 500,
              run: async () => {
                await moveAndClick(`Array.from(document.querySelectorAll('main button[title*="Grafik"], main button[title*="Chart"]')).find(b => b.offsetParent)`, 450);
              }
            },
            {
              atMs: 4600,
              run: async () => {
                const pt = await cdp.eval(`window.__nv.rectOf("Array.from(document.querySelectorAll('main button[title*=\\"Excel\\"], main button[title*=\\"İndir\\"], main button[title*=\\"Export\\"]')).find(b => b.offsetParent)")`);
                if (pt?.ok) await cdp.eval(`window.__nv.moveTo(${pt.x}, ${pt.y})`);
              }
            },
            {
              atMs: Math.max(6200, scMs - 3000),
              run: async () => {
                await cdp.eval(`
                  window.__nv.cursorVisible(false);
                  window.__nv.step("");
                  window.__nv.sub("");
                  window.__nv.card(true, ${JSON.stringify(cfgLang.series_pill)}, ${JSON.stringify(cfgLang.outro_title)}, ${JSON.stringify(cfgLang.outro_desc)}, ${JSON.stringify(cfgLang.footer)});
                `);
              }
            }
          ]);
        }
      }
    ]
  }
};
