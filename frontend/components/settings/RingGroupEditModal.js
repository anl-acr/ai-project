import React, { useState, useEffect } from "react";
import {
  X,
  Settings,
  Volume2,
  Users,
  Clock,
  Check,
  Search,
  PhoneCall,
  Music,
  AlertCircle,
  ArrowUp,
  ArrowDown,
  ChevronRight,
  ChevronLeft,
  Shield,
} from "lucide-react";
import { createPortal } from "react-dom";
import { useTheme } from "../../utils/theme";
import { tenantFetch } from "../../utils/apiHost";

const RING_STRATEGIES = [
  {
    value: "ringall",
    label: "Hepsi Birlikte (Ring All)",
    desc: "Gruptaki tüm uygun üyelerin telefonları aynı anda çalar.",
  },
  {
    value: "roundrobin",
    label: "Dairesel (Round Robin)",
    desc: "Her gelen çağrı belirlenen sırayla bir sonraki aboneden başlar; abone meşgulse veya çağrıyı reddederse anında sıradaki aboneye geçer.",
  },
  {
    value: "hunt",
    label: "Sıralı (Hunt)",
    desc: "Her çağrı 1. sıradaki aboneden başlar; meşgul, red veya cevapsız durumda sıradaki aboneye geçer.",
  },
  {
    value: "memoryhunt",
    label: "Kaldığı Yerden Sıralı (Memory Hunt)",
    desc: "Bir önceki çağrının kaldığı aboneden devam ederek belirlenen sırayla dağıtır.",
  },
  {
    value: "random",
    label: "Rastgele (Random)",
    desc: "Üyeleri her çağrıda rastgele bir sırayla çaldırır.",
  },
];

export default function RingGroupEditModal({
  isOpen,
  onClose,
  onSave,
  groupData = null,
  allRingGroups = [],
  API_BASE,
  hasQueuesLicense = true,
  hasAiLicense = true,
}) {
  const { bg, hover, text, border, ring, lightBg, borderLight } = useTheme();
  const [activeTab, setActiveTab] = useState("general");
  const [memberView, setMemberView] = useState("members"); // 'members' | 'supervisors'
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const [allUsers, setAllUsers] = useState([]);
  const [subscriberGroupsList, setSubscriberGroupsList] = useState([]);
  const [systemRoles, setSystemRoles] = useState([]);
  const [allQueues, setAllQueues] = useState([]);
  const [announcementsList, setAnnouncementsList] = useState([]);
  const [callFlowsList, setCallFlowsList] = useState([]);
  const [aiAgentsList, setAiAgentsList] = useState([]);

  const [memberSearch, setMemberSearch] = useState("");
  const [selectedMemberSearch, setSelectedMemberSearch] = useState("");
  const [supSearch, setSupSearch] = useState("");
  const [selectedSupSearch, setSelectedSupSearch] = useState("");

  const [formData, setFormData] = useState({
    extension: "",
    name: "",
    description: "",
    strategy: "ringall",
    ring_time: 15,
    skip_busy: true,
    show_group_name: false,
    notify_missed_calls: false,
    join_announcement_enabled: false,
    join_announcement: "",
    periodic_announcement_enabled: false,
    periodic_announcement: "",
    periodic_announcement_interval: 30,
    hold_music_class: "ring",
    max_wait_time_enabled: true,
    max_wait_time: 60,
    max_wait_destination_type: "",
    max_wait_destination_target: "",
    max_wait_post_announcement_action: "hangup",
    max_wait_post_announcement_target: "",
    is_active: true,
  });

  const [members, setMembers] = useState([]);
  const [supervisors, setSupervisors] = useState([]);

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), 5000);
    return () => clearTimeout(t);
  }, [error]);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setActiveTab("general");
    setMemberView("members");
    setMemberSearch("");
    setSelectedMemberSearch("");
    setSupSearch("");
    setSelectedSupSearch("");

    const loadDeps = async () => {
      try {
        const [uRes, sgRes, rRes, aRes, cfRes, aiRes, qRes] = await Promise.all([
          tenantFetch(`${API_BASE}/api/settings/users`),
          tenantFetch(`${API_BASE}/api/settings/subscriber_groups`),
          tenantFetch(`${API_BASE}/api/settings/roles`),
          tenantFetch(`${API_BASE}/api/settings/announcements`),
          tenantFetch(`${API_BASE}/api/settings/call-flow/workflows`),
          tenantFetch(`${API_BASE}/api/settings/ai-agents`),
          hasQueuesLicense ? tenantFetch(`${API_BASE}/api/settings/queues`) : Promise.resolve(null),
        ]);
        if (uRes && uRes.ok) {
          const ud = await uRes.json();
          const list = (Array.isArray(ud) ? ud : ud?.users || []).filter((u) => {
            const ext = String(u?.extension || "").trim();
            const uid = String(u?.id || "").trim().toLowerCase();
            const uname = String(u?.username || "").trim().toLowerCase();
            return /^\d+$/.test(ext) && ext !== "9999" && uid !== "admin" && uid !== "9999" && uname !== "admin";
          });
          setAllUsers(list);
        }
        if (sgRes && sgRes.ok) {
          const sgd = await sgRes.json();
          setSubscriberGroupsList(Array.isArray(sgd) ? sgd : sgd?.subscriber_groups || sgd?.groups || []);
        }
        if (rRes && rRes.ok) {
          const rd = await rRes.json();
          setSystemRoles(Array.isArray(rd) ? rd : rd?.roles || []);
        }
        if (aRes && aRes.ok) {
          const ad = await aRes.json();
          setAnnouncementsList(Array.isArray(ad) ? ad : ad?.announcements || []);
        }
        if (cfRes && cfRes.ok) {
          const cfd = await cfRes.json();
          setCallFlowsList(Array.isArray(cfd) ? cfd : cfd?.workflows || []);
        }
        if (aiRes && aiRes.ok) {
          const aid = await aiRes.json();
          setAiAgentsList(Array.isArray(aid) ? aid : aid?.agents || []);
        }
        if (qRes && qRes.ok) {
          const qd = await qRes.json();
          setAllQueues(Array.isArray(qd) ? qd : qd?.queues || []);
        }
      } catch (e) {
        console.error("RingGroup modal load error:", e);
      }
    };
    loadDeps();

    if (groupData) {
      setFormData({
        extension: String(groupData.extension || ""),
        name: String(groupData.name || ""),
        description: String(groupData.description || ""),
        strategy: groupData.strategy || "ringall",
        ring_time: Number(groupData.ring_time) || 15,
        skip_busy: groupData.skip_busy !== false,
        show_group_name: Boolean(groupData.show_group_name),
        ring_profile: String(groupData.ring_profile || ""),
        notify_missed_calls: Boolean(groupData.notify_missed_calls),
        join_announcement_enabled: Boolean(groupData.join_announcement_enabled),
        join_announcement: String(groupData.join_announcement || ""),
        periodic_announcement_enabled: Boolean(groupData.periodic_announcement_enabled),
        periodic_announcement: String(groupData.periodic_announcement || ""),
        periodic_announcement_interval: Number(groupData.periodic_announcement_interval) || 30,
        hold_music_class: String(groupData.hold_music_class || "ring"),
        max_wait_time_enabled: groupData.max_wait_time_enabled !== false,
        max_wait_time: Number(groupData.max_wait_time) || 60,
        max_wait_destination_type: String(groupData.max_wait_destination_type || ""),
        max_wait_destination_target: String(groupData.max_wait_destination_target || ""),
        max_wait_post_announcement_action: String(groupData.max_wait_post_announcement_action || "hangup"),
        max_wait_post_announcement_target: String(groupData.max_wait_post_announcement_target || ""),
        is_active: groupData.is_active !== false,
      });
      setMembers(Array.isArray(groupData.members) ? groupData.members : []);
      setSupervisors(Array.isArray(groupData.supervisors) ? groupData.supervisors.map(String) : []);
    } else {
      setFormData({
        extension: "",
        name: "",
        description: "",
        strategy: "ringall",
        ring_time: 15,
        skip_busy: true,
        show_group_name: false,
        ring_profile: "",
        notify_missed_calls: false,
        join_announcement_enabled: false,
        join_announcement: "",
        periodic_announcement_enabled: false,
        periodic_announcement: "",
        periodic_announcement_interval: 30,
        hold_music_class: "ring",
        max_wait_time_enabled: true,
        max_wait_time: 60,
        max_wait_destination_type: "",
        max_wait_destination_target: "",
        max_wait_post_announcement_action: "hangup",
        max_wait_post_announcement_target: "",
        is_active: true,
      });
      setMembers([]);
      setSupervisors([]);
    }
  }, [isOpen, groupData, API_BASE, hasQueuesLicense]);

  if (!isOpen) return null;

  const normalizeAnnCat = (a) => {
    const t = String(a?.type || "").trim().toLowerCase();
    if (t === "moh" || t === "music" || t === "hold_music") return "moh";
    if (t === "system" || t === "sistem") return "system";
    return "announcement";
  };
  const customAnnouncements = announcementsList.filter((a) => normalizeAnnCat(a) !== "moh");
  const mohAnnouncements = announcementsList.filter((a) => normalizeAnnCat(a) === "moh");

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : type === "number" && value !== "" ? parseInt(value, 10) || 0 : value,
    }));
  };

  const getRoleLabel = (roleCode) => {
    const r = (systemRoles || []).find((x) => x.role_code === roleCode);
    return r ? (r.name || r.role_name || roleCode) : (roleCode || "Kullanıcı");
  };

  const getGroupMemberUsers = (group, usersList = allUsers) => {
    const rawExts = group?.extensions || group?.members || [];
    const matched = [];
    const seen = new Set();
    (Array.isArray(rawExts) ? rawExts : []).forEach((val) => {
      const u = (usersList || []).find(
        (usr) => usr.id === val || String(usr.id) === String(val) || String(usr.extension) === String(val)
      );
      if (u && u.extension && !seen.has(String(u.extension))) {
        seen.add(String(u.extension));
        matched.push(u);
      }
    });
    return matched;
  };

  const isSubGroupMember = (m) =>
    Boolean(m?.is_subscriber_group) ||
    String(m?.user_id || "").startsWith("group_") ||
    String(m?.extension || "").startsWith("group_");

  const getAvatarUrl = (avatar, displayName) =>
    avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName || "U")}&background=random`;

  const reindexMembers = (list) => list.map((m, i) => ({ ...m, order: i + 1, priority: i + 1 }));

  const addMember = (item) => {
    if (item?.is_subscriber_group) {
      const grpKey = String(item.id || `group_${item.group_id}`);
      const grpId = item.group_id ?? grpKey.replace("group_", "");
      const grpObj = (subscriberGroupsList || []).find((g) => String(g.id) === String(grpId));
      const groupUsers = item.memberUsers || (grpObj ? getGroupMemberUsers(grpObj, allUsers) : []);
      setMembers((prev) => {
        const next = [...prev];
        if (!next.some((m) => isSubGroupMember(m) && (String(m.user_id) === grpKey || String(m.extension) === grpKey))) {
          next.unshift({
            user_id: grpKey,
            group_id: grpId,
            extension: grpKey,
            full_name: item.full_name || grpObj?.name || `Abone Grubu #${grpId}`,
            is_subscriber_group: true,
          });
        }
        groupUsers.forEach((gu) => {
          const gExt = String(gu.extension || "").trim();
          if (gExt && !next.some((m) => !isSubGroupMember(m) && String(m.extension) === gExt)) {
            next.push({
              user_id: String(gu.id || gExt),
              extension: gExt,
              full_name: gu.full_name || gu.username || `Dahili ${gExt}`,
            });
          }
        });
        return reindexMembers(next);
      });
      return;
    }

    const ext = String(item?.extension || "").trim();
    if (!ext || members.some((m) => !isSubGroupMember(m) && String(m.extension) === ext)) return;
    setMembers((prev) =>
      reindexMembers([
        ...prev,
        {
          user_id: String(item.id || ext),
          extension: ext,
          full_name: item.full_name || item.username || `Dahili ${ext}`,
        },
      ])
    );
  };

  const removeMember = (memberItemOrExt) => {
    const isObj = memberItemOrExt && typeof memberItemOrExt === "object";
    const isGrp = isObj ? isSubGroupMember(memberItemOrExt) : String(memberItemOrExt || "").startsWith("group_");

    if (isGrp) {
      const grpKey = String(isObj ? (memberItemOrExt.user_id || memberItemOrExt.extension) : memberItemOrExt);
      const grpId = grpKey.replace("group_", "");
      const grpObj = (subscriberGroupsList || []).find((g) => String(g.id) === grpId);
      const grpExts = new Set((grpObj ? getGroupMemberUsers(grpObj, allUsers) : []).map((u) => String(u.extension)));

      setMembers((prev) => {
        const remainingGroupKeys = prev
          .filter((m) => isSubGroupMember(m))
          .map((m) => String(m.user_id || m.extension))
          .filter((k) => k !== grpKey);
        const protectedExts = new Set();
        remainingGroupKeys.forEach((rk) => {
          const otherGid = rk.replace("group_", "");
          const otherGrp = (subscriberGroupsList || []).find((g) => String(g.id) === otherGid);
          if (otherGrp) {
            getGroupMemberUsers(otherGrp, allUsers).forEach((u) => protectedExts.add(String(u.extension)));
          }
        });

        const filtered = prev.filter((m) => {
          if (isSubGroupMember(m)) {
            return String(m.user_id || m.extension) !== grpKey;
          }
          const mExt = String(m.extension);
          if (grpExts.has(mExt) && !protectedExts.has(mExt)) return false;
          return true;
        });
        return reindexMembers(filtered);
      });
      return;
    }

    const extTarget = String(isObj ? memberItemOrExt.extension : memberItemOrExt);
    setMembers((prev) =>
      reindexMembers(prev.filter((m) => isSubGroupMember(m) || String(m.extension) !== extTarget))
    );
  };

  const moveMember = (index, delta) => {
    setMembers((prev) => {
      let targetIdx = index + delta;
      while (targetIdx >= 0 && targetIdx < prev.length && isSubGroupMember(prev[targetIdx])) {
        targetIdx += delta;
      }
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(targetIdx, 0, moved);
      return reindexMembers(copy);
    });
  };

  const toggleSupervisor = (u) => {
    const key = String(u.id || u.extension);
    setSupervisors((prev) => (prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]));
  };

  const getTargetsForType = (t) => {
    if (t === "user") {
      return allUsers.map((u) => ({ id: String(u.extension), label: `${u.full_name} (Dahili: ${u.extension})` }));
    }
    if (t === "ring_group") {
      return (allRingGroups || [])
        .filter((rg) => !groupData || String(rg.id) !== String(groupData.id))
        .map((rg) => ({ id: String(rg.extension), label: `${rg.name} (${rg.extension})` }));
    }
    if (t === "queue") {
      return (allQueues || []).map((q) => ({ id: String(q.extension), label: `${q.name} (${q.extension})` }));
    }
    if (t === "call_flow") {
      return (callFlowsList || []).map((cf) => ({ id: String(cf.id), label: cf.name || `Akış #${cf.id}` }));
    }
    if (t === "ai_agent") {
      return (aiAgentsList || []).map((a) => ({ id: String(a.id), label: `${a.name} (${a.model || "AI"})` }));
    }
    if (t === "announcement") {
      return customAnnouncements.map((a) => ({
        id: String(a.id || a.filename || a.name),
        label: a.name || a.original_filename || a.filename,
      }));
    }
    return [];
  };

  const handleSave = async () => {
    setError(null);
    const cleanName = formData.name.trim();
    const cleanExt = String(formData.extension || "").replace(/\D/g, "").trim();
    if (!cleanName) {
      setError("Lütfen çalma grubu adını giriniz.");
      setActiveTab("general");
      return;
    }
    if (!cleanExt) {
      setError("Lütfen geçerli bir çalma grubu numarası giriniz.");
      setActiveTab("general");
      return;
    }
    const dupExt = (allRingGroups || []).find(
      (rg) => String(rg.extension) === cleanExt && (!groupData || String(rg.id) !== String(groupData.id))
    );
    if (dupExt) {
      setError(`Bu çalma grubu numarası (${cleanExt}) zaten '${dupExt.name}' tarafından kullanılıyor.`);
      setActiveTab("general");
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          ...(groupData?.id ? { id: groupData.id } : {}),
          ...formData,
          extension: cleanExt,
          name: cleanName,
          ring_time: Math.max(5, Math.min(120, parseInt(formData.ring_time, 10) || 15)),
          max_wait_time: Math.max(10, Math.min(600, parseInt(formData.max_wait_time, 10) || 60)),
          periodic_announcement_interval: Math.max(5, Math.min(600, parseInt(formData.periodic_announcement_interval, 10) || 30)),
          members: members.map((m, idx) => ({ ...m, order: idx + 1, priority: idx + 1 })),
          supervisors,
        },
        (errMsg) => setError(errMsg)
      );
    } finally {
      setSaving(false);
    }
  };

  const selectedExtSet = new Set(members.filter((m) => !isSubGroupMember(m)).map((m) => String(m.extension)));
  const selectedGroupKeySet = new Set(members.filter((m) => isSubGroupMember(m)).map((m) => String(m.user_id || m.extension)));
  const humanMembersCount = members.filter((m) => !isSubGroupMember(m)).length;

  const combinedAvailableMembers = [
    ...(subscriberGroupsList || []).map((g) => {
      const memberUsers = getGroupMemberUsers(g, allUsers);
      return {
        id: `group_${g.id}`,
        group_id: g.id,
        full_name: g.name,
        extension: `Abone Grubu (${memberUsers.length} Abone)`,
        role: "subscriber_group",
        is_subscriber_group: true,
        memberUsers,
      };
    }),
    ...allUsers.map((u) => ({ ...u, is_subscriber_group: false })),
  ];

  const unassignedMembers = combinedAvailableMembers.filter((item) =>
    item.is_subscriber_group
      ? !selectedGroupKeySet.has(String(item.id))
      : !selectedExtSet.has(String(item.extension))
  );

  const availableMembers = unassignedMembers.filter((u) => {
    if (!memberSearch.trim()) return true;
    const q = memberSearch.toLowerCase();
    return (
      String(u.full_name || "").toLowerCase().includes(q) ||
      String(u.extension || "").toLowerCase().includes(q) ||
      (u.is_subscriber_group && "abone grubu".includes(q)) ||
      (!u.is_subscriber_group && String(getRoleLabel(u.role) || "").toLowerCase().includes(q))
    );
  });

  const filteredSelectedMembers = members.filter((m) => {
    if (!selectedMemberSearch.trim()) return true;
    const q = selectedMemberSearch.toLowerCase();
    if (isSubGroupMember(m)) {
      const gid = String(m.user_id || m.extension).replace("group_", "");
      const gObj = (subscriberGroupsList || []).find((g) => String(g.id) === gid);
      const gName = gObj ? String(gObj.name || "") : String(m.full_name || `Abone Grubu #${gid}`);
      return gName.toLowerCase().includes(q) || "abone grubu".includes(q);
    }
    return String(m.full_name || "").toLowerCase().includes(q) || String(m.extension || "").includes(q);
  });

  const supSet = new Set(supervisors.map(String));
  const eligibleSupsAll = allUsers.filter((u) => {
    const k = String(u.id || u.extension);
    return !supSet.has(k) && !supSet.has(String(u.extension));
  });
  const availableSups = eligibleSupsAll.filter((u) => {
    if (!supSearch.trim()) return true;
    const q = supSearch.toLowerCase();
    return (
      String(u.full_name || "").toLowerCase().includes(q) ||
      String(u.extension || "").includes(q) ||
      String(getRoleLabel(u.role) || "").toLowerCase().includes(q)
    );
  });
  const selectedSupsAll = allUsers.filter((u) => {
    const k = String(u.id || u.extension);
    return supSet.has(k) || supSet.has(String(u.extension));
  });
  const selectedSups = selectedSupsAll.filter((u) => {
    if (!selectedSupSearch.trim()) return true;
    const q = selectedSupSearch.toLowerCase();
    return (
      String(u.full_name || "").toLowerCase().includes(q) ||
      String(u.extension || "").includes(q) ||
      String(getRoleLabel(u.role) || "").toLowerCase().includes(q)
    );
  });

  const activeStrategyInfo = RING_STRATEGIES.find((s) => s.value === formData.strategy) || RING_STRATEGIES[0];

  const tabBtnCls = (id) =>
    "w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all " +
    (activeTab === id
      ? `bg-white dark:bg-slate-800 ${text} shadow-sm border border-slate-200 dark:border-slate-700`
      : "text-slate-500 hover:bg-white/50 dark:hover:bg-slate-800/50 hover:text-slate-700 dark:hover:text-slate-300 border border-transparent");

  const modalContent = (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-950/50">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-2xl ${lightBg} ${text} flex items-center justify-center border ${border}`}>
              <PhoneCall size={20} />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {groupData ? `Çalma Grubu Düzenle — ${groupData.name}` : "Yeni Çalma Grubu Oluştur"}
              </h3>
              <p className="text-[11px] text-slate-500">
                Çağrı merkezi oturumu gerektirmeden dahili telefonları stratejiye göre çaldırın.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {error && (
          <div className="mx-6 mt-4 px-4 py-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Body */}
        <div className="flex flex-1 min-h-0 overflow-hidden">
          {/* Sidebar Tabs */}
          <div className="w-64 bg-slate-50/50 dark:bg-slate-950/30 border-r border-slate-100 dark:border-slate-800/60 p-4 shrink-0 overflow-y-auto">
            <nav className="space-y-1.5">
              <button type="button" onClick={() => setActiveTab("general")} className={tabBtnCls("general")}>
                <Settings size={16} /> Genel
              </button>
              <button type="button" onClick={() => setActiveTab("announcements")} className={tabBtnCls("announcements")}>
                <Volume2 size={16} /> Anons & Bekleme
              </button>
              <button type="button" onClick={() => setActiveTab("max_wait_time")} className={tabBtnCls("max_wait_time")}>
                <Clock size={16} /> Maksimum Bekleme Süresi
              </button>
              <button type="button" onClick={() => setActiveTab("members")} className={tabBtnCls("members")}>
                <Users size={16} /> Üyeler & Yöneticiler
                {humanMembersCount > 0 && (
                  <span className={`ml-auto px-1.5 py-0.5 rounded-full text-[10px] font-bold ${lightBg} ${text}`}>
                    {humanMembersCount}
                  </span>
                )}
              </button>
            </nav>
          </div>

          {/* Active Tab Content */}
          <div
            className={
              activeTab === "members"
                ? "flex-1 flex flex-col min-h-0 overflow-hidden"
                : "flex-1 overflow-y-auto p-6 space-y-5"
            }
          >
            {/* TAB 1: GENEL */}
            {activeTab === "general" && (
              <>
                <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 space-y-4">
                  <div className="border-b border-slate-200/60 dark:border-slate-800 pb-3">
                    <h4 className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-2">
                      <Settings size={15} className={text} /> Temel Çalma Grubu Kimliği
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Grup numarası masa telefonlarından ve WebPhone'dan doğrudan aranabilir ve çağrı transfer edilebilir.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                        Çalma Grubu Adı *
                      </label>
                      <input
                        type="text"
                        name="name"
                        value={formData.name}
                        onChange={handleChange}
                        placeholder="Örn: Muhasebe, Resepsiyon, Satış"
                        className={`w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                        Grup Numarası (Dahili) *
                      </label>
                      <input
                        type="text"
                        name="extension"
                        value={formData.extension}
                        onChange={(e) => setFormData((p) => ({ ...p, extension: e.target.value.replace(/\D/g, "") }))}
                        placeholder="Örn: 600 veya 6000"
                        className={`w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                      Açıklama (Opsiyonel)
                    </label>
                    <input
                      type="text"
                      name="description"
                      value={formData.description}
                      onChange={handleChange}
                      placeholder="Örn: Merkez ofis resepsiyon masaları"
                      className={`w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 ${ring}`}
                    />
                  </div>
                </div>

                {/* Dağıtım Stratejisi */}
                <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 space-y-4">
                  <div className="border-b border-slate-200/60 dark:border-slate-800 pb-3">
                    <h4 className="text-xs font-bold text-slate-800 dark:text-white">Çaldırma Stratejisi & Zamanlama</h4>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                        Dağıtım Stratejisi
                      </label>
                      <select
                        name="strategy"
                        value={formData.strategy}
                        onChange={handleChange}
                        className={`w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                      >
                        {RING_STRATEGIES.map((st) => (
                          <option key={st.value} value={st.value}>
                            {st.label}
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">{activeStrategyInfo.desc}</p>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                        Üye Çalma Süresi (Saniye)
                      </label>
                      <input
                        type="number"
                        name="ring_time"
                        min={5}
                        max={120}
                        value={formData.ring_time}
                        onChange={handleChange}
                        className={`w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                      />
                      <p className="text-[11px] text-slate-500 mt-1.5">
                        Dairesel / Sıralı modda her üyenin kaç saniye çalacağını belirler.
                      </p>
                    </div>
                  </div>

                  {/* Switches */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                    <label className="flex items-start gap-3 p-3.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        name="show_group_name"
                        checked={formData.show_group_name}
                        onChange={handleChange}
                        className="mt-0.5 rounded"
                      />
                      <div>
                        <div className="text-xs font-bold text-slate-800 dark:text-white">
                          Çalma Grubu Adını Telefona Gönder
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          Açıkken arayan bilgisinin başında <span className="font-mono">[{formData.name || "Grup Adı"}]</span> etiketi IP telefon ve WebPhone ekranında görünür.
                        </div>
                      </div>
                    </label>

                    <label className="flex items-start gap-3 p-3.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        name="skip_busy"
                        checked={formData.skip_busy}
                        onChange={handleChange}
                        className="mt-0.5 rounded"
                      />
                      <div>
                        <div className="text-xs font-bold text-slate-800 dark:text-white">
                          Meşgul Aboneyi Atla
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          Görüşmede veya DND modundaki üyeyi çaldırmadan doğrudan sıradaki müsait aboneye geçer.
                        </div>
                      </div>
                    </label>

                    <div className="md:col-span-2 p-3.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold text-slate-800 dark:text-white">
                          Zil Sesi Profili (Distinctive Ring / Alert-Info)
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          Bu çalma grubundan gelen çağrılar için telefonların çalacağı özel zil profilini seçin.
                        </div>
                      </div>
                      <select
                        name="ring_profile"
                        value={formData.ring_profile || ""}
                        onChange={handleChange}
                        className={`sm:w-56 px-3 py-2 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring} shrink-0`}
                      >
                        <option value="">Otomatik (Grup / Kuyruk)</option>
                        <option value="queue">Kuyruk / Çalma Grubu</option>
                        <option value="vip">VIP / Öncelikli Çağrı</option>
                        <option value="urgent">Acil / Hızlı Uyarı</option>
                        <option value="external">Dış Hat / Standart</option>
                        <option value="internal">İç Hat / Kısa Çalma</option>
                      </select>
                    </div>

                    <label className="flex items-start gap-3 p-3.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        name="is_active"
                        checked={formData.is_active}
                        onChange={handleChange}
                        className="mt-0.5 rounded"
                      />
                      <div>
                        <div className="text-xs font-bold text-slate-800 dark:text-white">Çalma Grubu Aktif</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          Pasif yapıldığında bu gruba yönlendirme yapılmaz.
                        </div>
                      </div>
                    </label>
                  </div>
                </div>
              </>
            )}

            {/* TAB 2: ANONS & BEKLEME */}
            {activeTab === "announcements" && (
              <div className="space-y-4">
                <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-2">
                        <Volume2 size={15} className={text} /> Giriş Anonsu
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Üyeler çalmaya başlamadan önce arayana dinletilecek karşılama anonsu.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      name="join_announcement_enabled"
                      checked={formData.join_announcement_enabled}
                      onChange={handleChange}
                      className="h-4 w-4 rounded"
                    />
                  </div>
                  {formData.join_announcement_enabled && (
                    <select
                      name="join_announcement"
                      value={formData.join_announcement}
                      onChange={handleChange}
                      className={`w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                    >
                      <option value="">Anons Seçiniz...</option>
                      {customAnnouncements.map((a) => (
                        <option key={a.id || a.filename} value={String(a.id || a.filename)}>
                          {a.name || a.original_filename || a.filename}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 space-y-3">
                  <h4 className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-2">
                    <Music size={15} className={text} /> Çalma Sesi / Bekleme Müziği (MOH)
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Telefonlar çalarken arayan kişinin duyacağı ton veya müzik sınıfını seçiniz.
                  </p>
                  <select
                    name="hold_music_class"
                    value={formData.hold_music_class}
                    onChange={handleChange}
                    className={`w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                  >
                    <option value="ring">Standart Çalma Tonu (Dııt — Dııt)</option>
                    <option value="default">Varsayılan Bekleme Müziği (default)</option>
                    {mohAnnouncements.map((m) => (
                      <option key={m.id || m.filename} value={String(m.filename || m.name || "default")}>
                        🎵 {m.name || m.original_filename || m.filename}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-2">
                        <Volume2 size={15} className={text} /> Periyodik Bekleme Anonsu
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Belirlenen aralıklarla arayana bekleme bilgilendirme anonsu çalar.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      name="periodic_announcement_enabled"
                      checked={formData.periodic_announcement_enabled}
                      onChange={handleChange}
                      className="h-4 w-4 rounded"
                    />
                  </div>
                  {formData.periodic_announcement_enabled && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                          Anons Dosyası
                        </label>
                        <select
                          name="periodic_announcement"
                          value={formData.periodic_announcement}
                          onChange={handleChange}
                          className={`w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                        >
                          <option value="">Anons Seçiniz...</option>
                          {customAnnouncements.map((a) => (
                            <option key={a.id || a.filename} value={String(a.id || a.filename)}>
                              {a.name || a.original_filename || a.filename}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                          Tekrar Aralığı (sn)
                        </label>
                        <input
                          type="number"
                          name="periodic_announcement_interval"
                          min={5}
                          max={600}
                          value={formData.periodic_announcement_interval}
                          onChange={handleChange}
                          className={`w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: MAKSİMUM BEKLEME SÜRESİ */}
            {activeTab === "max_wait_time" && (
              <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 space-y-5">
                <div className="flex items-center justify-between border-b border-slate-200/60 dark:border-slate-800 pb-3">
                  <div>
                    <h4 className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-2">
                      <Clock size={15} className={text} /> Maksimum Bekleme Süresi & Cevapsız Hedefi
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Belirlenen süre dolduğunda veya hiçbir üye ulaşılabilir olmadığında çağrının yönleneceği hedefi seçiniz.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    name="max_wait_time_enabled"
                    checked={formData.max_wait_time_enabled}
                    onChange={handleChange}
                    className="h-4 w-4 rounded"
                  />
                </div>

                {formData.max_wait_time_enabled && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                          Maksimum Toplam Süre (Saniye)
                        </label>
                        <input
                          type="number"
                          name="max_wait_time"
                          min={10}
                          max={600}
                          value={formData.max_wait_time}
                          onChange={handleChange}
                          className={`w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                          Süre Dolunca / Cevapsızda Gidilecek Hedef
                        </label>
                        <select
                          name="max_wait_destination_type"
                          value={formData.max_wait_destination_type}
                          onChange={(e) =>
                            setFormData((p) => ({
                              ...p,
                              max_wait_destination_type: e.target.value,
                              max_wait_destination_target: "",
                            }))
                          }
                          className={`w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                        >
                          <option value="">Çağrıyı Sonlandır (Kapat)</option>
                          <option value="user">Dahili Aboneye Aktar</option>
                          <option value="ring_group">Başka Çalma Grubuna Aktar</option>
                          {hasQueuesLicense && <option value="queue">ACD Kuyruğa Aktar</option>}
                          <option value="voicemail">Sesli Mesaja (Voicemail) Yönlendir</option>
                          <option value="announcement">Anons Çal</option>
                          <option value="call_flow">Arama Akışına (IVR) Yönlendir</option>
                          {(hasAiLicense || formData.max_wait_destination_type === "ai_agent") && (
                            <option value="ai_agent">AI Asistana Aktar</option>
                          )}
                          <option value="external">Dış Numara / GSM'e Yönlendir</option>
                        </select>
                      </div>
                    </div>

                    {formData.max_wait_destination_type === "external" && (
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                          Dış Telefon Numarası (GSM / Sabit)
                        </label>
                        <input
                          type="text"
                          name="max_wait_destination_target"
                          value={formData.max_wait_destination_target}
                          onChange={handleChange}
                          placeholder="Örn: 05XXXXXXXXX"
                          className={`w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                        />
                      </div>
                    )}

                    {["user", "ring_group", "queue", "call_flow", "ai_agent", "announcement"].includes(
                      formData.max_wait_destination_type
                    ) && (
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                          Hedef Seçimi
                        </label>
                        <select
                          name="max_wait_destination_target"
                          value={formData.max_wait_destination_target}
                          onChange={handleChange}
                          className={`w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                        >
                          <option value="">Seçiniz...</option>
                          {getTargetsForType(formData.max_wait_destination_type).map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {formData.max_wait_destination_type === "announcement" && (
                      <div className="p-4 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                        <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                          Anons Sonrası Aksiyon
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <select
                            name="max_wait_post_announcement_action"
                            value={formData.max_wait_post_announcement_action}
                            onChange={(e) =>
                              setFormData((p) => ({
                                ...p,
                                max_wait_post_announcement_action: e.target.value,
                                max_wait_post_announcement_target: "",
                              }))
                            }
                            className={`w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-white`}
                          >
                            <option value="hangup">Çağrıyı Sonlandır</option>
                            <option value="user">Dahili Aboneye Aktar</option>
                            <option value="ring_group">Başka Çalma Grubuna Aktar</option>
                            {hasQueuesLicense && <option value="queue">ACD Kuyruğa Aktar</option>}
                            <option value="voicemail">Sesli Mesaja Yönlendir</option>
                            <option value="external">Dış Numaraya Yönlendir</option>
                          </select>
                          {formData.max_wait_post_announcement_action === "external" ? (
                            <input
                              type="text"
                              name="max_wait_post_announcement_target"
                              value={formData.max_wait_post_announcement_target}
                              onChange={handleChange}
                              placeholder="05XXXXXXXXX"
                              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono"
                            />
                          ) : ["user", "ring_group", "queue"].includes(formData.max_wait_post_announcement_action) ? (
                            <select
                              name="max_wait_post_announcement_target"
                              value={formData.max_wait_post_announcement_target}
                              onChange={handleChange}
                              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold"
                            >
                              <option value="">Hedef Seçiniz...</option>
                              {getTargetsForType(formData.max_wait_post_announcement_action).map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.label}
                                </option>
                              ))}
                            </select>
                          ) : null}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: ÜYELER & YÖNETİCİLER (Kuyruk Üyeleri & Yöneticileri ile Birebir Tasarım) */}
            {activeTab === "members" && (
              <div className="flex flex-col flex-1 min-h-0 h-full animate-in fade-in slide-in-from-bottom-2 duration-300">
                {/* Sub-Tabs */}
                <div className="flex flex-wrap items-center p-4 px-6 gap-2 bg-slate-50/50 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-800/60 shrink-0 sticky top-0 z-10 backdrop-blur-sm">
                  <button
                    type="button"
                    onClick={() => setMemberView("members")}
                    className={`px-4 py-1.5 text-xs font-bold rounded-full transition-all cursor-pointer ${
                      memberView === "members"
                        ? `${bg} text-white shadow-sm`
                        : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-300 dark:hover:bg-slate-700"
                    }`}
                  >
                    Çalma Grubu Üyeleri (İnsan & Abone Grubu)
                  </button>
                  <button
                    type="button"
                    onClick={() => setMemberView("supervisors")}
                    className={`px-4 py-1.5 text-xs font-bold rounded-full transition-all cursor-pointer flex items-center gap-1.5 ${
                      memberView === "supervisors"
                        ? `${bg} text-white shadow-sm`
                        : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-300 dark:hover:bg-slate-700"
                    }`}
                  >
                    <Shield size={13} /> Grup Yöneticileri
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-5 flex-1 min-h-0 overflow-y-auto md:overflow-hidden">
                  {/* Sol: Kullanıcılar & Abone Grupları / Yönetici Adayları */}
                  <div className="flex flex-col h-[360px] md:h-full min-h-0 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-slate-50/50 dark:bg-slate-900/50 shadow-xs">
                    <div className="p-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 flex flex-col gap-2 shrink-0">
                      <div className="flex justify-between items-center gap-2">
                        <h4 className="text-xs font-bold text-slate-800 dark:text-white">
                          {memberView === "members" ? "Kullanıcılar & Abone Grupları" : "Yönetici Adayları"}
                        </h4>
                        <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[10px] font-bold">
                          {memberView === "members" ? unassignedMembers.length : eligibleSupsAll.length} Uygun
                        </span>
                      </div>

                      <div className="relative">
                        <Search size={13} className="absolute left-2.5 top-2.5 text-slate-400 pointer-events-none" />
                        <input
                          type="text"
                          autoComplete="off"
                          autoCorrect="off"
                          autoCapitalize="off"
                          spellCheck={false}
                          placeholder={
                            memberView === "members"
                              ? "Temsilci, dahili veya abone grubu ara..."
                              : "Yönetici adayı veya dahili ara..."
                          }
                          value={memberView === "members" ? memberSearch : supSearch}
                          onChange={(e) =>
                            memberView === "members" ? setMemberSearch(e.target.value) : setSupSearch(e.target.value)
                          }
                          className={`w-full pl-8 pr-7 py-1.5 text-[11px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 ${ring} transition-all`}
                        />
                        {(memberView === "members" ? memberSearch : supSearch) && (
                          <button
                            type="button"
                            aria-label="Aramayı temizle"
                            onClick={() => (memberView === "members" ? setMemberSearch("") : setSupSearch(""))}
                            className="absolute right-2 top-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                          >
                            <X size={13} />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1 custom-scrollbar">
                      {(memberView === "members" ? availableMembers : availableSups).map((u) => (
                        <div
                          key={u.id || u.extension}
                          onClick={() => (memberView === "members" ? addMember(u) : toggleSupervisor(u))}
                          className={`flex items-center gap-3 p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-all border border-transparent hover:border-slate-200 dark:hover:border-slate-700 ${
                            u.is_subscriber_group ? `${lightBg} border ${borderLight}` : ""
                          }`}
                        >
                          {u.is_subscriber_group ? (
                            <div
                              className={`w-8 h-8 rounded-lg ${lightBg} ${text} flex items-center justify-center shrink-0 border ${borderLight}`}
                            >
                              <Users size={16} />
                            </div>
                          ) : (
                            <img
                              src={getAvatarUrl(u.avatar, u.full_name || u.extension)}
                              alt=""
                              className="w-8 h-8 rounded-lg bg-slate-200 object-cover shrink-0"
                            />
                          )}

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate">
                                {u.full_name}
                              </p>
                              {u.is_subscriber_group && (
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${lightBg} ${text} border ${borderLight} shrink-0`}
                                >
                                  Abone Grubu
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-slate-400 truncate">
                              {u.is_subscriber_group
                                ? `${(u.memberUsers || []).length} Abone`
                                : `${getRoleLabel(u.role)} • Dahili: ${u.extension}`}
                            </p>
                          </div>
                          <ChevronRight size={14} className="text-slate-300 shrink-0" />
                        </div>
                      ))}
                      {(memberView === "members" ? availableMembers : availableSups).length === 0 && (
                        <div className="p-4 text-center text-xs text-slate-400">
                          {(memberView === "members" ? memberSearch : supSearch)
                            ? "Aramayla eşleşen kayıt bulunamadı."
                            : memberView === "members"
                              ? "Atanabilecek üye bulunamadı."
                              : "Atanabilecek yönetici adayı bulunamadı."}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Sağ: Seçili Üyeler & Çalma Sırası / Seçili Yöneticiler */}
                  <div className="flex flex-col h-[360px] md:h-full min-h-0 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-slate-50/50 dark:bg-slate-900/50 shadow-xs">
                    <div className="p-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 flex flex-col gap-2 shrink-0">
                      <div className="flex justify-between items-center gap-2">
                        <div className="min-w-0">
                          <h4 className="text-xs font-bold text-slate-800 dark:text-white truncate">
                            {memberView === "members" ? "Seçili Üyeler & Çalma Sırası" : "Grup Yöneticileri"}
                          </h4>
                        </div>
                        <span className={`px-2 py-0.5 rounded-lg ${lightBg} ${text} text-[10px] font-bold shrink-0`}>
                          {memberView === "members" ? `${humanMembersCount} Seçili` : `${selectedSupsAll.length} Seçili`}
                        </span>
                      </div>

                      <div className="relative">
                        <Search size={13} className="absolute left-2.5 top-2.5 text-slate-400 pointer-events-none" />
                        <input
                          type="text"
                          autoComplete="off"
                          autoCorrect="off"
                          autoCapitalize="off"
                          spellCheck={false}
                          placeholder={
                            memberView === "members"
                              ? "Seçili üyelerde veya dahilide ara..."
                              : "Seçili yöneticilerde ara..."
                          }
                          value={memberView === "members" ? selectedMemberSearch : selectedSupSearch}
                          onChange={(e) =>
                            memberView === "members"
                              ? setSelectedMemberSearch(e.target.value)
                              : setSelectedSupSearch(e.target.value)
                          }
                          className={`w-full pl-8 pr-7 py-1.5 text-[11px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 ${ring} transition-all`}
                        />
                        {(memberView === "members" ? selectedMemberSearch : selectedSupSearch) && (
                          <button
                            type="button"
                            aria-label="Seçili liste aramasını temizle"
                            onClick={() =>
                              memberView === "members" ? setSelectedMemberSearch("") : setSelectedSupSearch("")
                            }
                            className="absolute right-2 top-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                          >
                            <X size={13} />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1.5 custom-scrollbar">
                      {memberView === "members" &&
                        filteredSelectedMembers.map((m) => {
                          const isGrp = isSubGroupMember(m);
                          if (isGrp) {
                            const grpId = String(m.user_id || m.extension).replace("group_", "");
                            const grpObj = (subscriberGroupsList || []).find((g) => String(g.id) === grpId);
                            const grpUsers = grpObj ? getGroupMemberUsers(grpObj, allUsers) : [];
                            const grpName = grpObj ? grpObj.name : m.full_name || `Abone Grubu #${grpId}`;
                            return (
                              <div
                                key={m.user_id || m.extension}
                                className={`flex items-center justify-between gap-2 p-2.5 rounded-xl ${lightBg} border ${borderLight} shadow-sm transition-all`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div
                                    className={`w-8 h-8 rounded-lg ${lightBg} ${text} border ${borderLight} flex items-center justify-center shrink-0`}
                                  >
                                    <Users size={15} />
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <p className="text-xs font-bold text-slate-800 dark:text-white truncate">
                                        {grpName}
                                      </p>
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${lightBg} ${text} border ${borderLight} shrink-0`}
                                      >
                                        Abone Grubu
                                      </span>
                                    </div>
                                    <span className="text-[10px] text-slate-400 block truncate">
                                      {grpUsers.length} Abone (Grup çıkarıldığında üyeleri de çıkarılır)
                                    </span>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => removeMember(m)}
                                  title="Abone Grubunu ve Üyelerini Çıkar"
                                  className="w-6 h-6 rounded-md hover:bg-rose-50 hover:text-rose-500 text-slate-400 flex items-center justify-center transition-all shrink-0 cursor-pointer"
                                >
                                  <X size={13} />
                                </button>
                              </div>
                            );
                          }

                          const realIdx = members.findIndex(
                            (x) => !isSubGroupMember(x) && String(x.extension) === String(m.extension)
                          );
                          const humanMembersOnly = members.filter((x) => !isSubGroupMember(x));
                          const humanIdx = humanMembersOnly.findIndex(
                            (x) => String(x.extension) === String(m.extension)
                          );
                          const matchedUser = allUsers.find(
                            (u) => String(u.extension) === String(m.extension) || String(u.id) === String(m.user_id)
                          );
                          const displayName = matchedUser?.full_name || m.full_name || `Dahili ${m.extension}`;

                          return (
                            <div
                              key={m.extension}
                              className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-sm transition-all"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`w-6 h-6 rounded-lg ${lightBg} ${text} border ${borderLight} text-[11px] font-extrabold flex items-center justify-center shrink-0`}
                                  title="Çalma Sırası"
                                >
                                  {humanIdx + 1}
                                </span>
                                <img
                                  src={getAvatarUrl(matchedUser?.avatar, displayName)}
                                  alt=""
                                  className="w-8 h-8 rounded-lg bg-slate-200 object-cover shrink-0"
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-slate-800 dark:text-white truncate">
                                    {displayName}
                                  </div>
                                  <div className="text-[10px] text-slate-400 truncate">
                                    {matchedUser
                                      ? `${getRoleLabel(matchedUser.role)} • Dahili: ${m.extension}`
                                      : `Dahili: ${m.extension}`}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => moveMember(realIdx, -1)}
                                  disabled={humanIdx <= 0}
                                  title="Yukarı Taşı"
                                  className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                                >
                                  <ArrowUp size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => moveMember(realIdx, 1)}
                                  disabled={humanIdx >= humanMembersOnly.length - 1}
                                  title="Aşağı Taşı"
                                  className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                                >
                                  <ArrowDown size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeMember(m)}
                                  title="Çıkar"
                                  className="w-6 h-6 rounded-md hover:bg-rose-50 hover:text-rose-500 text-slate-300 flex items-center justify-center transition-all cursor-pointer"
                                >
                                  <X size={13} />
                                </button>
                              </div>
                            </div>
                          );
                        })}

                      {memberView === "supervisors" &&
                        selectedSups.map((u) => (
                          <div
                            key={u.id || u.extension}
                            className="flex items-center gap-2 p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-sm transition-all group"
                          >
                            <img
                              src={getAvatarUrl(u.avatar, u.full_name || u.extension)}
                              alt=""
                              className="w-8 h-8 rounded-lg bg-slate-200 object-cover shrink-0 cursor-pointer"
                              onClick={() => toggleSupervisor(u)}
                              title="Çıkar"
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate">
                                {u.full_name}
                              </p>
                              <p className="text-[10px] text-slate-400 truncate">
                                {getRoleLabel(u.role)} • Dahili: {u.extension}
                              </p>
                            </div>
                            <button
                              type="button"
                              aria-label={`${u.full_name} yöneticisini çıkar`}
                              onClick={() => toggleSupervisor(u)}
                              className="w-6 h-6 rounded-md hover:bg-rose-50 hover:text-rose-500 text-slate-300 flex items-center justify-center transition-all shrink-0 cursor-pointer"
                            >
                              <X size={12} />
                            </button>
                          </div>
                        ))}

                      {memberView === "members" && members.length === 0 && (
                        <div className="p-4 text-center text-xs text-slate-400">
                          Çalma grubuna henüz üye eklenmedi.
                        </div>
                      )}
                      {memberView === "members" && members.length > 0 && filteredSelectedMembers.length === 0 && (
                        <div className="p-4 text-center text-xs text-slate-400">
                          Aramayla eşleşen seçili üye bulunamadı.
                        </div>
                      )}
                      {memberView === "supervisors" && selectedSupsAll.length === 0 && (
                        <div className="p-4 text-center text-xs text-slate-400">
                          Çalma grubuna henüz yönetici atanmadı.
                        </div>
                      )}
                      {memberView === "supervisors" && selectedSupsAll.length > 0 && selectedSups.length === 0 && (
                        <div className="p-4 text-center text-xs text-slate-400">
                          Aramayla eşleşen seçili yönetici bulunamadı.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3 bg-slate-50/70 dark:bg-slate-950/50">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            Vazgeç
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className={`px-6 py-2.5 rounded-xl ${bg} ${hover} text-white text-xs font-bold flex items-center gap-2 shadow-sm transition-all disabled:opacity-50`}
          >
            <Check size={15} />
            {saving ? "Kaydediliyor..." : groupData ? "Değişiklikleri Kaydet" : "Çalma Grubunu Oluştur"}
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : modalContent;
}
