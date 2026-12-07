import React, { useState, useEffect, useCallback } from "react";
import {
  BellRing,
  Save,
  Volume2,
  CheckCircle,
  AlertTriangle,
  Sparkles,
  PhoneIncoming,
  Star,
  Headphones,
  ShieldAlert,
  Phone,
  Info,
} from "lucide-react";
import { useTheme } from "../../utils/theme";
import { tenantFetch, getApiBaseUrl } from "../../utils/apiHost";

const PROFILE_META = {
  internal: {
    icon: Phone,
    badgeCls: "bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/60",
  },
  external: {
    icon: PhoneIncoming,
    badgeCls: "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60",
  },
  vip: {
    icon: Star,
    badgeCls: "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60",
  },
  queue: {
    icon: Headphones,
    badgeCls: "bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800/60",
  },
  urgent: {
    icon: ShieldAlert,
    badgeCls: "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60",
  },
};

const BELLCORE_OPTIONS = [
  { id: "dr1", label: "Bellcore-dr1 (Standart Uzun Çalma)" },
  { id: "dr2", label: "Bellcore-dr2 (Kısa Çift Çalma — İç Hat)" },
  { id: "dr3", label: "Bellcore-dr3 (Üçlü Melodik — VIP)" },
  { id: "dr4", label: "Bellcore-dr4 (Kısa-Uzun-Kısa — Kuyruk)" },
  { id: "dr5", label: "Bellcore-dr5 (Hızlı Uyarı — Acil)" },
];

const RINGER_OPTIONS = Array.from({ length: 8 }, (_, idx) => ({
  value: idx + 1,
  label: `Zil ${idx + 1} (Ring${idx + 1}.wav)`,
}));

function playProfilePreviewTone(profileId) {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const beep = (freq, start, dur, vol = 0.08, type = "sine") => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(0.001, now + start);
      gain.gain.exponentialRampToValueAtTime(vol, now + start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    };

    if (profileId === "internal") {
      beep(660, 0.0, 0.14);
      beep(660, 0.2, 0.14);
    } else if (profileId === "vip") {
      beep(587.3, 0.0, 0.14);
      beep(784.0, 0.16, 0.14);
      beep(1046.5, 0.32, 0.22);
    } else if (profileId === "queue") {
      beep(523.2, 0.0, 0.11);
      beep(659.2, 0.14, 0.11);
      beep(523.2, 0.28, 0.16);
    } else if (profileId === "urgent") {
      beep(920, 0.0, 0.1, 0.09, "triangle");
      beep(740, 0.13, 0.1, 0.09, "triangle");
      beep(920, 0.26, 0.1, 0.09, "triangle");
      beep(740, 0.39, 0.14, 0.09, "triangle");
    } else {
      beep(440, 0.0, 0.36);
      beep(480, 0.0, 0.36, 0.05);
    }

    setTimeout(() => {
      try {
        ctx.close();
      } catch (e) {}
    }, 900);
  } catch (e) {}
}

export default function DistinctiveRingSettingsPanel({
  backendHost = "localhost:8000",
  userPermissions = ["*"],
}) {
  const { bg, hover, text, border, ring, lightBg, borderLight } = useTheme();
  const canWrite =
    !Array.isArray(userPermissions) ||
    userPermissions.includes("*") ||
    userPermissions.includes("distinctive_ring:write") ||
    userPermissions.includes("pbx:write");

  const apiBase = getApiBaseUrl(backendHost);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [config, setConfig] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((type, msg) => {
    setToast({ type, msg });
    setTimeout(() => setToast((prev) => (prev?.msg === msg ? null : prev)), 3600);
  }, []);

  const loadConfig = useCallback(async () => {
    try {
      const res = await tenantFetch(`${apiBase}/api/settings/distinctive-ring`);
      if (res.ok) {
        const d = await res.json();
        setConfig(d);
      }
    } catch (e) {
      console.error("Distinctive ring ayarları yüklenemedi:", e);
    } finally {
      setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const updateProfileField = (pid, field, value) => {
    if (!canWrite) return;
    setConfig((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        profiles: {
          ...(prev.profiles || {}),
          [pid]: {
            ...(prev.profiles?.[pid] || {}),
            [field]: value,
          },
        },
      };
    });
  };

  const handleSave = async () => {
    if (!canWrite || !config) return;
    setSaving(true);
    try {
      const res = await tenantFetch(`${apiBase}/api/settings/distinctive-ring`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      if (res.ok) {
        const d = await res.json();
        if (d.distinctive_ring) setConfig(d.distinctive_ring);
        showToast("success", "Zil profilleri kaydedildi ve dialplan/provizyon ile senkronize edildi.");
      } else {
        showToast("error", "Ayarlar kaydedilemedi.");
      }
    } catch (e) {
      showToast("error", "Sunucu bağlantı hatası oluştu.");
    } finally {
      setSaving(false);
    }
  };

  if (loading || !config) {
    return (
      <div className="flex justify-center items-center p-12">
        <div className={`animate-spin rounded-full h-8 w-8 border-b-2 ${border}`} />
      </div>
    );
  }

  const profileOrder = ["internal", "external", "vip", "queue", "urgent"];

  return (
    <div className="space-y-6 w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <div className="flex items-start gap-3.5">
          <div className={`h-11 w-11 rounded-2xl ${lightBg} ${text} border ${borderLight} flex items-center justify-center shrink-0`}>
            <BellRing size={20} />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              Zil Sesi Profilleri (Distinctive Ringtone / Alert-Info)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              İç hat, dış hat, VIP, kuyruk ve acil çağrılar için telefonların farklı zil sesiyle çalmasını tek merkezden yönetin.
            </p>
          </div>
        </div>

        {canWrite && (
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className={`px-4 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-2 shadow-sm transition cursor-pointer disabled:opacity-50 shrink-0 ${bg} ${hover}`}
          >
            <Save size={14} />
            <span>{saving ? "Kaydediliyor..." : "Ayarları Kaydet"}</span>
          </button>
        )}
      </div>

      {toast && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center gap-2 animate-in fade-in slide-in-from-top-2 ${
            toast.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
              : "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300"
          }`}
        >
          {toast.type === "success" ? <CheckCircle size={15} /> : <AlertTriangle size={15} />}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Global Switches */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <label className={`p-4 rounded-2xl border cursor-pointer transition-all flex items-start justify-between gap-3 ${config.enabled ? `${lightBg} ${borderLight}` : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"}`}>
          <div>
            <div className="text-xs font-extrabold text-slate-900 dark:text-white">Kaynağa Göre Zil Sesi (Aktif)</div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              Açıldığında SIP INVITE paketlerine `Alert-Info` ve `X-Nornia-Ring-Profile` başlığı eklenir.
            </p>
          </div>
          <input
            type="checkbox"
            disabled={!canWrite}
            checked={Boolean(config.enabled)}
            onChange={(e) => setConfig((prev) => ({ ...prev, enabled: e.target.checked }))}
            className="mt-1 h-4 w-4 rounded border-slate-300 cursor-pointer shrink-0"
          />
        </label>

        <label className={`p-4 rounded-2xl border cursor-pointer transition-all flex items-start justify-between gap-3 ${config.auto_internal_external ? `${lightBg} ${borderLight}` : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"}`}>
          <div>
            <div className="text-xs font-extrabold text-slate-900 dark:text-white">Otomatik İç Hat / Dış Hat Ayrımı</div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              Özel kural yoksa şirket içi dahili aramalar kısa, dış müşteri aramaları normal zil çalar.
            </p>
          </div>
          <input
            type="checkbox"
            disabled={!canWrite || !config.enabled}
            checked={config.auto_internal_external !== false}
            onChange={(e) => setConfig((prev) => ({ ...prev, auto_internal_external: e.target.checked }))}
            className="mt-1 h-4 w-4 rounded border-slate-300 cursor-pointer shrink-0"
          />
        </label>

        <label className={`p-4 rounded-2xl border cursor-pointer transition-all flex items-start justify-between gap-3 ${config.vip_contacts_enabled ? `${lightBg} ${borderLight}` : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"}`}>
          <div>
            <div className="text-xs font-extrabold text-slate-900 dark:text-white">VIP Rehber Kişisi Algılama</div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              Rehberde VIP olarak işaretli numaralar aradığında otomatik olarak VIP zil profili çalar.
            </p>
          </div>
          <input
            type="checkbox"
            disabled={!canWrite || !config.enabled}
            checked={config.vip_contacts_enabled !== false}
            onChange={(e) => setConfig((prev) => ({ ...prev, vip_contacts_enabled: e.target.checked }))}
            className="mt-1 h-4 w-4 rounded border-slate-300 cursor-pointer shrink-0"
          />
        </label>
      </div>

      {/* 5 Ring Profiles */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles size={15} className={text} />
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Kurumsal Zil Profilleri (5 Hazır Profil)
            </h3>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Yealink • Fanvil • Grandstream • Cisco • WebPhone / Runa
          </span>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
          {profileOrder.map((pid) => {
            const p = config.profiles?.[pid];
            if (!p) return null;
            const meta = PROFILE_META[pid] || PROFILE_META.external;
            const IconComp = meta.icon;
            return (
              <div
                key={pid}
                className={`p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition ${
                  !config.enabled || !p.enabled ? "opacity-60" : ""
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0 lg:w-[34%]">
                  <div className={`h-10 w-10 rounded-xl border flex items-center justify-center shrink-0 ${meta.badgeCls}`}>
                    <IconComp size={18} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white">{p.label}</span>
                      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                        info={p.alert_token}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                      {p.description}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 lg:justify-end flex-1">
                  {/* Yealink / Fanvil / Grandstream Ringer */}
                  <div className="min-w-[165px]">
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                      Yealink / Fanvil / GS Zili
                    </label>
                    <select
                      disabled={!canWrite || !config.enabled || !p.enabled}
                      value={p.ringer_index || 1}
                      onChange={(e) => updateProfileField(pid, "ringer_index", Number(e.target.value))}
                      className={`w-full px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                    >
                      {RINGER_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Cisco Bellcore Cadence */}
                  <div className="min-w-[215px]">
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                      Cisco Bellcore Kalıbı
                    </label>
                    <select
                      disabled={!canWrite || !config.enabled || !p.enabled}
                      value={p.bellcore || "dr1"}
                      onChange={(e) => updateProfileField(pid, "bellcore", e.target.value)}
                      className={`w-full px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                    >
                      {BELLCORE_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Preview Tone Button */}
                  <div className="pt-4">
                    <button
                      type="button"
                      onClick={() => playProfilePreviewTone(pid)}
                      title="WebPhone / Runa Zil Önizlemesini Dinle"
                      className={`px-3 py-1.5 rounded-xl border ${borderLight} ${lightBg} ${text} text-xs font-bold flex items-center gap-1.5 hover:opacity-90 transition cursor-pointer`}
                    >
                      <Volume2 size={14} />
                      <span>Dinle</span>
                    </button>
                  </div>

                  {/* Active Toggle */}
                  <div className="pt-4 pl-1">
                    <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!canWrite || !config.enabled}
                        checked={p.enabled !== false}
                        onChange={(e) => updateProfileField(pid, "enabled", e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 cursor-pointer"
                      />
                      <span>Aktif</span>
                    </label>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* How to assign info card */}
      <div className="p-4 rounded-2xl bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-300">
        <Info size={16} className={`${text} shrink-0 mt-0.5`} />
        <div className="space-y-1 leading-relaxed">
          <div>
            <strong>Nerelerde Kullanılır?</strong> Bu özelliği açtıktan sonra <strong>Gelen Arama Kuralları</strong> (DID bazlı), <strong>ACD Kuyruklar</strong> ve <strong>Çalma Grupları</strong> düzenleme ekranlarındaki <em>"Zil Sesi Profili"</em> alanından istediğiniz profili seçebilirsiniz.
          </div>
          <div>
            <strong>Masa Telefonu Eşitleme:</strong> Kaydettiğinizde Yealink (`distinctive_ring_tones`), Fanvil (`Alert Info`), Grandstream (`P1488–P1497`) oto-provizyon şablonları otomatik güncellenir; Cisco cihazlar `Bellcore-dr1..dr5` kalıplarını ek ayar gerektirmeden anında uygular.
          </div>
        </div>
      </div>
    </div>
  );
}
