import React, { useState, useEffect } from "react";
import { Shield, ShieldCheck, ShieldAlert, Key, Clock, Check, AlertTriangle, RefreshCw, Copy, Activity, User, PhoneCall, Cpu, Building2, HardDrive, BellRing, Headset, Globe } from "lucide-react";
import { useTheme } from "../../utils/theme";
import { getApiBaseUrl } from "../../utils/apiHost";
import {
  hasCallCenterModule,
  hasAIModule,
  hasOmnichannelModule,
  isFeatureAllowedByLicense
} from "../../utils/packageCapabilities";

export default function LicenseSettingsPanel({ backendHost }) {
  const { bg, hover, text, border, ring, lightBg, lightText, borderLight } = useTheme();
  const [licenseStatus, setLicenseStatus] = useState(null);
  const [inputKey, setInputKey] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [copied, setCopied] = useState(false);
  const [hwCopied, setHwCopied] = useState(false);
  const [sysSnCopied, setSysSnCopied] = useState(false);
  const [tenantSnCopied, setTenantSnCopied] = useState(false);

  const API_BASE = getApiBaseUrl(backendHost);

  useEffect(() => {
    fetchLicenseStatus();
  }, [backendHost]);

  const fetchLicenseStatus = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/settings/license/status`);
      if (res.ok) {
        const data = await res.json();
        setLicenseStatus(data);
        if (data.license_key) {
          setInputKey(data.license_key);
        }
      }
    } catch (e) {
      console.error("Failed to load license status:", e);
    }
  };

  const handleRenew = async (e) => {
    e.preventDefault();
    if (!inputKey.trim()) {
      setErrorMsg("Lütfen bir lisans anahtarı giriniz.");
      return;
    }

    setLoading(true);
    setErrorMsg("");
    setSuccessMsg("");

    try {
      const activeTenantId = licenseStatus?.tenant_id || "tenant-default";
      const apiUrl = API_BASE ? `${API_BASE}/api/tenant/license/renew` : "/api/tenant/license/renew";
      const res = await fetch(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenant_id: activeTenantId,
          license_key: inputKey.trim()
        })
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.detail || data.message || "Lisans doğrulama başarısız oldu.");
      }

      setSuccessMsg(data.message || "Lisansınız başarıyla yenilendi ve kotalar güncellendi!");
      fetchLicenseStatus();
    } catch (err) {
      setErrorMsg(err.message || "Bir hata oluştu.");
    } finally {
      setLoading(false);
    }
  };

  const handleCopyKey = () => {
    if (licenseStatus?.license_key) {
      navigator.clipboard.writeText(licenseStatus.license_key);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleCopyHwId = () => {
    if (licenseStatus?.server_hardware_id) {
      navigator.clipboard.writeText(licenseStatus.server_hardware_id);
      setHwCopied(true);
      setTimeout(() => setHwCopied(false), 2000);
    }
  };

  const handleCopySysSn = () => {
    if (licenseStatus?.system_serial_number) {
      navigator.clipboard.writeText(licenseStatus.system_serial_number);
      setSysSnCopied(true);
      setTimeout(() => setSysSnCopied(false), 2000);
    }
  };

  const handleCopyTenantSn = () => {
    const tSn = licenseStatus?.tenant_serial_number || licenseStatus?.serial_number;
    if (tSn) {
      navigator.clipboard.writeText(tSn);
      setTenantSnCopied(true);
      setTimeout(() => setTenantSnCopied(false), 2000);
    }
  };

  const handlePasteClipboard = async () => {
    try {
      const clipText = await navigator.clipboard.readText();
      if (clipText) setInputKey(clipText.trim());
    } catch (e) {
      console.error("Clipboard paste error:", e);
    }
  };

  const isExpired = licenseStatus && (!licenseStatus.valid || licenseStatus.status === "passive");

  return (
    <div className="w-full space-y-6">
      
      {/* Header Banner */}
      <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`flex items-center justify-center w-12 h-12 rounded-2xl ${isExpired ? "bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400" : "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400"}`}>
              {isExpired ? <ShieldAlert size={26} /> : <ShieldCheck size={26} />}
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                Sistem Lisans & Donanım Yönetimi
              </h3>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Lisans anahtarı doğrulama, süre uzatma ve donanım kimliği kontrol alanı
              </p>
            </div>
          </div>

          {licenseStatus && (
            <div className="flex items-center gap-2">
              <span className={`px-3 py-1 rounded-xl text-xs font-extrabold border ${isExpired ? "bg-rose-50 dark:bg-rose-950/40 text-rose-600 border-rose-200" : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 border-emerald-200"}`}>
                {isExpired ? "⚠️ Lisans Pasif / Süresi Doldu" : "✅ Lisans Aktif & Geçerli"}
              </span>
            </div>
          )}
        </div>

        {/* Sistem Seri No, Tenant Seri No & Sunucu Donanım ID Kartları */}
        {licenseStatus && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* 1. Sistem (Sunucu) Seri Numarası */}
            <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 rounded-2xl flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider">
                  Sistem (Sunucu) Seri Numarası
                </div>
                <div className="text-xs sm:text-sm font-mono font-extrabold text-slate-800 dark:text-slate-200 mt-0.5 truncate">
                  {licenseStatus.system_serial_number || "SN-SRV-2026-..."}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopySysSn}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-all flex items-center gap-1 shrink-0 cursor-pointer ${
                  sysSnCopied
                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
                    : "bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700"
                }`}
              >
                {sysSnCopied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                <span>{sysSnCopied ? "Kopyalandı" : "Kopyala"}</span>
              </button>
            </div>

            {/* 2. Aktif Müşteri (Tenant) Seri Numarası */}
            <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 rounded-2xl flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider">
                  Tenant Seri Numarası ({licenseStatus.tenant_code || "default"})
                </div>
                <div className={`text-xs sm:text-sm font-mono font-extrabold ${text} mt-0.5 truncate`}>
                  {licenseStatus.tenant_serial_number || licenseStatus.serial_number || "SN-TNT-2026-..."}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyTenantSn}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-all flex items-center gap-1 shrink-0 cursor-pointer ${
                  tenantSnCopied
                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
                    : "bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700"
                }`}
              >
                {tenantSnCopied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                <span>{tenantSnCopied ? "Kopyalandı" : "Kopyala"}</span>
              </button>
            </div>

            {/* 3. Sunucu Donanım Kimliği (Hardware ID) */}
            <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 rounded-2xl flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider">
                  Sunucu Donanım Kimliği (Hardware ID)
                </div>
                <div className="text-xs sm:text-sm font-mono font-extrabold text-slate-800 dark:text-slate-200 mt-0.5 truncate">
                  {licenseStatus.server_hardware_id || "-"}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyHwId}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-all flex items-center gap-1 shrink-0 cursor-pointer ${
                  hwCopied
                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
                    : "bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700"
                }`}
              >
                {hwCopied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                <span>{hwCopied ? "Kopyalandı" : "Kopyala"}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main License Key Input Box (Always Visible) */}
      <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Key size={18} className="text-rose-500" />
            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Lisans Anahtarı Yükle / Güncelle (Offline & Online Key)
            </h4>
          </div>

          <button
            type="button"
            onClick={handlePasteClipboard}
            className="text-xs font-extrabold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 px-3 py-1.5 rounded-xl hover:bg-rose-100 transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <span>📋 Panodan Yapıştır</span>
          </button>
        </div>

        <form onSubmit={handleRenew} className="space-y-4">
          <div>
            <textarea
              rows={4}
              value={inputKey}
              onChange={(e) => setInputKey(e.target.value)}
              placeholder="Lisans sunucusundan kopyaladığınız AIDA-... ile başlayan imzalı lisans anahtarını buraya yapıştırınız..."
              className="w-full text-xs font-mono font-extrabold p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 text-slate-900 dark:text-white placeholder:text-slate-400 placeholder:font-sans resize-none"
            />
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-medium">
              🔑 Üretilen anahtar HMAC-SHA256 imzası ve makine donanım kilit sistemi ile korunur. Key uygulandığında kotalar anında güncellenir.
            </p>
          </div>

          {errorMsg && (
            <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 rounded-2xl text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center gap-2">
              <AlertTriangle size={16} className="shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 rounded-2xl text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
              <Check size={16} className="shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-between pt-1">
            {licenseStatus?.license_key ? (
              <button
                type="button"
                onClick={handleCopyKey}
                className="text-xs font-bold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-white flex items-center gap-1.5 cursor-pointer"
              >
                <Copy size={14} />
                <span>{copied ? "Kopyalandı!" : "Mevcut Key'i Kopyala"}</span>
              </button>
            ) : <div />}

            <button
              type="submit"
              disabled={loading}
              className={"px-6 py-3 rounded-2xl text-xs font-extrabold text-white flex items-center gap-2 shadow-lg transition-all cursor-pointer disabled:opacity-50 " + bg + " " + hover}
            >
              {loading ? (
                <>
                  <RefreshCw size={15} className="animate-spin" />
                  <span>Doğrulanıyor...</span>
                </>
              ) : (
                <>
                  <ShieldCheck size={18} />
                  <span>Lisansı Doğrula & Kotaları Güncelle</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Usage Metrics & Package-Aware Quotas */}
      {licenseStatus?.limits && licenseStatus?.usage && (() => {
        const isCcLicensed = hasCallCenterModule(licenseStatus);
        const isAiLicensed = hasAIModule(licenseStatus);
        const isOmniLicensed = hasOmnichannelModule(licenseStatus);
        const isEmergencyAlertsLicensed = isFeatureAllowedByLicense(licenseStatus, "emergency_alerts");
        const hasQueueAgentQuota =
          isCcLicensed &&
          licenseStatus.limits?.max_queue_agents !== undefined &&
          licenseStatus.limits?.max_queue_agents !== null;
        const hasTunnelUserQuota =
          licenseStatus.limits?.max_tunnel_users !== undefined &&
          licenseStatus.limits?.max_tunnel_users !== null;
        const isMultiTenantLicensed =
          isFeatureAllowedByLicense(licenseStatus, "tenants") ||
          Number(licenseStatus.limits?.max_tenants || 1) > 1;

        const sttList = Array.isArray(licenseStatus.allowed_stt_providers)
          ? licenseStatus.allowed_stt_providers
          : Array.isArray(licenseStatus.limits?.allowed_stt_providers)
            ? licenseStatus.limits.allowed_stt_providers
            : [];
        const ttsList = Array.isArray(licenseStatus.allowed_tts_providers)
          ? licenseStatus.allowed_tts_providers
          : Array.isArray(licenseStatus.limits?.allowed_tts_providers)
            ? licenseStatus.limits.allowed_tts_providers
            : [];
        const llmList = Array.isArray(licenseStatus.allowed_llm_providers)
          ? licenseStatus.allowed_llm_providers
          : Array.isArray(licenseStatus.limits?.allowed_llm_providers)
            ? licenseStatus.limits.allowed_llm_providers
            : [];
        const showAiEnginesCard = isAiLicensed && (sttList.length > 0 || ttsList.length > 0 || llmList.length > 0);

        const visibleQuotaCount = 2 + (hasQueueAgentQuota ? 1 : 0) + (isEmergencyAlertsLicensed ? 1 : 0) + (isAiLicensed ? 1 : 0) + (isMultiTenantLicensed ? 1 : 0);
        const quotaGridCols =
          visibleQuotaCount >= 4
            ? "grid-cols-1 md:grid-cols-2 lg:grid-cols-4"
            : visibleQuotaCount === 3
              ? "grid-cols-1 md:grid-cols-3"
              : "grid-cols-1 md:grid-cols-2";

        const channelSubtitle = isAiLicensed
          ? "AI + Dialer + Dahili"
          : isCcLicensed
            ? "Kuyruk + Dialer + Dahili"
            : "Dış Hat + Dahili";

        const activePackageBadges = [
          { label: "IP Santral (PBX)", active: true },
          { label: isCcLicensed ? "Temsilci Çağrı Paneli" : "Web Telefon", active: isFeatureAllowedByLicense(licenseStatus, "call_panel") },
          { label: "Çalma Grupları", active: isFeatureAllowedByLicense(licenseStatus, "ring_groups") },
          { label: "Acil Durum Bildirim Merkezi", active: isEmergencyAlertsLicensed },
          { label: "Canlı Çağrı İzleme", active: isFeatureAllowedByLicense(licenseStatus, "realtime_calls") },
          { label: "Oto Provizyon & Hot-Desking", active: isFeatureAllowedByLicense(licenseStatus, "autoprovision") },
          { label: "Santral Raporları", active: isFeatureAllowedByLicense(licenseStatus, "reports_cdr") },
          { label: "SIP Debugger & Web SSH", active: isFeatureAllowedByLicense(licenseStatus, "troubleshooting") || isFeatureAllowedByLicense(licenseStatus, "server_ssh") },
          { label: "Çağrı Merkezi & ACD Kuyruk", active: isCcLicensed },
          { label: "Dış Arama (Dialer)", active: isFeatureAllowedByLicense(licenseStatus, "dialer") },
          { label: "Omnichannel (WhatsApp / Kanallar)", active: isOmniLicensed },
          { label: "Yapay Zeka (AI) Suite", active: isAiLicensed },
          { label: "Otel PMS", active: isFeatureAllowedByLicense(licenseStatus, "hotel_pms") },
          { label: "Çoklu Müşteri (Multi-Tenant)", active: isMultiTenantLicensed }
        ].filter((b) => b.active);

        return (
          <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-sm space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="text-xs font-extrabold uppercase text-slate-500 dark:text-slate-400 tracking-wider flex items-center gap-1.5">
                <Activity size={16} className={text} />
                <span>Canlı Kullanım & Lisans Kotaları</span>
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-extrabold uppercase ${lightBg} ${text} border ${borderLight}`}>
                {licenseStatus.plan_label || "Starter Paket"}
              </span>
            </div>

            <div className={`grid ${quotaGridCols} gap-4`}>
              {/* Abone / Temsilci Kotası */}
              {(() => {
                const used = licenseStatus.usage.used_users || 0;
                const max = licenseStatus.limits.max_users || 1;
                const pct = max >= 999 ? 0 : Math.min(100, Math.round((used / max) * 100));
                return (
                  <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 rounded-2xl space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
                      <span className="flex items-center gap-1.5">
                        <User size={14} className={text} />
                        {isCcLicensed ? "Temsilci & Abone Kotası" : "Abone / Dahili Kotası"}
                      </span>
                      <span className="font-mono text-slate-900 dark:text-white font-extrabold">
                        {used} / {max >= 999 ? "♾️" : max}
                      </span>
                    </div>
                    <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${pct >= 100 ? "bg-rose-600" : pct >= 80 ? "bg-amber-500" : "bg-emerald-500"}`}
                        style={{ width: `${max >= 999 ? Math.min(100, used > 0 ? 12 : 0) : pct}%` }}
                      />
                    </div>
                    <div className="text-[11px] font-semibold text-slate-400 text-right">
                      {max >= 999 ? `${used} Aktif Abone (Limitsiz)` : `%${pct} Kullanıldı`}
                    </div>
                  </div>
                );
              })()}

              {/* Eş Zamanlı Çağrı Kanalı Kotası */}
              {(() => {
                const used = licenseStatus.usage.used_concurrent_calls ?? licenseStatus.usage.used_channels ?? 0;
                const max = licenseStatus.max_concurrent_calls ?? licenseStatus.limits.max_concurrent_calls ?? licenseStatus.limits.channels ?? 4;
                const tol = licenseStatus.tolerance_concurrent_calls ?? licenseStatus.limits.tolerance_concurrent_calls ?? 0;
                const effMax = max + tol;
                const pct = max >= 999 ? 0 : Math.min(100, Math.round((used / max) * 100));
                const inTolerance = used > max && tol > 0;
                return (
                  <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 rounded-2xl space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300 gap-2">
                      <span className="flex items-center gap-1.5">
                        <PhoneCall size={14} className="text-blue-500 shrink-0" />
                        <span>Eş Zamanlı Çağrı Kanalı</span>
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-mono text-slate-900 dark:text-white font-extrabold">
                          {used} / {max >= 999 ? "♾️" : max}
                        </span>
                        {tol > 0 && (
                          <span
                            className="text-[10px] font-mono font-extrabold px-1.5 py-0.5 rounded-md border bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25"
                            title={`Tolerans Eş Zamanlı Çağrı Kanalı: +${tol} Kanal (Toplam Efektif Kapasite: ${effMax} Kanal)`}
                          >
                            +{tol} Tolerans
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${inTolerance ? "bg-amber-500 animate-pulse" : pct >= 100 ? "bg-rose-600" : pct >= 80 ? "bg-amber-500" : "bg-blue-500"}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-semibold text-slate-400">
                      <span>{channelSubtitle} {tol > 0 ? `(Tolerans: +${tol})` : ""}</span>
                      <span className={inTolerance ? "text-amber-600 dark:text-amber-400 font-extrabold" : ""}>
                        {inTolerance ? `⚡ Tolerans Devrede (${used}/${effMax})` : `%${pct} Aktif`}
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* Kuyruk Temsilcisi (Agent) Kotası — Yalnızca Çağrı Merkezi Lisanslı & Limit Tanımlıysa */}
              {hasQueueAgentQuota && (() => {
                const used = licenseStatus.usage.used_queue_agents || 0;
                const max = Number(licenseStatus.limits.max_queue_agents);
                const isInf = max >= 9999;
                const pct = isInf ? 0 : (max <= 0 ? 100 : Math.min(100, Math.round((used / max) * 100)));
                return (
                  <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 rounded-2xl space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
                      <span className="flex items-center gap-1.5">
                        <Headset size={14} className={text} />
                        <span>Kuyruk Temsilcisi (Agent)</span>
                      </span>
                      <span className="font-mono text-slate-900 dark:text-white font-extrabold">
                        {used} / {isInf ? "♾️" : max}
                      </span>
                    </div>
                    <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${pct >= 100 ? "bg-rose-600" : pct >= 80 ? "bg-amber-500" : "bg-primary"}`}
                        style={{ width: `${isInf ? Math.min(100, used > 0 ? 12 : 0) : pct}%` }}
                      />
                    </div>
                    <div className="text-[11px] font-semibold text-slate-400 text-right">
                      {isInf ? `${used} Benzersiz Temsilci (Limitsiz)` : `%${pct} Kullanıldı (Benzersiz)`}
                    </div>
                  </div>
                );
              })()}

              {/* Tünel Kullanıcıları (Uzaktan) Kotası */}
              {hasTunnelUserQuota && (() => {
                const used = licenseStatus.usage.used_tunnel_users || 0;
                const max = Number(licenseStatus.limits.max_tunnel_users);
                const isInf = max >= 9999;
                const pct = isInf ? 0 : (max <= 0 ? 100 : Math.min(100, Math.round((used / max) * 100)));
                return (
                  <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 rounded-2xl space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
                      <span className="flex items-center gap-1.5">
                        <Globe size={14} className={text} />
                        <span>Tünel Kullanıcıları (Uzaktan)</span>
                      </span>
                      <span className="font-mono text-slate-900 dark:text-white font-extrabold">
                        {used} / {isInf ? "♾️" : max}
                      </span>
                    </div>
                    <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${pct >= 100 ? "bg-rose-600" : pct >= 80 ? "bg-amber-500" : "bg-primary"}`}
                        style={{ width: `${isInf ? Math.min(100, used > 0 ? 12 : 0) : pct}%` }}
                      />
                    </div>
                    <div className="text-[11px] font-semibold text-slate-400 text-right">
                      {isInf ? `${used} Kullanıcı Açık (Limitsiz)` : `%${pct} Kullanıldı (Kullanıcı Bazlı)`}
                    </div>
                  </div>
                );
              })()}

              {/* Acil Durum Bildirim Merkezi Kotası — Yalnızca Modül Lisanslıysa */}
              {isEmergencyAlertsLicensed && (() => {
                const used = licenseStatus.usage.used_emergency_alerts || 0;
                const rawMax = licenseStatus.limits.max_emergency_alerts;
                const max = rawMax !== undefined && rawMax !== null ? Number(rawMax) : 10;
                const isInf = max >= 999;
                const pct = isInf ? 0 : (max <= 0 ? 100 : Math.min(100, Math.round((used / max) * 100)));
                return (
                  <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 rounded-2xl space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
                      <span className="flex items-center gap-1.5">
                        <BellRing size={14} className={text} />
                        <span>Acil Durum Bildirimi</span>
                      </span>
                      <span className="font-mono text-slate-900 dark:text-white font-extrabold">
                        {used} / {isInf ? "♾️" : max}
                      </span>
                    </div>
                    <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${pct >= 100 ? "bg-rose-600" : pct >= 80 ? "bg-amber-500" : "bg-emerald-500"}`}
                        style={{ width: `${isInf ? Math.min(100, used > 0 ? 12 : 0) : pct}%` }}
                      />
                    </div>
                    <div className="text-[11px] font-semibold text-slate-400 text-right">
                      {isInf ? `${used} Tanımlı Bildirim (Limitsiz)` : `%${pct} Kullanıldı`}
                    </div>
                  </div>
                );
              })()}

              {/* AI Asistan Slotu — Yalnızca AI Modülü Lisanslıysa */}
              {isAiLicensed && (() => {
                const used = licenseStatus.usage.used_ai_agents || 0;
                const max = licenseStatus.limits.max_ai_agents || 1;
                const pct = Math.min(100, Math.round((used / max) * 100));
                return (
                  <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 rounded-2xl space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
                      <span className="flex items-center gap-1.5"><Cpu size={14} className="text-purple-500" /> AI Asistan Slotu</span>
                      <span className="font-mono text-slate-900 dark:text-white font-extrabold">{used} / {max >= 999 ? "♾️" : max}</span>
                    </div>
                    <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full transition-all ${pct >= 100 ? "bg-rose-600" : pct >= 80 ? "bg-amber-500" : "bg-purple-500"}`} style={{ width: `${pct}%` }} />
                    </div>
                    <div className="text-[11px] font-semibold text-slate-400 text-right">%{pct} Kullanıldı</div>
                  </div>
                );
              })()}

              {/* Tenant Kotası — Yalnızca Multi-Tenant Lisanslıysa */}
              {isMultiTenantLicensed && (() => {
                const used = licenseStatus.usage.used_tenants || 0;
                const max = licenseStatus.limits.max_tenants || 1;
                const pct = Math.min(100, Math.round((used / max) * 100));
                return (
                  <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 rounded-2xl space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
                      <span className="flex items-center gap-1.5"><Building2 size={14} className="text-amber-500" /> Tenant Kotası</span>
                      <span className="font-mono text-slate-900 dark:text-white font-extrabold">{used} / {max >= 999 ? "♾️" : max}</span>
                    </div>
                    <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full transition-all ${pct >= 100 ? "bg-rose-600" : "bg-amber-500"}`} style={{ width: `${pct}%` }} />
                    </div>
                    <div className="text-[11px] font-semibold text-slate-400 text-right">%{pct} Kullanıldı</div>
                  </div>
                );
              })()}
            </div>

            {/* Paketinizdeki Aktif Modüller & Kapsam */}
            <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 rounded-2xl space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase text-slate-500 dark:text-slate-400 tracking-wider flex items-center gap-1.5">
                  <ShieldCheck size={14} className="text-emerald-500" />
                  Paketinizdeki Aktif Modüller &amp; Kapsam
                </span>
                <span className="text-[10px] font-bold text-slate-400">
                  {activePackageBadges.length} Modül Aktif
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {activePackageBadges.map((item) => (
                  <span
                    key={item.label}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-800 shadow-2xs"
                  >
                    <Check size={12} className="text-emerald-500 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                ))}
              </div>
            </div>

            {/* Read-only Lisanslı AI Sağlayıcıları (Yalnızca AI Lisanslı ve Sağlayıcı Tanımlıysa) */}
            {showAiEnginesCard && (
              <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase text-slate-500 dark:text-slate-400 tracking-wider flex items-center gap-1.5">
                    <Cpu size={14} className="text-indigo-500" />
                    Lisanslı Yapay Zeka Motorları (STT / TTS / LLM)
                  </span>
                  <span className="text-[10px] font-bold text-slate-400">Merkezi Lisans Sunucusu Tarafından Belirlenir</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800">
                    <div className="text-[10px] font-extrabold text-slate-400 uppercase mb-1.5">İzinli STT (Ses Tanıma)</div>
                    <div className="flex flex-wrap gap-1.5">
                      {sttList.length > 0 ? sttList.map((p) => (
                        <span key={p} className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold uppercase bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                          {p}
                        </span>
                      )) : <span className="text-[11px] text-slate-400">—</span>}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800">
                    <div className="text-[10px] font-extrabold text-slate-400 uppercase mb-1.5">İzinli TTS (Seslendirme)</div>
                    <div className="flex flex-wrap gap-1.5">
                      {ttsList.length > 0 ? ttsList.map((p) => (
                        <span key={p} className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold uppercase bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
                          {p}
                        </span>
                      )) : <span className="text-[11px] text-slate-400">—</span>}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800">
                    <div className="text-[10px] font-extrabold text-slate-400 uppercase mb-1.5">İzinli LLM (Dil Modeli)</div>
                    <div className="flex flex-wrap gap-1.5">
                      {llmList.length > 0 ? llmList.map((p) => (
                        <span key={p} className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold uppercase bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                          {p}
                        </span>
                      )) : <span className="text-[11px] text-slate-400">—</span>}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}

    </div>
  );
}
