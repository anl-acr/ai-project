import React, { useState, useEffect, useRef } from "react";
import { Plus, Search, Edit2, Trash2, X, PhoneIncoming, Users, CheckCircle, ChevronRight, ChevronLeft, ArrowUp, ArrowDown, Inbox, Download, Upload, Clock, UserCheck, Save } from "lucide-react";
import * as XLSX from "../../utils/excelHelper";
import ConfirmDeleteModal from "../dashboard/ConfirmDeleteModal";
import { useTheme } from "../../utils/theme";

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

  const moveUp = (e) => {
    e.preventDefault();
    if (checkedSelected.length !== 1) return;
    const id = checkedSelected[0];
    const index = selectedIds.indexOf(id);
    if (index > 0) {
      const newIds = [...selectedIds];
      [newIds[index - 1], newIds[index]] = [newIds[index], newIds[index - 1]];
      onChangeSelectedIds(newIds);
    }
  };

  const moveDown = (e) => {
    e.preventDefault();
    if (checkedSelected.length !== 1) return;
    const id = checkedSelected[0];
    const index = selectedIds.indexOf(id);
    if (index > -1 && index < selectedIds.length - 1) {
      const newIds = [...selectedIds];
      [newIds[index + 1], newIds[index]] = [newIds[index], newIds[index + 1]];
      onChangeSelectedIds(newIds);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <h4 className="text-sm font-bold text-slate-800 dark:text-white">{title}</h4>
      <div className="flex flex-col md:flex-row items-stretch gap-4 w-full">
        {/* Available List */}
        <div className="flex-1 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 flex flex-col overflow-hidden h-[250px]">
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
            <ArrowDown size={18} className="block md:hidden" />
          </button>
          <button onClick={moveLeft} disabled={checkedSelected.length === 0} className={`p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 ${checkedSelected.length > 0 ? "hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-white" : "text-slate-300 dark:text-slate-600 cursor-not-allowed"} transition-colors`}>
            <ChevronLeft size={18} className="hidden md:block" />
            <ArrowUp size={18} className="block md:hidden" />
          </button>
        </div>

        {/* Selected List */}
        <div className="flex-1 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 flex flex-col overflow-hidden h-[250px]">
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

        {/* Priority Buttons */}
        <div className="flex flex-row md:flex-col items-center justify-center gap-2 px-2">
          <button onClick={moveUp} disabled={checkedSelected.length !== 1} className={`p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 ${checkedSelected.length === 1 ? "hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-white" : "text-slate-300 dark:text-slate-600 cursor-not-allowed"} transition-colors`}>
            <ArrowUp size={16} />
          </button>
          <button onClick={moveDown} disabled={checkedSelected.length !== 1} className={`p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 ${checkedSelected.length === 1 ? "hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-white" : "text-slate-300 dark:text-slate-600 cursor-not-allowed"} transition-colors`}>
            <ArrowDown size={16} />
          </button>
        </div>
      </div>
    </div>
  );
};

import { getBackendHost } from "../../utils/apiHost";

export default function InboundRulesPanel({ backendHost, hasQueuesLicense = true }) {
  const { bg, hover, text, border, ring, lightBg, lightText, borderLight } = useTheme();

  const apiHost = getBackendHost(backendHost);

  const [rules, setRules] = useState([]);
  const [trunks, setTrunks] = useState([]);
  const [users, setUsers] = useState([]);
  const [subscriberGroups, setSubscriberGroups] = useState([]);
  const [queues, setQueues] = useState([]);
  const [ringGroups, setRingGroups] = useState([]);
  const [callFlows, setCallFlows] = useState([]);
  
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [success, setSuccess] = useState(false);
  const fileInputRef = useRef(null);

  const [showModal, setShowModal] = useState(false);
  const [selectedRule, setSelectedRule] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState({ show: false, id: null });

  // Sticky Agent Routing (Son Görüştüğü Temsilciye Otomatik Bağlama)
  const [stickyCfg, setStickyCfg] = useState({
    enabled: false,
    window_minutes: 60,
    match_directions: "both",
    skip_if_offline: true,
    skip_if_busy: false,
    skip_direct_did_rules: true
  });
  const [stickySaving, setStickySaving] = useState(false);
  const [stickySavedToast, setStickySavedToast] = useState(false);
  
  const [formData, setFormData] = useState({
    name: "",
    trunk_ids: [],
    allowed_users: [],
    destination_type: "user",
    destination_id: "",
    did_match_mode: "all",
    did_patterns: []
  });

  useEffect(() => {
    fetchData();
  }, [backendHost]);

  const fetchData = async () => {
    try {
      const protocol = window.location.protocol === "https:" ? "https:" : "http:";
      const [resRules, resTrunks, resUsers, resQueues, resRingGroups, resCallFlows, resGroups, resSticky] = await Promise.all([
        fetch(`${protocol}//${apiHost}/api/settings/inbound_rules`),
        fetch(`${protocol}//${apiHost}/api/settings/trunks`),
        fetch(`${protocol}//${apiHost}/api/settings/users`),
        fetch(`${protocol}//${apiHost}/api/settings/queues`),
        fetch(`${protocol}//${apiHost}/api/settings/ring-groups`).catch(() => null),
        fetch(`${protocol}//${apiHost}/api/settings/call-flow/workflows`),
        fetch(`${protocol}//${apiHost}/api/settings/subscriber_groups`),
        fetch(`${protocol}//${apiHost}/api/settings/sticky-routing`).catch(() => null)
      ]);

      if (resRules.ok) setRules(await resRules.json());
      if (resTrunks.ok) setTrunks(await resTrunks.json());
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
      if (resQueues.ok) setQueues(await resQueues.json());
      if (resRingGroups && resRingGroups.ok) setRingGroups(await resRingGroups.json());
      if (resCallFlows.ok) setCallFlows(await resCallFlows.json());
      if (resGroups.ok) setSubscriberGroups(await resGroups.json());
      if (resSticky && resSticky.ok) {
        const stData = await resSticky.json().catch(() => null);
        if (stData && stData.config) {
          setStickyCfg((prev) => ({ ...prev, ...stData.config }));
        }
      }

      setLoading(false);
    } catch (err) {
      console.error("Inbound rules verileri çekilemedi:", err);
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

  const handleAllowedUsersChange = (newSelectedIds) => {
    const prevIds = formData.allowed_users || [];
    const addedIds = newSelectedIds.filter(id => !prevIds.some(pid => String(pid) === String(id)));
    const removedIds = prevIds.filter(id => !newSelectedIds.some(nid => String(nid) === String(id)));

    if (addedIds.length === 0 && removedIds.length === 0) {
      setFormData(prev => ({ ...prev, allowed_users: newSelectedIds }));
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

    setFormData(prev => {
      let nextDestId = prev.destination_id;
      if (prev.destination_type === "user") {
        const firstUserId = updatedIds.find(id => !String(id).startsWith("group_")) || updatedIds[0] || "";
        if (!nextDestId || !updatedIds.some(id => String(id) === String(nextDestId))) {
          nextDestId = firstUserId;
        }
      }
      return {
        ...prev,
        allowed_users: updatedIds,
        destination_id: nextDestId
      };
    });
  };

  const handleOpenModal = (rule = null) => {
    if (rule) {
      setSelectedRule(rule);
      let initialDestId = rule.destination_id || "";
      if (rule.destination_type === "user" && !initialDestId && Array.isArray(rule.allowed_users) && rule.allowed_users.length > 0) {
        initialDestId = rule.allowed_users[0];
      }
      setFormData({
        id: rule.id,
        name: rule.name || "",
        trunk_ids: rule.trunk_ids || [],
        allowed_users: [],
        destination_type: rule.destination_type || "user",
        destination_id: initialDestId,
        did_match_mode: rule.did_match_mode || "all",
        did_patterns: rule.did_patterns || []
      });
    } else {
      setFormData({
        name: "",
        trunk_ids: [],
        allowed_users: [],
        destination_type: "user",
        destination_id: "",
        did_match_mode: "all",
        did_patterns: []
      });
    }
    setShowModal(true);
  };

  const handleCloseModal = () => {
    setShowModal(false);
    setSelectedRule(null);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSave = async () => {
    const payload = {
      id: selectedRule ? selectedRule.id : null,
      ...formData,
      allowed_users: []
    };

    try {
      const protocol = window.location.protocol === "https:" ? "https:" : "http:";
      const res = await fetch(`${protocol}//${apiHost}/api/settings/inbound_rules`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        const data = await res.json();
        setRules(data.inbound_rules);
        setSuccess(true);
        setTimeout(() => setSuccess(false), 3000);
        handleCloseModal();
      }
    } catch (err) {
      console.error("Kural kaydedilemedi:", err);
    }
  };

  const handleDelete = async () => {
    try {
      const protocol = window.location.protocol === "https:" ? "https:" : "http:";
      const res = await fetch(`${protocol}//${apiHost}/api/settings/inbound_rules/${deleteConfirm.id}`, {
        method: "DELETE"
      });
      if (res.ok) {
        const data = await res.json();
        setRules(data.inbound_rules);
        setDeleteConfirm({ show: false, id: null });
      }
    } catch (err) {
      console.error("Kural silinemedi:", err);
    }
  };

  const handleExportExcel = () => {
    const data = rules.map(rule => {
      const trunkIds = rule.trunk_ids || [];
      const trunkNames = trunkIds.map(id => {
        const t = trunks.find(x => x.id === id);
        return t ? (t.trunk_name || t.host) : id;
      }).join(", ");

      let destName = "";
      let destTypeLabel = "Kullanıcı";
      if (rule.destination_type === "user") {
        destTypeLabel = "Kullanıcı / Abone Grubu";
        if (String(rule.destination_id || "").startsWith("group_")) {
          const gid = String(rule.destination_id).replace("group_", "");
          const grp = subscriberGroups.find(g => String(g.id) === gid);
          destName = grp ? `[Abone Grubu: ${grp.name}]` : String(rule.destination_id || "");
        } else {
          const u = users.find(x => String(x.id) === String(rule.destination_id));
          destName = u ? u.full_name : String(rule.destination_id || "");
        }
      } else if (rule.destination_type === "queue") {
        destTypeLabel = "Kuyruk";
        const q = queues.find(x => x.id === rule.destination_id);
        destName = q ? q.name : String(rule.destination_id || "");
      } else if (rule.destination_type === "call_flow") {
        destTypeLabel = "Çağrı Akışı";
        const cf = callFlows.find(x => x.id === rule.destination_id);
        destName = cf ? cf.name : String(rule.destination_id || "");
      } else if (rule.destination_type === "trunk") {
        destTypeLabel = "SIP Trunk";
        const trk = trunks.find(x => String(x.id) === String(rule.destination_id) || x.trunk_name === rule.destination_id);
        destName = trk ? (trk.trunk_name || trk.host) : String(rule.destination_id || "");
      }

      return {
        "Kural Adı": rule.name || "",
        "Dış Hatlar": trunkNames,
        "Hedef Türü": destTypeLabel,
        "Hedef": destName,
        "DID Eşleşme Modu": rule.did_match_mode || "all",
        "DID Desenleri": Array.isArray(rule.did_patterns) ? rule.did_patterns.join(", ") : ""
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "GelenAramaKurallari");
    XLSX.writeFile(workbook, "Gelen_Arama_Kurallari.xlsx");
  };

  const handleImportExcel = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      setLoading(true);
      try {
        const data = await XLSX.readFileToJson(file);
        const protocol = window.location.protocol === "https:" ? "https:" : "http:";

        for (const row of data) {
          const name = String(row["Kural Adı"] || "").trim();
          if (!name) continue;

          const trunksRaw = String(row["Dış Hatlar"] || "").split(",").map(s => s.trim()).filter(Boolean);
          const trunk_ids = trunksRaw.map(tName => {
            const found = trunks.find(t =>
              (t.trunk_name && t.trunk_name.toLowerCase() === tName.toLowerCase()) ||
              (t.host && t.host.toLowerCase() === tName.toLowerCase()) ||
              String(t.id) === tName
            );
            return found ? found.id : null;
          }).filter(Boolean);

          const typeRaw = String(row["Hedef Türü"] || "").trim().toLowerCase();
          let destination_type = "user";
          if (typeRaw.includes("kuyruk") || typeRaw === "queue") destination_type = "queue";
          else if (typeRaw.includes("akış") || typeRaw.includes("akis") || typeRaw === "call_flow") destination_type = "call_flow";
          else if (typeRaw.includes("trunk") || typeRaw.includes("santral") || typeRaw.includes("hat")) destination_type = "trunk";

          const destRaw = String(row["Hedef"] || "").trim();
          let destination_id = destRaw;
          if (destination_type === "user") {
            const cleanGrp = destRaw.replace(/^\[Abone Grubu:\s*/i, "").replace(/\]$/, "").trim();
            const foundGrp = subscriberGroups.find(g => g.name && g.name.toLowerCase() === cleanGrp.toLowerCase());
            if (foundGrp) {
              destination_id = `group_${foundGrp.id}`;
            } else {
              const u = users.find(x => (x.full_name && x.full_name.toLowerCase() === destRaw.toLowerCase()) || String(x.extension) === destRaw || String(x.id) === destRaw);
              if (u) destination_id = u.id;
            }
          } else if (destination_type === "queue") {
            const q = queues.find(x => (x.name && x.name.toLowerCase() === destRaw.toLowerCase()) || String(x.extension) === destRaw || String(x.id) === destRaw);
            if (q) destination_id = q.id;
          } else if (destination_type === "call_flow") {
            const cf = callFlows.find(x => (x.name && x.name.toLowerCase() === destRaw.toLowerCase()) || String(x.id) === destRaw);
            if (cf) destination_id = cf.id;
          }

          const did_match_mode = String(row["DID Eşleşme Modu"] || "all").trim();
          const did_patterns = String(row["DID Desenleri"] || "").split(",").map(s => s.trim()).filter(Boolean);
          const existing = rules.find(r => r.name && r.name.toLowerCase() === name.toLowerCase());

          await fetch(`${protocol}//${apiHost}/api/settings/inbound_rules`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: existing ? existing.id : null,
              name,
              trunk_ids,
              destination_type,
              destination_id,
              did_match_mode,
              did_patterns
            })
          });
        }

        setSuccess(true);
        setTimeout(() => setSuccess(false), 3000);
        await fetchData();
      } catch (err) {
        console.error("Excel import error:", err);
      } finally {
        setLoading(false);
      }
      if (fileInputRef.current) fileInputRef.current.value = "";
    };
    reader.readAsBinaryString(file);
  };

  const handleSaveStickyConfig = async (overrideCfg = null) => {
    const nextCfg = overrideCfg || stickyCfg;
    setStickySaving(true);
    try {
      const protocol = window.location.protocol === "https:" ? "https:" : "http:";
      const res = await fetch(`${protocol}//${apiHost}/api/settings/sticky-routing`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...nextCfg,
          window_minutes: Math.max(1, Math.min(43200, parseInt(nextCfg.window_minutes, 10) || 60))
        })
      });
      if (res.ok) {
        const d = await res.json().catch(() => null);
        if (d?.config) setStickyCfg(d.config);
        setStickySavedToast(true);
        setTimeout(() => setStickySavedToast(false), 3000);
      }
    } catch (e) {
      console.error("Sticky routing kaydedilemedi:", e);
    } finally {
      setStickySaving(false);
    }
  };

  const filteredRules = rules.filter(r => 
    (r.name && r.name.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className="space-y-6 w-full">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2">
            <PhoneIncoming size={20} className="text-indigo-500" />
            Gelen Arama Kuralları
          </h2>
          <p className="text-xs text-slate-500 mt-1">Dış hatlardan gelen çağrıların hedeflerine yönlendirilme kuralları.</p>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              type="text"
              placeholder="Kural ara..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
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
            onClick={() => fileInputRef.current?.click()}
            className="p-2 text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 rounded-xl transition-all h-8 w-8 flex items-center justify-center shrink-0 border border-transparent hover:border-emerald-200 dark:hover:border-emerald-800/50"
            title="Excel'den İçe Aktar (Import)"
          >
            <Upload size={16} />
          </button>

          <button
            onClick={handleExportExcel}
            className="p-2 text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-xl transition-all h-8 w-8 flex items-center justify-center shrink-0 border border-transparent hover:border-blue-200 dark:hover:border-blue-800/50"
            title="Excel'e Dışa Aktar (Export)"
          >
            <Download size={16} />
          </button>

          <button
            onClick={() => handleOpenModal()}
            className={`rounded-xl h-8 w-8 flex items-center justify-center shrink-0 ${bg} ${hover} text-white transition-all shadow-sm`}
            title="Yeni Kural Ekle"
          >
            <Plus size={16} />
          </button>
        </div>
      </div>

      {success && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-medium flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
          <CheckCircle size={14} /> Kural başarıyla kaydedildi.
        </div>
      )}

      {/* Sticky Agent Routing Card (Son Görüştüğü Temsilciye Otomatik Bağlama) */}
      <div className={`p-5 rounded-2xl border transition-all bg-white dark:bg-slate-900 shadow-sm space-y-4 ${stickyCfg.enabled ? border : "border-slate-200 dark:border-slate-800"}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className={`p-2.5 rounded-xl shrink-0 ${stickyCfg.enabled ? `${lightBg} ${text}` : "bg-slate-100 dark:bg-slate-800 text-slate-500"}`}>
              <UserCheck size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-slate-800 dark:text-white">
                  Son Görüştüğü Temsilciye Otomatik Bağlama (Sticky Agent)
                </h3>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${stickyCfg.enabled ? `${lightBg} ${text} border ${border}` : "bg-slate-200 dark:bg-slate-800 text-slate-500"}`}>
                  {stickyCfg.enabled ? `Aktif • ${stickyCfg.window_minutes} dk` : "Pasif"}
                </span>
                {stickySavedToast && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                    <CheckCircle size={11} /> Kaydedildi
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                Aynı dış numara belirlediğiniz dakika aralığı içinde tekrar aradığında, IVR veya kuyrukta bekletmeden en son görüştüğü (veya kendisini arayan) dahili aboneye otomatik bağlar.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              const updated = { ...stickyCfg, enabled: !stickyCfg.enabled };
              setStickyCfg(updated);
              handleSaveStickyConfig(updated);
            }}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              stickyCfg.enabled ? bg : "bg-slate-300 dark:bg-slate-700"
            }`}
            aria-pressed={stickyCfg.enabled}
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
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4 animate-in fade-in duration-200">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Süre Penceresi (Dakika) */}
              <div className="space-y-2">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                  <Clock size={13} className={text} />
                  <span>Geri Arama Süresi (Dakika)</span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={43200}
                    value={stickyCfg.window_minutes}
                    onChange={(e) => setStickyCfg((prev) => ({ ...prev, window_minutes: Math.max(1, parseInt(e.target.value, 10) || 1) }))}
                    className={`w-28 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-extrabold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                  />
                  <span className="text-xs font-semibold text-slate-500">dakika içinde ararsa</span>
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
                      onClick={() => setStickyCfg((prev) => ({ ...prev, window_minutes: pr.m }))}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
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
              <div className="space-y-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1.5">
                    Hangi Görüşmeler Eşleştirilsin?
                  </label>
                  <select
                    value={stickyCfg.match_directions}
                    onChange={(e) => setStickyCfg((prev) => ({ ...prev, match_directions: e.target.value }))}
                    className={`w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                  >
                    <option value="both">Gelen & Giden Aramalar (Önerilen — Geri Aramalar Dahil)</option>
                    <option value="inbound">Sadece Gelen Aramalar (Daha Önce Bizi Arayanlar)</option>
                    <option value="outbound">Sadece Giden Aramalar (Bizim Aradıklarımız Geri Dönerse)</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(stickyCfg.skip_if_offline)}
                      onChange={(e) => setStickyCfg((prev) => ({ ...prev, skip_if_offline: e.target.checked }))}
                      className="rounded border-slate-300"
                    />
                    <span>Temsilci çevrimdışıysa atla, normal gelen kuralı / IVR çalışsın</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(stickyCfg.skip_if_busy)}
                      onChange={(e) => setStickyCfg((prev) => ({ ...prev, skip_if_busy: e.target.checked }))}
                      className="rounded border-slate-300"
                    />
                    <span>Temsilci meşgulse atla, normal akışa yönlendir</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(stickyCfg.skip_direct_did_rules)}
                      onChange={(e) => setStickyCfg((prev) => ({ ...prev, skip_direct_did_rules: e.target.checked }))}
                      className="rounded border-slate-300"
                    />
                    <span>Direkt belirli bir dahiliye giden DID kurallarını bozma</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                disabled={stickySaving}
                onClick={() => handleSaveStickyConfig()}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white ${bg} ${hover} shadow-sm transition-all cursor-pointer disabled:opacity-60`}
              >
                <Save size={14} />
                <span>{stickySaving ? "Kaydediliyor..." : "Ayarları Kaydet"}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Rules Grid/List */}
      {loading ? (
        <div className="flex justify-center p-8">
          <div className={`animate-spin rounded-full h-8 w-8 border-b-2 ${border}`}></div>
        </div>
      ) : filteredRules.length === 0 ? (
        <div className="text-center p-12 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <div className={`w-16 h-16 rounded-full ${lightBg} text-indigo-500 flex items-center justify-center mx-auto mb-4`}>
            <PhoneIncoming size={24} />
          </div>
          <h3 className="text-sm font-bold text-slate-800 dark:text-white mb-2">Henüz kural yok</h3>
          <p className="text-xs text-slate-500 mb-6">Gelen aramaları yönlendirmek için yeni bir kural oluşturun.</p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50">
                  <th className="py-3 px-4 text-xs font-bold text-slate-500 dark:text-slate-400">Kural Adı</th>
                  <th className="py-3 px-4 text-xs font-bold text-slate-500 dark:text-slate-400">Dış Hat (Trunks)</th>
                  <th className="py-3 px-4 text-xs font-bold text-slate-500 dark:text-slate-400">Hedef</th>
                  <th className="py-3 px-4 text-right text-xs font-bold text-slate-500 dark:text-slate-400">İşlemler</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {filteredRules.map(rule => {
                  const trunkIds = rule.trunk_ids || [];
                  const assignedTrunks = trunkIds.map(id => trunks.find(t => t.id === id)).filter(Boolean);
                  
                  let destName = "Bilinmeyen Hedef";
                  if (rule.destination_type === "user") {
                    const effectiveDestId = rule.destination_id || (Array.isArray(rule.allowed_users) && rule.allowed_users[0]) || "";
                    if (String(effectiveDestId).startsWith("group_")) {
                      const gid = String(effectiveDestId).replace("group_", "");
                      const grp = subscriberGroups.find(g => String(g.id) === gid);
                      destName = grp ? `Abone Grubu: ${grp.name}` : "Abone Grubu";
                    } else {
                      const u = users.find(x => String(x.id) === String(effectiveDestId));
                      destName = u ? `Kullanıcı: ${u.full_name} (${u.extension})` : "Kullanıcı";
                    }
                  } else if (rule.destination_type === "queue") {
                    const q = queues.find(x => String(x.id) === String(rule.destination_id) || String(x.extension) === String(rule.destination_id));
                    destName = q ? `Kuyruk: ${q.name}` : "Kuyruk (Silinmiş)";
                  } else if (rule.destination_type === "ring_group") {
                    const rg = ringGroups.find(x => String(x.id) === String(rule.destination_id) || String(x.extension) === String(rule.destination_id));
                    destName = rg ? `Çalma Grubu: ${rg.name} (${rg.extension})` : "Çalma Grubu (Silinmiş)";
                  } else if (rule.destination_type === "call_flow") {
                    const cf = callFlows.find(x => x.id === rule.destination_id);
                    destName = cf ? `Akış: ${cf.name}` : "Akış (Silinmiş)";
                  } else if (rule.destination_type === "trunk") {
                    const trk = trunks.find(x => String(x.id) === String(rule.destination_id) || x.trunk_name === rule.destination_id);
                    destName = trk ? `SIP Trunk (Şeffaf): ${trk.trunk_name || trk.host}` : "SIP Trunk (Silinmiş)";
                  }

                  return (
                    <tr key={rule.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex flex-col">
                          <span className="text-sm font-bold text-slate-800 dark:text-slate-200">{rule.name}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1">
                          {assignedTrunks.length > 0 ? assignedTrunks.map((t, idx) => (
                            <span key={idx} className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-semibold ${lightBg} ${text}`}>
                              <PhoneIncoming size={12} />
                              {t.trunk_name || t.host}
                            </span>
                          )) : (
                            <span className="text-xs text-slate-400 italic">Bulunamadı</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{destName}</span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleOpenModal(rule)}
                            className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors"
                          >
                            <Edit2 size={14} />
                          </button>
                          <button
                            onClick={() => setDeleteConfirm({ show: true, id: rule.id })}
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
        </div>
      )}

      {/* Edit/Add Modal */}
      {showModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-5xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-800 dark:text-white flex items-center gap-2">
                <PhoneIncoming size={18} className={`text-indigo-500`} />
                {selectedRule ? "Kuralı Düzenle" : "Yeni Kural Ekle"}
              </h3>
              <button onClick={handleCloseModal} className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                <X size={16} />
              </button>
            </div>
            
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
                      placeholder="Örn: TR_Merkez_Gelen"
                      className={`w-full text-sm px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all`}
                    />
                  </div>
                </div>
              </div>

              {/* Dış Hat Section */}
              <div className="space-y-4">
                <DualListBox 
                  title="Dış Hat"
                  availableItems={trunks}
                  selectedIds={formData.trunk_ids}
                  onChangeSelectedIds={(newIds) => setFormData(prev => ({...prev, trunk_ids: newIds}))}
                  columns={["İsim", "Trunk Tipi"]}
                  bg={bg} hover={hover} text={text} border={border} lightBg={lightBg}
                  renderRow={(item) => (
                    <>
                      <td className="p-2 text-slate-800 dark:text-slate-200 font-medium">{item.trunk_name || item.host}</td>
                      <td className="p-2 text-slate-500">{item.trunk_type === "register" ? "Register Trunk" : "Peer Trunk"}</td>
                    </>
                  )}
                />
              </div>

              {/* DID Modeli Section */}
              <div className="space-y-4">
                <h4 className="text-sm font-bold text-slate-800 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-2">DID Modeli</h4>
                <div className="bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 p-3 rounded-xl text-[11px] mb-4 font-medium leading-relaxed">
                  Buraya girilen numara biçimi, Trunk sağlayıcısının numara biçimiyle tutarlı olmalıdır, aksi takdirde numara eşleşmediği için arama başarısız olur. (Gelen arama başarısız olursa DID numara desenini kaldırmayı deneyin.)
                </div>
                
                <div className="grid grid-cols-1 gap-6">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      <span className="text-rose-500 mr-1">*</span>DID Eşleştirme Modu
                    </label>
                    <select
                      name="did_match_mode"
                      value={formData.did_match_mode}
                      onChange={handleChange}
                      className={`w-full text-sm px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all`}
                    >
                      <option value="all">Tüm DID'leri Al</option>
                      <option value="specific">DID Gir</option>
                    </select>
                  </div>
                </div>

                {formData.did_match_mode === "specific" && (
                  <div className="mt-4 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-sm">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50/80 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700">
                        <tr>
                          <th className="p-3 font-semibold text-slate-600 dark:text-slate-300">Model</th>
                          <th className="p-3 font-semibold text-slate-600 dark:text-slate-300 text-center w-24">İşlemler</th>
                        </tr>
                      </thead>
                      <tbody>
                        {formData.did_patterns.length === 0 ? (
                          <tr>
                            <td colSpan="2" className="p-8 text-center text-slate-400 dark:text-slate-500 bg-white dark:bg-slate-900">
                              <div className="flex flex-col items-center justify-center opacity-60">
                                <Inbox size={32} className="mb-3 text-slate-300 dark:text-slate-600" />
                                <span className="font-medium text-sm">Veri Yok</span>
                              </div>
                            </td>
                          </tr>
                        ) : (
                          formData.did_patterns.map((pattern, idx) => (
                            <tr key={idx} className="border-b border-slate-100 dark:border-slate-800 last:border-0 bg-white dark:bg-slate-900 hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                              <td className="p-3">
                                <input
                                  type="text"
                                  value={pattern}
                                  onChange={(e) => {
                                    const newPatterns = [...formData.did_patterns];
                                    newPatterns[idx] = e.target.value;
                                    setFormData(prev => ({...prev, did_patterns: newPatterns}));
                                  }}
                                  placeholder="Örn: 908503607390"
                                  className={`w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all`}
                                />
                              </td>
                              <td className="p-3">
                                <div className="flex items-center justify-center">
                                  <button
                                    onClick={(e) => {
                                      e.preventDefault();
                                      const newPatterns = formData.did_patterns.filter((_, i) => i !== idx);
                                      setFormData(prev => ({...prev, did_patterns: newPatterns}));
                                    }}
                                    className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg transition-colors"
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                    <div className="p-3 bg-slate-50/80 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 flex justify-center">
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          setFormData(prev => ({...prev, did_patterns: [...prev.did_patterns, ""]}));
                        }}
                        className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-primary transition-colors py-1.5 px-3 rounded-lg hover:bg-white dark:hover:bg-slate-700 shadow-sm"
                      >
                        <Plus size={14} /> Ekle
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Varsayılan Hedef Section */}
              <div className="space-y-4">
                <h4 className="text-sm font-bold text-slate-800 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-2">Varsayılan Hedef</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Hedef Türü
                    </label>
                    <select
                      name="destination_type"
                      value={formData.destination_type}
                      onChange={(e) => {
                        setFormData(prev => ({ ...prev, destination_type: e.target.value, destination_id: "" }));
                      }}
                      className={`w-full text-sm px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all`}
                    >
                      <option value="user">Kullanıcı / Abone Grubu</option>
                      <option value="ring_group">Çalma Grubu</option>
                      {hasQueuesLicense && <option value="queue">Kuyruk</option>}
                      <option value="call_flow">Arama Akış Yönetimi</option>
                      <option value="trunk">Dış Hat / Diğer Santral (SIP Trunk - Şeffaf İletim)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Hedef Seçimi
                    </label>
                    {formData.destination_type === "trunk" && (
                      <div className="space-y-1.5">
                        <select
                          name="destination_id"
                          value={formData.destination_id}
                          onChange={handleChange}
                          className={`w-full text-sm px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all`}
                        >
                          <option value="">Hedef SIP Trunk (Diğer Santral) Seçiniz...</option>
                          {trunks.map(t => (
                            <option key={t.id} value={t.id}>
                              {t.trunk_name || t.host} ({t.host}:{t.port || 5060}){t.sip_headers?.transit_pbx_mode ? " — Transit Santral" : ""}
                            </option>
                          ))}
                        </select>
                        <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                          Çağrı cevaplanmadan (Answer yapılmadan), orijinal DID ve arayan numara (CallerID) korunarak doğrudan seçili SIP Trunk&apos;a iletilir.
                        </p>
                      </div>
                    )}
                    {formData.destination_type === "user" && (
                      <select
                        name="destination_id"
                        value={formData.destination_id}
                        onChange={handleChange}
                        className={`w-full text-sm px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all`}
                      >
                        <option value="">Kullanıcı veya Abone Grubu Seçiniz...</option>
                        {subscriberGroups.length > 0 && (
                          <optgroup label="Abone Grupları">
                            {subscriberGroups.map(g => (
                              <option key={`group_${g.id}`} value={`group_${g.id}`}>
                                [Abone Grubu] {g.name} ({getGroupMemberUserIds(g, users).length} Abone)
                              </option>
                            ))}
                          </optgroup>
                        )}
                        <optgroup label="Kullanıcılar (Dahililer)">
                          {users.map(u => (
                            <option key={u.id} value={u.id}>{u.full_name} ({u.extension})</option>
                          ))}
                        </optgroup>
                      </select>
                    )}
                    {formData.destination_type === "ring_group" && (
                      <select
                        name="destination_id"
                        value={formData.destination_id}
                        onChange={handleChange}
                        className={`w-full text-sm px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all`}
                      >
                        <option value="">Çalma Grubu Seçiniz...</option>
                        {ringGroups.map(rg => (
                          <option key={rg.id || rg.extension} value={String(rg.extension || rg.id)}>
                            {rg.name} ({rg.extension})
                          </option>
                        ))}
                      </select>
                    )}
                    {formData.destination_type === "queue" && (
                      <select
                        name="destination_id"
                        value={formData.destination_id}
                        onChange={handleChange}
                        className={`w-full text-sm px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all`}
                      >
                        <option value="">Kuyruk Seçiniz...</option>
                        {queues.map(q => (
                          <option key={q.id} value={q.id}>{q.name}</option>
                        ))}
                      </select>
                    )}
                    {formData.destination_type === "call_flow" && (
                      <select
                        name="destination_id"
                        value={formData.destination_id}
                        onChange={handleChange}
                        className={`w-full text-sm px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all`}
                      >
                        <option value="">Akış Seçiniz...</option>
                        {callFlows.map(cf => (
                          <option key={cf.id} value={cf.id}>{cf.name}</option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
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
                disabled={!formData.name || formData.trunk_ids.length === 0 || !formData.destination_id}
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
        title="Kuralı Sil"
        message="Bu gelen arama kuralını silmek istediğinize emin misiniz? Bu işlem geri alınamaz."
        onConfirm={handleDelete}
        onCancel={() => setDeleteConfirm({ show: false, id: null })}
      />
    </div>
  );
}
