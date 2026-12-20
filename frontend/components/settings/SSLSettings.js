import React, { useState, useEffect } from 'react';
import {
  Shield,
  ShieldCheck,
  ShieldAlert,
  Upload,
  FileKey,
  FileCheck,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  RefreshCw,
  Calendar,
  Globe,
  Lock,
  Sparkles,
} from 'lucide-react';
import { useTheme } from '../../utils/theme';

export default function SSLSettings({ backendHost }) {
  const { bg, hover, text, border, lightBg, borderLight } = useTheme();

  const [sslInfo, setSslInfo] = useState(null);
  const [loadingInfo, setLoadingInfo] = useState(true);
  const [syncingLe, setSyncingLe] = useState(false);

  const [files, setFiles] = useState({
    cert: null,
    key: null,
    ca: null,
  });
  const [status, setStatus] = useState('idle'); // idle, uploading, success, error
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const fetchSslStatus = async (showSpinner = true) => {
    if (showSpinner) setLoadingInfo(true);
    try {
      const protocol = window.location.protocol === 'https:' ? 'https:' : 'http:';
      const res = await fetch(`${protocol}//${backendHost}/api/settings/ssl`);
      if (res.ok) {
        const data = await res.json();
        setSslInfo(data);
      }
    } catch (err) {
      console.error('SSL status fetch error:', err);
    } finally {
      if (showSpinner) setLoadingInfo(false);
    }
  };

  useEffect(() => {
    fetchSslStatus(true);
  }, [backendHost]);

  const handleFileChange = (e, type) => {
    if (e.target.files && e.target.files[0]) {
      setFiles((prev) => ({ ...prev, [type]: e.target.files[0] }));
      if (status === 'error') {
        setStatus('idle');
        setErrorMessage('');
      }
    }
  };

  const handleUpload = async () => {
    if (!files.cert || !files.key) {
      setErrorMessage('Sertifika (CRT/PEM) ve Özel Anahtar (KEY) dosyaları zorunludur.');
      setStatus('error');
      return;
    }

    setStatus('uploading');
    setErrorMessage('');
    setStatusMessage('');

    const formData = new FormData();
    formData.append('cert', files.cert);
    formData.append('key', files.key);
    if (files.ca) {
      formData.append('ca', files.ca);
    }

    try {
      const protocol = window.location.protocol === 'https:' ? 'https:' : 'http:';
      const res = await fetch(`${protocol}//${backendHost}/api/settings/ssl`, {
        method: 'POST',
        body: formData,
      });

      const respData = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(respData.detail || 'Yükleme sırasında bir hata oluştu.');
      }

      setStatus('success');
      setStatusMessage(
        respData.message ||
          'SSL sertifikaları doğrulandı, Asterisk WebRTC/TLS servisine uygulandı ve yeniden yüklendi.'
      );
      setFiles({ cert: null, key: null, ca: null });
      if (respData.ssl) {
        setSslInfo(respData.ssl);
      } else {
        fetchSslStatus(false);
      }
    } catch (err) {
      console.error(err);
      setErrorMessage(err.message || 'Sunucuya bağlanılamadı.');
      setStatus('error');
    }
  };

  const handleSyncLetsEncrypt = async () => {
    if (syncingLe) return;
    setSyncingLe(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const protocol = window.location.protocol === 'https:' ? 'https:' : 'http:';
      const res = await fetch(`${protocol}//${backendHost}/api/settings/ssl/sync-letsencrypt`, {
        method: 'POST',
      });
      const respData = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(respData.detail || "Let's Encrypt senkronizasyonu başarısız oldu.");
      }
      setStatus('success');
      setStatusMessage(
        respData.message || "Let's Encrypt sertifikası Asterisk servisine senkronize edildi."
      );
      if (respData.ssl) {
        setSslInfo(respData.ssl);
      } else {
        fetchSslStatus(false);
      }
    } catch (err) {
      setStatus('error');
      setErrorMessage(err.message || 'Senkronizasyon sırasında hata oluştu.');
    } finally {
      setSyncingLe(false);
    }
  };

  const primary = sslInfo?.primary || null;
  const daysLeft = primary?.days_left;
  const totalDays = primary?.total_validity_days || 90;
  const progressPct =
    daysLeft === null || daysLeft === undefined
      ? 0
      : Math.max(0, Math.min(100, Math.round((Math.max(0, daysLeft) / Math.max(1, totalDays)) * 100)));

  const statusMeta = (() => {
    if (!primary) {
      return {
        label: 'Sertifika Bulunamadı',
        badgeCls: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
        cardCls: 'bg-slate-50/70 dark:bg-slate-900 border-slate-200 dark:border-slate-800',
        barCls: 'bg-slate-400',
        Icon: Shield,
        iconCls: 'text-slate-400',
      };
    }
    if (primary.status === 'expired') {
      return {
        label: `Süresi Doldu (${Math.abs(daysLeft || 0)} gün önce)`,
        badgeCls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
        cardCls: 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/50',
        barCls: 'bg-rose-500',
        Icon: ShieldAlert,
        iconCls: 'text-rose-600 dark:text-rose-400',
      };
    }
    if (primary.status === 'critical') {
      return {
        label: `Kritik • ${daysLeft} gün kaldı`,
        badgeCls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
        cardCls: 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/50',
        barCls: 'bg-rose-500',
        Icon: AlertTriangle,
        iconCls: 'text-rose-600 dark:text-rose-400',
      };
    }
    if (primary.status === 'warning') {
      return {
        label: `Yenileme Yaklaşıyor • ${daysLeft} gün kaldı`,
        badgeCls: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
        cardCls: 'bg-amber-50/40 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/50',
        barCls: 'bg-amber-500',
        Icon: AlertTriangle,
        iconCls: 'text-amber-600 dark:text-amber-400',
      };
    }
    return {
      label: `Aktif • ${daysLeft ?? '-'} gün kaldı`,
      badgeCls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
      cardCls: 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800',
      barCls: 'bg-emerald-500',
      Icon: ShieldCheck,
      iconCls: 'text-emerald-600 dark:text-emerald-400',
    };
  })();

  const StatusIcon = statusMeta.Icon;

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-white flex items-center gap-2">
            <Shield className={text} size={24} />
            SSL Sertifikaları
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Sunucuda aktif olan HTTPS / WebRTC (Web Telefon) ve SIP TLS sertifikalarını izleyin veya özel sertifika yükleyin.
          </p>
        </div>
        <button
          type="button"
          onClick={() => fetchSslStatus(true)}
          disabled={loadingInfo}
          className={`px-3 py-2 rounded-xl border ${borderLight} ${lightBg} ${text} text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-90 transition cursor-pointer disabled:opacity-50`}
          title="Sertifika durumunu yenile"
        >
          <RefreshCw size={14} className={loadingInfo ? 'animate-spin' : ''} />
          <span>Durumu Yenile</span>
        </button>
      </div>

      {/* Aktif Sistem Sertifikası Kartı */}
      <div className={`rounded-2xl border shadow-sm p-6 space-y-5 ${statusMeta.cardCls}`}>
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className={`w-11 h-11 rounded-2xl ${lightBg} ${borderLight} border flex items-center justify-center shrink-0`}>
              <StatusIcon size={22} className={statusMeta.iconCls} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-extrabold text-slate-800 dark:text-white">
                  {loadingInfo && !sslInfo
                    ? 'Sertifika Kontrol Ediliyor...'
                    : primary
                    ? primary.common_name
                    : 'Aktif SSL Sertifikası Tespit Edilemedi'}
                </h3>
                {primary?.is_letsencrypt && (
                  <span className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20">
                    Let&apos;s Encrypt
                  </span>
                )}
                {sslInfo?.ssl_mode === 'custom' && (
                  <span className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${lightBg} ${text} border ${borderLight}`}>
                    Özel Sertifika
                  </span>
                )}
                {primary?.is_self_signed && (
                  <span className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                    Self-Signed (Tarayıcı Güvenmez)
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {primary
                  ? `Veren Kurum: ${primary.issuer} • Kaynak: ${primary.source_label}`
                  : 'Web Telefon (WSS 8089) ve HTTPS bağlantıları için geçerli bir SSL sertifikası gereklidir.'}
              </p>
            </div>
          </div>

          <span className={`px-3 py-1 rounded-xl text-xs font-extrabold border shrink-0 self-start ${statusMeta.badgeCls}`}>
            {statusMeta.label}
          </span>
        </div>

        {primary && (
          <>
            {/* Geçerlilik Çubuğu & Tarih Metrikleri */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                  <Calendar size={13} className={text} />
                  Geçerlilik Süresi: <span className="text-slate-700 dark:text-slate-200 font-mono">{primary.not_before_tr}</span>
                  {' → '}
                  <span className="text-slate-900 dark:text-white font-mono">{primary.not_after_tr}</span>
                </span>
                <span className="font-mono text-slate-700 dark:text-slate-200">
                  {daysLeft !== null && daysLeft !== undefined
                    ? daysLeft < 0
                      ? 'Süresi Doldu'
                      : `${daysLeft} / ${totalDays} gün`
                    : '-'}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${statusMeta.barCls}`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {/* Detay Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Kapsanan Alan Adları (SAN)</p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {(primary.san_domains && primary.san_domains.length > 0
                    ? primary.san_domains
                    : [primary.common_name]
                  ).map((d) => (
                    <span
                      key={d}
                      className="px-2 py-0.5 rounded-md text-[11px] font-mono font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                    >
                      <Globe size={10} className={text} />
                      {d}
                    </span>
                  ))}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Otomatik Yenileme (Certbot)</p>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-1.5 flex items-center gap-1.5">
                  <Sparkles size={13} className={sslInfo?.auto_renew_enabled ? 'text-emerald-500' : 'text-slate-400'} />
                  {sslInfo?.auto_renew_enabled
                    ? "Aktif (Let's Encrypt 90 günlük döngü)"
                    : sslInfo?.ssl_mode === 'custom'
                    ? 'Manuel (Özel Yüklenen Sertifika)'
                    : 'Tespit Edilmedi (Manuel Takip Gerekir)'}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Web Telefon (WSS 8089) Durumu</p>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-1.5 flex items-center gap-1.5">
                  <Lock size={13} className={sslInfo?.asterisk_cert && !sslInfo?.needs_asterisk_sync ? 'text-emerald-500' : 'text-amber-500'} />
                  {!sslInfo?.asterisk_cert
                    ? 'asterisk.pem eksik'
                    : sslInfo?.needs_asterisk_sync
                    ? 'Senkronizasyon Gerekli'
                    : `Hazır (${sslInfo.asterisk_cert.days_left ?? '-'} gün geçerli)`}
                </p>
              </div>
            </div>

            {/* Asterisk Sync Uyarısı veya Let's Encrypt Geri Dönüş */}
            {(sslInfo?.needs_asterisk_sync || (sslInfo?.letsencrypt_cert && sslInfo?.ssl_mode === 'custom')) && (
              <div className="p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
                  <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                  <span>
                    {sslInfo?.sync_warning ||
                      "Sunucuda aktif Let's Encrypt sertifikası mevcut. İsterseniz tek tıkla Asterisk WebPhone/TLS servisini Let's Encrypt sertifikasına eşitleyebilirsiniz."}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleSyncLetsEncrypt}
                  disabled={syncingLe}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold ${bg} ${hover} text-white shrink-0 inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50`}
                >
                  <RefreshCw size={13} className={syncingLe ? 'animate-spin' : ''} />
                  <span>{syncingLe ? 'Senkronize Ediliyor...' : "Let's Encrypt'i Asterisk'e Senkronize Et"}</span>
                </button>
              </div>
            )}

            {/* Tespit Edilen Tüm Sertifikalar Listesi */}
            {Array.isArray(sslInfo?.certificates) && sslInfo.certificates.length > 1 && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-2">
                  Sunucuda Tespit Edilen Sertifika Dosyaları ({sslInfo.certificates.length})
                </p>
                <div className="space-y-2">
                  {sslInfo.certificates.map((c, idx) => (
                    <div
                      key={`${c.source_key}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50/70 dark:bg-slate-950/40 border border-slate-200/70 dark:border-slate-800 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-bold text-slate-800 dark:text-slate-200">{c.source_label}</span>
                        <span className="text-[11px] font-mono text-slate-400 ml-2">{c.file_path}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-mono text-slate-500">Bitiş: {c.not_after_tr}</span>
                        <span
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold border ${
                            c.status === 'expired' || c.status === 'critical'
                              ? 'bg-rose-500/10 text-rose-600 border-rose-500/30'
                              : c.status === 'warning'
                              ? 'bg-amber-500/10 text-amber-700 border-amber-500/30'
                              : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                          }`}
                        >
                          {c.days_left < 0 ? 'Doldu' : `${c.days_left} gün`}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Özel SSL Sertifikası Yükleme Alanı */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-6">
        <div className="mb-5">
          <h3 className="text-sm font-extrabold text-slate-800 dark:text-white">
            Özel SSL Sertifikası Yükle (Opsiyonel)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Ticari veya kurumsal SSL sertifikanız varsa aşağıdan yükleyebilirsiniz. Sistem sertifika ile özel anahtarın eşleşmesini otomatik doğrular, Asterisk WebRTC/TLS (`asterisk.pem`) dosyasını günceller ve servisi yeniden yükler.
          </p>
        </div>

        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Certificate (CRT) */}
            <div className={`border-2 border-dashed rounded-2xl p-6 transition-all duration-200 ${files.cert ? border + ' ' + lightBg : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'}`}>
              <div className="flex flex-col items-center justify-center text-center">
                <div className={`w-12 h-12 rounded-full flex items-center justify-center mb-4 ${files.cert ? bg + ' text-white shadow-lg' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}`}>
                  <FileCheck size={24} />
                </div>
                <h3 className="text-sm font-semibold text-slate-800 dark:text-white mb-1">Sertifika (.crt, .pem)</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 max-w-[200px]">Sunucu sertifikanız (Public Key).</p>
                <input
                  type="file"
                  id="cert-upload"
                  className="hidden"
                  accept=".crt,.pem,.cer"
                  onChange={(e) => handleFileChange(e, 'cert')}
                />
                <label
                  htmlFor="cert-upload"
                  className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-all ${files.cert ? 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 shadow-sm border border-slate-200 dark:border-slate-700' : bg + ' hover:bg-opacity-90 text-white shadow-md shadow-primary/20'}`}
                >
                  {files.cert ? files.cert.name : 'Dosya Seç'}
                </label>
              </div>
            </div>

            {/* Private Key */}
            <div className={`border-2 border-dashed rounded-2xl p-6 transition-all duration-200 ${files.key ? border + ' ' + lightBg : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'}`}>
              <div className="flex flex-col items-center justify-center text-center">
                <div className={`w-12 h-12 rounded-full flex items-center justify-center mb-4 ${files.key ? bg + ' text-white shadow-lg' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}`}>
                  <FileKey size={24} />
                </div>
                <h3 className="text-sm font-semibold text-slate-800 dark:text-white mb-1">Özel Anahtar (.key)</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 max-w-[200px]">Sertifikanıza ait Private Key.</p>
                <input
                  type="file"
                  id="key-upload"
                  className="hidden"
                  accept=".key,.pem"
                  onChange={(e) => handleFileChange(e, 'key')}
                />
                <label
                  htmlFor="key-upload"
                  className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-all ${files.key ? 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 shadow-sm border border-slate-200 dark:border-slate-700' : bg + ' hover:bg-opacity-90 text-white shadow-md shadow-primary/20'}`}
                >
                  {files.key ? files.key.name : 'Dosya Seç'}
                </label>
              </div>
            </div>
          </div>

          {/* CA Bundle (Optional) */}
          <div className={`border-2 border-dashed rounded-2xl p-6 transition-all duration-200 ${files.ca ? border + ' ' + lightBg : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'}`}>
            <div className="flex flex-col sm:flex-row items-center gap-6">
              <div className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${files.ca ? bg + ' text-white shadow-lg' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}`}>
                <Shield size={24} />
              </div>
              <div className="flex-1 text-center sm:text-left">
                <h3 className="text-sm font-semibold text-slate-800 dark:text-white mb-1">CA Bundle / Chain (Opsiyonel)</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Ara sertifikalarınız (Intermediate CA). Çoğu cihazın sertifikanızı güvenli olarak tanıması için önerilir.</p>
              </div>
              <input
                type="file"
                id="ca-upload"
                className="hidden"
                accept=".crt,.pem,.ca-bundle"
                onChange={(e) => handleFileChange(e, 'ca')}
              />
              <label
                htmlFor="ca-upload"
                className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-all shrink-0 ${files.ca ? 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 shadow-sm border border-slate-200 dark:border-slate-700' : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'}`}
              >
                {files.ca ? files.ca.name : 'İsteğe Bağlı Yükle'}
              </label>
            </div>
          </div>

          {status === 'error' && (
            <div className="p-4 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 rounded-xl flex items-start gap-3">
              <AlertCircle className="text-rose-500 mt-0.5 shrink-0" size={18} />
              <div className="text-sm text-rose-600 dark:text-rose-400">
                <span className="font-semibold block mb-1">İşlem Başarısız</span>
                {errorMessage}
              </div>
            </div>
          )}

          {status === 'success' && (
            <div className="p-4 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 rounded-xl flex items-start gap-3">
              <CheckCircle2 className="text-emerald-500 mt-0.5 shrink-0" size={18} />
              <div className="text-sm text-emerald-600 dark:text-emerald-400">
                <span className="font-semibold block mb-1">İşlem Tamamlandı</span>
                {statusMessage || 'SSL sertifikaları başarıyla uygulandı.'}
              </div>
            </div>
          )}

          <div className="flex justify-end pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              onClick={handleUpload}
              disabled={status === 'uploading' || !files.cert || !files.key}
              className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold transition-all shadow-md ${
                status === 'uploading' || !files.cert || !files.key
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed shadow-none'
                  : bg + ' ' + hover + ' text-white shadow-primary/20 cursor-pointer'
              }`}
            >
              {status === 'uploading' ? (
                <>
                  <RefreshCw size={16} className="animate-spin" />
                  Doğrulanıyor ve Uygulanıyor...
                </>
              ) : (
                <>
                  <Upload size={16} />
                  Sertifikaları Kaydet ve Uygula
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
