import React, { useState, useEffect } from "react";
import { Building2, ChevronDown, Check, ShieldCheck, Globe } from "lucide-react";
import useClickOutside from "../utils/useClickOutside";
import { isProviderRootSession } from "../utils/authStorage";
import { useTheme } from "../utils/theme";

const ALL_TENANTS_OPTION = { id: "all", name: "Tüm Sistemler (Tümünü Gör)", code: "all", is_all: true };

export default function TenantSwitcher({ backendHost, currentUser, currentRolePermissions = null }) {
  const { text, lightBg, lightText, borderLight } = useTheme();
  const [tenants, setTenants] = useState([]);
  const [activeTenant, setActiveTenant] = useState(null);
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useClickOutside(() => setIsOpen(false));

  const isNorniaRoot =
    typeof window !== "undefined" && sessionStorage.getItem("is_nornia_root") === "true";
  const userTidLow = String(currentUser?.tenant_id || "tenant-default").trim().toLowerCase();
  const isDefaultTenantUser = userTidLow === "" || userTidLow === "tenant-default" || userTidLow === "default";

  // Role-based permission check:
  // - Secondary tenant users NEVER see or use the tenant switcher
  // - Platform root (Nornia Root SSO) always has access
  // - Default-tenant users (admin or custom roles) see it ONLY if their role has 'tenant_switcher:access' (or '*')
  const hasRolePerm = Array.isArray(currentRolePermissions)
    ? currentRolePermissions.includes("*") ||
      currentRolePermissions.includes("tenant_switcher:access") ||
      currentRolePermissions.includes("tenant_switcher")
    : isProviderRootSession(currentUser);

  const canSwitchTenants = Boolean(currentUser) && (isNorniaRoot || (isDefaultTenantUser && hasRolePerm));

  useEffect(() => {
    if (!canSwitchTenants) {
      setTenants([]);
      return;
    }
    fetchTenants();

    const handleExternalTenantUpdate = () => {
      fetchTenants();
    };
    if (typeof window !== "undefined") {
      window.addEventListener("tenantChanged", handleExternalTenantUpdate);
      return () => window.removeEventListener("tenantChanged", handleExternalTenantUpdate);
    }
  }, [canSwitchTenants]);

  // Lock tenant for non-switcher users based on currentUser.tenant_id or tenant_name
  useEffect(() => {
    if (currentUser && !canSwitchTenants) {
      const userTenantId = currentUser.tenant_id || "tenant-default";
      const matched = tenants.find(t => t.id === userTenantId || t.code === userTenantId) || {
        id: userTenantId,
        name: currentUser.tenant_name || currentUser.company_name || activeTenant?.name || "Kurumsal Müşteri",
        code: userTenantId
      };
      setActiveTenant(matched);
      if (typeof window !== "undefined") {
        localStorage.setItem("active_tenant_id", matched.id);
      }
    }
  }, [currentUser, canSwitchTenants, tenants]);

  const fetchTenants = async () => {
    try {
      const host = backendHost || (typeof window !== "undefined" ? window.location.host : "localhost:3000");
      const protocol = typeof window !== "undefined" ? window.location.protocol : "http:";

      let res = await fetch(`${protocol}//${host}/api/settings/tenants`);
      if (!res.ok) {
        res = await fetch(`${protocol}//${host}/api/tenants`);
      }
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          setTenants(data);
          const savedTenantId = localStorage.getItem("active_tenant_id") || "tenant-default";
          if (savedTenantId === "all") {
            setActiveTenant(ALL_TENANTS_OPTION);
            localStorage.setItem("active_tenant_name", ALL_TENANTS_OPTION.name);
          } else {
            const matched = data.find(t => t.id === savedTenantId) || data[0];
            setActiveTenant(matched);
            if (matched?.name) {
              localStorage.setItem("active_tenant_name", matched.name);
            }
          }
        }
      }
    } catch (e) {
      console.error("Failed to load tenants", e);
    }
  };

  const toggleDropdown = () => {
    if (!canSwitchTenants) return;
    if (!isOpen) {
      fetchTenants();
    }
    setIsOpen(!isOpen);
  };

  const handleSelectTenant = (tenant) => {
    if (!canSwitchTenants) return;
    setActiveTenant(tenant);
    if (typeof window !== "undefined") {
      localStorage.setItem("active_tenant_id", tenant.id);
      if (tenant?.name) {
        localStorage.setItem("active_tenant_name", tenant.name);
      }
      window.dispatchEvent(new CustomEvent("tenantChanged", { detail: tenant }));
    }
    setIsOpen(false);
  };

  // Hide topbar Tenant Switcher when role lacks tenant_switcher:access OR in single-tenant installations
  if (!canSwitchTenants || !activeTenant || tenants.length <= 1) {
    return null;
  }

  // Authorized multi-tenant view: Interactive Tenant Switcher dropdown
  return (
    <div ref={dropdownRef} className="relative z-30">
      <button
        onClick={toggleDropdown}
        className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200/70 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/80 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 transition-all shadow-sm cursor-pointer"
        title="Aktif Müşteri / Tenant Değiştir"
      >
        {activeTenant.id === 'all' ? (
          <Globe size={15} className="text-indigo-600 dark:text-indigo-400" />
        ) : (
          <Building2 size={15} className={text} />
        )}
        <div className="flex flex-col text-left leading-tight">
          <span className="text-[9px] text-slate-400 dark:text-slate-400 font-extrabold uppercase tracking-wider">Aktif Sistem</span>
          <span className={`font-bold max-w-[130px] truncate ${activeTenant.id === 'all' ? 'text-indigo-600 dark:text-indigo-400 font-extrabold' : 'text-slate-800 dark:text-white'}`}>{activeTenant.name}</span>
        </div>
        <ChevronDown size={14} className={`text-slate-400 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`} />
      </button>

      {isOpen && (
        <div className="absolute left-0 mt-2 w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 z-50">
          <div className="p-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
              <ShieldCheck size={14} className={text} />
              <span>Müşteri (Tenant) Seçici</span>
            </div>
            <span className={`text-[10px] ${lightBg} ${lightText} px-2 py-0.5 rounded-md font-extrabold`}>
              {tenants.length} Tenant
            </span>
          </div>

          <div className="max-h-64 overflow-y-auto p-1.5 space-y-1">
            {/* Global All Tenants Option */}
            <button
              onClick={() => handleSelectTenant(ALL_TENANTS_OPTION)}
              className={`w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-bold transition-all text-left ${
                activeTenant.id === 'all'
                  ? "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-900/60 shadow-sm"
                  : "bg-slate-50/80 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300 hover:bg-indigo-50/60 dark:hover:bg-indigo-950/30 hover:text-indigo-600 border border-slate-200/60 dark:border-slate-800"
              }`}
            >
              <div className="flex items-center gap-2">
                <Globe size={15} className={activeTenant.id === 'all' ? "text-indigo-600 dark:text-indigo-400" : "text-slate-400"} />
                <div className="flex flex-col leading-tight">
                  <span className="font-extrabold">Tüm Sistemler (Tümünü Gör)</span>
                  <span className="text-[10px] text-slate-400 font-mono">Tüm Tenant verilerini filtrelemeden getir</span>
                </div>
              </div>
              {activeTenant.id === 'all' && (
                <Check size={16} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
              )}
            </button>

            <div className="border-t border-slate-100 dark:border-slate-800 my-1"></div>

            {tenants.map((tenant) => (
              <button
                key={tenant.id}
                onClick={() => handleSelectTenant(tenant)}
                className={`w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-bold transition-all text-left ${
                  activeTenant.id === tenant.id
                    ? `${lightBg} ${lightText} border ${borderLight} shadow-sm`
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-white border border-transparent"
                }`}
              >
                <div className="flex flex-col leading-tight">
                  <span className="font-bold">{tenant.name}</span>
                  <span className="text-[10px] text-slate-400 font-mono">Tenant ID: {tenant.tenant_num_id || 100} ({tenant.id})</span>
                </div>

                {activeTenant.id === tenant.id && (
                  <Check size={16} className={`${text} shrink-0`} />
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
