import React, { useState, useEffect } from "react";
import { UserCheck, Clock, Save, CheckCircle, AlertCircle, Info } from "lucide-react";
import { getApiBaseUrl, tenantFetch } from "../../utils/apiHost";
import { useTheme } from "../../utils/theme";

export default function StickyRoutingSettings({ backendHost = "localhost:8000", userPermissions = [] }) {
  const { bg, hover, text, border, ring, lightBg, lightText, borderLight } = useTheme();
  const API_BASE = getApiBaseUrl(backendHost);

  const canWrite =
    !Array.isArray(userPermissions) ||
    userPermissions.length === 0 ||
    userPermissions.includes("sticky_routing:write") ||
    userPermissions.includes("pbx:write") ||
    userPermissions.includes("system_settings:write");

  const [stickyCfg, setStickyCfg] = useState({
    enabled: false,
    window_minutes: 60,
    match_directions: "both",
    skip_if_offline: true,
    skip_if_busy: false,
    skip_direct_did_rules: true
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    let cancelled = false;
    const loadConfig = async () => {
      setLoading(true);
      setErrorMsg("");
      try {
        const res = await tenantFetch(`${API_BASE}/api/settings/sticky-routing`);
        if (res.ok) {
          const data = await res.json().catch(() => null);
          if (!cancelled && data && data.config) {
            setStickyCfg((prev) => ({ ...prev, ...data.config }));
          }
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg("Son Görüştüğü Temsilci ayarları yüklenemedi.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    loadConfig();
    return () => {
      cancelled = true;
    };
  }, [API_BASE]);

  const handleSave = async (overrideCfg = null) => {
    if (!canWrite) return;
    const nextCfg = overrideCfg || stickyCfg;
    setSaving(true);
    setErrorMsg("");
    try {
      const res = await tenantFetch(`${API_BASE}/api/settings/sticky-routing`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...nextCfg,
          window_minutes: Math.max(1, Math.min(43200, parseInt(nextCfg.window_minutes, 10) || 60))
        })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.detail || "Ayarlar kaydedilemedi.");
      }
      const data = await res.json().catch(() => null);
      if (data?.config) setStickyCfg(data.config);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2600);
    } catch (err) {
      setErrorMsg(err?.message || "Ayarlar kaydedilirken hata oluştu.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-800 dark:text-white flex items-center gap-2">
            <UserCheck size={20} className={text} />
            <span>Son Görüştüğü Temsilciye Otomatik Bağlama (Sticky Agent)</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Aynı dış numara belirlenen süre içinde tekrar aradığında, IVR veya kuyrukta bekletmeden en son görüştüğü temsilciye otomatik yönlendirir.
          </p>
        </div>
        {savedToast && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 self-start sm:self-auto">
            <CheckCircle size={14} /> Kaydedildi
          </span>
        )}
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-2">
          <AlertCircle size={15} />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="p-10 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-center">
          <div className={`animate-spin rounded-full h-7 w-7 border-b-2 ${border}`} />
        </div>
      ) : (
        <>
          {/* Main Configuration Card */}
          <div
            className={`p-5 rounded-2xl border transition-all bg-white dark:bg-slate-900 shadow-sm space-y-5 ${
              stickyCfg.enabled ? borderLight : "border-slate-200 dark:border-slate-800"
            }`}
          >
            {/* Master Toggle Row */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div
                  className={`p-2.5 rounded-xl shrink-0 ${
                    stickyCfg.enabled ? `${lightBg} ${text}` : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                  }`}
                >
                  <UserCheck size={18} />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-slate-800 dark:text-white">
                      Otomatik Temsilci Eşleştirme
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                        stickyCfg.enabled
                          ? `${lightBg} ${lightText} border ${borderLight}`
                          : "bg-slate-200 dark:bg-slate-800 text-slate-500"
                      }`}
                    >
                      {stickyCfg.enabled ? `Aktif • ${stickyCfg.window_minutes} dk` : "Pasif"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    Aktif olduğunda tüm gelen çağrılarda arayan numaranın son görüşme geçmişi taranır ve eşleşen dahiliye doğrudan bağlanır.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={!canWrite || saving}
                onClick={() => {
                  const updated = { ...stickyCfg, enabled: !stickyCfg.enabled };
                  setStickyCfg(updated);
                  handleSave(updated);
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  stickyCfg.enabled ? bg : "bg-slate-300 dark:bg-slate-700"
                }`}
                role="switch"
                aria-checked={stickyCfg.enabled}
                title="Son Görüştüğü Temsilciye Bağlama Aç/Kapat"
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                    stickyCfg.enabled ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            {stickyCfg.enabled && (
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {/* Süre Penceresi (Dakika) */}
                  <div className="space-y-2.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <Clock size={14} className={text} />
                      <span>Geri Arama Süresi (Dakika)</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        max={43200}
                        disabled={!canWrite}
                        value={stickyCfg.window_minutes}
                        onChange={(e) =>
                          setStickyCfg((prev) => ({
                            ...prev,
                            window_minutes: Math.max(1, parseInt(e.target.value, 10) || 1)
                          }))
                        }
                        className={`w-28 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-extrabold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring} disabled:opacity-60`}
                      />
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        dakika içinde ararsa
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { m: 15, lbl: "15 dk" },
                        { m: 30, lbl: "30 dk" },
                        { m: 60, lbl: "1 Saat (60 dk)" },
                        { m: 180, lbl: "3 Saat (180 dk)" },
                        { m: 1440, lbl: "24 Saat (1440 dk)" },
                        { m: 4320, lbl: "3 Gün (4320 dk)" }
                      ].map((pr) => (
                        <button
                          key={pr.m}
                          type="button"
                          disabled={!canWrite}
                          onClick={() => setStickyCfg((prev) => ({ ...prev, window_minutes: pr.m }))}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer disabled:opacity-50 ${
                            Number(stickyCfg.window_minutes) === pr.m
                              ? `${bg} text-white border-transparent shadow-sm`
                              : "bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                          }`}
                        >
                          {pr.lbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Eşleşme Yönü & Koşullar */}
                  <div className="space-y-3.5">
                    <div>
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block mb-1.5">
                        Hangi Görüşmeler Eşleştirilsin?
                      </label>
                      <select
                        disabled={!canWrite}
                        value={stickyCfg.match_directions}
                        onChange={(e) => setStickyCfg((prev) => ({ ...prev, match_directions: e.target.value }))}
                        className={`w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring} disabled:opacity-60`}
                      >
                        <option value="both">Gelen &amp; Giden Aramalar (Önerilen — Geri Aramalar Dahil)</option>
                        <option value="inbound">Sadece Gelen Aramalar (Daha Önce Bizi Arayanlar)</option>
                        <option value="outbound">Sadece Giden Aramalar (Bizim Aradıklarımız Geri Dönerse)</option>
                      </select>
                    </div>

                    <div className="flex flex-col gap-2 text-xs text-slate-600 dark:text-slate-300">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!canWrite}
                          checked={Boolean(stickyCfg.skip_if_offline)}
                          onChange={(e) => setStickyCfg((prev) => ({ ...prev, skip_if_offline: e.target.checked }))}
                          className="rounded border-slate-300 accent-primary"
                        />
                        <span>Temsilci çevrimdışıysa atla, normal gelen kuralı / IVR çalışsın</span>
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!canWrite}
                          checked={Boolean(stickyCfg.skip_if_busy)}
                          onChange={(e) => setStickyCfg((prev) => ({ ...prev, skip_if_busy: e.target.checked }))}
                          className="rounded border-slate-300 accent-primary"
                        />
                        <span>Temsilci meşgulse atla, normal akışa yönlendir</span>
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!canWrite}
                          checked={Boolean(stickyCfg.skip_direct_did_rules)}
                          onChange={(e) =>
                            setStickyCfg((prev) => ({ ...prev, skip_direct_did_rules: e.target.checked }))
                          }
                          className="rounded border-slate-300 accent-primary"
                        />
                        <span>Direkt belirli bir dahiliye giden DID kurallarını bozma</span>
                      </label>
                    </div>
                  </div>
                </div>

                {canWrite && (
                  <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleSave()}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white ${bg} ${hover} shadow-sm transition-all cursor-pointer disabled:opacity-60`}
                    >
                      <Save size={14} />
                      <span>{saving ? "Kaydediliyor..." : "Ayarları Kaydet"}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Info Note Card */}
          <div className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 flex items-start gap-3">
            <div className={`p-2 rounded-xl shrink-0 ${lightBg} ${text}`}>
              <Info size={16} />
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1 leading-relaxed">
              <div className="font-bold text-slate-800 dark:text-white">Nasıl Çalışır?</div>
              <p>
                Bu ayar sistem genelinde geçerlidir. Dışarıdan bir çağrı geldiğinde önce son görüşme kaydı (CDR) kontrol edilir; belirlediğiniz dakika penceresinde görüşülmüş uygun bir dahili varsa müşteri IVR menüsüne girmeden doğrudan o temsilciye bağlanır. Eşleşme yoksa veya temsilci müsait değilse normal <strong>Gelen Arama Kuralları</strong> ve <strong>Arama Akışı</strong> devreye girer.
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
