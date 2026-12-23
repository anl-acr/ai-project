import React, { useState, useEffect, useCallback } from "react";
import {
  Server,
  Shield,
  Database,
  Activity,
  RefreshCw,
  Save,
  Copy,
  Check,
  Radio,
  HardDrive,
  Terminal,
  CheckCircle2,
  AlertTriangle,
  Layers
} from "lucide-react";
import { useTheme } from "../../utils/theme";
import InfoTooltip from "../common/InfoTooltip";

function buildApiBase(backendHost) {
  if (typeof window === "undefined") return `http://${backendHost || "localhost:8000"}`;
  const proto = window.location.protocol || "http:";
  const host = backendHost || window.location.host;
  if (host.startsWith("http://") || host.startsWith("https://")) return host.replace(/\/+$/, "");
  return `${proto}//${host}`;
}

const TOPOLOGY_LABELS = {
  standalone: "Tek Sunucu (Standalone)",
  spark: "Nornia Spark (Tek Sunucu Docker HA)",
  midgard: "Nornia Midgard (Çift Asterisk + Kamailio HA)",
  "odin-pair": "Nornia Odin (2-Sunucu Aktif-Pasif HA)",
  "odin-geo": "Nornia Odin (Çoklu Sunucu & Coğrafi Yedekli Geo-DR)"
};

export default function HaClusterPanel({ backendHost, userPermissions = ["*"] }) {
  const { bg, hover, text, border, lightBg, lightText, borderLight } = useTheme();
  const canWrite =
    !Array.isArray(userPermissions) ||
    userPermissions.includes("*") ||
    userPermissions.includes("ha_cluster:write");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingPeer, setTestingPeer] = useState(false);
  const [statusData, setStatusData] = useState(null);
  const [peerResult, setPeerResult] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [copiedKey, setCopiedKey] = useState("");
  const [activeCmdTab, setActiveCmdTab] = useState("pair_primary");

  const [form, setForm] = useState({
    enabled: false,
    edition: "odin-pair",
    node_role: "primary",
    node_name: "",
    local_ip: "",
    peer_ip: "",
    peer_port: 8000,
    peer_use_https: false,
    virtual_ip: "",
    vip_cidr: 24,
    vip_interface: "eth0",
    vrid: 51,
    priority: 110,
    unicast_mode: true,
    sync_recordings: true,
    sync_asterisk: true,
    auto_failover: true,
    failover_timeout_sec: 4,
    domain: "pbx.firma.com",
    witness_ip: "",
    dr_site_ip: ""
  });

  const apiBase = buildApiBase(backendHost);

  const fetchStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/api/settings/ha-cluster/status?t=${Date.now()}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `HTTP ${res.status}`);
      }
      const data = await res.json();
      setStatusData(data);
      if (data?.config) {
        setForm((prev) => ({ ...prev, ...data.config }));
      }
    } catch (e) {
      setFeedback({ ok: false, msg: `HA durumu alınamadı: ${e.message}` });
    } finally {
      setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!canWrite) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`${apiBase}/api/settings/ha-cluster/config`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
      setStatusData((prev) =>
        prev
          ? { ...prev, config: data.config, deploy_commands: data.deploy_commands }
          : prev
      );
      setFeedback({
        ok: true,
        msg: "Nornia Odin HA Cluster yapılandırması kaydedildi ve kurulum komutları güncellendi."
      });
      await fetchStatus();
    } catch (err) {
      setFeedback({ ok: false, msg: `Kaydetme hatası: ${err.message}` });
    } finally {
      setSaving(false);
    }
  };

  const handlePeerCheck = async () => {
    if (!form.peer_ip) {
      setPeerResult({ reachable: false, error: "Önce yedek (Peer) sunucu IP adresini girin." });
      return;
    }
    setTestingPeer(true);
    setPeerResult(null);
    try {
      const res = await fetch(`${apiBase}/api/settings/ha-cluster/peer-check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          peer_ip: form.peer_ip,
          peer_port: Number(form.peer_port) || 8000,
          peer_use_https: Boolean(form.peer_use_https)
        })
      });
      const data = await res.json().catch(() => ({}));
      setPeerResult(data);
    } catch (err) {
      setPeerResult({ reachable: false, error: err.message });
    } finally {
      setTestingPeer(false);
    }
  };

  const handleCopy = async (key, content) => {
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(""), 2000);
    } catch (_) {}
  };

  const keepalived = statusData?.keepalived || {};
  const pg = statusData?.postgresql || {};
  const components = statusData?.components || {};
  const deployCmds = statusData?.deploy_commands || {};
  const topologyLabel = TOPOLOGY_LABELS[statusData?.topology] || "Tek Sunucu (Standalone)";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className={`w-11 h-11 rounded-2xl ${lightBg} ${borderLight} border flex items-center justify-center ${lightText}`}>
            <Layers size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Nornia Odin — Yüksek Erişilebilirlik (HA Cluster)
              </h2>
              <InfoTooltip
                text="Nornia Odin; 2-Sunucu Aktif-Pasif (Keepalived Floating VIP + PostgreSQL Streaming Replication + 4 sn otomatik devralma) ve 7–13 Sunuculuk Tam Coğrafi Yedekli (Geo-DR + Patroni RPO=0 + MinIO Geo-S3) kurumsal HA mimarilerini tek ekrandan yönetir."
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Canlı VRRP Floating VIP, PostgreSQL replikasyon gecikmesi, eş düğüm sağlık testi ve Odin HA kurulum komutları
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchStatus}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition cursor-pointer"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
          <span>Durumu Yenile</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2.5 ${
            feedback.ok
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
              : "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300"
          }`}
        >
          {feedback.ok ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
          <span>{feedback.msg}</span>
        </div>
      )}

      {/* Live Telemetry Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold">Aktif Mimari</span>
            <Server size={15} className={text} />
          </div>
          <div className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
            {topologyLabel}
          </div>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            Node: {statusData?.node_id || "-"} ({statusData?.local_ip || "-"})
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold">Düğüm & VRRP VIP</span>
            <Radio size={15} className={text} />
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold ${
                keepalived.vip_assigned_locally || statusData?.effective_role === "MASTER"
                  ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                  : keepalived.vrrp_state === "BACKUP"
                  ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                  : "bg-slate-500/15 text-slate-600 dark:text-slate-300"
              }`}
            >
              {statusData?.effective_role || "STANDALONE"}
            </span>
            {keepalived.service_active && (
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                Keepalived Aktif
              </span>
            )}
          </div>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            VIP: {form.virtual_ip || "Tanımlanmadı"} {keepalived.vip_assigned_locally ? "(Bu düğümde)" : ""}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold">PostgreSQL Replikasyon</span>
            <Database size={15} className={text} />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-extrabold text-slate-900 dark:text-white">
              {pg.role || "UNKNOWN"}
            </span>
            {pg.patroni_detected && (
              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${lightBg} ${lightText}`}>
                Patroni RPO=0
              </span>
            )}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {pg.in_recovery
              ? `Gecikme: ${pg.replay_lag_sec ?? 0} sn`
              : `Bağlı Yedek (Standby): ${pg.standby_count ?? 0}`}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold">Dağıtık Katmanlar</span>
            <HardDrive size={15} className={text} />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                components.redis_cluster_bus
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                  : "bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500"
              }`}
            >
              Redis Bus: {components.redis_cluster_bus ? "Aktif" : "Yerel"}
            </span>
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                components.minio_s3_recordings
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                  : "bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500"
              }`}
            >
              MinIO S3: {components.minio_s3_recordings ? "Aktif" : "Disk/Rsync"}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Harici Asterisk Havuzu: {(components.separated_asterisk_nodes || []).length || 0} düğüm
          </div>
        </div>
      </div>

      {/* Connected PostgreSQL Standbys Table (if any) */}
      {Array.isArray(pg.standbys) && pg.standbys.length > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 space-y-3">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Canlı PostgreSQL Streaming Standby Düğümleri
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-left">
                  <th className="py-2 pr-3">Düğüm</th>
                  <th className="py-2 pr-3">IP Adresi</th>
                  <th className="py-2 pr-3">Durum</th>
                  <th className="py-2 pr-3">Senkron Modu</th>
                  <th className="py-2">Replay Gecikmesi</th>
                </tr>
              </thead>
              <tbody>
                {pg.standbys.map((sb, i) => (
                  <tr key={i} className="border-b border-slate-100 dark:border-slate-800/60">
                    <td className="py-2 pr-3 font-bold text-slate-900 dark:text-white">{sb.application_name}</td>
                    <td className="py-2 pr-3 font-mono">{sb.client_addr}</td>
                    <td className="py-2 pr-3 text-emerald-600 dark:text-emerald-400 font-bold">{sb.state}</td>
                    <td className="py-2 pr-3 uppercase font-semibold">{sb.sync_state}</td>
                    <td className="py-2 font-mono">{sb.replay_lag_sec} sn</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Configuration Form */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Shield size={17} className={text} />
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Odin HA Cluster Yapılandırması
            </h3>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.enabled)}
              disabled={!canWrite}
              onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
              className="rounded"
            />
            <span>HA Küme İzleme & Komut Üretimi Aktif</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
              Odin HA Mimari Profili
            </label>
            <select
              value={form.edition}
              disabled={!canWrite}
              onChange={(e) => setForm({ ...form, edition: e.target.value })}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value="odin-pair">Odin 2-Sunucu Aktif-Pasif HA (Keepalived VIP + PG Streaming)</option>
              <option value="odin-geo">Odin Tam Coğrafi Yedekli Geo-DR (7–13 Sunucu • Patroni + S3)</option>
              <option value="midgard">Nornia Midgard (Tek Sunucu Çift Asterisk + Kamailio)</option>
              <option value="spark">Nornia Spark (Tek Sunucu Always-Up Docker HA)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
              Bu Sunucunun Rolü
            </label>
            <select
              value={form.node_role}
              disabled={!canWrite}
              onChange={(e) =>
                setForm({
                  ...form,
                  node_role: e.target.value,
                  priority: e.target.value === "primary" ? 110 : 100
                })
              }
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value="primary">Birincil (Primary / Master • Priority 110)</option>
              <option value="standby">Yedek (Standby / Backup • Priority 100)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
              Kurumsal Alan Adı (Domain)
            </label>
            <input
              type="text"
              value={form.domain}
              disabled={!canWrite}
              onChange={(e) => setForm({ ...form, domain: e.target.value })}
              placeholder="pbx.firma.com"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
              Bu Sunucunun IP Adresi (Local IP)
            </label>
            <input
              type="text"
              value={form.local_ip}
              disabled={!canWrite}
              onChange={(e) => setForm({ ...form, local_ip: e.target.value })}
              placeholder="10.10.10.11"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
              Eş (Peer / Yedek) Sunucu IP Adresi
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={form.peer_ip}
                disabled={!canWrite}
                onChange={(e) => setForm({ ...form, peer_ip: e.target.value })}
                placeholder="10.10.10.12"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={handlePeerCheck}
                disabled={testingPeer}
                className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5"
              >
                <Activity size={13} className={testingPeer ? "animate-pulse" : ""} />
                <span>Test</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
              Ortak Yüzer IP (Keepalived Floating VIP)
            </label>
            <input
              type="text"
              value={form.virtual_ip}
              disabled={!canWrite}
              onChange={(e) => setForm({ ...form, virtual_ip: e.target.value })}
              placeholder="10.10.10.10"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
              Ağ Arayüzü (Interface)
            </label>
            <input
              type="text"
              value={form.vip_interface}
              disabled={!canWrite}
              onChange={(e) => setForm({ ...form, vip_interface: e.target.value })}
              placeholder="eth0 / ens192"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
              VIP Alt Ağ Maskesi (CIDR) & VRRP ID
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={8}
                max={32}
                value={form.vip_cidr}
                disabled={!canWrite}
                onChange={(e) => setForm({ ...form, vip_cidr: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                title="CIDR (örn: 24)"
              />
              <input
                type="number"
                min={1}
                max={255}
                value={form.vrid}
                disabled={!canWrite}
                onChange={(e) => setForm({ ...form, vrid: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                title="Virtual Router ID (1-255)"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
              VRRP Öncelik (Priority)
            </label>
            <input
              type="number"
              min={1}
              max={254}
              value={form.priority}
              disabled={!canWrite}
              onChange={(e) => setForm({ ...form, priority: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
            />
          </div>
        </div>

        {/* Toggles */}
        <div className="flex flex-wrap gap-6 pt-2">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.unicast_mode)}
              disabled={!canWrite}
              onChange={(e) => setForm({ ...form, unicast_mode: e.target.checked })}
            />
            <span>Unicast VRRP Modu (VMware / Proxmox / Bulut uyumlu)</span>
          </label>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.sync_recordings)}
              disabled={!canWrite}
              onChange={(e) => setForm({ ...form, sync_recordings: e.target.checked })}
            />
            <span>Ses Kayıtlarını ve Asterisk Ayarlarını Eş Zamanlı Replikasyon (5 sn)</span>
          </label>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.auto_failover)}
              disabled={!canWrite}
              onChange={(e) => setForm({ ...form, auto_failover: e.target.checked })}
            />
            <span>Otomatik PG Promote & Servis Devralma (~4 sn)</span>
          </label>
        </div>

        {/* Peer Check Output */}
        {peerResult && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
              peerResult.reachable
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                : "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300"
            }`}
          >
            <div className="flex items-center gap-2 font-semibold">
              {peerResult.reachable ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
              <span>
                {peerResult.reachable
                  ? `Eş düğüm (${peerResult.url}) erişilebilir — Durum: ${peerResult.peer_status} (${peerResult.latency_ms} ms)`
                  : `Eş düğüme ulaşılamadı: ${peerResult.error || "Bağlantı zaman aşımı"}`}
              </span>
            </div>
          </div>
        )}

        {canWrite && (
          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold text-white shadow-sm transition cursor-pointer ${bg} ${hover}`}
            >
              <Save size={14} />
              <span>{saving ? "Kaydediliyor..." : "Yapılandırmayı Kaydet & Komutları Üret"}</span>
            </button>
          </div>
        )}
      </form>

      {/* Ready-to-Run Odin HA CLI Deployment Commands */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Terminal size={17} className={text} />
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Tek Komutla Nornia Odin HA Kurulum Scriptleri
            </h3>
          </div>
          <div className="flex gap-1.5 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl">
            {[
              { id: "pair_primary", label: "1. Sunucu (Primary)" },
              { id: "pair_standby", label: "2. Sunucu (Standby)" },
              { id: "geo_edge", label: "Geo-DR Edge VIP" }
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveCmdTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  activeCmdTab === t.id
                    ? `${bg} text-white shadow-sm`
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative rounded-xl bg-slate-950 border border-slate-800 p-4">
          <button
            type="button"
            onClick={() => handleCopy(activeCmdTab, deployCmds[activeCmdTab])}
            className={`absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-white transition cursor-pointer ${bg} ${hover}`}
          >
            {copiedKey === activeCmdTab ? <Check size={12} /> : <Copy size={12} />}
            <span>{copiedKey === activeCmdTab ? "Kopyalandı" : "Kopyala"}</span>
          </button>
          <pre className="text-xs font-mono text-sky-300 overflow-x-auto pr-24 leading-relaxed whitespace-pre-wrap">
            {deployCmds[activeCmdTab] || "# Yukarıdaki IP bilgilerini girip kaydedin."}
          </pre>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
          Not: 2-Sunucu Aktif-Pasif HA modunda Primary sunucu çöktüğünde Keepalived VRRP ortalama <strong>4 saniye</strong> içinde
          Ortak VIP adresini Standby düğüme devreder, <code>nornia-odin-ha-notify.sh</code> otomatik olarak PostgreSQL veritabanını
          <code>pg_promote</code> ile yazılabilir Primary moda alır, Asterisk &amp; Nornia servislerini devreye sokar. Tam 2+1 Veri Merkezi
          (Patroni RPO=0 + MinIO Geo-S3 + Witness Quorum) kurulumu için <code>dokuman.nornia.com.tr/nornia-odin</code> kılavuzunu kullanın.
        </p>
      </div>
    </div>
  );
}
