import React, { useState, useEffect, useCallback } from "react";
import { Plus, Search, Edit2, Trash2, PhoneCall, Users, Clock, Volume2 } from "lucide-react";
import ConfirmDeleteModal from "../dashboard/ConfirmDeleteModal";
import RingGroupEditModal from "./RingGroupEditModal";
import TablePagination from "../ui/TablePagination";
import { useTheme } from "../../utils/theme";
import { getApiBaseUrl, tenantFetch } from "../../utils/apiHost";

const STRATEGY_BADGE_MAP = {
  ringall: "Hepsi Birlikte",
  roundrobin: "Dairesel",
  hunt: "Sıralı (Hunt)",
  memoryhunt: "Hafızalı Sıralı",
  random: "Rastgele",
};

export default function RingGroupsPanel({ userPermissions = [], hasQueuesLicense = true, hasAiLicense = true }) {
  const { bg, text, border, lightBg } = useTheme();
  const API_BASE = getApiBaseUrl();

  const canWrite = userPermissions.includes("*") || userPermissions.includes("ring_groups:write");
  const canDelete = userPermissions.includes("*") || userPermissions.includes("ring_groups:delete");

  const [ringGroups, setRingGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchRingGroups = useCallback(async () => {
    setLoading(true);
    try {
      const res = await tenantFetch(`${API_BASE}/api/settings/ring-groups`);
      if (res.ok) {
        const data = await res.json();
        setRingGroups(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      console.error("RingGroups fetch error:", e);
    } finally {
      setLoading(false);
    }
  }, [API_BASE]);

  useEffect(() => {
    fetchRingGroups();
  }, [fetchRingGroups]);

  const handleSaveGroup = async (payload, onError) => {
    try {
      const isEdit = Boolean(payload.id);
      const url = isEdit
        ? `${API_BASE}/api/settings/ring-groups/${payload.id}`
        : `${API_BASE}/api/settings/ring-groups`;
      const res = await tenantFetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        if (onError) onError(err.detail || "Çalma grubu kaydedilemedi.");
        return;
      }
      setIsModalOpen(false);
      setEditingGroup(null);
      await fetchRingGroups();
    } catch (e) {
      if (onError) onError("Sunucuya bağlanılamadı.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await tenantFetch(`${API_BASE}/api/settings/ring-groups/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setDeleteTarget(null);
        await fetchRingGroups();
      }
    } finally {
      setDeleting(false);
    }
  };

  const filtered = ringGroups.filter((rg) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      String(rg.name || "").toLowerCase().includes(q) ||
      String(rg.extension || "").includes(q) ||
      String(rg.description || "").toLowerCase().includes(q)
    );
  });

  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="w-full space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-2xl ${lightBg} ${text} flex items-center justify-center border ${border}`}>
            <PhoneCall size={20} />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">Çalma Grupları</h2>
            <p className="text-xs text-slate-500">
              Dahili numaraları hepsi birlikte, dairesel veya sıralı stratejiyle çaldırın.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Grup adı veya numara ara..."
              className="pl-9 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs w-56 focus:outline-none"
            />
          </div>
          {canWrite && (
            <button
              type="button"
              onClick={() => {
                setEditingGroup(null);
                setIsModalOpen(true);
              }}
              title="Yeni Çalma Grubu Ekle"
              className="bg-primary hover:bg-primary/90 text-white rounded-xl h-8 w-8 flex items-center justify-center shrink-0 transition-all shadow-sm"
            >
              <Plus size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
                <th className="py-3.5 px-4">Numara</th>
                <th className="py-3.5 px-4">Çalma Grubu Adı</th>
                <th className="py-3.5 px-4">Strateji</th>
                <th className="py-3.5 px-4">Üyeler</th>
                <th className="py-3.5 px-4">Süre / Bekleme</th>
                <th className="py-3.5 px-4">Telefona İsim</th>
                <th className="py-3.5 px-4">Durum</th>
                <th className="py-3.5 px-4 text-right">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    Yükleniyor...
                  </td>
                </tr>
              ) : paged.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    Henüz tanımlı çalma grubu bulunmuyor. Sağ üstteki <span className="font-bold">+</span> butonundan yeni grup ekleyebilirsiniz.
                  </td>
                </tr>
              ) : (
                paged.map((rg) => {
                  const mList = Array.isArray(rg.members) ? rg.members : [];
                  const isGrpEntry = (m) =>
                    Boolean(m?.is_subscriber_group) ||
                    String(m?.user_id || "").startsWith("group_") ||
                    String(m?.extension || "").startsWith("group_");
                  const groupEntries = mList.filter(isGrpEntry);
                  const humanEntries = mList.filter((m) => !isGrpEntry(m));
                  return (
                    <tr key={rg.id || rg.extension} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 px-4 font-mono font-extrabold text-slate-900 dark:text-white">
                        {rg.extension}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-800 dark:text-white">{rg.name}</div>
                        {rg.description && <div className="text-[10px] text-slate-500">{rg.description}</div>}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold ${lightBg} ${text} border ${border}`}>
                          {STRATEGY_BADGE_MAP[rg.strategy] || rg.strategy}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                            <Users size={12} /> {humanEntries.length} üye
                          </span>
                          {groupEntries.map((g) => (
                            <span
                              key={g.user_id || g.extension}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${lightBg} ${text} border ${border}`}
                              title={`Abone Grubu: ${g.full_name}`}
                            >
                              {g.full_name}
                            </span>
                          ))}
                          {humanEntries.slice(0, 4).map((m) => (
                            <span
                              key={m.extension}
                              className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[10px] text-slate-600 dark:text-slate-300"
                            >
                              {m.extension}
                            </span>
                          ))}
                          {humanEntries.length > 4 && (
                            <span className="text-[10px] text-slate-400">+{humanEntries.length - 4}</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[11px] text-slate-600 dark:text-slate-300">
                        <div className="flex items-center gap-1">
                          <Clock size={12} className="text-slate-400" />
                          <span>{rg.ring_time || 15} sn / Maks: {rg.max_wait_time_enabled ? `${rg.max_wait_time || 60} sn` : "Limitsiz"}</span>
                        </div>
                        {rg.join_announcement_enabled && (
                          <div className="flex items-center gap-1 text-[10px] text-slate-400 mt-0.5">
                            <Volume2 size={11} /> Giriş anonsu aktif
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${rg.show_group_name ? `${lightBg} ${text}` : "bg-slate-100 dark:bg-slate-800 text-slate-500"}`}>
                          {rg.show_group_name ? "Gönderiliyor" : "Kapalı"}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${rg.is_active !== false ? "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300" : "bg-slate-200 dark:bg-slate-800 text-slate-500"}`}>
                          {rg.is_active !== false ? "Aktif" : "Pasif"}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {canWrite && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingGroup(rg);
                                setIsModalOpen(true);
                              }}
                              title="Düzenle"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            >
                              <Edit2 size={14} />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(rg)}
                              title="Sil"
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          currentPage={page}
          totalItems={filtered.length}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(s) => {
            setPageSize(s);
            setPage(1);
          }}
          itemLabel="grup"
        />
      </div>

      <RingGroupEditModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingGroup(null);
        }}
        onSave={handleSaveGroup}
        groupData={editingGroup}
        allRingGroups={ringGroups}
        API_BASE={API_BASE}
        hasQueuesLicense={hasQueuesLicense}
        hasAiLicense={hasAiLicense}
      />

      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        isLoading={deleting}
        title="Çalma Grubunu Sil"
        message={`"${deleteTarget?.name || ""}" (${deleteTarget?.extension || ""}) çalma grubunu silmek istediğinize emin misiniz? Bu işlem geri alınamaz.`}
      />
    </div>
  );
}
