/**
 * Nornia Dokümantasyon Portalı — Eğitim Videoları Kataloğu (TR & EN)
 * -------------------------------------------------------------------
 * MP4 dosyaları Git'e dahil edilmez; panel sunucusunda
 * `/var/www/nornia-docs/videos/{tr,en}/<slug>.mp4` dizininden statik olarak sunulur.
 * `scripts/portals/generate_training_videos.mjs` tarafından otomatik güncellenir.
 */

export const TRAINING_VIDEOS = {
  "rapor-ses-kaydi-erisim": {
    "slug": "rapor-ses-kaydi-erisim",
    "poster": "/screenshots/rapor-ses-kaydi-erisim.png",
    "tr": {
      "src": "/videos/tr/rapor-ses-kaydi-erisim.mp4",
      "downloadName": "nornia-kvkk-ses-kaydi-erisim-raporu-tr.mp4",
      "title": "KVKK Ses Kaydı Dinleme Onayı ve Erişim Raporu",
      "description": "Ses kayıtlarına kontrollü erişim, zorunlu KVKK onay penceresi, Stüdyo Dalga Oynatıcısı ve anlık denetim raporlaması.",
      "duration": "1 dk 14 sn",
      "sizeMb": "3.6 MB",
      "voice": "tr-TR-EmelNeural"
    },
    "en": {
      "src": "/videos/en/rapor-ses-kaydi-erisim.mp4",
      "downloadName": "nornia-recording-access-consent-report-en.mp4",
      "title": "Recording Access Consent & Audit Report",
      "description": "Mandatory compliance consent modal before playback, Studio Waveform Player, and real-time recording access audit reporting.",
      "duration": "1 min 9 sec",
      "sizeMb": "3.2 MB",
      "voice": "en-US-JennyNeural"
    }
  },
  "rapor-ses-kayitlari": {
    "aliasOf": "rapor-ses-kaydi-erisim"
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
