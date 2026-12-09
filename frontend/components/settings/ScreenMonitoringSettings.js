import React, { useState, useEffect, useCallback } from "react";
import {
  Monitor,
  Camera,
  Video,
  ShieldCheck,
  HardDrive,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  Film,
  Image as ImageIcon,
  Save,
} from "lucide-react";
import { useTheme } from "../../utils/theme";
import { getApiBaseUrl } from "../../utils/apiHost";
import ConfirmDeleteModal from "../dashboard/ConfirmDeleteModal";

function formatShortTs(iso) {
  if (!iso) return "";
  try {
    const s = String(iso).endsWith("Z") ? iso : `${iso}Z`;
    return new Date(s).toLocaleString("tr-TR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch (e) {
    return "";
  }
}

export default function ScreenMonitoringSettings({
  backendHost = "localhost:8000",
  canWrite = true,
  canDelete = true,
}) {
  const { bg, hover, text, lightBg, borderLight } = useTheme();
  const API_BASE = getApiBaseUrl(backendHost);

  const [settings, setSettings] = useState(null);
  const [storage, setStorage] = useState({ total_files: 0, screenshot_count: 0, video_count: 0, total_size_mb: 0 });
  const [captures, setCaptures] = useState([]);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const buildHeaders = useCallback(() => {
    const uid =
      (typeof window !== "undefined" &&
        (sessionStorage.getItem("current_user_id") || localStorage.getItem("current_user_id"))) ||
      "admin";
    const tenantId =
      (typeof window !== "undefined" && (localStorage.getItem("active_tenant_id") || localStorage.getItem("selected_tenant_id"))) || "tenant-default";
    return {
      "Content-Type": "application/json",
      "X-User-ID": String(uid),
      "X-User-Role": "admin",
      "X-Tenant-ID": String(tenantId),
    };
  }, []);

  const showToast = (msg, tone = "ok") => {
    setToast({ msg, tone });
    setTimeout(() => setToast(null), 3500);
  };

  const loadAll = useCallback(async () => {
    try {
      const [sRes, cRes] = await Promise.all([
        fetch(`${API_BASE}/api/supervisor/screen/settings`, { headers: buildHeaders() }),
        fetch(`${API_BASE}/api/supervisor/screen/captures?limit=24`, { headers: buildHeaders() }),
      ]);
      if (sRes.ok) {
        const d = await sRes.json();
        if (d?.settings) setSettings(d.settings);
        if (d?.storage) setStorage(d.storage);
      }
      if (cRes.ok) {
        const c = await cRes.json();
        setCaptures(Array.isArray(c.items) ? c.items : []);
      }
    } catch (e) {}
  }, [API_BASE, buildHeaders]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSave = async () => {
    if (!settings || !canWrite) return;
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE}/api/supervisor/screen/settings`, {
        method: "POST",
        headers: buildHeaders(),
        body: JSON.stringify(settings),
      });
      if (res.ok) {
        const d = await res.json();
        if (d?.settings) setSettings(d.settings);
        showToast("Ekran izleme ve kayıt ayarları kaydedildi.");
      } else {
        showToast("Ayarlar kaydedilemedi.", "error");
      }
    } catch (e) {
      showToast("Sunucu iletişim hatası.", "error");
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteCapture = async () => {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`${API_BASE}/api/supervisor/screen/captures/${deleteTarget.id}`, {
        method: "DELETE",
        headers: buildHeaders(),
      });
      if (res.ok) {
        showToast("Ekran kaydı silindi.");
        setDeleteTarget(null);
        loadAll();
      }
    } catch (e) {
      showToast("Silme işlemi başarısız.", "error");
    }
  };

  if (!settings) {
    return (
      <div className="p-8 text-center text-xs text-slate-400">
        Ekran izleme ayarları yükleniyor...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`fixed top-20 right-6 z-[180] px-4 py-3 rounded-xl shadow-xl border text-xs font-bold flex items-center gap-2 ${
            toast.tone === "error"
              ? "bg-rose-600 text-white border-rose-500"
              : "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-700"
          }`}
        >
          {toast.tone === "error" ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} className="text-emerald-400 dark:text-emerald-600" />}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center border ${lightBg} ${borderLight} ${text}`}>
            <Monitor size={20} />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Canlı Ekran İzleme & Otomatik Ekran Kaydı
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Temsilci girişinde tek seferlik onay, süpervizör canlı izleme, otomatik ekran görüntüsü ve düşük FPS video kayıt politikaları.
            </p>
          </div>
        </div>

        {canWrite && (
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold text-white transition flex items-center gap-1.5 ${bg} ${hover} disabled:opacity-50`}
          >
            <Save size={14} />
            {saving ? "Kaydediliyor..." : "Ayarları Kaydet"}
          </button>
        )}
      </div>

      {/* Storage Overview */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Toplam Kayıt", val: storage.total_files, icon: HardDrive },
          { label: "Ekran Görüntüsü", val: storage.screenshot_count, icon: Camera },
          { label: "Video Kaydı", val: storage.video_count, icon: Video },
          { label: "Disk Kullanımı", val: `${storage.total_size_mb} MB`, icon: HardDrive },
        ].map((card, i) => {
          const Icon = card.icon;
          return (
            <div key={i} className="p-4 rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[11px] font-bold">{card.label}</span>
                <Icon size={14} className={text} />
              </div>
              <p className="text-xl font-black text-slate-900 dark:text-white mt-1">{card.val}</p>
            </div>
          );
        })}
      </div>

      {/* Main Policy Cards */}
      <div className="bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {/* Master Enable */}
          <label className="flex items-start justify-between gap-3 p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 cursor-pointer">
            <div>
              <p className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Monitor size={14} className={text} />
                Canlı Ekran İzleme & Kayıt Sistemi Aktif
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Açıldığında süpervizörler Wallboard üzerinden yetkili oldukları temsilcilerin ekranlarını canlı izleyebilir (0 disk yükü).
              </p>
            </div>
            <input
              type="checkbox"
              disabled={!canWrite}
              checked={Boolean(settings.enabled)}
              onChange={(e) => setSettings({ ...settings, enabled: e.target.checked })}
              className="mt-1 h-4 w-4"
            />
          </label>

          {/* One-Time Login Consent */}
          <label className="flex items-start justify-between gap-3 p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 cursor-pointer">
            <div>
              <p className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldCheck size={14} className={text} />
                Girişte Tek Seferlik Vardiya Onayı İste
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Temsilci ilk girişte tek seferlik izin verir; ardından vardiya boyunca tekrar onay sormadan süpervizör anında izleyebilir.
              </p>
            </div>
            <input
              type="checkbox"
              disabled={!canWrite}
              checked={Boolean(settings.require_login_consent)}
              onChange={(e) => setSettings({ ...settings, require_login_consent: e.target.checked })}
              className="mt-1 h-4 w-4"
            />
          </label>

          {/* Auto Screenshot Toggle */}
          <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <div>
                <p className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Camera size={14} className={text} />
                  Otomatik Ekran Görüntüsü Al ve Rapora Ekle
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Sıkıştırılmış WebP kareler (~40–70 KB) alır ve ilgili çağrı / kalite triyaj kaydına otomatik ekler.
                </p>
              </div>
              <input
                type="checkbox"
                disabled={!canWrite}
                checked={Boolean(settings.auto_screenshot_enabled)}
                onChange={(e) => setSettings({ ...settings, auto_screenshot_enabled: e.target.checked })}
                className="mt-1 h-4 w-4"
              />
            </label>
            {settings.auto_screenshot_enabled && (
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Çekim Aralığı (sn)</span>
                <select
                  disabled={!canWrite}
                  value={settings.auto_screenshot_interval_sec || 30}
                  onChange={(e) => setSettings({ ...settings, auto_screenshot_interval_sec: parseInt(e.target.value, 10) })}
                  className="px-2.5 py-1 rounded-lg text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                >
                  <option value={15}>Her 15 sn (~0,3 MB/dk)</option>
                  <option value={30}>Her 30 sn (~0,15 MB/dk)</option>
                  <option value={60}>Her 60 sn (~0,08 MB/dk)</option>
                  <option value={120}>Her 2 dk (~0,04 MB/dk)</option>
                </select>
              </div>
            )}
          </div>

          {/* Auto Video Toggle */}
          <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <div>
                <p className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Video size={14} className={text} />
                  Otomatik Video Kaydı Al (Düşük FPS WebM)
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Çağrı süresince 1–3 FPS sıkıştırılmış WebM ekran videosu (~0,9–1,5 MB/dk) kaydeder ve rapora bağlar.
                </p>
              </div>
              <input
                type="checkbox"
                disabled={!canWrite}
                checked={Boolean(settings.auto_video_enabled)}
                onChange={(e) => setSettings({ ...settings, auto_video_enabled: e.target.checked })}
                className="mt-1 h-4 w-4"
              />
            </label>
            {settings.auto_video_enabled && (
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
                <div>
                  <span className="text-[10px] font-bold text-slate-500 block mb-1">Kare Hızı (FPS)</span>
                  <select
                    disabled={!canWrite}
                    value={settings.auto_video_fps || 2}
                    onChange={(e) => setSettings({ ...settings, auto_video_fps: parseInt(e.target.value, 10) })}
                    className="w-full px-2 py-1 rounded-lg text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  >
                    <option value={1}>1 FPS (En hafif)</option>
                    <option value={2}>2 FPS (Önerilen)</option>
                    <option value={3}>3 FPS (Akıcı CRM)</option>
                  </select>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-500 block mb-1">Bit Hızı (kbps)</span>
                  <select
                    disabled={!canWrite}
                    value={settings.auto_video_bitrate_kbps || 200}
                    onChange={(e) => setSettings({ ...settings, auto_video_bitrate_kbps: parseInt(e.target.value, 10) })}
                    className="w-full px-2 py-1 rounded-lg text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  >
                    <option value={120}>120 kbps (~0,9 MB/dk)</option>
                    <option value={200}>200 kbps (~1,5 MB/dk)</option>
                    <option value={350}>350 kbps (~2,6 MB/dk)</option>
                  </select>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Retention & Scope Options */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 cursor-pointer">
            <div>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100">Sadece Aktif Çağrı Sırasında Kaydet</p>
              <p className="text-[11px] text-slate-500">Temsilci boştayken otomatik görüntü/video almaz, disk tasarrufu sağlar.</p>
            </div>
            <input
              type="checkbox"
              disabled={!canWrite}
              checked={Boolean(settings.capture_only_during_call)}
              onChange={(e) => setSettings({ ...settings, capture_only_during_call: e.target.checked })}
              className="h-4 w-4"
            />
          </label>

          <div className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
            <div>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100">Otomatik Saklama Süresi</p>
              <p className="text-[11px] text-slate-500">Süresi dolan ekran görüntüleri/videolar otomatik temizlenir.</p>
            </div>
            <select
              disabled={!canWrite}
              value={settings.retention_days || 15}
              onChange={(e) => setSettings({ ...settings, retention_days: parseInt(e.target.value, 10) })}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
            >
              <option value={7}>7 Gün</option>
              <option value={15}>15 Gün</option>
              <option value={30}>30 Gün</option>
              <option value={90}>90 Gün</option>
            </select>
          </div>
        </div>
      </div>

      {/* Recent Captures Gallery */}
      <div className="bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 space-y-3.5">
        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
          Son Alınan Ekran Görüntüleri & Videolar ({captures.length})
        </h3>
        {captures.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-6">Henüz kaydedilmiş ekran görüntüsü veya video yok.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {captures.map((cap) => (
              <div
                key={cap.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 overflow-hidden flex flex-col"
              >
                <div className="aspect-video bg-slate-900 flex items-center justify-center overflow-hidden">
                  {cap.capture_type === "video" ? (
                    <video controls src={`${API_BASE}${cap.media_url}`} className="w-full h-full object-contain" />
                  ) : (
                    <a href={`${API_BASE}${cap.media_url}`} target="_blank" rel="noreferrer" className="w-full h-full block">
                      <img src={`${API_BASE}${cap.media_url}`} alt="Ekran Kaydı" className="w-full h-full object-cover" />
                    </a>
                  )}
                </div>
                <div className="p-3 space-y-1 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-slate-800 dark:text-slate-100 truncate flex items-center gap-1">
                      {cap.capture_type === "video" ? <Film size={12} /> : <ImageIcon size={12} />}
                      {cap.agent_name || `Dahili ${cap.agent_ext}`}
                    </span>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(cap)}
                        title="Kaydı Sil"
                        className="text-slate-400 hover:text-rose-500 transition"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-500">
                    {cap.source === "auto" ? "Otomatik" : "Manuel"} · {(cap.file_size_bytes / 1024).toFixed(0)} KB · {formatShortTs(cap.created_at)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        title="Ekran Kaydını Sil"
        message="Bu ekran görüntüsü/video kaydı diskten ve raporlardan kalıcı olarak silinecektir. Devam etmek istiyor musunuz?"
        onConfirm={confirmDeleteCapture}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
