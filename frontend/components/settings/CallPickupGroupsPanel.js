import React, { useState, useEffect, useRef } from "react";
import { Plus, Search, Edit2, Trash2, X, Users, CheckCircle, ChevronRight, ChevronLeft, AlertTriangle, Download, Upload, Bell, Volume2, Monitor, Clock, Info } from "lucide-react";
import * as XLSX from "../../utils/excelHelper";
import ExcelImportModal from "../common/ExcelImportModal";
import LicenseQuotaModal from "../common/LicenseQuotaModal";
import { useLicenseQuotaGuard } from "../../utils/useLicenseQuotaGuard";
import ConfirmDeleteModal from "../dashboard/ConfirmDeleteModal";
import TablePagination from "../ui/TablePagination";
import { useTheme } from "../../utils/theme";
import { getApiBaseUrl } from "../../utils/apiHost";

const DualListBox = ({ 

  title, 
  availableItems, 
  selectedIds, 
  onChangeSelectedIds, 
  columns, 
  renderRow,
  bg, hover, text, border, lightBg
}) => {
  const [availableSearch, setAvailableSearch] = useState("");
  const [selectedSearch, setSelectedSearch] = useState("");
  const [checkedAvailable, setCheckedAvailable] = useState([]);
  const [checkedSelected, setCheckedSelected] = useState([]);

  const unselectedItems = availableItems.filter(i => !selectedIds.some(sid => String(sid) === String(i.id)));
  const selectedItems = selectedIds.map(id => availableItems.find(i => String(i.id) === String(id))).filter(Boolean);

  const filteredAvailable = unselectedItems.filter(i => 
    Object.values(i).some(v => String(v).toLowerCase().includes(availableSearch.toLowerCase()))
  );
  const filteredSelected = selectedItems.filter(i => 
    Object.values(i).some(v => String(v).toLowerCase().includes(selectedSearch.toLowerCase()))
  );

  const toggleAvailable = (id) => {
    setCheckedAvailable(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };
  
  const toggleSelected = (id) => {
    setCheckedSelected(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const moveRight = (e) => {
    e.preventDefault();
    onChangeSelectedIds([...selectedIds, ...checkedAvailable]);
    setCheckedAvailable([]);
  };

  const moveLeft = (e) => {
    e.preventDefault();
    onChangeSelectedIds(selectedIds.filter(id => !checkedSelected.includes(id)));
    setCheckedSelected([]);
  };

  return (
    <div className="flex flex-col gap-3">
      <h4 className="text-sm font-bold text-slate-800 dark:text-white">{title}</h4>
      <div className="flex flex-col md:flex-row items-stretch gap-4 w-full">
        {/* Available List */}
        <div className="flex-1 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 flex flex-col overflow-hidden h-[300px]">
          <div className="flex items-center justify-between p-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80">
            <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-400">
              <input 
                type="checkbox" 
                checked={checkedAvailable.length === filteredAvailable.length && filteredAvailable.length > 0}
                onChange={(e) => setCheckedAvailable(e.target.checked ? filteredAvailable.map(i => i.id) : [])}
                className="w-4 h-4 rounded border-slate-300"
              />
              {filteredAvailable.length} Öğe
            </label>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Müsait</span>
          </div>
          <div className="p-2 border-b border-slate-100 dark:border-slate-800">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
              <input
                type="text"
                placeholder="Arama..."
                value={availableSearch}
                onChange={(e) => setAvailableSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto px-2 pb-2">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-white dark:bg-slate-900 z-10 border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="p-2 w-8"></th>
                  {columns.map((col, idx) => <th key={idx} className="p-2 font-semibold text-slate-500">{col}</th>)}
                </tr>
              </thead>
              <tbody>
                {filteredAvailable.map(item => (
                  <tr 
                    key={item.id} 
                    className={`cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 ${checkedAvailable.includes(item.id) ? lightBg : ''}`}
                    onClick={() => toggleAvailable(item.id)}
                  >
                    <td className="p-2">
                      <input 
                        type="checkbox" 
                        checked={checkedAvailable.includes(item.id)} 
                        onChange={() => toggleAvailable(item.id)} 
                        onClick={e => e.stopPropagation()}
                        className="w-4 h-4 rounded border-slate-300" 
                      />
                    </td>
                    {renderRow(item)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Transfer Buttons */}
        <div className="flex flex-row md:flex-col items-center justify-center gap-2 px-2">
          <button onClick={moveRight} disabled={checkedAvailable.length === 0} className={`p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 ${checkedAvailable.length > 0 ? "hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-white" : "text-slate-300 dark:text-slate-600 cursor-not-allowed"} transition-colors`}>
            <ChevronRight size={18} className="hidden md:block" />
            <ChevronRight size={18} className="block md:hidden rotate-90" />
          </button>
          <button onClick={moveLeft} disabled={checkedSelected.length === 0} className={`p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 ${checkedSelected.length > 0 ? "hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-white" : "text-slate-300 dark:text-slate-600 cursor-not-allowed"} transition-colors`}>
            <ChevronLeft size={18} className="hidden md:block" />
            <ChevronLeft size={18} className="block md:hidden rotate-90" />
          </button>
        </div>

        {/* Selected List */}
        <div className="flex-1 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 flex flex-col overflow-hidden h-[300px]">
          <div className="flex items-center justify-between p-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80">
            <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-400">
              <input 
                type="checkbox" 
                checked={checkedSelected.length === filteredSelected.length && filteredSelected.length > 0}
                onChange={(e) => setCheckedSelected(e.target.checked ? filteredSelected.map(i => i.id) : [])}
                className="w-4 h-4 rounded border-slate-300"
              />
              {filteredSelected.length} Öğe
            </label>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Seçili</span>
          </div>
          <div className="p-2 border-b border-slate-100 dark:border-slate-800">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
              <input
                type="text"
                placeholder="Arama..."
                value={selectedSearch}
                onChange={(e) => setSelectedSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto px-2 pb-2">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-white dark:bg-slate-900 z-10 border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="p-2 w-8"></th>
                  {columns.map((col, idx) => <th key={idx} className="p-2 font-semibold text-slate-500">{col}</th>)}
                </tr>
              </thead>
              <tbody>
                {filteredSelected.map(item => (
                  <tr 
                    key={item.id} 
                    className={`cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 ${checkedSelected.includes(item.id) ? lightBg : ''}`}
                    onClick={() => toggleSelected(item.id)}
                  >
                    <td className="p-2">
                      <input 
                        type="checkbox" 
                        checked={checkedSelected.includes(item.id)} 
                        onChange={() => toggleSelected(item.id)} 
                        onClick={e => e.stopPropagation()}
                        className="w-4 h-4 rounded border-slate-300" 
                      />
                    </td>
                    {renderRow(item)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

import { getBackendHost } from "../../utils/apiHost";

export default function CallPickupGroupsPanel({ backendHost }) {
  const { bg, hover, text, border, ring, lightBg, lightText, borderLight } = useTheme();
  const { guardQuota, quotaModalProps } = useLicenseQuotaGuard(backendHost, "pickup_groups");
  
  const API_BASE = getApiBaseUrl(backendHost);

  const [groups, setGroups] = useState([]);
  const [users, setUsers] = useState([]);
  const [subscriberGroups, setSubscriberGroups] = useState([]);
  
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState(null);
  const fileInputRef = useRef(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState({ show: false, id: null });
  
  const [formData, setFormData] = useState({
    name: "",
    extensions: [],
    visual_alert: true,
    audio_alert: false,
    alert_delay_sec: 5
  });

  useEffect(() => {
    fetchData();
  }, [backendHost]);

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => {
        setError(null);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  const fetchData = async () => {
    try {
      const [resGroups, resUsers, resSubGroups] = await Promise.all([
        fetch(`${API_BASE}/api/settings/call_pickup_groups`),
        fetch(`${API_BASE}/api/settings/users`),
        fetch(`${API_BASE}/api/settings/subscriber_groups`)
      ]);

      if (resGroups.ok) setGroups(await resGroups.json());
      if (resUsers.ok) {
        const rawU = await resUsers.json();
        const uArr = Array.isArray(rawU) ? rawU : (rawU?.users || []);
        setUsers(uArr.filter((u) => {
          const ext = String(u?.extension || "").trim();
          const uid = String(u?.id || "").trim().toLowerCase();
          const uname = String(u?.username || "").trim().toLowerCase();
          return /^\d+$/.test(ext) && ext !== "9999" && uid !== "admin" && uid !== "9999" && uname !== "admin";
        }));
      }
      if (resSubGroups.ok) setSubscriberGroups(await resSubGroups.json());

      setLoading(false);
    } catch (err) {
      console.error("Gruplar çekilemedi:", err);
      setLoading(false);
    }
  };

  const getGroupMemberUserIds = (group, usersList = users) => {
    const rawExts = group?.extensions || group?.members || [];
    const matchedIds = [];
    rawExts.forEach(val => {
      const u = (usersList || []).find(
        usr => usr.id === val || String(usr.id) === String(val) || String(usr.extension) === String(val)
      );
      if (u && !matchedIds.includes(u.id)) {
        matchedIds.push(u.id);
      }
    });
    return matchedIds;
  };

  const userAndGroupItems = [
    ...(subscriberGroups || []).map(g => {
      const memberUserIds = getGroupMemberUserIds(g, users);
      return {
        id: `group_${g.id}`,
        groupId: g.id,
        isSubscriberGroup: true,
        extension: `Abone Grubu (${memberUserIds.length})`,
        full_name: g.name,
        memberUserIds
      };
    }),
    ...(users || []).map(u => ({
      ...u,
      isSubscriberGroup: false
    }))
  ];

  const handleExtensionsChange = (newSelectedIds) => {
    const prevIds = formData.extensions || [];
    const addedIds = newSelectedIds.filter(id => !prevIds.some(pid => String(pid) === String(id)));
    const removedIds = prevIds.filter(id => !newSelectedIds.some(nid => String(nid) === String(id)));

    if (addedIds.length === 0 && removedIds.length === 0) {
      setFormData(prev => ({ ...prev, extensions: newSelectedIds }));
      return;
    }

    let updatedIds = [...newSelectedIds];

    // Eklenen abone grubu varsa içindeki kullanıcıları da seçili listesine ekle
    addedIds.forEach(addedId => {
      if (String(addedId).startsWith("group_")) {
        const grpItem = userAndGroupItems.find(item => String(item.id) === String(addedId));
        if (grpItem && Array.isArray(grpItem.memberUserIds)) {
          grpItem.memberUserIds.forEach(uid => {
            if (!updatedIds.some(x => String(x) === String(uid))) {
              updatedIds.push(uid);
            }
          });
        }
      }
    });

    // Çıkarılan abone grubu varsa içindeki kullanıcıları da seçili listesinden çıkar
    removedIds.forEach(removedId => {
      if (String(removedId).startsWith("group_")) {
        const grpItem = userAndGroupItems.find(item => String(item.id) === String(removedId));
        if (grpItem && Array.isArray(grpItem.memberUserIds)) {
          const remainingGroupIds = updatedIds.filter(id => String(id).startsWith("group_"));
          const protectedUserIds = new Set();
          remainingGroupIds.forEach(gid => {
            const otherGrp = userAndGroupItems.find(item => String(item.id) === String(gid));
            (otherGrp?.memberUserIds || []).forEach(uid => protectedUserIds.add(String(uid)));
          });
          updatedIds = updatedIds.filter(
            id => !grpItem.memberUserIds.some(uid => String(uid) === String(id)) || protectedUserIds.has(String(id))
          );
        }
      }
    });

    setFormData(prev => ({ ...prev, extensions: updatedIds }));
  };

  const handleOpenModal = (group = null) => {
    setError(null);
    if (group) {
      setSelectedGroup(group);
      let initialExts = [...(group.extensions || [])];
      initialExts.forEach(id => {
        if (String(id).startsWith("group_")) {
          const grpId = String(id).replace("group_", "");
          const grp = (subscriberGroups || []).find(g => String(g.id) === grpId);
          if (grp) {
            getGroupMemberUserIds(grp, users).forEach(uid => {
              if (!initialExts.some(x => String(x) === String(uid))) {
                initialExts.push(uid);
              }
            });
          }
        }
      });
      // Silinmiş abone veya abone gruplarının eski ID'lerini temizle
      initialExts = initialExts.filter(id => {
        if (String(id).startsWith("group_")) {
          const grpId = String(id).replace("group_", "");
          return (subscriberGroups || []).some(g => String(g.id) === grpId);
        }
        return (users || []).some(u => String(u.id) === String(id) || String(u.extension) === String(id));
      });
      setFormData({
        name: group.name || "",
        extensions: initialExts,
        visual_alert: group.visual_alert !== false,
        audio_alert: Boolean(group.audio_alert),
        alert_delay_sec:
          group.alert_delay_sec === undefined || group.alert_delay_sec === null || group.alert_delay_sec === ""
            ? 5
            : Math.max(0, Math.min(30, Number(group.alert_delay_sec) || 0))
      });
    } else {
      setSelectedGroup(null);
      setFormData({
        name: "",
        extensions: [],
        visual_alert: true,
        audio_alert: false,
        alert_delay_sec: 5
      });
    }
    setShowModal(true);
  };

  const handleCloseModal = () => {
    setError(null);
    setShowModal(false);
    setSelectedGroup(null);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSave = async () => {
    setError(null);
    if (!formData.name || !formData.name.trim()) {
      setError("Lütfen grup adını giriniz.");
      return;
    }

    const groupName = formData.name.trim();

    // Client-side duplicate group name check
    const dupGroup = (groups || []).find(
      g => String(g.name || "").trim().toLowerCase() === groupName.toLowerCase() && (!selectedGroup || g.id !== selectedGroup.id)
    );
    if (dupGroup) {
      setError(`'${groupName}' isimli bir çağrı toplama grubu zaten mevcut. Lütfen farklı bir isim giriniz.`);
      return;
    }

    const payload = {
      id: selectedGroup ? selectedGroup.id : null,
      name: groupName,
      extensions: formData.extensions,
      visual_alert: formData.visual_alert !== false,
      audio_alert: Boolean(formData.audio_alert),
      alert_delay_sec: Math.max(0, Math.min(30, Number(formData.alert_delay_sec ?? 5) || 0))
    };

    try {
      const res = await fetch(`${API_BASE}/api/settings/call_pickup_groups`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        const data = await res.json();
        setGroups(data.call_pickup_groups || data);
        setSuccess(true);
        setTimeout(() => setSuccess(false), 3000);
        handleCloseModal();
      } else {
        const errData = await res.json().catch(() => ({ detail: "Grup kaydedilemedi." }));
        setError(errData.detail || "Grup kaydedilirken bir hata oluştu.");
      }
    } catch (err) {
      console.error("Grup kaydedilemedi:", err);
      setError("Sunucu ile iletişim kurulurken bir hata oluştu.");
    }
  };


  const handleDelete = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/settings/call_pickup_groups/${deleteConfirm.id}`, {
        method: "DELETE"
      });
      if (res.ok) {
        const data = await res.json();
        setGroups(data.call_pickup_groups);
        setDeleteConfirm({ show: false, id: null });
      }
    } catch (err) {
      console.error("Grup silinemedi:", err);
    }
  };

  const handleExportExcel = () => {
    const data = groups.map(group => {
      const memberNames = (group.extensions || []).map(uid => {
        if (String(uid).startsWith("group_")) {
          const gid = String(uid).replace("group_", "");
          const grp = subscriberGroups.find(g => String(g.id) === gid);
          return grp ? `[Abone Grubu: ${grp.name}]` : uid;
        }
        const u = users.find(x => String(x.id) === String(uid) || String(x.extension) === String(uid));
        return u ? `${u.full_name} (${u.extension})` : uid;
      }).join(", ");
      return {
        "Grup Adı": group.name || "",
        "Aboneler": memberNames,
        "Görsel Bildirim": group.visual_alert !== false ? "Evet" : "Hayır",
        "Sesli Bildirim (Bip)": group.audio_alert ? "Evet" : "Hayır",
        "Uyarı Gecikmesi (sn)": group.alert_delay_sec ?? 5
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "CagriToplamaGruplari");
    XLSX.writeFile(workbook, "Cagri_Toplama_Gruplari.xlsx");
  };

  const handleImportExcel = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      setLoading(true);
      try {
        const data = await XLSX.readFileToJson(file);

        for (const row of data) {
          const name = String(row["Grup Adı"] || "").trim();
          if (!name) continue;
          const membersRaw = String(row["Aboneler"] || "").split(",").map(s => s.trim()).filter(Boolean);
          const extensions = [];
          membersRaw.forEach(mName => {
            const cleanGrp = mName.replace(/^\[Abone Grubu:\s*/i, "").replace(/\]$/, "").trim();
            const foundGroup = subscriberGroups.find(g => g.name && g.name.toLowerCase() === cleanGrp.toLowerCase());
            if (foundGroup) {
              const gid = `group_${foundGroup.id}`;
              if (!extensions.includes(gid)) extensions.push(gid);
              getGroupMemberUserIds(foundGroup, users).forEach(uid => {
                if (!extensions.includes(uid)) extensions.push(uid);
              });
              return;
            }
            const u = users.find(x =>
              (x.full_name && x.full_name.toLowerCase() === mName.toLowerCase()) ||
              (`${x.full_name} (${x.extension})`).toLowerCase() === mName.toLowerCase() ||
              String(x.extension) === mName ||
              String(x.id) === mName
            );
            if (u && !extensions.includes(u.id)) {
              extensions.push(u.id);
            }
          });

          const existing = groups.find(g => g.name && g.name.toLowerCase() === name.toLowerCase());

          const rawVis = String(row["Görsel Bildirim"] ?? "").trim().toLowerCase();
          const rawAud = String(row["Sesli Bildirim (Bip)"] ?? "").trim().toLowerCase();
          const parsedVis = rawVis ? !["hayır", "hayir", "false", "0", "no", "kapalı", "kapali"].includes(rawVis) : (existing ? existing.visual_alert !== false : true);
          const parsedAud = rawAud ? ["evet", "true", "1", "yes", "açık", "acik"].includes(rawAud) : Boolean(existing?.audio_alert);
          const parsedDelay = row["Uyarı Gecikmesi (sn)"] !== undefined && row["Uyarı Gecikmesi (sn)"] !== ""
            ? Math.max(0, Math.min(30, Number(row["Uyarı Gecikmesi (sn)"]) || 0))
            : (existing?.alert_delay_sec ?? 5);

          await fetch(`${API_BASE}/api/settings/call_pickup_groups`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: existing ? existing.id : null,
              name,
              extensions,
              visual_alert: parsedVis,
              audio_alert: parsedAud,
              alert_delay_sec: parsedDelay
            })
          });
        }

        setSuccess(true);
        setTimeout(() => setSuccess(false), 3000);
        await fetchData();
      } catch (err) {
        console.error("Excel import error:", err);
        setError("Excel dosyası okunurken bir hata oluştu.");
      } finally {
        setLoading(false);
      }
      if (fileInputRef.current) fileInputRef.current.value = "";
    };
    reader.readAsBinaryString(file);
  };

  const filteredGroups = groups.filter(g => 
    g.name && g.name.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const paginatedGroups = filteredGroups.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  return (
    <div className="space-y-6 w-full">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2">
            <Users size={20} className="text-indigo-500" />
            Çağrı Toplama Grubu
          </h2>
          <p className="text-xs text-slate-500 mt-1">Aynı gruptaki abonelerin birbirlerinin çalan çağrılarını çekebilmesi için gruplar oluşturun.</p>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              type="text"
              placeholder="Grup ara..."
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
              className={`w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all`}
            />
          </div>

          <input 
            type="file" 
            accept=".xlsx, .xls" 
            ref={fileInputRef}
            className="hidden" 
            onChange={handleImportExcel}
          />

          <button
            type="button"
            onClick={() => setIsImportModalOpen(true)}
            className="p-2 text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 rounded-xl transition-all h-8 w-8 flex items-center justify-center shrink-0 border border-transparent hover:border-emerald-200 dark:hover:border-emerald-800/50"
            title="Excel'den İçe Aktar (Import)"
          >
            <Upload size={16} />
          </button>

          <ExcelImportModal
            isOpen={isImportModalOpen}
            onClose={() => setIsImportModalOpen(false)}
            templateKey="call_pickup_groups"
            isImporting={loading}
            onImportFile={(file) => handleImportExcel({ target: { files: [file] } })}
          />

          <button
            onClick={handleExportExcel}
            className="p-2 text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-xl transition-all h-8 w-8 flex items-center justify-center shrink-0 border border-transparent hover:border-blue-200 dark:hover:border-blue-800/50"
            title="Excel'e Dışa Aktar (Export)"
          >
            <Download size={16} />
          </button>

          <button
            onClick={() => guardQuota(() => handleOpenModal(), { currentCount: groups.length })}
            className={`rounded-xl h-8 w-8 flex items-center justify-center shrink-0 ${bg} ${hover} text-white transition-all shadow-sm`}
            title="Yeni Grup Ekle"
          >
            <Plus size={16} />
          </button>
        </div>
      </div>

      {success && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-medium flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
          <CheckCircle size={14} /> Grup başarıyla kaydedildi.
        </div>
      )}

      {/* Rules Grid/List */}
      {loading ? (
        <div className="flex justify-center p-8">
          <div className={`animate-spin rounded-full h-8 w-8 border-b-2 ${border}`}></div>
        </div>
      ) : filteredGroups.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
          <div className="text-center p-12">
            <div className={`w-16 h-16 rounded-full ${lightBg} text-indigo-500 flex items-center justify-center mx-auto mb-4`}>
              <Users size={24} />
            </div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-white mb-2">Henüz grup yok</h3>
            <p className="text-xs text-slate-500 mb-6">Çağrı toplama yapabilmek için yeni bir grup oluşturun.</p>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50">
                  <th className="py-3 px-4 text-xs font-bold text-slate-500 dark:text-slate-400">Grup Adı</th>
                  <th className="py-3 px-4 text-xs font-bold text-slate-500 dark:text-slate-400">Aboneler</th>
                  <th className="py-3 px-4 text-xs font-bold text-slate-500 dark:text-slate-400">Grup Bildirimi</th>
                  <th className="py-3 px-4 text-right text-xs font-bold text-slate-500 dark:text-slate-400">İşlemler</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {paginatedGroups.map(group => {
                  return (
                    <tr key={group.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex flex-col">
                          <span className="text-sm font-bold text-slate-800 dark:text-slate-200">{group.name}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {group.extensions && group.extensions.length > 0 ? (() => {
                            const validGroups = group.extensions
                              .filter(uid => String(uid).startsWith("group_"))
                              .map(gid => {
                                const rawId = String(gid).replace("group_", "");
                                return subscriberGroups.find(g => String(g.id) === rawId);
                              })
                              .filter(Boolean);

                            const validUsers = [];
                            const seenUserIds = new Set();
                            group.extensions
                              .filter(uid => !String(uid).startsWith("group_"))
                              .forEach(uid => {
                                const u = users.find(x => String(x.id) === String(uid) || String(x.extension) === String(uid));
                                if (u && !seenUserIds.has(String(u.id))) {
                                  seenUserIds.add(String(u.id));
                                  validUsers.push(u);
                                }
                              });

                            if (validGroups.length === 0 && validUsers.length === 0) {
                              return <span className="text-xs text-slate-400 italic">Abone Yok</span>;
                            }

                            return (
                              <>
                                {validGroups.map(grp => (
                                  <span
                                    key={`group_${grp.id}`}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold ${lightBg} ${text} border ${borderLight}`}
                                    title={`Abone Grubu: ${grp.name}`}
                                  >
                                    <Users size={11} />
                                    {grp.name}
                                  </span>
                                ))}
                                <div className="flex -space-x-2 overflow-hidden">
                                  {validUsers.slice(0, 5).map((u) => (
                                    <div key={u.id} className="inline-block h-7 w-7 rounded-full ring-2 ring-white dark:ring-slate-900 bg-slate-200 dark:bg-slate-700 flex items-center justify-center shrink-0" title={`${u.full_name} (${u.extension})`}>
                                      {u?.avatar ? (
                                        <img src={u.avatar} alt={u.full_name} className="w-full h-full rounded-full object-cover" />
                                      ) : (
                                        <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300">{(u.full_name || "?").charAt(0)}</span>
                                      )}
                                    </div>
                                  ))}
                                  {validUsers.length > 5 && (
                                    <div className="inline-block h-7 w-7 rounded-full ring-2 ring-white dark:ring-slate-900 bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                                      <span className="text-[10px] font-bold text-slate-500">+{validUsers.length - 5}</span>
                                    </div>
                                  )}
                                </div>
                              </>
                            );
                          })() : (
                            <span className="text-xs text-slate-400 italic">Abone Yok</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {group.visual_alert !== false && (
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold ${lightBg} ${text} border ${borderLight}`}>
                              <Monitor size={11} />
                              Görsel
                            </span>
                          )}
                          {group.audio_alert && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                              <Volume2 size={11} />
                              Sesli Bip
                            </span>
                          )}
                          {group.visual_alert === false && !group.audio_alert && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                              Kapalı
                            </span>
                          )}
                          {(group.visual_alert !== false || group.audio_alert) && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              <Clock size={10} />
                              {group.alert_delay_sec ?? 5} sn
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleOpenModal(group)}
                            className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors"
                          >
                            <Edit2 size={14} />
                          </button>
                          <button
                            onClick={() => setDeleteConfirm({ show: true, id: group.id })}
                            className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg transition-colors"
                            title="Sil"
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
          <TablePagination
            currentPage={currentPage}
            totalItems={filteredGroups.length}
            pageSize={pageSize}
            onPageChange={(p) => setCurrentPage(p)}
            onPageSizeChange={(s) => { setPageSize(s); setCurrentPage(1); }}
          />
        </div>
      )}

      {/* Edit/Add Modal */}
      {showModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-800 dark:text-white flex items-center gap-2">
                <Users size={18} className={`text-indigo-500`} />
                {selectedGroup ? "Grubu Düzenle" : "Yeni Grup Ekle"}
              </h3>
              <button onClick={handleCloseModal} className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer">
                <X size={16} />
              </button>
            </div>
            
            {error && (
              <div className="mx-6 mt-3 p-3 bg-rose-50 dark:bg-rose-950/15 border border-rose-200/50 dark:border-rose-900/30 rounded-xl text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center justify-between animate-in fade-in duration-200 shrink-0">
                <div className="flex items-center gap-2">
                  <AlertTriangle size={14} className="shrink-0" />
                  <span>{error}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setError(null)}
                  className="p-1 text-rose-400 hover:text-rose-600 dark:hover:text-rose-200 transition-colors rounded-lg shrink-0"
                  title="Kapat"
                >
                  <X size={14} />
                </button>
              </div>
            )}

            <div className="p-6 overflow-y-auto flex-1 space-y-8 bg-slate-50/30 dark:bg-slate-950/20">

              
              {/* Genel Section */}
              <div className="space-y-4">
                <h4 className="text-sm font-bold text-slate-800 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-2">Genel</h4>
                <div className="grid grid-cols-1 gap-6">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      <span className="text-rose-500 mr-1">*</span>İsim
                    </label>
                    <input
                      type="text"
                      name="name"
                      value={formData.name}
                      onChange={handleChange}
                      placeholder="Örn: Muhasebe Grubu"
                      className={`w-full text-sm px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all`}
                    />
                  </div>
                </div>
              </div>

              {/* Grup Çağrı Bildirim Ayarları */}
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                  <h4 className="text-sm font-bold text-slate-800 dark:text-white flex items-center gap-2">
                    <Bell size={15} className={text} />
                    Grup Çağrı Bildirim Ayarları
                  </h4>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Cisco • Yealink • Fanvil • WebPhone / Runa
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {/* Görsel Bildirim */}
                  <label className={`flex items-start justify-between gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${formData.visual_alert ? `${lightBg} ${borderLight}` : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"}`}>
                    <div className="flex items-start gap-2.5">
                      <div className={`mt-0.5 p-1.5 rounded-lg ${formData.visual_alert ? `${bg} text-white` : "bg-slate-100 dark:bg-slate-800 text-slate-400"}`}>
                        <Monitor size={14} />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-800 dark:text-white">Görsel Ekran Uyarısı</div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                          Grupta başka bir telefon çaldığında arayan/aranan bilgisini ekranda gösterir.
                        </p>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={formData.visual_alert !== false}
                      onChange={(e) => setFormData(prev => ({ ...prev, visual_alert: e.target.checked }))}
                      className="mt-1 h-4 w-4 rounded border-slate-300 cursor-pointer shrink-0"
                    />
                  </label>

                  {/* Sesli Bildirim (Bip) */}
                  <label className={`flex items-start justify-between gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${formData.audio_alert ? `${lightBg} ${borderLight}` : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"}`}>
                    <div className="flex items-start gap-2.5">
                      <div className={`mt-0.5 p-1.5 rounded-lg ${formData.audio_alert ? `${bg} text-white` : "bg-slate-100 dark:bg-slate-800 text-slate-400"}`}>
                        <Volume2 size={14} />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-800 dark:text-white">Sesli Bildirim (Kısa Bip)</div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                          Ekran uyarısına ek olarak cihaz hoparlöründen kısa ve yumuşak uyarı sesi çalar.
                        </p>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(formData.audio_alert)}
                      onChange={(e) => setFormData(prev => ({ ...prev, audio_alert: e.target.checked }))}
                      className="mt-1 h-4 w-4 rounded border-slate-300 cursor-pointer shrink-0"
                    />
                  </label>
                </div>

                {/* Uyarı Gecikme Süresi */}
                {(formData.visual_alert !== false || formData.audio_alert) && (
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-1.5">
                        <Clock size={13} className={text} />
                        Uyarı Gecikme Süresi (Saniye)
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Asıl kullanıcı ilk çalışlarda açamazsa bu süre sonunda diğer grup üyelerine bildirim gider.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                      {[0, 3, 5, 10, 15].map((sec) => {
                        const isSel = Number(formData.alert_delay_sec ?? 5) === sec;
                        return (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => setFormData(prev => ({ ...prev, alert_delay_sec: sec }))}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                              isSel
                                ? `${bg} text-white border-transparent shadow-xs`
                                : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                            }`}
                          >
                            {sec === 0 ? "Anında" : `${sec} sn`}
                          </button>
                        );
                      })}
                      <input
                        type="number"
                        min={0}
                        max={30}
                        value={formData.alert_delay_sec ?? 5}
                        onChange={(e) => {
                          const v = Math.max(0, Math.min(30, parseInt(e.target.value || "0", 10) || 0));
                          setFormData(prev => ({ ...prev, alert_delay_sec: v }));
                        }}
                        className={`w-16 px-2.5 py-1 text-xs font-bold text-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                      />
                    </div>
                  </div>
                )}

                <div className="p-3 rounded-xl bg-slate-100/80 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 flex items-start gap-2.5 text-[11px] text-slate-600 dark:text-slate-300">
                  <Info size={14} className={`${text} shrink-0 mt-0.5`} />
                  <div className="leading-relaxed">
                    <strong>Cihaz Davranışı:</strong> Cisco Enterprise (SIP) telefonlar BLF tuşu gerektirmeden grup bazlı görsel/sesli uyarı alır. Yealink ve Fanvil telefonlarda oto-provizyon ile BLF ekran pop-up ve sesli bip otomatik açılır (ilgili dahililerin BLF olarak izlenmesi gerekir). Grandstream cihazlarda BLF LED + tek tuş çekme (`**`) aktiftir. WebPhone ve Runa Masaüstü/Mobil kullanıcıları tüm sekmelerde anlık görsel/sesli bildirim alır.
                  </div>
                </div>
              </div>

              {/* Aboneler Section */}
              <div className="space-y-4">
                <DualListBox 
                  title="Aboneler / Abone Grupları"
                  availableItems={userAndGroupItems}
                  selectedIds={formData.extensions}
                  onChangeSelectedIds={handleExtensionsChange}
                  columns={["İç Hat No / Grup", "Görünen İsim"]}
                  bg={bg} hover={hover} text={text} border={border} lightBg={lightBg}
                  renderRow={(item) => (
                    item.isSubscriberGroup ? (
                      <>
                        <td className="p-2">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold ${lightBg} ${text} border ${borderLight}`}>
                            <Users size={11} />
                            Abone Grubu
                          </span>
                        </td>
                        <td className="p-2 text-slate-800 dark:text-slate-200 font-bold">
                          {item.full_name}
                          <span className="ml-1.5 text-[10px] font-medium text-slate-400">
                            ({(item.memberUserIds || []).length} Abone)
                          </span>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="p-2 text-slate-800 dark:text-slate-200 font-medium">{item.extension || "-"}</td>
                        <td className="p-2 text-slate-500">{item.full_name}</td>
                      </>
                    )
                  )}
                />
              </div>

            </div>

            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-end gap-3 shrink-0">
              <button
                onClick={handleCloseModal}
                className="px-6 py-2.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white shadow-sm shadow-rose-500/20 transition-all cursor-pointer"
              >
                İptal
              </button>
              <button
                onClick={handleSave}
                disabled={!formData.name}
                className={`px-6 py-2.5 rounded-xl text-xs font-bold text-white transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed ${bg} hover:opacity-90`}
              >
                Kaydet
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDeleteModal
        isOpen={deleteConfirm.show}
        title="Grubu Sil"
        message="Bu grubu silmek istediğinize emin misiniz? Bu işlem geri alınamaz."
        onConfirm={handleDelete}
        onCancel={() => setDeleteConfirm({ show: false, id: null })}
      />
      <LicenseQuotaModal {...quotaModalProps} />
    </div>
  );
}
