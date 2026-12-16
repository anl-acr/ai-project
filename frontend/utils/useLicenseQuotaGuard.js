import { useState, useEffect, useCallback, useRef } from "react";

const RESOURCE_FALLBACK_LABELS = {
  users: "Dahili Kullanıcılar",
  trunks: "SIP Trunk Dış Hat",
  queues: "ACD Kuyruklar",
  announcements: "Anonslar",
  inbound_rules: "Gelen Arama Kuralı",
  outbound_rules: "Giden Arama Kuralı",
  pickup_groups: "Çağrı Toplama Grubu",
  subscriber_groups: "Abone Grubu",
  phonebook_contacts: "Rehber Kişileri",
  conference_rooms: "Konferans Odaları",
  emergency_alerts: "Acil Durum Bildirim Profilleri",
  speed_dials: "Hızlı Arama Kayıtları",
  blacklist_entries: "Numara Engelleme (Karaliste)",
  locations: "Lokasyonlar",
  departments: "Departmanlar",
  call_flows: "Arama Akış Yönetimi",
  dialers: "Dış Arama (Dialer) Kampanyaları",
  agents: "AI Temsilcileri",
  rag_docs: "Bilgi Bankası (RAG) Doküman",
  scenarios: "Kural & Senaryo Editörü",
  tenants: "Müşteri (Tenant)",
};

function buildLicenseStatusUrl(backendHost) {
  if (typeof window === "undefined") return "/api/settings/license/status";
  const protocol = window.location.protocol;
  const host = backendHost || window.location.host;
  const base = host.startsWith("http://") || host.startsWith("https://")
    ? host.replace(/\/+$/, "")
    : `${protocol}//${host}`;
  return `${base}/api/settings/license/status?t=${Date.now()}`;
}

export function useLicenseQuotaGuard(backendHost, defaultResourceKey = null) {
  const [licenseData, setLicenseData] = useState(null);
  const [quotaModal, setQuotaModal] = useState({
    isOpen: false,
    label: "",
    used: 0,
    limit: 0,
    tenantName: "",
    resourceKey: "",
  });
  const latestDataRef = useRef(null);

  const fetchLiveLicenseStatus = useCallback(async () => {
    if (typeof window === "undefined") return null;
    try {
      const activeTenant = localStorage.getItem("active_tenant_id") || "tenant-default";
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);
      const res = await fetch(buildLicenseStatusUrl(backendHost), {
        credentials: "include",
        headers: {
          "X-Tenant-ID": activeTenant,
        },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        latestDataRef.current = data;
        setLicenseData(data);
        return data;
      }
    } catch (_) {
      // Fallback to cached state if offline/timeout
    }
    return latestDataRef.current;
  }, [backendHost]);

  useEffect(() => {
    fetchLiveLicenseStatus();
    if (typeof window === "undefined") return undefined;
    const onTenantChanged = () => {
      latestDataRef.current = null;
      fetchLiveLicenseStatus();
    };
    window.addEventListener("tenantChanged", onTenantChanged);
    return () => window.removeEventListener("tenantChanged", onTenantChanged);
  }, [fetchLiveLicenseStatus]);

  const closeQuotaModal = useCallback(() => {
    setQuotaModal((prev) => ({ ...prev, isOpen: false }));
  }, []);

  /**
   * Checks live license quota BEFORE opening an Add modal or starting a create flow.
   * If used >= limit (and not unlimited), opens LicenseQuotaModal immediately and blocks `onAllowed`.
   */
  const guardQuota = useCallback(
    async (onAllowed, opts = {}) => {
      const resourceKey = opts.resource || defaultResourceKey;
      const localCount = Number.isFinite(Number(opts.currentCount)) ? Number(opts.currentCount) : null;
      const customLabel = opts.label || "";

      if (!resourceKey) {
        if (typeof onAllowed === "function") onAllowed();
        return true;
      }

      const fresh = await fetchLiveLicenseStatus();
      const q = fresh?.quotas?.[resourceKey];

      if (q && !q.is_unlimited && q.limit !== null && q.limit !== undefined) {
        const limitVal = Number(q.limit);
        const serverUsed = Number(q.used || 0);
        const effUsed = localCount !== null ? Math.max(serverUsed, localCount) : serverUsed;
        if (effUsed >= limitVal) {
          setQuotaModal({
            isOpen: true,
            label: customLabel || q.label || RESOURCE_FALLBACK_LABELS[resourceKey] || resourceKey,
            used: effUsed,
            limit: limitVal,
            tenantName: fresh?.tenant_name || "",
            resourceKey,
          });
          return false;
        }
      } else if (fresh && !fresh.is_unlimited && fresh.limits) {
        // Backwards-compatible fallback if backend hasn't populated `quotas` yet
        const limitKey = `max_${resourceKey}`;
        const rawLim = fresh.limits[limitKey] ?? (resourceKey === "agents" ? fresh.limits.max_ai_agents : undefined);
        if (rawLim !== null && rawLim !== undefined && localCount !== null) {
          const limitVal = Number(rawLim);
          if (localCount >= limitVal) {
            setQuotaModal({
              isOpen: true,
              label: customLabel || RESOURCE_FALLBACK_LABELS[resourceKey] || resourceKey,
              used: localCount,
              limit: limitVal,
              tenantName: fresh?.tenant_name || "",
              resourceKey,
            });
            return false;
          }
        }
      }

      if (typeof onAllowed === "function") onAllowed();
      return true;
    },
    [defaultResourceKey, fetchLiveLicenseStatus]
  );

  const getQuotaInfo = useCallback(
    (resourceKey = defaultResourceKey) => {
      if (!resourceKey) return null;
      return licenseData?.quotas?.[resourceKey] || null;
    },
    [licenseData, defaultResourceKey]
  );

  return {
    licenseData,
    guardQuota,
    getQuotaInfo,
    refreshQuota: fetchLiveLicenseStatus,
    quotaModalProps: {
      isOpen: quotaModal.isOpen,
      onClose: closeQuotaModal,
      label: quotaModal.label,
      used: quotaModal.used,
      limit: quotaModal.limit,
      tenantName: quotaModal.tenantName,
    },
  };
}

export default useLicenseQuotaGuard;
