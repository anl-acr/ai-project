import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Smartphone,
  Search,
  Plus,
  Trash2,
  Edit2,
  X,
  RefreshCw,
  CheckCircle,
  AlertTriangle,
  Monitor,
  Tag,
  User,
  FileText,
  FileCode,
  Download,
  Upload,
  Copy,
  Check,
  Globe,
  Network,
  Server,
  Settings,
  Save,
  Zap,
  Power,
  Wifi,
  ChevronDown,
  Cpu,
  FolderOpen,
  Terminal,
} from "lucide-react";
import * as XLSX from "../../utils/excelHelper";
import ExcelImportModal from "../common/ExcelImportModal";
import ConfirmDeleteModal from "../dashboard/ConfirmDeleteModal";
import TablePagination from "../ui/TablePagination";
import PhoneFirmwareTab from "./PhoneFirmwareTab";
import TftpDirectoryTab from "./TftpDirectoryTab";
import TftpLogTab from "./TftpLogTab";
import ProvisionConfigInspectorModal from "./ProvisionConfigInspectorModal";
import { useTheme } from "../../utils/theme";
import { resolvePhonePhotoSpec } from "../../utils/deskphonePhotoCatalog";
import { detectBrandFromMacLocal } from "../../utils/macVendorLookup";

function detectBrandFromMacInput(rawMac) {
  return detectBrandFromMacLocal(rawMac);
}

export default function AutoprovisionPanel({ backendHost = "localhost:8000" }) {
  const { bg, hover, text, border, ring, lightBg, borderLight } = useTheme();

  const [activeTab, setActiveTab] = useState("devices"); // "devices" | "firmware" | "directory" | "logs"
  const [fwSummary, setFwSummary] = useState({ packageCount: 0, pendingCount: 0 });
  const [tftpDirCount, setTftpDirCount] = useState(null);
  const [tftpLogCount, setTftpLogCount] = useState(0);
  const [jumpDirFilename, setJumpDirFilename] = useState("");
  const tabRefs = useRef({});
  const [devices, setDevices] = useState([]);
  const [pendingDevices, setPendingDevices] = useState([]);
  const [pendingAssignUsers, setPendingAssignUsers] = useState({});
  const [assigningPendingMac, setAssigningPendingMac] = useState("");
  const [deletePendingTarget, setDeletePendingTarget] = useState(null);
  const [modelCatalog, setModelCatalog] = useState([]);
  const [userSipDevicesMap, setUserSipDevicesMap] = useState({});
  const [recentLogs, setRecentLogs] = useState([]);
  const [users, setUsers] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notifyingMac, setNotifyingMac] = useState("");
  const [scanning, setScanning] = useState(false);
  const [scanMessage, setScanMessage] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [devPage, setDevPage] = useState(1);
  const [devPageSize, setDevPageSize] = useState(25);
  const [banner, setBanner] = useState(null); // { ok: boolean, text: string }
  const fileInputRef = useRef(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  // Modal states
  const [showModal, setShowModal] = useState(false);
  const [showScanModal, setShowScanModal] = useState(false);
  const [showLogsModal, setShowLogsModal] = useState(false);
  const [editingOriginalMac, setEditingOriginalMac] = useState("");
  const [scanResults, setScanResults] = useState([]);
  const [deleteTargetMac, setDeleteTargetMac] = useState(null);
  const [inspectConfigTarget, setInspectConfigTarget] = useState(null); // { key, label }

  // Form states
  const [macAddress, setMacAddress] = useState("");
  const [macDetectInfo, setMacDetectInfo] = useState(null); // { loading, brand, model, detectedIp, source, sourceLabel, oui }
  const macLookupTimerRef = useRef(null);
  const [ipAddress, setIpAddress] = useState("");
  const [brand, setBrand] = useState("Yealink");
  const [model, setModel] = useState("AUTO");
  const [modelFilter, setModelFilter] = useState("");
  const [assignedUserId, setAssignedUserId] = useState("");
  const [selectedSipDeviceId, setSelectedSipDeviceId] = useState("");
  const [newSipDeviceName, setNewSipDeviceName] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const [templateSearch, setTemplateSearch] = useState("");
  const templateDropdownRef = useRef(null);
  const templateSearchInputRef = useRef(null);
  const [connectionMode, setConnectionMode] = useState("lan");
  const [ciscoDriver, setCiscoDriver] = useState("chan_sip");

  // LAN / WAN Provisioning Network Config states
  const [netConfig, setNetConfig] = useState(null);
  const [showNetEditor, setShowNetEditor] = useState(false);
  const [netLocalIp, setNetLocalIp] = useState("");
  const [netLocalPort, setNetLocalPort] = useState("8000");
  const [netLocalScheme, setNetLocalScheme] = useState("http");
  const [netWanSipHost, setNetWanSipHost] = useState("");
  const [netWanProvBase, setNetWanProvBase] = useState("");
  const [netDefaultMode, setNetDefaultMode] = useState("lan");
  const [netSaving, setNetSaving] = useState(false);
  const [copiedKey, setCopiedKey] = useState("");

  const API_BASE =
    typeof window !== "undefined"
      ? `${window.location.protocol}//${backendHost}`
      : `http://${backendHost}`;

  const getAuthHeaders = React.useCallback(() => {
    const hdrs = {};
    if (typeof window !== "undefined") {
      try {
        const rawU = localStorage.getItem("aida_user") || sessionStorage.getItem("aida_user");
        if (rawU) {
          const parsed = JSON.parse(rawU);
          const uid = parsed?.id || parsed?.extension;
          if (uid) hdrs["X-User-ID"] = String(uid);
          if (parsed?.tenant_id) hdrs["X-Tenant-ID"] = String(parsed.tenant_id);
        }
        const activeTenant = localStorage.getItem("active_tenant_id");
        if (activeTenant) hdrs["X-Tenant-ID"] = activeTenant;
      } catch {}
    }
    return hdrs;
  }, []);

  const flashBanner = (ok, msg) => {
    setBanner({ ok, text: msg });
    setTimeout(() => setBanner(null), 5000);
  };

  const copyWithFeedback = (val, key) => {
    if (!val || typeof navigator === "undefined") return;
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(""), 2000);
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    const onOutside = (e) => {
      if (templateDropdownRef.current && !templateDropdownRef.current.contains(e.target)) {
        setTemplateMenuOpen(false);
      }
    };
    const onEsc = (e) => {
      if (e.key === "Escape") setTemplateMenuOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onEsc);
    };
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [resDev, resUsers, resTemplates, resNet] = await Promise.all([
        fetch(`${API_BASE}/api/settings/autoprovision`),
        fetch(`${API_BASE}/api/settings/users`),
        fetch(`${API_BASE}/api/settings/autoprovision_templates`),
        fetch(`${API_BASE}/api/settings/autoprovision/network`).catch(() => null),
      ]);

      if (resDev.ok) {
        const dataDev = await resDev.json();
        if (Array.isArray(dataDev)) {
          setDevices(dataDev);
        } else if (dataDev.devices) {
          setDevices(dataDev.devices);
        }
        if (Array.isArray(dataDev.pending_devices)) {
          setPendingDevices(dataDev.pending_devices);
        }
        if (Array.isArray(dataDev.model_catalog)) {
          setModelCatalog(dataDev.model_catalog);
        }
        if (dataDev.user_sip_devices && typeof dataDev.user_sip_devices === "object") {
          setUserSipDevicesMap(dataDev.user_sip_devices);
        }
        if (Array.isArray(dataDev.recent_logs)) {
          setRecentLogs(dataDev.recent_logs);
        }
      }

      if (resUsers.ok) {
        const dataUsers = await resUsers.json();
        if (Array.isArray(dataUsers)) setUsers(dataUsers);
      }

      if (resTemplates.ok) {
        const dataTemplates = await resTemplates.json();
        if (Array.isArray(dataTemplates)) {
          setTemplates(dataTemplates);
        } else if (dataTemplates.templates) {
          setTemplates(dataTemplates.templates);
        }
      }

      if (resNet && resNet.ok) {
        const dataNet = await resNet.json();
        setNetConfig(dataNet);
        const n = dataNet.network || {};
        setNetLocalIp(n.configured_local_ip || n.local_ip || "");
        setNetLocalPort(String(n.local_port || 8000));
        setNetLocalScheme(n.local_scheme || "http");
        setNetWanSipHost(n.configured_wan_sip_host || n.wan_sip_host || "");
        setNetWanProvBase(n.configured_wan_prov_base || n.wan_prov_base || "");
        setNetDefaultMode(n.default_mode || "lan");
      }
    } catch (err) {
      console.error("Oto-provizyon verileri yüklenemedi:", err);
      flashBanner(false, "Veriler yüklenirken bağlantı hatası oluştu.");
    } finally {
      setLoading(false);
    }
  };

  const brandList = useMemo(() => {
    const order = ["Yealink", "Grandstream", "Fanvil", "Cisco"];
    const found = new Set(modelCatalog.map((m) => m.brand));
    return order.filter((b) => found.size === 0 || found.has(b));
  }, [modelCatalog]);

  const modelsForSelectedBrand = useMemo(() => {
    const list = modelCatalog.filter((m) => m.brand.toLowerCase() === String(brand || "Yealink").toLowerCase());
    const q = modelFilter.trim().toLowerCase();
    if (!q) return list;
    return list.filter((m) => m.model.toLowerCase().includes(q) || m.label.toLowerCase().includes(q));
  }, [modelCatalog, brand, modelFilter]);

  const groupedTemplatesForSelectedModel = useMemo(() => {
    const bLow = String(brand || "").trim().toLowerCase();
    const mLow = String(model || "").trim().toLowerCase();
    const exactMatch = [];
    const sameBrand = [];
    const otherCustom = [];
    templates.forEach((t) => {
      const tb = String(t.brand || "").trim().toLowerCase();
      const tm = String(t.model || "").trim().toLowerCase();
      if (tb === bLow && tm && tm === mLow) {
        exactMatch.push(t);
      } else if (tb === bLow) {
        sameBrand.push(t);
      } else if (!t.is_system) {
        otherCustom.push(t);
      }
    });
    return { exactMatch, sameBrand, otherCustom };
  }, [templates, brand, model]);

  const handleSaveNetworkConfig = async () => {
    setNetSaving(true);
    try {
      const res = await fetch(`${API_BASE}/api/settings/autoprovision/network`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          local_ip: netLocalIp.trim(),
          local_port: parseInt(netLocalPort, 10) || 8000,
          local_scheme: netLocalScheme,
          wan_sip_host: netWanSipHost.trim(),
          wan_prov_base: netWanProvBase.trim(),
          default_mode: netDefaultMode,
        }),
      });
      if (res.ok) {
        const d = await res.json();
        setNetConfig(d);
        setShowNetEditor(false);
        flashBanner(true, "Provizyon ağ ve yerel IP ayarları kaydedildi.");
      } else {
        flashBanner(false, "Ağ ayarları kaydedilemedi.");
      }
    } catch (err) {
      flashBanner(false, "Ağ ayarları kaydedilemedi.");
    } finally {
      setNetSaving(false);
    }
  };

  const scanNetwork = async () => {
    setScanning(true);
    setScanResults([]);
    setScanMessage("");
    try {
      const res = await fetch(`${API_BASE}/api/settings/autoprovision/scan`);
      const data = await res.json();
      if (data.status === "success") {
        setScanResults(data.discovered || []);
        setScanMessage(data.message || "");
      }
    } catch (err) {
      setScanMessage("Ağ taraması sırasında hata oluştu.");
    } finally {
      setScanning(false);
    }
  };

  const findBestTemplateIdForModel = (bVal, mVal, tplList = templates) => {
    const bLow = String(bVal || "").trim().toLowerCase();
    const mLow = String(mVal || "").trim().toLowerCase();
    if (!bLow || !mLow || !Array.isArray(tplList)) return "";
    // 1. Prefer user's custom template for this exact brand+model
    const exactCustom = tplList.find(
      (t) => !t.is_system && String(t.brand || "").trim().toLowerCase() === bLow && String(t.model || "").trim().toLowerCase() === mLow
    );
    if (exactCustom) return String(exactCustom.id);
    // 2. Otherwise auto-select official built-in system template for this exact brand+model
    const exactSystem = tplList.find(
      (t) => t.is_system && String(t.brand || "").trim().toLowerCase() === bLow && String(t.model || "").trim().toLowerCase() === mLow
    );
    if (exactSystem) return String(exactSystem.id);
    return "";
  };

  const handleMacInputChange = (val) => {
    setMacAddress(val);
    const hexClean = String(val || "").replace(/[^a-fA-F0-9]/g, "");
    const detected = detectBrandFromMacInput(val);
    if (detected && detected !== brand) {
      setBrand(detected);
      const nextModel = editingOriginalMac && model !== "AUTO"
        ? (modelCatalog.find((m) => m.brand === detected)?.model || "AUTO")
        : "AUTO";
      setModel(nextModel);
      setTemplateId(nextModel === "AUTO" ? "" : findBestTemplateIdForModel(detected, nextModel));
    }

    if (macLookupTimerRef.current) {
      clearTimeout(macLookupTimerRef.current);
      macLookupTimerRef.current = null;
    }
    if (hexClean.length < 6) {
      setMacDetectInfo(null);
      return;
    }

    setMacDetectInfo((prev) => ({
      ...(prev || {}),
      loading: true,
      brand: detected || prev?.brand || "",
      oui: `${hexClean.slice(0, 2)}:${hexClean.slice(2, 4)}:${hexClean.slice(4, 6)}`.toUpperCase(),
    }));

    macLookupTimerRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`${API_BASE}/api/settings/autoprovision/lookup-mac?mac=${encodeURIComponent(val)}`);
        if (!res.ok) {
          setMacDetectInfo((prev) => (prev ? { ...prev, loading: false } : null));
          return;
        }
        const js = await res.json();
        setMacDetectInfo({
          loading: false,
          brand: js.brand || "",
          model: js.model || "",
          detectedIp: js.detected_ip || "",
          source: js.source || "unknown",
          sourceLabel: js.source_label || "",
          oui: js.oui || "",
        });
        if (js.brand) {
          setBrand(js.brand);
          if (js.model) {
            setModel(js.model);
            setTemplateId(findBestTemplateIdForModel(js.brand, js.model));
          } else if (!editingOriginalMac) {
            setModel("AUTO");
            setTemplateId("");
          }
        }
        if (js.detected_ip) {
          setIpAddress((curr) => (curr && curr.trim() ? curr : js.detected_ip));
        }
      } catch (_) {
        setMacDetectInfo((prev) => (prev ? { ...prev, loading: false } : null));
      }
    }, 260);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!macAddress.trim() || !assignedUserId) {
      flashBanner(false, "MAC adresi ve atanacak kullanıcı seçimi zorunludur.");
      return;
    }

    setSaving(true);
    try {
      const _bLow = String(brand || "").toLowerCase();
      const _mLow = String(model || "").toLowerCase();
      const _isCiscoEnt = _bLow.includes("cisco") && !_mLow.includes("mpp") && !_mLow.includes("3pcc") && !_mLow.includes("spa");
      const payload = {
        mac: macAddress.trim().toLowerCase(),
        original_mac: editingOriginalMac ? editingOriginalMac.trim().toLowerCase() : "",
        ip: ipAddress.trim(),
        brand: (brand || "Yealink").trim(),
        model: (model || "AUTO").trim(),
        assigned_user: assignedUserId,
        sip_device_id: selectedSipDeviceId || "",
        new_device_name: selectedSipDeviceId === "__CREATE_NEW__" ? newSipDeviceName.trim() : "",
        sip_driver: _isCiscoEnt ? (ciscoDriver === "sccp" ? "sccp" : "chan_sip") : "",
        template_id: templateId,
        connection_mode: connectionMode || "lan",
        provision_date: new Date().toISOString(),
      };

      const res = await fetch(`${API_BASE}/api/settings/autoprovision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const rawText = await res.text();
      let data = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch (eParse) {
        throw new Error(`Sunucu hatası (HTTP ${res.status})`);
      }
      if (!res.ok || data.status === "error") {
        throw new Error(data.detail || data.message || "Cihaz kaydedilemedi.");
      }

      if (Array.isArray(data.devices)) {
        setDevices(data.devices);
      } else {
        await fetchData();
      }
      if (Array.isArray(data.pending_devices)) {
        setPendingDevices(data.pending_devices);
      }
      if (data.user_sip_devices && typeof data.user_sip_devices === "object") {
        setUserSipDevicesMap(data.user_sip_devices);
      }
      setShowModal(false);
      flashBanner(true, data.message || "Cihaz kaydedildi ve dahili ile eşleştirildi.");
    } catch (err) {
      flashBanner(false, err.message || "Cihaz kaydedilirken hata oluştu.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTargetMac) return;
    try {
      const res = await fetch(`${API_BASE}/api/settings/autoprovision/${encodeURIComponent(deleteTargetMac)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Cihaz silinemedi.");
      if (Array.isArray(data.devices)) {
        setDevices(data.devices);
      } else {
        await fetchData();
      }
      if (Array.isArray(data.pending_devices)) {
        setPendingDevices(data.pending_devices);
      }
      if (data.user_sip_devices && typeof data.user_sip_devices === "object") {
        setUserSipDevicesMap(data.user_sip_devices);
      }
      flashBanner(true, data.message || "Cihaz ataması kaldırıldı.");
    } catch (err) {
      flashBanner(false, err.message || "Cihaz silinemedi.");
    } finally {
      setDeleteTargetMac(null);
    }
  };

  const handleDeviceNotify = async (dev, reboot = false) => {
    if (!dev?.mac) return;
    setNotifyingMac(`${dev.mac}:${reboot ? "reboot" : "sync"}`);
    try {
      const macKey = dev.mac_hex || dev.mac;
      const res = await fetch(`${API_BASE}/api/settings/autoprovision/${encodeURIComponent(macKey)}/notify`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ reboot }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Bildirim gönderilemedi.");
      flashBanner(Boolean(data.notified), data.message || "Komut iletildi.");
    } catch (err) {
      flashBanner(false, err.message || "Komut gönderilirken hata oluştu.");
    } finally {
      setNotifyingMac("");
    }
  };

  const handleExportExcel = () => {
    const data = devices.map((dev) => {
      const assignedUser = users.find(
        (u) => String(u.id) === String(dev.assigned_user) || String(u.extension) === String(dev.assigned_extension || dev.assigned_user)
      );
      const tmpl = templates.find((t) => String(t.id) === String(dev.template_id));
      return {
        "MAC Adresi": (dev.mac || "").toUpperCase(),
        "IP Adresi": dev.live_ip || dev.ip || "",
        Marka: dev.brand || "",
        Model: dev.model || "",
        "Ağ Modu": (dev.connection_mode || "lan").toUpperCase(),
        "Atanan Kullanıcı": assignedUser ? `${assignedUser.full_name} (${assignedUser.extension})` : dev.assigned_extension || "",
        Şablon: tmpl ? tmpl.name : "",
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "OtoProvizyon");
    XLSX.writeFile(workbook, "OtoProvizyon.xlsx");
  };

  const handleImportExcel = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      setLoading(true);
      try {
        const rows = await XLSX.readFileToJson(file);
        let importedCount = 0;

        for (const row of rows) {
          const macVal = String(row["MAC Adresi"] || row["MAC"] || "").trim().toLowerCase();
          if (!macVal) continue;
          const userRaw = String(row["Atanan Kullanıcı"] || "").trim();
          let resolvedUserId = userRaw;
          if (userRaw) {
            const foundUser = users.find(
              (u) =>
                String(u.id) === userRaw ||
                String(u.extension) === userRaw ||
                (u.full_name && u.full_name.toLowerCase() === userRaw.toLowerCase()) ||
                `${u.full_name} (${u.extension})`.toLowerCase() === userRaw.toLowerCase()
            );
            if (foundUser) resolvedUserId = String(foundUser.id);
          }
          if (!resolvedUserId) continue;

          const tmplRaw = String(row["Şablon"] || "").trim();
          const foundTmpl = tmplRaw
            ? templates.find((t) => String(t.id) === tmplRaw || (t.name && t.name.toLowerCase() === tmplRaw.toLowerCase()))
            : null;

          const r = await fetch(`${API_BASE}/api/settings/autoprovision`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              mac: macVal,
              ip: String(row["IP Adresi"] || row["IP"] || "").trim(),
              brand: String(row["Marka"] || "").trim(),
              model: String(row["Model"] || "").trim(),
              connection_mode: String(row["Ağ Modu"] || "lan").trim().toLowerCase(),
              assigned_user: resolvedUserId,
              template_id: foundTmpl ? foundTmpl.id : "",
              provision_date: new Date().toISOString(),
            }),
          });
          if (r.ok) importedCount += 1;
        }

        await fetchData();
        flashBanner(true, `${importedCount} cihaz Excel'den başarıyla içe aktarıldı ve eşleştirildi.`);
      } catch (err) {
        flashBanner(false, "Excel dosyası okunurken bir hata oluştu.");
      } finally {
        setLoading(false);
      }
      if (fileInputRef.current) fileInputRef.current.value = "";
    };
    reader.readAsBinaryString(file);
  };

  const getPhysicalDevicesForUser = (uid) => {
    if (!uid) return [];
    const uObj = users.find((u) => String(u.id) === String(uid) || String(u.extension) === String(uid));
    const direct = userSipDevicesMap[String(uid)];
    if (Array.isArray(direct) && direct.length > 0) return direct;
    if (uObj) {
      const byExt = userSipDevicesMap[String(uObj.extension || "")];
      if (Array.isArray(byExt) && byExt.length > 0) return byExt;
      // Direct fallback to user's own sip_devices from GET /api/settings/users (PostgreSQL)
      if (Array.isArray(uObj.sip_devices) && uObj.sip_devices.length > 0) {
        return uObj.sip_devices
          .filter((d) => d && ["desk_phone", "dect", "softphone"].includes(String(d.device_type || "").toLowerCase()))
          .map((d) => ({
            id: String(d.id || d.sip_username || ""),
            name: String(d.name || "Masa Telefonu"),
            device_type: String(d.device_type || "desk_phone"),
            sip_username: String(d.sip_username || ""),
            mac: String(d.mac || ""),
            brand: String(d.brand || ""),
            model: String(d.model || ""),
          }));
      }
    }
    return [];
  };

  const handleAssignedUserChange = (newUid, preferMac = "", preferDevId = "") => {
    setAssignedUserId(newUid);
    setNewSipDeviceName("");
    const phys = getPhysicalDevicesForUser(newUid);
    if (!phys.length) {
      setSelectedSipDeviceId("__CREATE_NEW__");
      return;
    }
    const cleanPreferMac = String(preferMac || "").replace(/[^a-fA-F0-9]/g, "").toLowerCase();
    if (preferDevId && phys.some((d) => String(d.id) === String(preferDevId))) {
      setSelectedSipDeviceId(String(preferDevId));
      return;
    }
    if (cleanPreferMac) {
      const byMac = phys.find((d) => String(d.mac || "").replace(/[^a-fA-F0-9]/g, "").toLowerCase() === cleanPreferMac);
      if (byMac) {
        setSelectedSipDeviceId(String(byMac.id));
        return;
      }
    }
    const firstEmpty = phys.find((d) => !String(d.mac || "").trim());
    if (firstEmpty) {
      setSelectedSipDeviceId(String(firstEmpty.id));
      return;
    }
    // All existing SIP slots already have a MAC -> default to creating a fresh 2nd SIP account!
    setSelectedSipDeviceId("__CREATE_NEW__");
  };

  const openAddModal = () => {
    setEditingOriginalMac("");
    setMacAddress("");
    setIpAddress("");
    setMacDetectInfo(null);
    setBrand("Yealink");
    setModel("AUTO");
    setModelFilter("");
    setAssignedUserId("");
    setSelectedSipDeviceId("");
    setNewSipDeviceName("");
    setTemplateId("");
    setTemplateMenuOpen(false);
    setTemplateSearch("");
    setConnectionMode(netDefaultMode || "lan");
    setCiscoDriver("chan_sip");
    setShowModal(true);
  };

  const openEditModal = (dev) => {
    setEditingOriginalMac(dev.mac || "");
    setMacAddress(dev.mac || "");
    setMacDetectInfo(null);
    setIpAddress(dev.live_ip || dev.ip || "");
    const bVal = dev.brand || "Yealink";
    const mVal = dev.model || "AUTO";
    setBrand(bVal);
    setModel(mVal);
    setModelFilter("");
    const uidVal = String(dev.assigned_user || dev.assigned_extension || "");
    handleAssignedUserChange(uidVal, dev.mac || "", dev.sip_device_id || "");
    setTemplateId(dev.template_id || findBestTemplateIdForModel(bVal, mVal));
    setTemplateMenuOpen(false);
    setTemplateSearch("");
    setConnectionMode(dev.connection_mode || "lan");
    setCiscoDriver(String(dev.sip_driver || "").toLowerCase() === "sccp" ? "sccp" : "chan_sip");
    setShowModal(true);
  };

  const handleSelectDiscovered = (dev) => {
    setEditingOriginalMac("");
    setMacAddress(dev.mac || "");
    setIpAddress(dev.ip || "");
    const bVal = dev.brand || "Yealink";
    const mVal = dev.model || "T42S";
    setBrand(bVal);
    setModel(mVal);
    setModelFilter("");
    setAssignedUserId("");
    setSelectedSipDeviceId("");
    setNewSipDeviceName("");
    setTemplateId(findBestTemplateIdForModel(bVal, mVal));
    setTemplateMenuOpen(false);
    setTemplateSearch("");
    setConnectionMode("lan");
    setCiscoDriver("chan_sip");
    setShowScanModal(false);
    setShowModal(true);
  };

  const handleQuickAssignPending = async (dev) => {
    const uid = String(pendingAssignUsers[dev.mac_hex] || "").trim();
    if (!uid) {
      flashBanner(false, "Lütfen önce bu cihazın atanacağı dahili kullanıcıyı seçin.");
      return;
    }
    setAssigningPendingMac(dev.mac_hex);
    try {
      const bVal = dev.brand || detectBrandFromMacInput(dev.mac) || "Yealink";
      const mVal = dev.model || "AUTO";
      const res = await fetch(`${API_BASE}/api/settings/autoprovision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mac: String(dev.mac || "").toLowerCase(),
          ip: dev.ip || "",
          brand: bVal,
          model: mVal,
          assigned_user: uid,
          sip_device_id: "",
          template_id: mVal !== "AUTO" ? findBestTemplateIdForModel(bVal, mVal) : "",
          connection_mode: dev.mode || netDefaultMode || "lan",
          provision_date: new Date().toISOString(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        flashBanner(false, data?.detail || "Cihaz atanamadı.");
        return;
      }
      if (Array.isArray(data.devices)) setDevices(data.devices);
      if (Array.isArray(data.pending_devices)) setPendingDevices(data.pending_devices);
      if (data.user_sip_devices) setUserSipDevicesMap(data.user_sip_devices);
      setPendingAssignUsers((prev) => {
        const next = { ...prev };
        delete next[dev.mac_hex];
        return next;
      });
      flashBanner(true, data.message || `${dev.mac} cihazı başarıyla atandı.`);
    } catch (_) {
      flashBanner(false, "Atama sırasında sunucu bağlantı hatası oluştu.");
    } finally {
      setAssigningPendingMac("");
    }
  };

  const openPendingInModal = (dev) => {
    setEditingOriginalMac("");
    setMacAddress(dev.mac || "");
    setIpAddress(dev.ip || "");
    const bVal = dev.brand || detectBrandFromMacInput(dev.mac) || "Yealink";
    const mVal = dev.model || "AUTO";
    setBrand(bVal);
    setModel(mVal);
    setModelFilter("");
    setMacDetectInfo({
      loading: false,
      brand: bVal,
      model: dev.model || "",
      detectedIp: dev.ip || "",
      source: dev.model ? "provision_history_ua" : "oui",
      sourceLabel: dev.model ? `${dev.protocol || "HTTP"} İsteği (User-Agent)` : "Bekleyen Cihaz İsteği",
      oui: String(dev.mac || "").slice(0, 8),
    });
    const preUid = String(pendingAssignUsers[dev.mac_hex] || "");
    setAssignedUserId(preUid);
    if (preUid) {
      handleAssignedUserChange(preUid, dev.mac || "", "");
    } else {
      setSelectedSipDeviceId("");
    }
    setNewSipDeviceName("");
    setTemplateId(mVal !== "AUTO" ? findBestTemplateIdForModel(bVal, mVal) : "");
    setTemplateMenuOpen(false);
    setTemplateSearch("");
    setConnectionMode(dev.mode || netDefaultMode || "lan");
    setCiscoDriver("chan_sip");
    setShowModal(true);
  };

  const handleConfirmDismissPending = async () => {
    if (!deletePendingTarget) return;
    const targetKey = deletePendingTarget.mac;
    setDeletePendingTarget(null);
    try {
      const res = await fetch(`${API_BASE}/api/settings/autoprovision/pending/${encodeURIComponent(targetKey)}`, {
        method: "DELETE",
      });
      const js = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(js.pending_devices)) {
        setPendingDevices(js.pending_devices);
        flashBanner(true, targetKey === "all" ? "Bekleyen cihaz listesi temizlendi." : `${targetKey} bekleyen listeden kaldırıldı.`);
      }
    } catch (_) {
      flashBanner(false, "Bekleyen cihaz kaldırılırken hata oluştu.");
    }
  };

  const openScanModal = () => {
    setShowScanModal(true);
    scanNetwork();
  };

  const openLogsModal = () => {
    setShowLogsModal(true);
    fetchData();
  };

  const filteredDevices = devices.filter((d) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (d.mac && d.mac.toLowerCase().includes(q)) ||
      (d.brand && d.brand.toLowerCase().includes(q)) ||
      (d.model && d.model.toLowerCase().includes(q)) ||
      (d.live_ip && d.live_ip.includes(q)) ||
      (d.ip && d.ip.includes(q)) ||
      (d.assigned_user_name && d.assigned_user_name.toLowerCase().includes(q)) ||
      (d.assigned_extension && String(d.assigned_extension).includes(q))
    );
  });

  return (
    <div className="w-full flex flex-col gap-6">
      {/* Header */}
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className={`p-2.5 ${lightBg} ${text} rounded-xl`}>
            <Smartphone size={20} />
          </div>
          <div>
            <h3 className="font-bold text-sm text-slate-800 dark:text-white uppercase tracking-wider">
              OTOPROVİZYON
            </h3>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 font-medium">
              Fiziksel IP telefonların MAC adresini dahili abonelere eşleştirin; Kullanıcı SIP ayarları ve Masa Telefonum ekranıyla otomatik senkronize olur.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Tab Switcher: Cihazlar / Firmware Yönetimi / Dizin / Log */}
          <div
            role="tablist"
            aria-label="Oto Provizyon Sekmeleri"
            onKeyDown={(e) => {
              const order = ["devices", "pending", "firmware", "directory", "logs"];
              const idx = order.indexOf(activeTab);
              if (idx === -1) return;
              let nextIdx = -1;
              if (e.key === "ArrowRight") nextIdx = (idx + 1) % order.length;
              else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + order.length) % order.length;
              else if (e.key === "Home") nextIdx = 0;
              else if (e.key === "End") nextIdx = order.length - 1;
              if (nextIdx >= 0) {
                e.preventDefault();
                const nextId = order[nextIdx];
                setActiveTab(nextId);
                tabRefs.current[nextId]?.focus();
                tabRefs.current[nextId]?.scrollIntoView({ block: "nearest", inline: "nearest" });
              }
            }}
            className="inline-flex items-center flex-nowrap overflow-x-auto max-w-full p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/70 dark:border-slate-700/70"
          >
            <button
              ref={(el) => { tabRefs.current.devices = el; }}
              id="autoprov-tab-devices"
              type="button"
              role="tab"
              aria-selected={activeTab === "devices"}
              tabIndex={activeTab === "devices" ? 0 : -1}
              onClick={() => setActiveTab("devices")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer shrink-0 whitespace-nowrap border-b-2 ${
                activeTab === "devices"
                  ? `${bg} text-white shadow-sm border-white/70`
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border-transparent"
              }`}
            >
              <Smartphone size={13} />
              <span>Cihazlar ({devices.length})</span>
            </button>
            <button
              ref={(el) => { tabRefs.current.pending = el; }}
              id="autoprov-tab-pending"
              type="button"
              role="tab"
              aria-selected={activeTab === "pending"}
              tabIndex={activeTab === "pending" ? 0 : -1}
              onClick={() => setActiveTab("pending")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer shrink-0 whitespace-nowrap border-b-2 ${
                activeTab === "pending"
                  ? `${bg} text-white shadow-sm border-white/70`
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border-transparent"
              }`}
            >
              <Zap size={13} />
              <span>Bekleyen Cihazlar</span>
              {pendingDevices.length > 0 && (
                <span
                  className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[9px] font-black ${
                    activeTab === "pending"
                      ? "bg-white/25 text-white"
                      : "bg-amber-500 text-white animate-pulse"
                  }`}
                >
                  {pendingDevices.length}
                </span>
              )}
            </button>
            <button
              ref={(el) => { tabRefs.current.firmware = el; }}
              id="autoprov-tab-firmware"
              type="button"
              role="tab"
              aria-selected={activeTab === "firmware"}
              tabIndex={activeTab === "firmware" ? 0 : -1}
              onClick={() => setActiveTab("firmware")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer shrink-0 whitespace-nowrap border-b-2 ${
                activeTab === "firmware"
                  ? `${bg} text-white shadow-sm border-white/70`
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border-transparent"
              }`}
            >
              <Cpu size={13} />
              <span>Firmware Yönetimi</span>
              {fwSummary.pendingCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-amber-500 text-white text-[9px] font-black">
                  {fwSummary.pendingCount}
                </span>
              )}
            </button>
            <button
              ref={(el) => { tabRefs.current.directory = el; }}
              id="autoprov-tab-directory"
              type="button"
              role="tab"
              aria-selected={activeTab === "directory"}
              tabIndex={activeTab === "directory" ? 0 : -1}
              onClick={() => setActiveTab("directory")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer shrink-0 whitespace-nowrap border-b-2 ${
                activeTab === "directory"
                  ? `${bg} text-white shadow-sm border-white/70`
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border-transparent"
              }`}
            >
              <FolderOpen size={13} />
              <span>Dizin{tftpDirCount !== null ? ` (${tftpDirCount})` : ""}</span>
            </button>
            <button
              ref={(el) => { tabRefs.current.logs = el; }}
              id="autoprov-tab-logs"
              type="button"
              role="tab"
              aria-selected={activeTab === "logs"}
              tabIndex={activeTab === "logs" ? 0 : -1}
              onClick={() => setActiveTab("logs")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer shrink-0 whitespace-nowrap border-b-2 ${
                activeTab === "logs"
                  ? `${bg} text-white shadow-sm border-white/70`
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border-transparent"
              }`}
            >
              <Terminal size={13} />
              <span>Log</span>
              {tftpLogCount > 0 && (
                <span
                  className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[9px] font-black ${
                    activeTab === "logs"
                      ? "bg-white/25 text-white"
                      : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
                  }`}
                >
                  {tftpLogCount}
                </span>
              )}
            </button>
          </div>

          {activeTab === "devices" && (
            <>
              <div className="relative">
                <input
                  type="text"
                  placeholder="MAC, Dahili, İsim, Model..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className={`w-52 text-xs pl-8 pr-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring} transition-all`}
                />
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              </div>

              <button
                type="button"
                onClick={openScanModal}
                className="p-2 text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all h-8 w-8 flex items-center justify-center shrink-0 cursor-pointer"
                title="Ağdaki Yeni Cihazları Tara"
              >
                <Wifi size={15} className={scanning ? "animate-pulse" : ""} />
              </button>

              <button
                type="button"
                onClick={openLogsModal}
                className="relative p-2 text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all h-8 w-8 flex items-center justify-center shrink-0 cursor-pointer"
                title="Son Provizyon İstekleri (Canlı İzleme)"
              >
                <FileCode size={15} />
                {recentLogs.length > 0 && (
                  <span className={`absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full ${bg}`} />
                )}
              </button>

              <input type="file" accept=".xlsx, .xls" ref={fileInputRef} className="hidden" onChange={handleImportExcel} />

              <button
                type="button"
                onClick={() => setIsImportModalOpen(true)}
                className="p-2 text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 rounded-xl transition-all h-8 w-8 flex items-center justify-center shrink-0 cursor-pointer"
                title="Excel'den İçe Aktar (Import)"
              >
                <Upload size={16} />
              </button>

              <ExcelImportModal
                isOpen={isImportModalOpen}
                onClose={() => setIsImportModalOpen(false)}
                templateKey="autoprovision"
                isImporting={loading}
                onImportFile={(file) => handleImportExcel({ target: { files: [file] } })}
              />

              <button
                type="button"
                onClick={handleExportExcel}
                className="p-2 text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-xl transition-all h-8 w-8 flex items-center justify-center shrink-0 cursor-pointer"
                title="Excel'e Dışa Aktar (Export)"
              >
                <Download size={16} />
              </button>

              <button
                type="button"
                onClick={openAddModal}
                title="Yeni Masa Telefonu Eşleştir"
                className="bg-primary hover:bg-primary/90 text-white rounded-xl h-8 w-8 flex items-center justify-center shrink-0 transition-all shadow-sm cursor-pointer"
              >
                <Plus size={16} />
              </button>
            </>
          )}
        </div>
      </div>

      {activeTab === "pending" ? (
        <div role="tabpanel" aria-labelledby="autoprov-tab-pending" className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className={`w-9 h-9 rounded-xl ${lightBg} ${text} border ${borderLight} flex items-center justify-center shrink-0`}>
                  <Zap size={18} />
                </div>
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>Bağlanmayı Bekleyen Cihazlar (Plug &amp; Assign)</span>
                    {pendingDevices.length > 0 && (
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${lightBg} ${text} border ${borderLight}`}>
                        {pendingDevices.length} Cihaz
                      </span>
                    )}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Fişe takılıp santrale provizyon isteği gönderen (HTTP/HTTPS veya TFTP) ancak henüz dahiliye atanmamış IP telefonlar burada otomatik listelenir. Kullanıcıyı seçip tek tıkla atayabilirsiniz.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={fetchData}
                  disabled={loading}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-1.5 transition cursor-pointer"
                >
                  <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
                  <span>Yenile</span>
                </button>
                {pendingDevices.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDeletePendingTarget({ mac: "all", label: `tüm bekleyen cihazları (${pendingDevices.length} adet)` })}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/50 flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Trash2 size={13} />
                    <span>Listeyi Temizle</span>
                  </button>
                )}
              </div>
            </div>

            {pendingDevices.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <div className={`w-12 h-12 rounded-2xl mx-auto ${lightBg} ${text} border ${borderLight} flex items-center justify-center`}>
                  <CheckCircle size={22} />
                </div>
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  Şu an atanmayı bekleyen yeni IP telefon yok.
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  DHCP Option 66 veya provizyon URL&apos;si santrale yönlü yeni bir telefon fişe takıldığında MAC, IP, Marka ve kesin modeliyle anında buraya düşecektir.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-4">Cihaz (Marka / Model)</th>
                      <th className="py-2.5 px-3">MAC &amp; IP Adresi</th>
                      <th className="py-2.5 px-3">İstek Detayı</th>
                      <th className="py-2.5 px-3">Hızlı Kullanıcı Atama</th>
                      <th className="py-2.5 px-4 text-right">İşlemler</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {pendingDevices.map((pdev) => {
                      const ps = pdev.model ? resolvePhonePhotoSpec(pdev.brand, pdev.model) : null;
                      const isBusy = assigningPendingMac === pdev.mac_hex;
                      return (
                        <tr key={pdev.mac_hex} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              {ps ? (
                                <div className="w-11 h-9 rounded-lg bg-white border border-slate-200/80 dark:border-slate-700 p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
                                  <img src={ps.image} alt={`${pdev.brand} ${pdev.model}`} className="w-full h-full object-contain" />
                                </div>
                              ) : (
                                <div className={`w-9 h-9 rounded-lg ${lightBg} ${text} border ${borderLight} flex items-center justify-center shrink-0`}>
                                  <Smartphone size={16} />
                                </div>
                              )}
                              <div>
                                <div className="font-extrabold text-slate-800 dark:text-slate-100">
                                  {pdev.brand || "Bilinmeyen Marka"}
                                </div>
                                <div className="text-[10px] font-bold text-slate-500 mt-0.5">
                                  {pdev.model ? (
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-mono">
                                      {pdev.model}
                                    </span>
                                  ) : (
                                    <span className={`px-1.5 py-0.5 rounded ${lightBg} ${text} border ${borderLight}`}>
                                      Otomatik Model Algıla
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 font-mono">
                            <div className="font-bold text-slate-800 dark:text-slate-100">{pdev.mac}</div>
                            <div className="text-[11px] text-slate-500">{pdev.ip || "-"}</div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[10px] font-bold text-slate-700 dark:text-slate-300">
                                {pdev.protocol || "HTTP"}
                              </span>
                              <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300 truncate max-w-[160px]" title={pdev.filename || ""}>
                                {pdev.filename || "-"}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5 truncate max-w-[220px]" title={pdev.user_agent || ""}>
                              Son: {pdev.last_seen_at} ({pdev.hits_count || 1}x){pdev.user_agent ? ` • ${pdev.user_agent}` : ""}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2">
                              <select
                                value={pendingAssignUsers[pdev.mac_hex] || ""}
                                onChange={(e) =>
                                  setPendingAssignUsers((prev) => ({ ...prev, [pdev.mac_hex]: e.target.value }))
                                }
                                className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 min-w-[180px]"
                              >
                                <option value="">Kullanıcı / Dahili Seç...</option>
                                {users
                                  .filter((u) => u && u.extension)
                                  .sort((a, b) => String(a.extension).localeCompare(String(b.extension), undefined, { numeric: true }))
                                  .map((u) => (
                                    <option key={u.id || u.extension} value={String(u.id || u.extension)}>
                                      {u.extension} — {u.full_name}
                                    </option>
                                  ))}
                              </select>
                              <button
                                type="button"
                                disabled={isBusy || !pendingAssignUsers[pdev.mac_hex]}
                                onClick={() => handleQuickAssignPending(pdev)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold text-white flex items-center gap-1.5 shadow-sm transition cursor-pointer disabled:opacity-45 shrink-0 ${bg} ${hover}`}
                              >
                                <Check size={13} />
                                <span>{isBusy ? "Atanıyor..." : "Ata"}</span>
                              </button>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openPendingInModal(pdev)}
                                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition cursor-pointer"
                                title="Şablon / LAN-WAN / SIP Cihazı detaylarını seçerek eşleştir"
                              >
                                Detaylı
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletePendingTarget({ mac: pdev.mac, label: pdev.mac })}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                                title="Bekleyen listeden kaldır"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : activeTab === "firmware" ? (
        <div role="tabpanel" aria-labelledby="autoprov-tab-firmware">
          <PhoneFirmwareTab
            backendHost={backendHost}
            getAuthHeaders={getAuthHeaders}
            onSummaryChange={setFwSummary}
          />
        </div>
      ) : activeTab === "directory" ? (
        <div role="tabpanel" aria-labelledby="autoprov-tab-directory">
          <TftpDirectoryTab
            backendHost={backendHost}
            getAuthHeaders={getAuthHeaders}
            initialFilename={jumpDirFilename}
            onInitialFilenameConsumed={() => setJumpDirFilename("")}
            onCountChange={setTftpDirCount}
          />
        </div>
      ) : activeTab === "logs" ? (
        <div role="tabpanel" aria-labelledby="autoprov-tab-logs">
          <TftpLogTab
            backendHost={backendHost}
            getAuthHeaders={getAuthHeaders}
            onOpenFileInDirectory={(fname) => {
              setJumpDirFilename(fname || "");
              setActiveTab("directory");
            }}
            onTotalCountChange={setTftpLogCount}
          />
        </div>
      ) : (
      <div role="tabpanel" aria-labelledby="autoprov-tab-devices" className="space-y-5">

      {pendingDevices.length > 0 && (
        <div className={`px-4 py-3 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${lightBg} ${borderLight}`}>
          <div className="flex items-center gap-2.5">
            <Zap size={16} className={`${text} shrink-0`} />
            <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
              Fişe takılıp santrale ulaşan ve atanmayı bekleyen <strong className={text}>{pendingDevices.length} yeni IP telefon</strong> tespit edildi.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab("pending")}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold text-white transition cursor-pointer shadow-sm ${bg} ${hover}`}
          >
            Bekleyen Cihazlara Git →
          </button>
        </div>
      )}

      {/* LAN / WAN Provisioning Server URL & Local IP Card */}
      {netConfig && (
        <div className={`p-5 bg-white dark:bg-slate-900 border ${borderLight} rounded-2xl shadow-sm space-y-4`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className={`w-9 h-9 rounded-xl ${lightBg} ${text} border ${borderLight} flex items-center justify-center shrink-0`}>
                <Network size={18} />
              </div>
              <div>
                <h4 className="text-xs font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">
                  Provizyon Sunucu Adresleri (LAN / WAN &amp; DHCP Option 66)
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Santral ile aynı lokasyondaki masa telefonları tünelsiz doğrudan Yerel IP ({netConfig.network?.local_ip}) üzerinden provizyon ve SIP kaydı alır.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowNetEditor((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer shrink-0"
            >
              <Settings size={13} />
              <span>{showNetEditor ? "Ayarları Gizle" : "Yerel IP / Ağ Ayarları"}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {/* LAN Box */}
            <div className="p-3.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900/50 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-emerald-800 dark:text-emerald-300">
                  <Server size={13} />
                  Aynı Lokasyon (LAN — Tünelsiz / DHCP Option 66)
                </span>
                <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 font-mono text-[10px] font-bold">
                  SIP: {netConfig.network?.local_ip}:5060
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={netConfig.lan_prov_url || ""}
                  className="flex-1 text-[11px] font-mono px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/70 text-slate-800 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => copyWithFeedback(netConfig.lan_prov_url, "lan-url")}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition-colors cursor-pointer shrink-0"
                >
                  {copiedKey === "lan-url" ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copiedKey === "lan-url" ? "Kopyalandı" : "Kopyala"}</span>
                </button>
              </div>
            </div>

            {/* WAN Box */}
            <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                  <Globe size={13} />
                  Farklı Lokasyon / Uzak Şube (WAN — Zero-Touch / DHCP Option 66)
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-[10px] font-bold">
                  SIP: {netConfig.network?.wan_sip_host}:5060{netConfig.network?.sip_edge_active ? " • TCP (SIP Edge)" : ""}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={netConfig.wan_prov_url || ""}
                  className="flex-1 text-[11px] font-mono px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => copyWithFeedback(netConfig.wan_prov_url, "wan-url")}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg ${bg} ${hover} text-white text-[11px] font-bold transition-colors cursor-pointer shrink-0`}
                >
                  {copiedKey === "wan-url" ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copiedKey === "wan-url" ? "Kopyalandı" : "Kopyala"}</span>
                </button>
              </div>
            </div>
          </div>

          {showNetEditor && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Santral Yerel IP (Oto: {netConfig.network?.detected_local_ip})
                </label>
                <input
                  type="text"
                  value={netLocalIp}
                  onChange={(e) => setNetLocalIp(e.target.value)}
                  placeholder={netConfig.network?.detected_local_ip || "172.20.5.252"}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Yerel Port &amp; Protokol</label>
                <div className="flex gap-1.5">
                  <select
                    value={netLocalScheme}
                    onChange={(e) => setNetLocalScheme(e.target.value)}
                    className="w-20 px-2 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100"
                  >
                    <option value="http">HTTP</option>
                    <option value="https">HTTPS</option>
                  </select>
                  <input
                    type="number"
                    value={netLocalPort}
                    onChange={(e) => setNetLocalPort(e.target.value)}
                    className="flex-1 min-w-0 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Dış (WAN) SIP Sunucusu</label>
                <input
                  type="text"
                  value={netWanSipHost}
                  onChange={(e) => setNetWanSipHost(e.target.value)}
                  placeholder={netConfig.network?.nat_extern_ip || "Dış IP / Domain"}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Varsayılan Cihaz Modu</label>
                <select
                  value={netDefaultMode}
                  onChange={(e) => setNetDefaultMode(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100"
                >
                  <option value="lan">Aynı Lokasyon (LAN)</option>
                  <option value="auto">Otomatik Algıla (Auto)</option>
                  <option value="wan">Uzak Şube (WAN)</option>
                </select>
              </div>
              <div>
                <button
                  type="button"
                  disabled={netSaving}
                  onClick={handleSaveNetworkConfig}
                  className={`w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl ${bg} ${hover} text-white text-xs font-extrabold shadow-sm cursor-pointer disabled:opacity-50`}
                >
                  <Save size={13} />
                  <span>{netSaving ? "Kaydediliyor..." : "Ağ Ayarını Kaydet"}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
            banner.ok
              ? "bg-emerald-50 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300"
              : "bg-rose-50 dark:bg-rose-950/25 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300"
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.ok ? <CheckCircle size={15} /> : <AlertTriangle size={15} />}
            <span>{banner.text}</span>
          </div>
          <button type="button" onClick={() => setBanner(null)} className="opacity-70 hover:opacity-100 cursor-pointer">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Main Content: Full-Width Paired Devices List */}
      <div className="flex flex-col p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/85 rounded-2xl shadow-sm">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <RefreshCw size={24} className={`animate-spin ${text}`} />
            </div>
          ) : filteredDevices.length === 0 ? (
            <div className="text-center py-16 text-slate-400 dark:text-slate-500 text-xs font-semibold">
              Kayıtlı masa telefonu bulunamadı. Sağ üstteki <strong>&quot;+&quot;</strong> butonuna tıklayarak MAC adresini dahiliye eşleştirebilir veya <strong>&quot;Ağı Tara&quot;</strong> ile bulabilirsiniz.
            </div>
          ) : (
            <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">
                    <th className="py-2.5 px-3 w-12 text-center">Durum</th>
                    <th className="py-2.5 px-3 text-[11px] font-semibold">MAC / ENDPOINT</th>
                    <th className="py-2.5 px-3 text-[11px] font-semibold">IP / SON PROVİZYON</th>
                    <th className="py-2.5 px-3 text-[11px] font-semibold">MARKA / MODEL</th>
                    <th className="py-2.5 px-3 text-[11px] font-semibold">AĞ</th>
                    <th className="py-2.5 px-3 text-[11px] font-semibold">ATANAN KULLANICI</th>
                    <th className="py-2.5 px-3 text-[11px] font-semibold text-right">İŞLEMLER</th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const safeDevPage = Math.min(devPage, Math.max(1, Math.ceil(filteredDevices.length / devPageSize)));
                    const pagedDevices = filteredDevices.slice((safeDevPage - 1) * devPageSize, safeDevPage * devPageSize);
                    return pagedDevices.map((dev) => {
                    const assignedUser = users.find(
                      (u) =>
                        String(u.id) === String(dev.assigned_user) ||
                        (dev.assigned_extension && String(u.extension) === String(dev.assigned_extension))
                    );
                    const isOnline = dev.status === "online";
                    const displayIp = dev.live_ip || dev.ip || "";
                    const provFname =
                      dev.prov_filename || `${String(dev.mac || "").replace(/[^a-fA-F0-9]/g, "").toLowerCase()}.cfg`;
                    const provModePath = String(dev.connection_mode || "lan").toLowerCase() === "wan" ? "wan" : "lan";

                    return (
                      <tr
                        key={dev.mac}
                        className="border-b border-slate-100 dark:border-slate-800/50 hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors"
                      >
                        <td className="py-3 px-3 text-center">
                          <div
                            title={
                              isOnline
                                ? `Çevrimiçi (${displayIp}${dev.rtt_ms ? ` • ${dev.rtt_ms}` : ""})`
                                : "Çevrimdışı (SIP kaydı bekleniyor)"
                            }
                            className={`w-2.5 h-2.5 rounded-full inline-block ${
                              isOnline
                                ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)] animate-pulse"
                                : "bg-slate-300 dark:bg-slate-600"
                            }`}
                          />
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-col gap-0.5">
                            <div className="flex items-center gap-1.5">
                              <Monitor size={13} className="text-slate-400 shrink-0" />
                              <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-200">
                                {String(dev.mac || "").toUpperCase()}
                              </span>
                            </div>
                            {dev.sip_username && (
                              <span className="text-[10px] font-mono text-slate-400 pl-5">
                                {dev.sip_device_name ? `${dev.sip_device_name} • ` : ""}SIP: {dev.sip_username}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-col gap-0.5">
                            <span className="text-[11px] font-mono font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded-md w-fit">
                              {displayIp || "Bekleniyor"}
                            </span>
                            {dev.last_provisioned_at && (
                              <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-semibold">
                                Çekildi: {dev.last_provisioned_at}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2.5">
                            {(() => {
                              const ps = resolvePhonePhotoSpec(dev.brand, dev.model);
                              return ps ? (
                                <div className="w-11 h-9 rounded-lg bg-white border border-slate-200/80 dark:border-slate-700 p-0.5 flex items-center justify-center shrink-0 shadow-xs overflow-hidden">
                                  <img
                                    src={ps.image}
                                    alt={`${dev.brand} ${dev.model}`}
                                    className="w-full h-full object-contain"
                                    loading="lazy"
                                  />
                                </div>
                              ) : null;
                            })()}
                            <div className="flex flex-col">
                              <span className="font-bold text-slate-800 dark:text-slate-200">{dev.brand || "-"}</span>
                              <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">
                                {String(dev.model || "").toUpperCase() === "AUTO" ? (
                                  <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md normal-case font-bold ${lightBg} ${text} border ${borderLight}`}>
                                    Otomatik (İlk Bağlantı)
                                  </span>
                                ) : (
                                  dev.model || "-"
                                )}
                              </span>
                              {dev.current_fw_version && (
                                <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                                  <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                    FW: {dev.current_fw_version}
                                  </span>
                                  {dev.fw_status === "update_available" && dev.target_fw_version && (
                                    <button
                                      type="button"
                                      onClick={() => setActiveTab("firmware")}
                                      title={`Yeni hedef sürüm mevcut: v${dev.target_fw_version} — Firmware Yönetimi sekmesine git`}
                                      className="text-[9px] font-mono font-extrabold px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-300/70 dark:border-amber-700 cursor-pointer"
                                    >
                                      → {dev.target_fw_version}
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          {(() => {
                            const cm = String(dev.connection_mode || "lan").toLowerCase();
                            if (cm === "wan") {
                              return (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[10px] font-extrabold">
                                  <Globe size={10} /> WAN
                                </span>
                              );
                            }
                            if (cm === "auto") {
                              return (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[10px] font-extrabold">
                                  <Network size={10} /> OTO
                                </span>
                              );
                            }
                            return (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-extrabold">
                                <Server size={10} /> LAN
                              </span>
                            );
                          })()}
                        </td>
                        <td className="py-3 px-3">
                          {assignedUser || dev.assigned_extension ? (
                            <div className="flex items-center gap-2">
                              <div className="h-6 w-6 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden shrink-0 flex items-center justify-center text-[10px] font-bold text-slate-600 dark:text-slate-300">
                                {assignedUser?.avatar ? (
                                  <img src={assignedUser.avatar} alt="avatar" className="w-full h-full object-cover" />
                                ) : (
                                  (assignedUser?.full_name || dev.assigned_user_name || "?").charAt(0)
                                )}
                              </div>
                              <div className="flex flex-col">
                                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                                  {assignedUser?.full_name || dev.assigned_user_name || "Kullanıcı"}
                                </span>
                                <span className="text-[10px] text-slate-500 font-mono">
                                  Dahili: {assignedUser?.extension || dev.assigned_extension}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400 italic">Atanmamış</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              disabled={Boolean(notifyingMac)}
                              onClick={() => handleDeviceNotify(dev, false)}
                              className="p-1.5 text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 rounded-lg transition-colors cursor-pointer disabled:opacity-40"
                              title="Hızlı Senkronizasyon (SIP Check-Sync)"
                            >
                              <Zap size={14} />
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(notifyingMac)}
                              onClick={() => handleDeviceNotify(dev, true)}
                              className="p-1.5 text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/30 rounded-lg transition-colors cursor-pointer disabled:opacity-40"
                              title="Telefonu Yeniden Başlat (SIP Reboot)"
                            >
                              <Power size={14} />
                            </button>
                            {(dev.mac || dev.sip_username) && (
                              <button
                                type="button"
                                onClick={() =>
                                  setInspectConfigTarget({
                                    key: dev.mac_hex || dev.mac || dev.sip_username,
                                    label: `${dev.brand || ""} ${dev.model || ""} (${dev.mac || dev.sip_username})`,
                                  })
                                }
                                className="p-1.5 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 rounded-lg transition-colors cursor-pointer"
                                title="Provizyon Dosyasını İncele (Telefona Giden Son Dosya + Canlı Önizleme)"
                              >
                                <FileCode size={14} />
                              </button>
                            )}
                            {netConfig?.token && dev.mac && (
                              <a
                                href={`${API_BASE}/api/prov/${netConfig.token}/${provModePath}/${provFname}?preview=1`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1.5 text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 rounded-lg transition-colors"
                                title={`Provizyon Dosyasını İndir (${provFname})`}
                              >
                                <Download size={14} />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal(dev)}
                              className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                              title="Düzenle"
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTargetMac(dev.mac)}
                              className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
                              title="Sil"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  });
                  })()}
                </tbody>
              </table>
            </div>
            <TablePagination
              currentPage={Math.min(devPage, Math.max(1, Math.ceil(filteredDevices.length / devPageSize)))}
              totalItems={filteredDevices.length}
              pageSize={devPageSize}
              onPageChange={setDevPage}
              onPageSizeChange={(sz) => {
                setDevPageSize(sz);
                setDevPage(1);
              }}
              pageSizeOptions={[10, 25, 50, 100]}
              itemLabel="cihaz"
              className="-mx-5 -mb-5 mt-3"
            />
            </>
          )}
      </div>
      </div>
      )}

      {/* Provisioning File Inspector Modal (Last Snapshot + Live Preview) */}
      <ProvisionConfigInspectorModal
        isOpen={Boolean(inspectConfigTarget)}
        lookupKey={inspectConfigTarget?.key || ""}
        deviceLabel={inspectConfigTarget?.label || ""}
        backendHost={backendHost}
        onClose={() => setInspectConfigTarget(null)}
      />

      {/* Network Scanner Popup Modal */}
      {showScanModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-xl max-h-[88vh] flex flex-col overflow-hidden border border-slate-200/70 dark:border-slate-700/70">
            <div className={`px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center ${bg} text-white shrink-0`}>
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Wifi size={17} />
                Ağdaki Yeni Cihazları Tara
              </h3>
              <button
                type="button"
                onClick={() => setShowScanModal(false)}
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Yerel ağdaki eşleştirilmemiş IP telefonlar (Yealink, Grandstream, Fanvil, Cisco) taranır.
                </p>
                <button
                  type="button"
                  onClick={scanNetwork}
                  disabled={scanning}
                  className={`px-3.5 py-1.5 ${bg} ${hover} text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 disabled:opacity-50 shrink-0 cursor-pointer`}
                >
                  <RefreshCw size={12} className={scanning ? "animate-spin" : ""} />
                  <span>{scanning ? "Taranıyor..." : "Tekrar Tara"}</span>
                </button>
              </div>

              {scanning ? (
                <div className="flex flex-col items-center justify-center py-12 gap-3 text-slate-400">
                  <RefreshCw size={26} className={`animate-spin ${text}`} />
                  <span className="text-xs font-semibold">Yerel ağdaki IP telefonlar taranıyor...</span>
                </div>
              ) : scanResults.length > 0 ? (
                <div className="space-y-2.5">
                  {scanMessage && (
                    <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">{scanMessage}</p>
                  )}
                  {scanResults.map((dev, i) => (
                    <div
                      key={`${dev.mac || dev.ip}-${i}`}
                      className={`flex items-center justify-between gap-3 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:${border} transition-all`}
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="text-xs font-extrabold text-slate-800 dark:text-white flex items-center gap-1.5">
                          <Smartphone size={13} className={text} />
                          <span>{dev.brand} {dev.model}</span>
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-mono font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700">
                            {String(dev.mac || "").toUpperCase()}
                          </span>
                          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            {dev.ip || "-"}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSelectDiscovered(dev)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ${bg} ${hover} text-white text-xs font-extrabold shadow-sm shrink-0 cursor-pointer`}
                      >
                        <Plus size={13} />
                        <span>Listeye Ekle</span>
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-10 text-center text-slate-400 px-4 bg-slate-50/70 dark:bg-slate-800/30 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
                  <AlertTriangle size={24} className="text-amber-500 mb-2 opacity-80" />
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    {scanMessage || "Yerel ağda yeni eşleştirilmemiş IP telefon bulunamadı."}
                  </p>
                  <p className="text-[11px] mt-1.5 leading-relaxed max-w-sm">
                    Telefon farklı bir VLAN veya uzak şubedeyse sağ üstteki <strong>+</strong> butonundan MAC adresini girerek doğrudan eşleştirebilirsiniz.
                  </p>
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setShowScanModal(false)}
                className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors cursor-pointer"
              >
                Kapat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Provisioning Request Logs Popup Modal */}
      {showLogsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden border border-slate-200/70 dark:border-slate-700/70">
            <div className={`px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center ${bg} text-white shrink-0`}>
              <h3 className="font-bold text-sm flex items-center gap-2">
                <FileCode size={17} />
                Son Provizyon İstekleri (Canlı İzleme)
              </h3>
              <button
                type="button"
                onClick={() => setShowLogsModal(false)}
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Masa telefonlarından provizyon sunucusuna ulaşan son HTTP/HTTPS dosya istekleri anlık listelenir.
                </p>
                <button
                  type="button"
                  onClick={fetchData}
                  disabled={loading}
                  title="Logları Yenile"
                  className="h-8 w-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
                </button>
              </div>

              {recentLogs.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400 bg-slate-50/70 dark:bg-slate-800/30 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
                  Henüz telefonlardan gelen provizyon isteği kaydedilmedi. Telefondan <strong>Auto Provision</strong> veya DHCP Option 66 tetiklendiğinde istekler burada anlık görünür.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-slate-800">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-2.5 px-3">Zaman</th>
                        <th className="py-2.5 px-3">Dosya</th>
                        <th className="py-2.5 px-3">Durum</th>
                        <th className="py-2.5 px-3">IP Adresi</th>
                        <th className="py-2.5 px-3">Açıklama</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentLogs.map((lg, idx) => (
                        <tr
                          key={`${lg.timestamp}-${lg.filename}-${idx}`}
                          className="border-b last:border-b-0 border-slate-100 dark:border-slate-800/60 hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                        >
                          <td className="py-2.5 px-3 font-mono text-[10px] text-slate-500 whitespace-nowrap">
                            {lg.timestamp}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                            {lg.filename}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-extrabold ${
                                lg.status_code === 200
                                  ? "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                                  : "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                              }`}
                            >
                              {lg.status_code}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {lg.client_ip || "-"}
                          </td>
                          <td className="py-2.5 px-3 text-[11px] text-slate-600 dark:text-slate-300">
                            {lg.detail}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setShowLogsModal(false)}
                className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors cursor-pointer"
              >
                Kapat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Device Assignment Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden border border-slate-200/70 dark:border-slate-700/70">
            <div className={`px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center ${bg} text-white shrink-0`}>
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Smartphone size={18} />
                {editingOriginalMac ? "Masa Telefonu Atamasını Düzenle" : "Yeni Masa Telefonu Eşleştir"}
              </h3>
              <button type="button" onClick={() => setShowModal(false)} className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4 overflow-y-auto flex-1">
              {/* MAC + Optional IP */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    MAC Adresi <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Tag size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={macAddress}
                      onChange={(e) => handleMacInputChange(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono font-bold"
                      placeholder="80:5E:C0:XX:XX:XX"
                      required
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    IP Adresi <span className="text-[10px] font-normal text-slate-400">(Opsiyonel)</span>
                  </label>
                  <input
                    type="text"
                    value={ipAddress}
                    onChange={(e) => setIpAddress(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                    placeholder="Bağlanınca otomatik dolar"
                  />
                </div>
              </div>

              {/* Live MAC OUI / User-Agent Auto-Detection Status Banner */}
              {macDetectInfo && (
                <div
                  className={`px-3 py-2 rounded-xl border text-[11px] font-semibold flex items-center justify-between gap-2 ${
                    macDetectInfo.model
                      ? "bg-emerald-50/90 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300"
                      : macDetectInfo.brand
                      ? `${lightBg} ${text} ${borderLight}`
                      : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {macDetectInfo.loading ? (
                      <RefreshCw size={12} className="animate-spin shrink-0" />
                    ) : macDetectInfo.brand ? (
                      <CheckCircle size={13} className="shrink-0" />
                    ) : (
                      <AlertTriangle size={13} className="shrink-0 text-amber-500" />
                    )}
                    <span className="truncate">
                      {macDetectInfo.loading
                        ? "MAC OUI ve ağ/provizyon geçmişi taranıyor..."
                        : macDetectInfo.brand && macDetectInfo.model
                        ? `Otomatik Algılandı: ${macDetectInfo.brand} ${macDetectInfo.model}${macDetectInfo.sourceLabel ? ` (${macDetectInfo.sourceLabel})` : ""}`
                        : macDetectInfo.brand
                        ? `Marka Algılandı: ${macDetectInfo.brand} (${macDetectInfo.oui}) — Model telefon bağlandığında otomatik kilitlenecek`
                        : `OUI (${macDetectInfo.oui}) kayıtlı üretici listesinde bulunamadı; markayı manuel seçebilirsiniz.`}
                    </span>
                  </div>
                  {macDetectInfo.detectedIp && (
                    <span className="font-mono text-[10px] font-extrabold shrink-0 px-1.5 py-0.5 rounded bg-white/70 dark:bg-slate-900/70">
                      IP: {macDetectInfo.detectedIp}
                    </span>
                  )}
                </div>
              )}

              {/* Brand + Searchable Model (Auto-selects matching template!) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Marka</label>
                  <select
                    value={brand}
                    onChange={(e) => {
                      const nb = e.target.value;
                      setBrand(nb);
                      setModelFilter("");
                      const firstM = modelCatalog.find((m) => m.brand === nb);
                      const nextModel = firstM ? firstM.model : model;
                      if (firstM) setModel(nextModel);
                      setTemplateId(findBestTemplateIdForModel(nb, nextModel));
                    }}
                    className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {brandList.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Model</label>
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      value={modelFilter}
                      onChange={(e) => {
                        const v = e.target.value;
                        setModelFilter(v);
                        const matchList = modelCatalog.filter(
                          (m) =>
                            m.brand.toLowerCase() === String(brand || "Yealink").toLowerCase() &&
                            (m.model.toLowerCase().includes(v.trim().toLowerCase()) ||
                              m.label.toLowerCase().includes(v.trim().toLowerCase()))
                        );
                        if (matchList.length === 1) {
                          setModel(matchList[0].model);
                          setTemplateId(findBestTemplateIdForModel(brand, matchList[0].model));
                        }
                      }}
                      placeholder="Model ara (örn: T42S)..."
                      className="w-full px-2.5 py-1 text-[11px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                    />
                    <select
                      value={model}
                      onChange={(e) => {
                        const nm = e.target.value;
                        setModel(nm);
                        setTemplateId(nm === "AUTO" ? "" : findBestTemplateIdForModel(brand, nm));
                      }}
                      className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                    >
                      <option value="AUTO">Otomatik Algıla (İlk Bağlantıda)</option>
                      {modelsForSelectedBrand.length > 0 ? (
                        modelsForSelectedBrand.map((m) => (
                          <option key={m.model} value={m.model}>
                            {m.model} ({m.max_dss} DSS{m.max_expansions > 0 ? ` • ${m.expansion_model}` : ""})
                          </option>
                        ))
                      ) : (
                        model && model !== "AUTO" ? <option value={model}>{model}</option> : null
                      )}
                    </select>
                  </div>
                </div>
              </div>

              {/* Selected Model Live Hardware Photo Strip */}
              {(() => {
                const selPhoto = resolvePhonePhotoSpec(brand, model);
                const selSpec = modelCatalog.find(
                  (m) =>
                    m.brand.toLowerCase() === String(brand || "").toLowerCase() &&
                    m.model.toLowerCase() === String(model || "").toLowerCase()
                );
                if (!selPhoto) return null;
                return (
                  <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70">
                    <div className="w-16 h-12 rounded-xl bg-white border border-slate-200/80 dark:border-slate-700 p-1 flex items-center justify-center shrink-0 shadow-xs overflow-hidden">
                      <img
                        src={selPhoto.image}
                        alt={`${brand} ${model}`}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100 truncate">
                        {brand} {model}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                        {selSpec ? (
                          <>
                            <span className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700/70 font-semibold">
                              {selSpec.max_dss} DSS Tuşu ({selSpec.dss_pages} Sayfa)
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700/70 font-semibold">
                              {selSpec.screen === "mono"
                                ? "Monokrom LCD"
                                : selSpec.screen === "touch"
                                ? "Dokunmatik Ekran"
                                : selSpec.screen === "dual_screen"
                                ? "Çift Ekran"
                                : "Renkli LCD"}
                            </span>
                            {selSpec.max_expansions > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 font-semibold">
                                Sidecar: {selSpec.expansion_model} (×{selSpec.max_expansions})
                              </span>
                            )}
                          </>
                        ) : (
                          <span>Canlı görsel tuş tasarımcısı destekleniyor</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Assigned User */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Atanacak Kullanıcı / Dahili <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <User size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <select
                    value={assignedUserId}
                    onChange={(e) => handleAssignedUserChange(e.target.value, macAddress, "")}
                    className="w-full pl-9 pr-4 py-2.5 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                    required
                  >
                    <option value="">Kullanıcı / Dahili Seçiniz...</option>
                    {users
                      .filter((u) => u.extension)
                      .map((u) => (
                        <option key={u.id} value={String(u.id)}>
                          Dahili {u.extension} — {u.full_name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              {/* Target SIP Device under Selected User (Always Visible — Multi-Phone Support!) */}
              {(() => {
                const userPhysDevices = assignedUserId ? getPhysicalDevicesForUser(assignedUserId) : [];
                const chosenSlot = userPhysDevices.find((d) => String(d.id) === String(selectedSipDeviceId));
                const cleanInputMac = String(macAddress || "").replace(/[^a-fA-F0-9]/g, "").toLowerCase();
                const chosenExistingMac = String(chosenSlot?.mac || "").replace(/[^a-fA-F0-9]/g, "").toLowerCase();
                const willOverwriteDifferentMac = Boolean(
                  chosenSlot && chosenExistingMac && cleanInputMac && chosenExistingMac !== cleanInputMac
                );
                return (
                  <div className="space-y-2 p-3 rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/40">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                        Bağlanacak Masa Telefonu (SIP Cihazı)
                      </label>
                      {assignedUserId && (
                        <span className="text-[10px] font-bold text-slate-400">
                          {userPhysDevices.length} kayıtlı SIP cihazı
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <Smartphone size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <select
                        disabled={!assignedUserId}
                        value={assignedUserId ? selectedSipDeviceId : ""}
                        onChange={(e) => setSelectedSipDeviceId(e.target.value)}
                        className="w-full pl-8 pr-4 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white disabled:opacity-60"
                      >
                        {!assignedUserId ? (
                          <option value="">Önce yukarıdan kullanıcı / dahili seçiniz...</option>
                        ) : (
                          <>
                            {userPhysDevices.map((sd) => {
                              const hasMac = Boolean(String(sd.mac || "").trim());
                              return (
                                <option key={sd.id} value={String(sd.id)}>
                                  {sd.name} • SIP: {sd.sip_username} ({hasMac ? `MAC: ${sd.mac.toUpperCase()}` : "MAC Boş — Müsait"})
                                </option>
                              );
                            })}
                            <option value="__CREATE_NEW__">
                              + Bu Kullanıcıya Yeni Masa Telefonu (SIP Hesabı) Oluştur
                            </option>
                          </>
                        )}
                      </select>
                    </div>

                    {assignedUserId && selectedSipDeviceId === "__CREATE_NEW__" && (
                      <input
                        type="text"
                        value={newSipDeviceName}
                        onChange={(e) => setNewSipDeviceName(e.target.value)}
                        placeholder={`Yeni cihaz adı (örn: Ofis ${brand} ${model} veya Ev Telefonu)`}
                        className="w-full px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-white"
                      />
                    )}

                    {willOverwriteDifferentMac && (
                      <p className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                        <AlertTriangle size={12} className="shrink-0" />
                        <span>
                          Bu SIP hesabında mevcut <strong>{chosenSlot.mac.toUpperCase()}</strong> yerine yeni MAC atanacaktır. 2. telefon ekliyorsanız <strong>&quot;+ Yeni Masa Telefonu Oluştur&quot;</strong> seçin.
                        </span>
                      </p>
                    )}

                    {(() => {
                      const bLow = String(brand || "").toLowerCase();
                      const mLow = String(model || "").toLowerCase();
                      const isCiscoEnt = bLow.includes("cisco") && !mLow.includes("mpp") && !mLow.includes("3pcc") && !mLow.includes("spa");
                      if (!isCiscoEnt) return null;
                      return (
                        <div className="pt-2 mt-1 border-t border-slate-200/70 dark:border-slate-700/60">
                          <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1">
                            Cisco Protokol Motoru (SIP / SCCP)
                          </label>
                          <select
                            value={ciscoDriver}
                            onChange={(e) => setCiscoDriver(e.target.value === "sccp" ? "sccp" : "chan_sip")}
                            className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none"
                          >
                            <option value="chan_sip">SIP (chan_sip — Port 5160 • Cisco UseCallManager / BLF)</option>
                            <option value="sccp">Cisco SCCP (chan_sccp — Port 2000 • Skinny / TFTP)</option>
                          </select>
                          <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                            {ciscoDriver === "sccp"
                              ? "Skinny firmware yüklü Cisco telefonlar için Port 2000 (chan_sccp) + SEP<MAC>.cnf.xml /srv/tftp içine otomatik yazılır."
                              : "SIP firmware yüklü Cisco Enterprise telefonlar için Port 5160 (UseCallManager) + BLF/Softkey aktiftir."}
                          </p>
                        </div>
                      );
                    })()}
                  </div>
                );
              })()}

              {/* Searchable & Auto-Matched Template Combobox */}
              <div className="relative" ref={templateDropdownRef}>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    Konfigürasyon Şablonu ({brand} {model})
                  </label>
                  {templateId && (
                    <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                      Modelle Eşleşti
                    </span>
                  )}
                </div>
                {(() => {
                  const selectedTplObj = templates.find((t) => String(t.id) === String(templateId));
                  const q = templateSearch.trim().toLowerCase();
                  const filterMatch = (t) =>
                    !q ||
                    String(t.name || "").toLowerCase().includes(q) ||
                    String(t.brand || "").toLowerCase().includes(q) ||
                    String(t.model || "").toLowerCase().includes(q);
                  const exactFiltered = groupedTemplatesForSelectedModel.exactMatch.filter(filterMatch);
                  const sameBrandFiltered = groupedTemplatesForSelectedModel.sameBrand.filter(filterMatch);
                  const otherFiltered = groupedTemplatesForSelectedModel.otherCustom.filter(filterMatch);

                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !templateMenuOpen;
                          setTemplateMenuOpen(next);
                          setTemplateSearch("");
                          if (next) setTimeout(() => templateSearchInputRef.current?.focus(), 20);
                        }}
                        className="w-full flex items-center justify-between gap-2 pl-3 pr-3 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700/70 text-slate-900 dark:text-white transition cursor-pointer"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <FileText size={14} className="text-slate-400 shrink-0" />
                          <span className="truncate">
                            {selectedTplObj
                              ? `${selectedTplObj.is_system ? "[Sistem]" : "[Özel]"} ${selectedTplObj.name}`
                              : `Otomatik (Nornia Akıllı Provizyon — ${brand} ${model})`}
                          </span>
                        </span>
                        <ChevronDown size={14} className={`shrink-0 text-slate-400 transition-transform ${templateMenuOpen ? "rotate-180" : ""}`} />
                      </button>

                      {templateMenuOpen && (
                        <div className="absolute left-0 right-0 mt-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl z-50 overflow-hidden">
                          <div className="p-2 border-b border-slate-100 dark:border-slate-800">
                            <div className="relative">
                              <Search size={13} className="absolute left-2.5 top-2 text-slate-400" />
                              <input
                                ref={templateSearchInputRef}
                                type="text"
                                value={templateSearch}
                                onChange={(e) => setTemplateSearch(e.target.value)}
                                placeholder="Şablon ara... (örn: T42S, Özel, Yealink)"
                                className="w-full pl-8 pr-7 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none"
                              />
                              {templateSearch && (
                                <button
                                  type="button"
                                  onClick={() => setTemplateSearch("")}
                                  className="absolute right-2 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                                >
                                  <X size={13} />
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="max-h-60 overflow-y-auto p-1.5 space-y-1">
                            {/* Exact Match Section */}
                            {exactFiltered.length > 0 && (
                              <div>
                                <div className="px-2.5 py-1 text-[10px] font-black uppercase text-emerald-600 dark:text-emerald-400">
                                  ★ {brand} {model} İçin Eşleşen Şablonlar
                                </div>
                                {exactFiltered.map((t) => (
                                  <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => {
                                      setTemplateId(String(t.id));
                                      setTemplateMenuOpen(false);
                                    }}
                                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-xs font-bold transition cursor-pointer ${
                                      String(templateId) === String(t.id)
                                        ? `${lightBg} ${text}`
                                        : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                                    }`}
                                  >
                                    <span className="truncate">
                                      {t.is_system ? "[Sistem]" : "[Özel]"} {t.name}
                                    </span>
                                    {String(templateId) === String(t.id) && <Check size={13} className="shrink-0" />}
                                  </button>
                                ))}
                              </div>
                            )}

                            {/* Automatic Smart Provisioning */}
                            {(!q || "otomatik nornia akilli provizyon".includes(q)) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setTemplateId("");
                                  setTemplateMenuOpen(false);
                                }}
                                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-xs font-bold transition cursor-pointer ${
                                  !templateId
                                    ? `${lightBg} ${text}`
                                    : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                                }`}
                              >
                                <span className="truncate">Otomatik (Nornia Akıllı Provizyon — {brand} {model})</span>
                                {!templateId && <Check size={13} className="shrink-0" />}
                              </button>
                            )}

                            {/* Same Brand Templates */}
                            {sameBrandFiltered.length > 0 && (
                              <div>
                                <div className="px-2.5 py-1 text-[10px] font-black uppercase text-slate-400">
                                  Diğer {brand} Şablonları ({sameBrandFiltered.length})
                                </div>
                                {sameBrandFiltered.map((t) => (
                                  <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => {
                                      setTemplateId(String(t.id));
                                      setTemplateMenuOpen(false);
                                    }}
                                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-left text-xs font-semibold transition cursor-pointer ${
                                      String(templateId) === String(t.id)
                                        ? `${lightBg} ${text}`
                                        : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                                    }`}
                                  >
                                    <span className="truncate">
                                      {t.is_system ? "[Sistem]" : "[Özel]"} {t.name}
                                    </span>
                                    {String(templateId) === String(t.id) && <Check size={13} className="shrink-0" />}
                                  </button>
                                ))}
                              </div>
                            )}

                            {/* Other Custom Templates */}
                            {otherFiltered.length > 0 && (
                              <div>
                                <div className="px-2.5 py-1 text-[10px] font-black uppercase text-slate-400">
                                  Diğer Özel Şablonlar
                                </div>
                                {otherFiltered.map((t) => (
                                  <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => {
                                      setTemplateId(String(t.id));
                                      setTemplateMenuOpen(false);
                                    }}
                                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-left text-xs font-semibold transition cursor-pointer ${
                                      String(templateId) === String(t.id)
                                        ? `${lightBg} ${text}`
                                        : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                                    }`}
                                  >
                                    <span className="truncate">
                                      [Özel] {t.name} ({t.brand} {t.model})
                                    </span>
                                    {String(templateId) === String(t.id) && <Check size={13} className="shrink-0" />}
                                  </button>
                                ))}
                              </div>
                            )}

                            {exactFiltered.length === 0 && sameBrandFiltered.length === 0 && otherFiltered.length === 0 && q && (
                              <div className="px-3 py-4 text-center text-xs text-slate-400">
                                &quot;{templateSearch}&quot; ile eşleşen şablon bulunamadı.
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>

              {/* Connection Mode */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                  Bağlantı Lokasyonu (Ağ Modu)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "lan", label: "Aynı Ofis (LAN)", desc: "Local IP • Tünelsiz" },
                    { id: "wan", label: "Uzak Şube (WAN)", desc: "Dış IP • NAT" },
                    { id: "auto", label: "Otomatik", desc: "IP'ye göre seç" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setConnectionMode(opt.id)}
                      className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                        connectionMode === opt.id
                          ? `${lightBg} ${border} ${text}`
                          : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      <div className="text-[11px] font-extrabold">{opt.label}</div>
                      <div className="text-[9px] opacity-75 mt-0.5">{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all cursor-pointer"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className={`px-5 py-2 text-xs font-extrabold rounded-xl text-white shadow-sm transition-all ${bg} ${hover} flex items-center gap-1.5 cursor-pointer disabled:opacity-50`}
                >
                  <CheckCircle size={14} />
                  <span>{saving ? "Kaydediliyor..." : "Kaydet & Eşleştir"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Custom Delete Confirmation Modal (with isOpen & onClose!) */}
      <ConfirmDeleteModal
        isOpen={Boolean(deleteTargetMac)}
        title="Cihaz Atamasını Sil"
        message={`${String(deleteTargetMac || "").toUpperCase()} MAC adresli masa telefonunun eşleştirmesini kaldırmak istediğinize emin misiniz?`}
        onConfirm={handleDelete}
        onClose={() => setDeleteTargetMac(null)}
      />

      <ConfirmDeleteModal
        isOpen={Boolean(deletePendingTarget)}
        title="Bekleyen Cihazı Kaldır"
        message={
          deletePendingTarget
            ? `${deletePendingTarget.label} bekleyen cihazlar listesinden kaldırılacaktır. Telefon tekrar provizyon isteği gönderirse yeniden listelenir.`
            : ""
        }
        onConfirm={handleConfirmDismissPending}
        onClose={() => setDeletePendingTarget(null)}
      />
    </div>
  );
}
