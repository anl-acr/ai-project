import React, { useState, useEffect, useRef } from "react";
import { 
  Play, 
  Pause, 
  RotateCcw, 
  Upload, 
  Settings, 
  Users, 
  Activity, 
  Save, 
  CheckCircle, 
  HelpCircle, 
  Clock, 
  Sliders, 
  PhoneCall, 
  ListFilter,
  FileText,
  FileSpreadsheet,
  Download,
  AlertCircle,
  AlertTriangle,
  Plus,
  Trash2,
  Edit2,
  X,
  Search
} from "lucide-react";
import ConfirmDeleteModal from "../dashboard/ConfirmDeleteModal";
import TablePagination from "../ui/TablePagination";
import InfoTooltip from "../common/InfoTooltip";
import { useTheme } from "../../utils/theme";
import { getApiBaseUrl, tenantFetch } from "../../utils/apiHost";
import LicenseQuotaModal from "../common/LicenseQuotaModal";
import { useLicenseQuotaGuard } from "../../utils/useLicenseQuotaGuard";
import DialerCampaignDashboardModal from "./DialerCampaignDashboardModal";

export default function DialerSettings({ backendHost = "localhost:8000" }) {
  const { bg, hover, text, border, ring, lightBg, lightText, borderLight } = useTheme();
  const { guardQuota, quotaModalProps } = useLicenseQuotaGuard(backendHost, "dialers");
  
  const [campaigns, setCampaigns] = useState([]);
  const [trunks, setTrunks] = useState([]);
  const [aiAgents, setAiAgents] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [callFlows, setCallFlows] = useState([]);
  const [queues, setQueues] = useState([]);
  const [ringGroups, setRingGroups] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [listPage, setListPage] = useState(1);
  const [listPageSize, setListPageSize] = useState(25);
  
  // Active selected campaign for monitoring / upload
  const [selectedCampaignId, setSelectedCampaignId] = useState(null);

  // Modals & Errors
  const [showCampaignModal, setShowCampaignModal] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [dashboardCampaignId, setDashboardCampaignId] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState({ show: false, id: null });
  const [campaignError, setCampaignError] = useState("");
  const [uploadMessage, setUploadMessage] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [importFileLoading, setImportFileLoading] = useState(false);
  const [importFileStatus, setImportFileStatus] = useState(null); // { type: "success"|"error", text: string }
  const [isDragOverFile, setIsDragOverFile] = useState(false);
  const excelFileInputRef = useRef(null);

  // Form Fields for Campaign Create/Edit
  const [editingId, setEditingId] = useState(null);
  const [formCampaign, setFormCampaign] = useState({
    name: "",
    enabled: true,
    dial_mode: "progressive",
    concurrent_calls: 5,
    retry_count: 3,
    retry_interval_minutes: 15,
    route_destination_type: "ai",
    route_destination: "Sales_AI",
    outbound_trunk_id: 1,
    allowed_days: ["monday", "tuesday", "wednesday", "thursday", "friday"],
    allowed_hours_start: "09:00",
    allowed_hours_end: "18:00",
    amd_enabled: false,
    amd_voicemail_drop_text: ""
  });

  // Manual list upload input
  const [uploadInput, setUploadInput] = useState("");

  const API_BASE = getApiBaseUrl(backendHost);

  // Auto-dismiss campaignError after 5 seconds
  useEffect(() => {
    if (campaignError) {
      const timer = setTimeout(() => {
        setCampaignError("");
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [campaignError]);

  const fetchCampaigns = async () => {
    setLoading(true);
    try {
      const res = await tenantFetch(`${API_BASE}/api/settings/dialer/campaigns`);
      if (res.ok) {
        const data = await res.json();
        setCampaigns(data);
        if (data.length > 0 && !selectedCampaignId) {
          setSelectedCampaignId(data[0].id);
        }
      }
    } catch (err) {
      console.error("[Dialer] Kampanyalar yuklenemedi:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCampaigns();

    // Fetch trunks
    tenantFetch(`${API_BASE}/api/settings/trunks`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setTrunks(data);
      })
      .catch((err) => console.error("[Dialer] Trunks hatasi:", err));

    // Fetch AI Agents
    tenantFetch(`${API_BASE}/api/settings/ai-agents`)
      .then((res) => res.json())
      .then((data) => {
        const list = Array.isArray(data) ? data : (data?.agents || []);
        setAiAgents(list);
      })
      .catch((err) => console.error("[Dialer] AI Agents hatasi:", err));

    // Fetch Announcements (Anons Oku & Kapat)
    tenantFetch(`${API_BASE}/api/settings/announcements`)
      .then((res) => res.json())
      .then((data) => {
        const list = Array.isArray(data) ? data : (data?.announcements || []);
        setAnnouncements(list);
      })
      .catch((err) => console.error("[Dialer] Anonslar hatasi:", err));

    // Fetch Call Flows / Workflows (Arama Akışına Git)
    tenantFetch(`${API_BASE}/api/settings/call-flow/workflows`)
      .then((res) => res.json())
      .then((data) => {
        const list = Array.isArray(data) ? data : (data?.workflows || []);
        setCallFlows(list);
      })
      .catch((err) => console.error("[Dialer] Arama akislari hatasi:", err));

    // Fetch Queues
    tenantFetch(`${API_BASE}/api/settings/queues`)
      .then((res) => res.json())
      .then((data) => {
        const list = Array.isArray(data) ? data : (data?.queues || []);
        setQueues(list);
      })
      .catch((err) => console.error("[Dialer] Kuyruklar hatasi:", err));

    // Fetch Ring Groups
    tenantFetch(`${API_BASE}/api/settings/ring-groups`)
      .then((res) => res.json())
      .then((data) => {
        const list = Array.isArray(data) ? data : (data?.ring_groups || []);
        setRingGroups(list);
      })
      .catch((err) => console.error("[Dialer] Calma gruplari hatasi:", err));

    // Fetch Users / Extensions
    tenantFetch(`${API_BASE}/api/settings/users`)
      .then((res) => res.json())
      .then((data) => {
        const list = (Array.isArray(data) ? data : (data?.users || [])).filter(
          (u) => /^\d+$/.test(String(u?.extension || "").trim()) && String(u?.extension || "").trim() !== "9999"
        );
        setUsers(list);
      })
      .catch((err) => console.error("[Dialer] Kullanicilar hatasi:", err));
  }, [backendHost]);

  const getDefaultDestinationForType = (destType) => {
    switch (destType) {
      case "ai":
        return aiAgents[0]?.id || aiAgents[0]?.name || "";
      case "announcement":
        return announcements[0]?.id || announcements[0]?.filename || announcements[0]?.name || "";
      case "call_flow":
        return callFlows[0]?.id || "";
      case "queue":
        return queues[0]?.extension || queues[0]?.id || "";
      case "ring_group":
        return ringGroups[0]?.extension || ringGroups[0]?.id || "";
      case "extension":
        return users[0]?.extension || "";
      default:
        return "";
    }
  };

  const getDestinationTypeLabel = (destType) => {
    switch (destType) {
      case "ai": return "AI Asistan";
      case "announcement": return "Anons Oku & Kapat";
      case "call_flow": return "Arama Akışı";
      case "queue": return "Kuyruk";
      case "ring_group": return "Çalma Grubu";
      default: return "Dahili";
    }
  };

  const getDestinationDisplayLabel = (destType, destVal) => {
    const val = String(destVal || "").trim();
    if (!val) return "-";
    if (destType === "ai") {
      const m = aiAgents.find((a) => String(a.id) === val || String(a.name) === val);
      return m ? m.name : val;
    }
    if (destType === "announcement") {
      const m = announcements.find(
        (a) => String(a.id) === val || String(a.filename) === val || String(a.name) === val
      );
      return m ? (m.name || m.title || m.filename || val) : val;
    }
    if (destType === "call_flow") {
      const m = callFlows.find((w) => String(w.id) === val || String(w.extension) === val || String(w.name) === val);
      return m ? `${m.name}${m.extension ? ` (${m.extension})` : ""}` : val;
    }
    if (destType === "queue") {
      const m = queues.find((q) => String(q.extension) === val || String(q.id) === val || String(q.name) === val);
      return m ? `${m.name} (${m.extension})` : val;
    }
    if (destType === "ring_group") {
      const m = ringGroups.find((rg) => String(rg.extension) === val || String(rg.id) === val || String(rg.name) === val);
      return m ? `${m.name} (${m.extension})` : val;
    }
    if (destType === "extension") {
      const m = users.find((u) => String(u.extension) === val || String(u.id) === val);
      return m ? `${m.full_name} (${m.extension})` : val;
    }
    return val;
  };

  // Handle open modal to create campaign
  const handleOpenCreateModal = () => {
    setCampaignError("");
    setEditingId(null);
    setFormCampaign({
      name: "",
      enabled: true,
      dial_mode: "progressive",
      concurrent_calls: 5,
      retry_count: 3,
      retry_interval_minutes: 15,
      route_destination_type: "ai",
      route_destination: aiAgents[0]?.id || aiAgents[0]?.name || "Sales_AI",
      outbound_trunk_id: trunks[0]?.id || 1,
      allowed_days: ["monday", "tuesday", "wednesday", "thursday", "friday"],
      allowed_hours_start: "09:00",
      allowed_hours_end: "18:00",
      amd_enabled: false,
      amd_voicemail_drop_text: ""
    });
    setShowCampaignModal(true);
  };

  // Handle open modal to edit campaign
  const handleOpenEditModal = (c) => {
    setCampaignError("");
    setEditingId(c.id);
    const destType = c.route_destination_type || "ai";
    let destVal = c.route_destination || "";
    if (destType === "ai" && destVal && aiAgents.length > 0) {
      const matchedAi = aiAgents.find((a) => String(a.id) === String(destVal) || String(a.name) === String(destVal));
      if (matchedAi) destVal = matchedAi.id || matchedAi.name;
    }
    if (!destVal) {
      destVal = getDefaultDestinationForType(destType) || "Sales_AI";
    }
    setFormCampaign({
      name: c.name || "",
      enabled: c.enabled !== false,
      dial_mode: c.dial_mode || "progressive",
      concurrent_calls: c.concurrent_calls || 5,
      retry_count: c.retry_count || 3,
      retry_interval_minutes: c.retry_interval_minutes || 15,
      route_destination_type: destType,
      route_destination: destVal,
      outbound_trunk_id: c.outbound_trunk_id || 1,
      allowed_days: c.allowed_days || ["monday", "tuesday", "wednesday", "thursday", "friday"],
      allowed_hours_start: c.allowed_hours_start || "09:00",
      allowed_hours_end: c.allowed_hours_end || "18:00",
      amd_enabled: Boolean(c.amd_enabled),
      amd_voicemail_drop_text: c.amd_voicemail_drop_text || ""
    });
    setShowCampaignModal(true);
  };

  // Save Campaign (Create or Edit)
  const handleSaveCampaign = async (e) => {
    e.preventDefault();
    setCampaignError("");

    if (!formCampaign.name || !formCampaign.name.trim()) {
      setCampaignError("Lütfen Dış Arama Kampanyası Adı giriniz.");
      return;
    }

    if (formCampaign.route_destination_type === "announcement" && !String(formCampaign.route_destination || "").trim()) {
      setCampaignError("Lütfen çağrı yanıtlandığında okunacak anonsu seçiniz.");
      return;
    }

    if (formCampaign.route_destination_type === "call_flow" && !String(formCampaign.route_destination || "").trim()) {
      setCampaignError("Lütfen çağrı yanıtlandığında yönlendirilecek arama akışını seçiniz.");
      return;
    }

    const cName = formCampaign.name.trim();

    // Client-side duplicate check for Campaign Name
    const dupCampaign = (campaigns || []).find(
      c => String(c.name || "").trim().toLowerCase() === cName.toLowerCase() && (!editingId || String(c.id) !== String(editingId))
    );
    if (dupCampaign) {
      setCampaignError(`'${cName}' isimli Dış Arama Kampanyası zaten mevcut. Lütfen farklı bir isim giriniz.`);
      return;
    }

    setLoading(true);
    try {
      const res = await tenantFetch(`${API_BASE}/api/settings/dialer/campaigns`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formCampaign,
          id: editingId,
          name: cName
        })
      });

      if (res.ok) {
        const data = await res.json();
        if (data.campaigns) setCampaigns(data.campaigns);
        setShowCampaignModal(false);
        fetchCampaigns();
      } else {
        const errData = await res.json().catch(() => ({}));
        setCampaignError(errData.detail || "Kampanya kaydedilirken hata oluştu.");
      }
    } catch (err) {
      console.error("[Dialer] Save campaign error:", err);
      setCampaignError("Bağlantı hatası oluştu. Lütfen tekrar deneyiniz.");
    } finally {
      setLoading(false);
    }
  };

  // Delete Campaign
  const handleDeleteCampaign = async () => {
    if (!deleteConfirm.id) return;
    try {
      const res = await tenantFetch(`${API_BASE}/api/settings/dialer/campaigns/${deleteConfirm.id}`, {
        method: "DELETE"
      });
      if (res.ok) {
        const data = await res.json();
        setCampaigns(data.campaigns || []);
        if (selectedCampaignId === deleteConfirm.id) {
          setSelectedCampaignId(data.campaigns?.[0]?.id || null);
        }
      }
    } catch (err) {
      console.error("[Dialer] Delete error:", err);
    } finally {
      setDeleteConfirm({ show: false, id: null });
    }
  };

  // Campaign Control (Start / Pause / Reset)
  const handleControlCampaign = async (cId, action) => {
    try {
      const res = await tenantFetch(`${API_BASE}/api/settings/dialer/campaigns/${cId}/control`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.campaigns) setCampaigns(data.campaigns);
      }
    } catch (err) {
      console.error("[Dialer] Control error:", err);
    }
  };

  // Smart phone & name extraction helpers for Excel / CSV / TXT import
  const normalizeImportedPhone = (rawVal) => {
    if (rawVal === null || rawVal === undefined) return "";
    let s = String(rawVal).trim();
    if (!s) return "";
    // Handle Excel scientific notation or trailing ".0"
    if (/^\d+(\.\d+)?[eE][+-]?\d+$/.test(s)) {
      const n = Number(s);
      if (!Number.isNaN(n)) s = Math.round(n).toString();
    } else if (/^\d+\.0+$/.test(s)) {
      s = s.split(".")[0];
    }
    const digits = s.replace(/\D/g, "");
    if (digits.length < 7 || digits.length > 15) return "";
    // Normalize 10-digit Turkish mobile/landline (e.g. 5321002030 -> 05321002030)
    if (digits.length === 10 && /^[2-9]/.test(digits)) {
      return `0${digits}`;
    }
    return digits;
  };

  const extractCellText = (cellVal) => {
    if (cellVal === null || cellVal === undefined) return "";
    if (typeof cellVal === "object") {
      if (cellVal.text !== undefined) return String(cellVal.text).trim();
      if (Array.isArray(cellVal.richText)) {
        return cellVal.richText.map((r) => r?.text || "").join("").trim();
      }
      if (cellVal.result !== undefined) return String(cellVal.result).trim();
      return String(cellVal).trim();
    }
    return String(cellVal).trim();
  };

  const isHeaderLikeRow = (cells) => {
    const joined = cells.map((c) => String(c || "").toLocaleLowerCase("tr-TR")).join(" ");
    const hasPhoneDigits = cells.some((c) => normalizeImportedPhone(c));
    if (hasPhoneDigits) return false;
    return /(telefon|numara|phone|gsm|mobil|cep|isim|ad|soyad|müşteri|musteri|name)/i.test(joined);
  };

  const parseRowsToUploadLines = (rows) => {
    const seen = new Set();
    // Preserve any existing numbers already typed in textarea
    const existingLines = [];
    String(uploadInput || "")
      .split(/\r?\n/)
      .forEach((ln) => {
        const t = ln.trim();
        if (!t) return;
        const p = normalizeImportedPhone(t.split(/[,;\t]/)[0]);
        if (p) seen.add(p);
        existingLines.push(t);
      });

    const addedLines = [];
    let skippedDup = 0;

    rows.forEach((rawRow, rIdx) => {
      const cells = (Array.isArray(rawRow) ? rawRow : [rawRow])
        .map(extractCellText)
        .filter((v) => v !== "");
      if (cells.length === 0) return;
      if (rIdx === 0 && isHeaderLikeRow(cells)) return;

      // Auto-detect which column contains the phone number
      let phoneIdx = -1;
      let phoneVal = "";
      for (let i = 0; i < cells.length; i++) {
        const cand = normalizeImportedPhone(cells[i]);
        if (cand) {
          phoneIdx = i;
          phoneVal = cand;
          break;
        }
      }
      if (!phoneVal) return;

      if (seen.has(phoneVal)) {
        skippedDup += 1;
        return;
      }
      seen.add(phoneVal);

      const nameParts = cells
        .filter((_, idx) => idx !== phoneIdx)
        .map((s) => s.replace(/,/g, " ").trim())
        .filter(Boolean);
      const fullName = nameParts.join(" ").trim();
      addedLines.push(fullName ? `${phoneVal}, ${fullName}` : phoneVal);
    });

    return { existingLines, addedLines, skippedDup };
  };

  const handleImportSpreadsheetFile = async (file) => {
    if (!file) return;
    setImportFileLoading(true);
    setImportFileStatus(null);
    try {
      const fname = String(file.name || "");
      const ext = fname.split(".").pop()?.toLowerCase() || "";
      let parsedRows = [];

      if (ext === "xlsx") {
        const ExcelJSMod = await import("exceljs");
        const ExcelJS = ExcelJSMod.default || ExcelJSMod;
        const workbook = new ExcelJS.Workbook();
        const arrayBuf = await file.arrayBuffer();
        await workbook.xlsx.load(arrayBuf);
        const sheet = workbook.worksheets[0];
        if (!sheet) {
          setImportFileStatus({ type: "error", text: "Excel dosyasında okunabilir bir çalışma sayfası bulunamadı." });
          return;
        }
        sheet.eachRow({ includeEmpty: false }, (row) => {
          const vals = [];
          row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
            vals[colNumber - 1] = extractCellText(cell.value);
          });
          parsedRows.push(vals);
        });
      } else if (ext === "csv" || ext === "txt") {
        const textContent = await file.text();
        parsedRows = textContent
          .replace(/^\uFEFF/, "")
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean)
          .map((line) => {
            const delim = line.includes(";") ? ";" : line.includes("\t") ? "\t" : ",";
            return line.split(delim).map((p) => p.replace(/^"|"$/g, "").trim());
          });
      } else {
        setImportFileStatus({
          type: "error",
          text: "Lütfen .xlsx (Excel), .csv veya .txt formatında bir dosya seçin."
        });
        return;
      }

      const { existingLines, addedLines, skippedDup } = parseRowsToUploadLines(parsedRows);
      if (addedLines.length === 0) {
        setImportFileStatus({
          type: "error",
          text: skippedDup > 0
            ? `Dosyadaki tüm numaralar (${skippedDup}) zaten listede mevcut.`
            : "Dosyada geçerli telefon numarası bulunamadı."
        });
        return;
      }

      const combined = [...existingLines, ...addedLines].join("\n");
      setUploadInput(combined);
      setImportFileStatus({
        type: "success",
        text: `${fname}: ${addedLines.length} numara aktarıldı${skippedDup > 0 ? ` (${skippedDup} tekrar atlandı)` : ""}.`
      });
    } catch (err) {
      console.error("[Dialer] Excel/CSV import error:", err);
      setImportFileStatus({
        type: "error",
        text: "Dosya okunamadı. Eski .xls dosyası ise Excel'de .xlsx veya .csv olarak kaydedip yükleyin."
      });
    } finally {
      setImportFileLoading(false);
      if (excelFileInputRef.current) excelFileInputRef.current.value = "";
    }
  };

  const handleDownloadSampleExcel = async () => {
    try {
      const ExcelJSMod = await import("exceljs");
      const ExcelJS = ExcelJSMod.default || ExcelJSMod;
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("Arama Listesi");
      ws.columns = [
        { header: "Telefon Numarası", key: "phone", width: 22 },
        { header: "Müşteri Adı Soyadı", key: "name", width: 28 },
      ];
      ws.getRow(1).font = { bold: true };
      ws.addRow({ phone: "05321002030", name: "Ahmet Yılmaz" });
      ws.addRow({ phone: "05332003040", name: "Mehmet Demir" });
      ws.addRow({ phone: "05553004050", name: "Ayşe Kaya" });
      const buf = await wb.xlsx.writeBuffer();
      const blob = new Blob([buf], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "nornia_dialer_ornek_liste.xlsx";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("[Dialer] Sample Excel download error:", err);
    }
  };

  // Upload List to Campaign
  const handleUploadList = async (e) => {
    e.preventDefault();
    if (!uploadInput.trim() || !selectedCampaignId) return;
    try {
      const res = await tenantFetch(`${API_BASE}/api/settings/dialer/campaigns/${selectedCampaignId}/upload-list`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ numbers: uploadInput })
      });
      if (res.ok) {
        const data = await res.json();
        setUploadSuccess(true);
        setUploadMessage(data.message);
        setUploadInput("");
        setImportFileStatus(null);
        if (data.campaigns) setCampaigns(data.campaigns);
        setShowUploadModal(false);
        setTimeout(() => setUploadSuccess(false), 4000);
      }
    } catch (err) {
      console.error("[Dialer] Upload error:", err);
    }
  };

  const selectedCampaign = campaigns.find(c => c.id === selectedCampaignId) || campaigns[0];

  const filteredCampaigns = campaigns.filter(c =>
    String(c.name || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="flex flex-col gap-6 text-slate-800 dark:text-slate-100 w-full">
      
      {/* Title & Actions Header Card */}
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className={`p-2.5 ${lightBg} ${text} rounded-xl`}>
            <PhoneCall size={20} />
          </div>
          <div>
            <h3 className="font-bold text-sm text-slate-800 dark:text-white uppercase tracking-wider">DIŞ ARAMA (OUTBOUND DIALER) KAMPANYALARI</h3>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 font-medium">
              Otomatik dış arama kampanyalarının oluşturulması, mod yönetimi, liste yükleme ve canlı takibi.
            </p>
          </div>
        </div>

        {/* Search + Unified Red Plus Button */}
        <div className="flex items-center gap-2.5">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Kampanya Ara..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`w-48 text-xs pl-8 pr-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring} transition-all`}
            />
          </div>

          <button
            onClick={() => guardQuota(() => handleOpenCreateModal(), { currentCount: campaigns.length })}
            className="bg-primary hover:bg-primary/90 text-white rounded-xl h-8 w-8 flex items-center justify-center shrink-0 shadow-md shadow-primary/20 transition-colors"
            title="Yeni Dış Arama Kampanyası Ekle"
          >
            <Plus size={16} />
          </button>
        </div>
      </div>

      {uploadSuccess && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/40 rounded-xl text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-2 animate-in fade-in duration-200">
          <CheckCircle size={14} />
          <span>{uploadMessage}</span>
        </div>
      )}

      {/* Campaigns Table List (Row View matching Users) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm overflow-hidden">
        {filteredCampaigns.length === 0 ? (
          <div className="p-12 text-center">
            <AlertCircle size={36} className="mx-auto text-slate-400 mb-2" />
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">Henüz kaydedilmiş bir dış arama kampanyası bulunmuyor.</p>
            <button
              onClick={() => guardQuota(() => handleOpenCreateModal(), { currentCount: campaigns.length })}
              className="mt-3 px-4 py-2 bg-primary hover:bg-primary/90 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <Plus size={14} /> Yeni Kampanya Oluştur
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Durum</th>
                  <th className="py-3 px-4">Kampanya Adı</th>
                  <th className="py-3 px-4">Mod / Hat</th>
                  <th className="py-3 px-4">Hedef Yönlendirme</th>
                  <th className="py-3 px-4">İlerleme</th>
                  <th className="py-3 px-4 text-right">İşlemler</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
                {(() => {
                  const safeCmpPage = Math.min(listPage, Math.max(1, Math.ceil(filteredCampaigns.length / listPageSize)));
                  const pagedCampaigns = filteredCampaigns.slice((safeCmpPage - 1) * listPageSize, safeCmpPage * listPageSize);
                  return pagedCampaigns.map((c) => {
                  const records = c.records || [];
                  const total = records.length;
                  const answered = records.filter(r => r.status === "Answered").length;
                  const pending = records.filter(r => r.status === "Pending").length;
                  const progressPct = total > 0 ? Math.round(((total - pending) / total) * 100) : 0;
                  const trunkObj = trunks.find(t => t.id === c.outbound_trunk_id);

                  return (
                    <tr
                      key={c.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-850/40 transition-colors"
                    >
                      {/* Status */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 ${
                          c.status === "running"
                            ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/50"
                            : "bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800/50"
                        }`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${c.status === "running" ? "bg-emerald-500 animate-pulse" : "bg-amber-500"}`} />
                          {c.status === "running" ? "ÇALIŞIYOR" : "DURDURULDU"}
                        </span>
                      </td>

                      {/* Campaign Name */}
                      <td className="py-3.5 px-4 whitespace-nowrap font-bold text-slate-800 dark:text-white">
                        <button
                          type="button"
                          onClick={() => setDashboardCampaignId(c.id)}
                          className="text-left hover:underline inline-flex items-center gap-1.5 cursor-pointer"
                          title="Kampanya Canlı Trafik Panosunu Aç"
                        >
                          <span>{c.name}</span>
                        </button>
                      </td>

                      {/* Mode & Trunk */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 uppercase">
                          {c.dial_mode} DIALER
                        </div>
                        <div className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">
                          {trunkObj ? trunkObj.trunk_name : `Hat #${c.outbound_trunk_id}`} ({c.concurrent_calls} Eşzamanlı)
                        </div>
                      </td>

                      {/* Route Destination */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-md text-[10px] font-bold uppercase mr-1.5">
                          {getDestinationTypeLabel(c.route_destination_type)}
                        </span>
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                          {getDestinationDisplayLabel(c.route_destination_type, c.route_destination)}
                        </span>
                      </td>

                      {/* Progress Bar & Stats */}
                      <td className="py-3.5 px-4 min-w-[200px]">
                        <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                          <span>%{progressPct} ({total - pending}/{total})</span>
                          <span className="text-[9px] font-normal text-slate-400">Yanıtlanan: {answered}</span>
                        </div>
                        <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                          <div
                            className={`${bg} h-full transition-all duration-300 rounded-full`}
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setDashboardCampaignId(c.id)}
                            className={`p-1.5 ${lightBg} ${text} hover:opacity-90 rounded-lg transition-colors inline-flex items-center justify-center cursor-pointer`}
                            title="Kampanya Canlı Panosu (Real-Time Trafik)"
                          >
                            <Activity size={14} />
                          </button>

                          {c.status === "running" ? (
                            <button
                              onClick={() => handleControlCampaign(c.id, "pause")}
                              className="p-1.5 bg-amber-50 dark:bg-amber-950/30 text-amber-600 hover:bg-amber-100 rounded-lg transition-colors"
                              title="Kampanyayı Durdur"
                            >
                              <Pause size={14} />
                            </button>
                          ) : (
                            <button
                              onClick={() => handleControlCampaign(c.id, "start")}
                              className="p-1.5 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 hover:bg-emerald-100 rounded-lg transition-colors"
                              title="Kampanyayı Başlat"
                            >
                              <Play size={14} />
                            </button>
                          )}

                          <button
                            onClick={() => handleControlCampaign(c.id, "reset")}
                            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg transition-colors"
                            title="İlerlemeyi Sıfırla"
                          >
                            <RotateCcw size={14} />
                          </button>

                          <button
                            onClick={() => {
                              setSelectedCampaignId(c.id);
                              setShowUploadModal(true);
                            }}
                            className="p-1.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 rounded-lg transition-colors"
                            title="Numara Listesi Yükle"
                          >
                            <Upload size={14} />
                          </button>

                          <button
                            onClick={() => handleOpenEditModal(c)}
                            className="p-1.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 rounded-lg transition-colors"
                            title="Kampanya Ayarlarını Düzenle"
                          >
                            <Edit2 size={14} />
                          </button>

                          <button
                            onClick={() => setDeleteConfirm({ show: true, id: c.id })}
                            className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg transition-colors"
                            title="Kampanyayı Sil"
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
            <TablePagination
              currentPage={Math.min(listPage, Math.max(1, Math.ceil(filteredCampaigns.length / listPageSize)))}
              totalItems={filteredCampaigns.length}
              pageSize={listPageSize}
              onPageChange={setListPage}
              onPageSizeChange={(sz) => {
                setListPageSize(sz);
                setListPage(1);
              }}
              pageSizeOptions={[10, 25, 50, 100]}
              itemLabel="kampanya"
            />
          </div>
        )}
      </div>

      {/* Add / Edit Campaign Modal */}
      {showCampaignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 w-full max-w-2xl rounded-2xl shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between p-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
              <h3 className="font-bold text-sm text-slate-800 dark:text-white uppercase tracking-wider">
                {editingId ? "DIŞ ARAMA KAMPANYASINI DÜZENLE" : "YENİ DIŞ ARAMA KAMPANYASI"}
              </h3>
              <button
                onClick={() => setShowCampaignModal(false)}
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Native Red Error Banner */}
            {campaignError && (
              <div className="mx-4 mt-3 p-3 bg-rose-50 dark:bg-rose-950/15 border border-rose-200/50 dark:border-rose-900/30 rounded-xl text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center justify-between animate-in fade-in duration-200 shrink-0">
                <div className="flex items-center gap-2">
                  <AlertTriangle size={14} className="shrink-0 text-rose-500" />
                  <span>{campaignError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setCampaignError("")}
                  className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  title="Kapat"
                >
                  <X size={16} />
                </button>
              </div>
            )}

            <form onSubmit={handleSaveCampaign} className="p-5 overflow-y-auto space-y-4">
              {/* Campaign Name */}
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Kampanya Adı</label>
                <input
                  type="text"
                  required
                  placeholder="Örn: Satış Arama Kampanyası"
                  value={formCampaign.name}
                  onChange={(e) => setFormCampaign(prev => ({ ...prev, name: e.target.value }))}
                  className={`px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                />
              </div>

              {/* Mode & Trunk */}
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider flex items-center">
                    Arama Modu
                    <InfoTooltip text="Progressive: Temsilci boştaysa arar. Predictive: Tahminleme yapar. Power: Sabit hızda arar." />
                  </label>
                  <select
                    value={formCampaign.dial_mode}
                    onChange={(e) => setFormCampaign(prev => ({ ...prev, dial_mode: e.target.value }))}
                    className={`px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                  >
                    <option value="progressive">Progressive (Temsilciye Duyarlı)</option>
                    <option value="predictive">Predictive (Yapay Zeka Tahminli)</option>
                    <option value="power">Power Dialer (Sabit Hızlı Arama)</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">
                    Arama Çıkış Hattı (Trunk)
                  </label>
                  <select
                    value={formCampaign.outbound_trunk_id}
                    onChange={(e) => setFormCampaign(prev => ({ ...prev, outbound_trunk_id: parseInt(e.target.value) || 1 }))}
                    className={`px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                  >
                    {trunks.map(t => (
                      <option key={t.id} value={t.id}>{t.trunk_name} ({t.did_number})</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Concurrent & Retries */}
              <div className="grid grid-cols-3 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Eşzamanlı Arama Limiti</label>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    value={formCampaign.concurrent_calls}
                    onChange={(e) => setFormCampaign(prev => ({ ...prev, concurrent_calls: parseInt(e.target.value) || 1 }))}
                    className={`px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Tekrar Arama Denemesi</label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    value={formCampaign.retry_count}
                    onChange={(e) => setFormCampaign(prev => ({ ...prev, retry_count: parseInt(e.target.value) || 1 }))}
                    className={`px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Tekrar Aralığı (Dakika)</label>
                  <input
                    type="number"
                    min="1"
                    max="1440"
                    value={formCampaign.retry_interval_minutes}
                    onChange={(e) => setFormCampaign(prev => ({ ...prev, retry_interval_minutes: parseInt(e.target.value) || 5 }))}
                    className={`px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                  />
                </div>
              </div>

              {/* Destination Routing */}
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Çağrı Yanıtlandığında Hedef</label>
                    <select
                      value={formCampaign.route_destination_type}
                      onChange={(e) => {
                        const nextType = e.target.value;
                        setFormCampaign(prev => ({
                          ...prev,
                          route_destination_type: nextType,
                          route_destination: getDefaultDestinationForType(nextType)
                        }));
                      }}
                      className={`px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                    >
                      <option value="ai">Yapay Zeka Asistanı</option>
                      <option value="announcement">Anons Oku &amp; Kapat</option>
                      <option value="call_flow">Arama Akışına Git</option>
                      <option value="queue">Kuyruk</option>
                      <option value="ring_group">Çalma Grubu</option>
                      <option value="extension">Temsilci Dahili Numarası</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">
                      {formCampaign.route_destination_type === "announcement"
                        ? "Çalınacak Anons"
                        : formCampaign.route_destination_type === "call_flow"
                          ? "Arama Akışı Seçimi"
                          : "Hedef Seçimi"}
                    </label>
                    {formCampaign.route_destination_type === "ai" ? (
                      <select
                        value={formCampaign.route_destination}
                        onChange={(e) => setFormCampaign(prev => ({ ...prev, route_destination: e.target.value }))}
                        className={`px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                      >
                        {aiAgents.map(a => (
                          <option key={a.id || a.name} value={a.id || a.name}>{a.name} ({a.role || 'Asistan'})</option>
                        ))}
                        {aiAgents.length === 0 && <option value="Sales_AI">Sales_AI (Satış Asistanı)</option>}
                      </select>
                    ) : formCampaign.route_destination_type === "announcement" ? (
                      <select
                        value={formCampaign.route_destination}
                        onChange={(e) => setFormCampaign(prev => ({ ...prev, route_destination: e.target.value }))}
                        className={`px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                      >
                        {announcements.length === 0 ? (
                          <option value="">Kayıtlı anons bulunamadı</option>
                        ) : (
                          announcements.map(a => (
                            <option key={a.id || a.filename || a.name} value={a.id || a.filename || a.name}>
                              {a.name || a.title || a.filename}
                            </option>
                          ))
                        )}
                      </select>
                    ) : formCampaign.route_destination_type === "call_flow" ? (
                      <select
                        value={formCampaign.route_destination}
                        onChange={(e) => setFormCampaign(prev => ({ ...prev, route_destination: e.target.value }))}
                        className={`px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                      >
                        {callFlows.length === 0 ? (
                          <option value="">Kayıtlı arama akışı bulunamadı</option>
                        ) : (
                          callFlows.map(w => (
                            <option key={w.id} value={w.id}>
                              {w.name}{w.extension ? ` (${w.extension})` : ""}
                            </option>
                          ))
                        )}
                      </select>
                    ) : formCampaign.route_destination_type === "queue" && queues.length > 0 ? (
                      <select
                        value={formCampaign.route_destination}
                        onChange={(e) => setFormCampaign(prev => ({ ...prev, route_destination: e.target.value }))}
                        className={`px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                      >
                        {queues.map(q => (
                          <option key={q.id || q.extension} value={q.extension || q.id}>
                            {q.name} ({q.extension})
                          </option>
                        ))}
                      </select>
                    ) : formCampaign.route_destination_type === "ring_group" && ringGroups.length > 0 ? (
                      <select
                        value={formCampaign.route_destination}
                        onChange={(e) => setFormCampaign(prev => ({ ...prev, route_destination: e.target.value }))}
                        className={`px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                      >
                        {ringGroups.map(rg => (
                          <option key={rg.id || rg.extension} value={rg.extension || rg.id}>
                            {rg.name} ({rg.extension})
                          </option>
                        ))}
                      </select>
                    ) : formCampaign.route_destination_type === "extension" && users.length > 0 ? (
                      <select
                        value={formCampaign.route_destination}
                        onChange={(e) => setFormCampaign(prev => ({ ...prev, route_destination: e.target.value }))}
                        className={`px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                      >
                        {users.map(u => (
                          <option key={u.id || u.extension} value={u.extension}>
                            {u.full_name} ({u.extension})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        placeholder="Örn: 1000 veya 2000"
                        value={formCampaign.route_destination}
                        onChange={(e) => setFormCampaign(prev => ({ ...prev, route_destination: e.target.value }))}
                        className={`px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                      />
                    )}
                  </div>
                </div>
                {formCampaign.route_destination_type === "announcement" && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Aranan kişi telefonu açtığında seçilen anons okunur ve çağrı otomatik olarak sonlandırılır.
                  </p>
                )}
                {formCampaign.route_destination_type === "call_flow" && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Aranan kişi telefonu açtığında çağrı seçilen görsel arama akışına (IVR / tuşlama / aktarım akışı) yönlendirilir.
                  </p>
                )}
              </div>

              {/* Working Hours */}
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Başlangıç Saati</label>
                  <input
                    type="time"
                    value={formCampaign.allowed_hours_start}
                    onChange={(e) => setFormCampaign(prev => ({ ...prev, allowed_hours_start: e.target.value }))}
                    className={`px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Bitiş Saati</label>
                  <input
                    type="time"
                    value={formCampaign.allowed_hours_end}
                    onChange={(e) => setFormCampaign(prev => ({ ...prev, allowed_hours_end: e.target.value }))}
                    className={`px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring}`}
                  />
                </div>
              </div>

              {/* AMD (Answering Machine Detection) & Voicemail Drop */}
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100">Telesekreter Algılama (AMD) & Sesli Mesaj Bırakma</div>
                    <div className="text-[10px] text-slate-500">Karşı taraf telesekreterse AI çağrısı açılmaz; opsiyonel mesaj bırakılıp kapatılır.</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFormCampaign(prev => ({ ...prev, amd_enabled: !prev.amd_enabled }))}
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${formCampaign.amd_enabled ? bg : "bg-slate-300 dark:bg-slate-700"}`}
                  >
                    <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${formCampaign.amd_enabled ? "translate-x-5" : "translate-x-0.5"}`} />
                  </button>
                </div>
                {formCampaign.amd_enabled && (
                  <input
                    type="text"
                    placeholder="Telesekretere bırakılacak mesaj (boş bırakılırsa sessizce kapatılır)..."
                    value={formCampaign.amd_voicemail_drop_text || ""}
                    onChange={(e) => setFormCampaign(prev => ({ ...prev, amd_voicemail_drop_text: e.target.value }))}
                    className={`w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:outline-none focus:ring-2 ${ring}`}
                  />
                )}
              </div>

              <div className="flex gap-3 justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCampaignModal(false)}
                  className="px-4 py-2 rounded-xl font-bold text-xs bg-rose-600 hover:bg-rose-500 text-white shadow-sm shadow-rose-500/20 transition cursor-pointer"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className={`px-4 py-2 ${bg} ${hover} text-white rounded-xl text-xs font-bold transition shadow-md shadow-rose-600/15`}
                >
                  {loading ? "Kaydediliyor..." : "Kampanyayı Kaydet"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Upload Numbers Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 w-full max-w-xl rounded-2xl shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 border border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center justify-between p-4 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-sm text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
                <Upload size={16} className={text} />
                <span>Telefon Listesi Yükle ({selectedCampaign?.name})</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowUploadModal(false);
                  setImportFileStatus(null);
                }}
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleUploadList} className="p-5 space-y-4">
              {/* Excel / CSV / TXT File Import Dropzone */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Excel (.xlsx) / CSV / TXT Dosyasından İçe Aktar
                  </label>
                  <button
                    type="button"
                    onClick={handleDownloadSampleExcel}
                    className={`inline-flex items-center gap-1 text-[11px] font-bold ${text} hover:underline cursor-pointer`}
                    title="Örnek Excel şablonunu indir"
                  >
                    <Download size={12} />
                    <span>Örnek Excel Şablonu (.xlsx)</span>
                  </button>
                </div>

                <input
                  ref={excelFileInputRef}
                  type="file"
                  accept=".xlsx,.csv,.txt"
                  className="hidden"
                  onChange={(e) => handleImportSpreadsheetFile(e.target.files?.[0])}
                />

                <div
                  onClick={() => !importFileLoading && excelFileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragOverFile(true);
                  }}
                  onDragLeave={() => setIsDragOverFile(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragOverFile(false);
                    const f = e.dataTransfer?.files?.[0];
                    if (f) handleImportSpreadsheetFile(f);
                  }}
                  className={`p-4 rounded-xl border-2 border-dashed transition-all cursor-pointer flex items-center justify-between gap-3 ${
                    isDragOverFile
                      ? `${border} ${lightBg}`
                      : "border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-950/60 hover:border-slate-300 dark:hover:border-slate-600"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-xl ${lightBg} ${text} border ${borderLight} flex items-center justify-center shrink-0`}>
                      <FileSpreadsheet size={18} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                        {importFileLoading
                          ? "Dosya okunuyor..."
                          : "Excel (.xlsx), CSV veya TXT dosyası seçin ya da buraya sürükleyin"}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Telefon ve İsim sütunları otomatik algılanır, tekrar eden numaralar ayıklanır.
                      </p>
                    </div>
                  </div>
                  <span className={`px-3 py-1.5 rounded-lg text-[11px] font-bold shrink-0 ${bg} text-white`}>
                    Dosya Seç
                  </span>
                </div>

                {importFileStatus && (
                  <div
                    className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
                      importFileStatus.type === "success"
                        ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300"
                        : "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300"
                    }`}
                  >
                    {importFileStatus.type === "success" ? <CheckCircle size={14} className="shrink-0" /> : <AlertCircle size={14} className="shrink-0" />}
                    <span>{importFileStatus.text}</span>
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Telefon Numaraları (Her satıra bir numara veya "Numara, İsim")
                  </label>
                  {uploadInput.trim() && (
                    <span className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400">
                      {uploadInput.split(/\r?\n/).filter((l) => l.trim()).length} satır hazır
                    </span>
                  )}
                </div>
                <textarea
                  rows={7}
                  required
                  placeholder={"05321002030, Ahmet Yılmaz\n05332003040, Mehmet Demir\n05553004050"}
                  value={uploadInput}
                  onChange={(e) => setUploadInput(e.target.value)}
                  className={`w-full text-xs p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring} font-mono`}
                />
              </div>

              <div className="flex gap-3 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowUploadModal(false);
                    setImportFileStatus(null);
                  }}
                  className="px-4 py-2 rounded-xl font-bold text-xs border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition cursor-pointer"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  className={`px-4 py-2 ${bg} ${hover} text-white rounded-xl text-xs font-bold transition cursor-pointer`}
                >
                  Numaraları Listeye Ekle
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={deleteConfirm.show}
        onClose={() => setDeleteConfirm({ show: false, id: null })}
        onConfirm={handleDeleteCampaign}
        title="Kampanyayı Sil"
        message="Bu Dış Arama Kampanyasını ve kampanya listesindeki tüm arama verilerini silmek istediğinize emin misiniz? Bu işlem geri alınamaz."
      />
      <LicenseQuotaModal {...quotaModalProps} />

      {/* Live Campaign Dashboard Modal */}
      {dashboardCampaignId && (
        <DialerCampaignDashboardModal
          campaignId={dashboardCampaignId}
          backendHost={backendHost}
          onClose={() => setDashboardCampaignId(null)}
          onCampaignChanged={fetchCampaigns}
        />
      )}
    </div>
  );
}
