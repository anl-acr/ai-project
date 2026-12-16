import React, { useState, useEffect, useRef } from "react";
import { Shield, Plus, Trash2, Edit2, Search, X, Check, AlertCircle, AlertTriangle, FileText, Type, Download, Upload } from "lucide-react";
import * as XLSX from "../../utils/excelHelper";
import ExcelImportModal from "../common/ExcelImportModal";
import LicenseQuotaModal from "../common/LicenseQuotaModal";
import { useLicenseQuotaGuard } from "../../utils/useLicenseQuotaGuard";
import ConfirmDeleteModal from "../dashboard/ConfirmDeleteModal";
import TablePagination from "../ui/TablePagination";
import { useTheme } from "../../utils/theme";
import { getApiBaseUrl } from "../../utils/apiHost";

export default function BlacklistSettings({ backendHost }) {
  const { bg, hover, text, border, ring, lightBg, lightText, borderLight } = useTheme();
  const { guardQuota, quotaModalProps } = useLicenseQuotaGuard(backendHost, "blacklist_entries");
  const [activeTab, setActiveTab] = useState("list"); // list, words
  const [blacklist, setBlacklist] = useState([]);
  const [blockWords, setBlockWords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const fileInputRef = useRef(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [showAddWordModal, setShowAddWordModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null); // { id, type, value, reason }
  const [editingWord, setEditingWord] = useState(null); // { id, word }
  const [deleteTarget, setDeleteTarget] = useState(null); // { id, type: 'blacklist' | 'word', value }

  // Form Fields
  const [formType, setFormType] = useState("phone"); // phone, email
  const [formValue, setFormValue] = useState("");
  const [formReason, setFormReason] = useState("");
  const [formWord, setFormWord] = useState("");

  // Role permissions
  const [permissions, setPermissions] = useState({ write: false, delete: false });

  const API_BASE = getApiBaseUrl(backendHost);


  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => {
        setError("");
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  useEffect(() => {
    fetchPermissions();
    fetchData();
  }, [backendHost, activeTab]);


  const fetchPermissions = async () => {
    try {
      let uid =
        (typeof window !== "undefined" &&
          (localStorage.getItem("current_user_id") || sessionStorage.getItem("current_user_id"))) ||
        "";
      if (!uid) {
        const resStatus = await fetch(`${API_BASE}/api/agent/status`);
        const statusData = await resStatus.json();
        if (!statusData.is_logged_in) {
          setPermissions({ write: true, delete: true });
          return;
        }
        uid = statusData.user_id;
      }
      if (String(uid) === "admin" || String(uid) === "9999") {
        setPermissions({ write: true, delete: true });
        return;
      }
      const resUsers = await fetch(`${API_BASE}/api/settings/users`);
      const usersData = await resUsers.json();
      const currentUser = (Array.isArray(usersData) ? usersData : []).find(
        (u) => String(u.id) === String(uid) || String(u.extension) === String(uid) || u.username === uid
      );
      if (!currentUser) {
        setPermissions({ write: false, delete: false });
        return;
      }
      const userRoleLower = String(currentUser.role || "").trim().toLowerCase();
      if (userRoleLower === "admin" || userRoleLower === "superadmin") {
        setPermissions({ write: true, delete: true });
        return;
      }
      const resRoles = await fetch(`${API_BASE}/api/settings/roles`);
      const rolesData = await resRoles.json();
      const currentRole = (Array.isArray(rolesData) ? rolesData : []).find(
        (r) => String(r.role_code || "").trim().toLowerCase() === userRoleLower
      );
      if (!currentRole) {
        setPermissions({ write: false, delete: false });
        return;
      }
      const rPerms = Array.isArray(currentRole.permissions) ? currentRole.permissions : [];
      setPermissions({
        write: rPerms.includes("*") || rPerms.includes("blacklist:write"),
        delete: rPerms.includes("*") || rPerms.includes("blacklist:delete")
      });
    } catch (err) {
      console.error("Blacklist permissions load error:", err);
      setPermissions({ write: false, delete: false });
    }
  };

  const fetchData = async () => {
    setLoading(true);
    setError("");
    try {
      if (activeTab === "list") {
        const res = await fetch(`${API_BASE}/api/blacklist`);
        if (res.ok) {
          const data = await res.json();
          setBlacklist(data);
        } else {
          setError("Kara liste verileri yüklenemedi.");
        }
      } else {
        const res = await fetch(`${API_BASE}/api/block-words`);
        if (res.ok) {
          const data = await res.json();
          setBlockWords(data);
        } else {
          setError("Yasaklı kelime listesi yüklenemedi.");
        }
      }
    } catch (err) {
      setError("Bağlantı hatası oluştu.");
    } finally {
      setLoading(false);
    }
  };

  const handleOpenAddModal = () => {
    guardQuota(
      () => {
        setEditingItem(null);
        setFormType("phone");
        setFormValue("");
        setFormReason("");
        setError("");
        setShowAddModal(true);
      },
      { currentCount: blacklist.length }
    );
  };

  const handleOpenEditModal = (item) => {
    setEditingItem(item);
    setFormType(item.type || "phone");
    setFormValue(item.value || "");
    setFormReason(item.reason || "");
    setError("");
    setShowAddModal(true);
  };

  const handleOpenAddWordModal = () => {
    setEditingWord(null);
    setFormWord("");
    setError("");
    setShowAddWordModal(true);
  };

  const handleOpenEditWordModal = (item) => {
    setEditingWord(item);
    setFormWord(item.word || "");
    setError("");
    setShowAddWordModal(true);
  };

  const handleAddBlacklist = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!formValue.trim()) {
      setError("Lütfen engellenecek telefon numarası veya e-posta adresini giriniz.");
      return;
    }

    const val = formValue.trim();
    const label = formType === "phone" ? "Telefon numarası" : "E-posta adresi";

    // Client-side duplicate check (excluding current item when editing)
    const dupItem = (blacklist || []).find(
      b =>
        (!editingItem || String(b.id) !== String(editingItem.id)) &&
        String(b.value || "").trim().toLowerCase() === val.toLowerCase()
    );
    if (dupItem) {
      setError(`Bu ${label.toLowerCase()} (${val}) zaten kara listede mevcut.`);
      return;
    }

    try {
      const url = editingItem
        ? `${API_BASE}/api/blacklist/${editingItem.id}`
        : `${API_BASE}/api/blacklist`;
      const method = editingItem ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: formType,
          value: val,
          reason: formReason.trim() || "Manuel Engelleme"
        })
      });
      if (res.ok) {
        setSuccess(editingItem ? "Kara liste kaydı başarıyla güncellendi." : "Kayıt başarıyla kara listeye eklendi.");
        setFormValue("");
        setFormReason("");
        setEditingItem(null);
        setShowAddModal(false);
        fetchData();
      } else {
        const errData = await res.json().catch(() => ({}));
        setError(errData.detail || (editingItem ? "Güncelleme hatası oluştu." : "Ekleme hatası oluştu."));
      }
    } catch (err) {
      setError("Bağlantı hatası oluştu.");
    }
  };

  const handleAddWord = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!formWord.trim()) {
      setError("Lütfen engellenecek kelime veya cümleyi giriniz.");
      return;
    }

    const w = formWord.trim();
    const dupWord = (blockWords || []).find(
      bw =>
        (!editingWord || String(bw.id) !== String(editingWord.id)) &&
        String(bw.word || bw || "").trim().toLowerCase() === w.toLowerCase()
    );
    if (dupWord) {
      setError(`'${w}' kelimesi/cümlesi zaten yasaklı kelimeler listesinde mevcut.`);
      return;
    }

    try {
      const url = editingWord
        ? `${API_BASE}/api/block-words/${editingWord.id}`
        : `${API_BASE}/api/block-words`;
      const method = editingWord ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ word: w })
      });
      if (res.ok) {
        setSuccess(editingWord ? "Yasaklı kelime/cümle başarıyla güncellendi." : "Yasaklı kelime/cümle başarıyla eklendi.");
        setFormWord("");
        setEditingWord(null);
        setShowAddWordModal(false);
        fetchData();
      } else {
        const errData = await res.json().catch(() => ({}));
        setError(errData.detail || (editingWord ? "Güncelleme hatası oluştu." : "Ekleme hatası oluştu."));
      }
    } catch (err) {
      setError("Bağlantı hatası oluştu.");
    }
  };


  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setError("");
    setSuccess("");
    try {
      const url = deleteTarget.type === "blacklist"
        ? `${API_BASE}/api/blacklist/${deleteTarget.id}`
        : `${API_BASE}/api/block-words/${deleteTarget.id}`;

      const res = await fetch(url, { method: "DELETE" });
      if (res.ok) {
        setSuccess("Kayıt başarıyla silindi.");
        setDeleteTarget(null);
        fetchData();
      } else {
        setError("Silme işlemi başarısız oldu.");
      }
    } catch (err) {
      setError("Bağlantı hatası oluştu.");
    }
  };

  const handleExportExcel = () => {
    if (activeTab === "list") {
      const data = blacklist.map(item => ({
        "Tür": item.type === "email" ? "E-posta" : "Telefon",
        "Engellenen Değer": item.value || "",
        "Engelleme Nedeni": item.reason || "",
        "Tarih": item.timestamp ? new Date(item.timestamp).toLocaleString() : ""
      }));
      const worksheet = XLSX.utils.json_to_sheet(data);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "KaraListe");
      XLSX.writeFile(workbook, "Kara_Liste.xlsx");
    } else {
      const data = blockWords.map(item => ({
        "Yasaklı Kelime / Cümle": item.word || "",
        "Eklenme Tarihi": item.timestamp ? new Date(item.timestamp).toLocaleString() : ""
      }));
      const worksheet = XLSX.utils.json_to_sheet(data);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "YasakliKelimeler");
      XLSX.writeFile(workbook, "Yasakli_Kelimeler.xlsx");
    }
  };

  const handleImportExcel = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      setLoading(true);
      setError("");
      setSuccess("");
      try {
        const data = await XLSX.readFileToJson(file);

        if (activeTab === "list") {
          for (const row of data) {
            const val = String(row["Engellenen Değer"] || row["Numara"] || row["Değer"] || "").trim();
            if (!val) continue;
            const typeRaw = String(row["Tür"] || "").trim().toLowerCase();
            const type = (typeRaw.includes("posta") || typeRaw.includes("mail") || val.includes("@")) ? "email" : "phone";
            const reason = String(row["Engelleme Nedeni"] || row["Neden"] || "Excel İçe Aktarım").trim();

            const dup = (blacklist || []).find(b => String(b.value || "").trim().toLowerCase() === val.toLowerCase());
            if (!dup) {
              await fetch(`${API_BASE}/api/blacklist`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ type, value: val, reason })
              });
            }
          }
          setSuccess("Kara liste kayıtları başarıyla içe aktarıldı.");
        } else {
          for (const row of data) {
            const word = String(row["Yasaklı Kelime / Cümle"] || row["Kelime"] || "").trim();
            if (!word) continue;
            const dup = (blockWords || []).find(bw => String(bw.word || "").trim().toLowerCase() === word.toLowerCase());
            if (!dup) {
              await fetch(`${API_BASE}/api/block-words`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ word })
              });
            }
          }
          setSuccess("Yasaklı kelimeler başarıyla içe aktarıldı.");
        }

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

  // Filter items
  const filteredList = blacklist.filter(item =>
    item.value.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (item.reason && item.reason.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const filteredWords = blockWords.filter(item =>
    item.word.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const [listPage, setListPage] = useState(1);
  const [listPageSize, setListPageSize] = useState(25);
  const paginatedList = filteredList.slice(
    (listPage - 1) * listPageSize,
    listPage * listPageSize
  );

  const [wordsPage, setWordsPage] = useState(1);
  const [wordsPageSize, setWordsPageSize] = useState(25);
  const paginatedWords = filteredWords.slice(
    (wordsPage - 1) * wordsPageSize,
    wordsPage * wordsPageSize
  );

  return (
    <div className="w-full space-y-6 transition-all duration-300">
      {/* Title & Tabs Header Card */}
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className={`p-2.5 ${lightBg} ${text} rounded-xl`}>
            <Shield size={20} />
          </div>
          <div>
            <h3 className="font-bold text-sm text-slate-800 dark:text-white uppercase tracking-wider">KARA LİSTE VE SUİSTİMAL KORUMASI</h3>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 font-medium">
              Telefon, e-posta veya yazılı sohbetlerdeki suistimal teşebbüslerini engelleyin.
            </p>
          </div>
        </div>

        {/* Tab & Search Wrapper */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
          {/* Tab Buttons */}
          <div className="flex bg-slate-100 dark:bg-slate-950 p-1 rounded-xl shrink-0">
            <button
              onClick={() => { setActiveTab("list"); setSearchQuery(""); }}
              className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition ${
                activeTab === "list"
                  ? "bg-white dark:bg-slate-900 text-slate-800 dark:text-white shadow-sm"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              Engellenen Kişiler
            </button>
            <button
              onClick={() => { setActiveTab("words"); setSearchQuery(""); }}
              className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition ${
                activeTab === "words"
                  ? "bg-white dark:bg-slate-900 text-slate-800 dark:text-white shadow-sm"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              Yasaklı Kelimeler
            </button>
          </div>

          {/* Search + Plus */}
          <div className="flex items-center gap-2.5">
            <div className="relative">
              <input
                type="text"
                placeholder={activeTab === "list" ? "Numara veya e-posta ara..." : "Kelime veya cümle ara..."}
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setListPage(1);
                  setWordsPage(1);
                }}
                className={`w-48 text-xs pl-8 pr-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring} dark:focus:ring-rose-400/25 transition-all`}
              />
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-555" />
            </div>

            <input 
              type="file" 
              accept=".xlsx, .xls" 
              ref={fileInputRef}
              className="hidden" 
              onChange={handleImportExcel}
            />

            {permissions.write && (
              <button
                type="button"
                onClick={() => setIsImportModalOpen(true)}
                className="p-2 text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 rounded-xl transition-all h-8 w-8 flex items-center justify-center shrink-0 border border-transparent hover:border-emerald-200 dark:hover:border-emerald-800/50"
                title="Excel'den İçe Aktar (Import)"
              >
                <Upload size={16} />
              </button>
            )}

            <ExcelImportModal
              isOpen={isImportModalOpen}
              onClose={() => setIsImportModalOpen(false)}
              templateKey={activeTab === "list" ? "blacklist_numbers" : "blacklist_words"}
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

            {permissions.write && (
              <button
                onClick={() => activeTab === "list" ? handleOpenAddModal() : handleOpenAddWordModal()}
                className="bg-primary hover:bg-primary/90 text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center h-8 w-8 shrink-0"
                title={activeTab === "list" ? "Yeni Engelleme Ekle" : "Yasaklı Kelime Ekle"}
              >
                <Plus size={16} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Notifications */}
      {error && (
        <div className={`p-3.5 ${lightBg} border ${borderLight} ${text} rounded-xl text-xs flex items-center gap-2.5`}>
          <AlertCircle size={15} />
          <span className="font-semibold">{error}</span>
        </div>
      )}
      {success && (
        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/30 text-primary dark:text-emerald-400 rounded-xl text-xs flex items-center gap-2.5">
          <Check size={15} />
          <span className="font-semibold">{success}</span>
        </div>
      )}

      {/* Main List Rendering */}
      {loading ? (
        <div className="p-12 text-center text-xs text-slate-500 font-bold">Veriler yükleniyor...</div>
      ) : activeTab === "list" ? (
        /* Blacklist Table */
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/85 rounded-2xl shadow-sm transition-colors duration-300">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-slate-50/50 dark:bg-slate-950/40 text-[10px] text-slate-500 uppercase tracking-wider font-bold border-b border-slate-100 dark:border-slate-850">
                <th className="px-4 py-3">Tür</th>
                <th className="px-4 py-3">Engellenen Değer</th>
                <th className="px-4 py-3">Engelleme Nedeni</th>
                <th className="px-4 py-3">Tarih</th>
                {(permissions.write || permissions.delete) && <th className="px-4 py-3 text-right">İşlem</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-850 text-xs">
              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400 font-bold">
                    Kara listede kayıtlı numara veya e-posta bulunmuyor.
                  </td>
                </tr>
              ) : (
                paginatedList.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/30 dark:hover:bg-slate-950/10">
                    <td className="px-4 py-3.5">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        item.type === "phone"
                          ? "bg-blue-50 dark:bg-blue-950/30 text-primary"
                          : "bg-purple-50 dark:bg-purple-950/30 text-primary"
                      }`}>
                        {item.type === "phone" ? "Telefon" : "E-posta"}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-mono font-bold text-slate-700 dark:text-slate-300">
                      {item.value}
                    </td>
                    <td className="px-4 py-3.5 text-slate-550 dark:text-slate-400 font-medium">
                      {item.reason}
                    </td>
                    <td className="px-4 py-3.5 text-slate-400 dark:text-slate-550 font-bold">
                      {new Date(item.timestamp).toLocaleString()}
                    </td>
                    {(permissions.write || permissions.delete) && (
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {permissions.write && (
                            <button
                              onClick={() => handleOpenEditModal(item)}
                              className={`p-1.5 ${lightBg} ${text} hover:opacity-80 rounded-lg transition`}
                              title="Kaydı Düzenle"
                            >
                              <Edit2 size={13} />
                            </button>
                          )}
                          {permissions.delete && (
                            <button
                              onClick={() => setDeleteTarget({ id: item.id, type: "blacklist", value: item.value })}
                              className="p-1.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/20 dark:hover:bg-rose-900/30 text-primary rounded-lg transition"
                              title="Engeli Kaldır"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
          {filteredList.length > 0 && (
            <TablePagination
              currentPage={listPage}
              totalItems={filteredList.length}
              pageSize={listPageSize}
              onPageChange={setListPage}
              onPageSizeChange={(sz) => {
                setListPageSize(sz);
                setListPage(1);
              }}
              pageSizeOptions={[10, 25, 50, 100]}
              itemLabel="kara liste kaydın"
              className="-mx-5 -mb-5 mt-3"
            />
          )}
        </div>
      ) : (
        /* Block Words Table */
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/85 rounded-2xl shadow-sm transition-colors duration-300">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-slate-50/50 dark:bg-slate-950/40 text-[10px] text-slate-500 uppercase tracking-wider font-bold border-b border-slate-100 dark:border-slate-850">
                <th className="px-4 py-3">Yasaklı Kelime / Cümle</th>
                <th className="px-4 py-3">Eklenme Tarihi</th>
                {(permissions.write || permissions.delete) && <th className="px-4 py-3 text-right">İşlem</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-850 text-xs">
              {filteredWords.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 py-8 text-center text-slate-400 font-bold">
                    Tanımlanmış yasaklı kelime bulunmuyor.
                  </td>
                </tr>
              ) : (
                paginatedWords.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/30 dark:hover:bg-slate-950/10">
                    <td className="px-4 py-3.5 font-bold text-slate-850 dark:text-slate-200">
                      "{item.word}"
                    </td>
                    <td className="px-4 py-3.5 text-slate-400 dark:text-slate-550 font-bold">
                      {item.timestamp ? new Date(item.timestamp).toLocaleString() : "-"}
                    </td>
                    {(permissions.write || permissions.delete) && (
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {permissions.write && (
                            <button
                              onClick={() => handleOpenEditWordModal(item)}
                              className={`p-1.5 ${lightBg} ${text} hover:opacity-80 rounded-lg transition`}
                              title="Yasaklı Kelimeyi Düzenle"
                            >
                              <Edit2 size={13} />
                            </button>
                          )}
                          {permissions.delete && (
                            <button
                              onClick={() => setDeleteTarget({ id: item.id, type: "word", value: `"${item.word}"` })}
                              className="p-1.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/20 dark:hover:bg-rose-900/30 text-primary rounded-lg transition"
                              title="Yasaklı Kelimeyi Sil"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
          {filteredWords.length > 0 && (
            <TablePagination
              currentPage={wordsPage}
              totalItems={filteredWords.length}
              pageSize={wordsPageSize}
              onPageChange={setWordsPage}
              onPageSizeChange={(sz) => {
                setWordsPageSize(sz);
                setWordsPage(1);
              }}
              pageSizeOptions={[10, 25, 50, 100]}
              itemLabel="yasaklı kelime kaydın"
              className="-mx-5 -mb-5 mt-3"
            />
          )}
        </div>
      )}

      {/* Add / Edit Blacklist Person Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-scale-up">
            <div className="p-5 border-b border-slate-100 dark:border-slate-850 flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-800 dark:text-white flex items-center gap-2">
                <Shield size={16} className="text-primary" />
                {editingItem ? "Engellenen Kaydı Düzenle" : "Yeni Kişi Engelle"}
              </h4>
              <button
                onClick={() => { setShowAddModal(false); setEditingItem(null); setFormValue(""); setFormReason(""); }}
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleAddBlacklist} className="p-5 space-y-4">
              {error && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/15 border border-rose-200/50 dark:border-rose-900/30 rounded-xl text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center justify-between animate-in fade-in duration-200 shrink-0">
                  <div className="flex items-center gap-2">
                    <AlertTriangle size={14} className="shrink-0" />
                    <span>{error}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setError("")}
                    className="p-1 text-rose-400 hover:text-rose-600 dark:hover:text-rose-200 transition-colors rounded-lg shrink-0"
                    title="Kapat"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Engel Türü</label>
                <select
                  value={formType}
                  onChange={(e) => setFormType(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-955 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:border-primary dark:text-white"
                >
                  <option value="phone">Telefon Numarası</option>
                  <option value="email">E-posta Adresi</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  {formType === "phone" ? "Telefon Numarası" : "E-posta Adresi"}
                </label>
                <input
                  type="text"
                  required
                  placeholder={formType === "phone" ? "+905554443322" : "ornek@domain.com"}
                  value={formValue}
                  onChange={(e) => setFormValue(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-955 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:border-primary dark:text-white font-medium"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Engelleme Nedeni</label>
                <input
                  type="text"
                  placeholder="Küfür ve hakaret, dolandırıcılık teşebbüsü vb."
                  value={formReason}
                  onChange={(e) => setFormReason(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-955 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:border-primary dark:text-white font-medium"
                />
              </div>

              <div className="flex gap-3 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => { setShowAddModal(false); setEditingItem(null); setFormValue(""); setFormReason(""); }}
                  className="px-4 py-2 rounded-xl text-xs font-bold transition bg-rose-600 hover:bg-rose-500 text-white shadow-sm shadow-rose-500/20 cursor-pointer"
                >Vazgeç</button>
                <button
                  type="submit"
                  className={`px-4 py-2 ${bg} ${hover} text-white rounded-xl text-xs font-bold transition`}
                >
                  {editingItem ? "Güncelle" : "Engelle"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Block Word Modal */}
      {showAddWordModal && (
        <div className="fixed inset-0 bg-slate-955/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-scale-up">
            <div className="p-5 border-b border-slate-100 dark:border-slate-850 flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-800 dark:text-white flex items-center gap-2">
                <Type size={16} className="text-primary" />
                {editingWord ? "Yasaklı Kelime/Cümle Düzenle" : "Yasaklı Kelime/Cümle Ekle"}
              </h4>
              <button
                onClick={() => { setShowAddWordModal(false); setEditingWord(null); setFormWord(""); }}
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleAddWord} className="p-5 space-y-4">
              {error && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/15 border border-rose-200/50 dark:border-rose-900/30 rounded-xl text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center justify-between animate-in fade-in duration-200 shrink-0">
                  <div className="flex items-center gap-2">
                    <AlertTriangle size={14} className="shrink-0" />
                    <span>{error}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setError("")}
                    className="p-1 text-rose-400 hover:text-rose-600 dark:hover:text-rose-200 transition-colors rounded-lg shrink-0"
                    title="Kapat"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Yasaklanacak İfade</label>
                <input
                  type="text"
                  required
                  placeholder="Engellenecek kelime veya cümle yazın..."
                  value={formWord}
                  onChange={(e) => setFormWord(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-955 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:border-primary dark:text-white font-medium"
                />
                <p className="text-[10px] text-slate-400 leading-normal">
                  * Sistem, müşteriden gelen mesajlarda veya ses dökümlerinde bu ifadeyi tespit ederse numarayı/sohbeti anında engeller.
                </p>
              </div>

              <div className="flex gap-3 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => { setShowAddWordModal(false); setEditingWord(null); setFormWord(""); }}
                  className="px-4 py-2 rounded-xl text-xs font-bold transition bg-rose-600 hover:bg-rose-500 text-white shadow-sm shadow-rose-500/20 cursor-pointer"
                >Vazgeç</button>
                <button
                  type="submit"
                  className={`px-4 py-2 ${bg} ${hover} text-white rounded-xl text-xs font-bold transition`}
                >
                  {editingWord ? "Güncelle" : "Kelimeyi Ekle"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Premium Confirm Delete Modal */}
      {deleteTarget && (
        <ConfirmDeleteModal
          isOpen={!!deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onConfirm={handleDeleteConfirm}
          title={deleteTarget.type === "blacklist" ? "Kara Listeden Kaldır" : "Yasaklı Kelimeyi Sil"}
          message={`${deleteTarget.value} kaydının suistimal koruma listesinden kaldırılmasını onaylıyor musunuz?`}
        />
      )}
      <LicenseQuotaModal {...quotaModalProps} />
    </div>
  );
}
