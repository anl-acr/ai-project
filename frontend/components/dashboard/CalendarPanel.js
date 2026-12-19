import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  User,
  Phone,
  Mail,
  Clock,
  StickyNote,
  PhoneCall,
  CheckCircle2,
  Plus,
  Edit2,
  Trash2,
  X,
  Search,
  Download,
  RefreshCw,
  AlertTriangle,
  XCircle,
  Check,
  CalendarPlus
} from "lucide-react";
import { useTheme } from "../../utils/theme";
import { getApiBaseUrl, tenantFetch } from "../../utils/apiHost";
import { webphoneManager } from "../../utils/webphoneManager";
import ConfirmDeleteModal from "./ConfirmDeleteModal";
import * as XLSX from "../../utils/excelHelper";

const STATUS_META = {
  confirmed: {
    label: "Onaylandı",
    badgeCls: "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60",
    dotCls: "bg-emerald-500"
  },
  pending: {
    label: "Bekliyor",
    badgeCls: "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60",
    dotCls: "bg-amber-500"
  },
  completed: {
    label: "Tamamlandı",
    badgeCls: "bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/60",
    dotCls: "bg-sky-500"
  },
  cancelled: {
    label: "İptal Edildi",
    badgeCls: "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60",
    dotCls: "bg-rose-500"
  }
};

function getStatusMeta(status) {
  const key = String(status || "confirmed").toLowerCase();
  return STATUS_META[key] || STATUS_META.confirmed;
}

function toLocalDateStr(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function toLocalTimeStr(d) {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function formatIcsDate(dt) {
  const pad = (n) => String(n).padStart(2, "0");
  return (
    dt.getFullYear() +
    pad(dt.getMonth() + 1) +
    pad(dt.getDate()) +
    "T" +
    pad(dt.getHours()) +
    pad(dt.getMinutes()) +
    "00"
  );
}

export default function CalendarPanel({
  backendHost = "localhost:8000",
  canWrite = true,
  canDelete = true,
  onOpenCallReport = null
}) {
  const { bg, hover, text, border, ring, lightBg, lightText, borderLight } = useTheme();
  const API_BASE = getApiBaseUrl(backendHost);

  const [appointments, setAppointments] = useState([]);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  // Create / Edit Modal
  const [showModal, setShowModal] = useState(false);
  const [editingAppt, setEditingAppt] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [conflictPrompt, setConflictPrompt] = useState("");
  const [form, setForm] = useState({
    customer_name: "",
    customer_phone: "",
    customer_email: "",
    date: toLocalDateStr(new Date()),
    time: "10:00",
    status: "confirmed",
    notes: ""
  });

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState(null);

  const fetchAppointments = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg("");
    try {
      const res = await tenantFetch(`${API_BASE}/api/appointments`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setErrorMsg(err.detail || "Randevular yüklenemedi.");
      } else {
        const data = await res.json();
        if (Array.isArray(data)) {
          setAppointments(data);
        }
      }
    } catch (err) {
      console.error("[Calendar] Randevular alınamadı:", err);
      setErrorMsg("Sunucu bağlantısı kurulamadı.");
    } finally {
      setIsLoading(false);
    }
  }, [API_BASE]);

  useEffect(() => {
    fetchAppointments();
  }, [fetchAppointments]);

  const showToast = (msg) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(""), 3000);
  };

  const isSameDay = (d1, d2) =>
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate();

  const filteredAppointments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return appointments.filter((app) => {
      const st = String(app.status || "confirmed").toLowerCase();
      if (statusFilter !== "all" && st !== statusFilter) return false;
      if (!q) return true;
      return (
        String(app.customer_name || "").toLowerCase().includes(q) ||
        String(app.customer_phone || "").toLowerCase().includes(q) ||
        String(app.customer_email || "").toLowerCase().includes(q) ||
        String(app.notes || "").toLowerCase().includes(q)
      );
    });
  }, [appointments, searchQuery, statusFilter]);

  const selectedDayAppointments = useMemo(() => {
    return filteredAppointments
      .filter((app) => app.appointment_time && isSameDay(new Date(app.appointment_time), selectedDate))
      .sort((a, b) => new Date(a.appointment_time) - new Date(b.appointment_time));
  }, [filteredAppointments, selectedDate]);

  const getAppointmentsForDay = (day) => {
    const checkDate = new Date(currentDate.getFullYear(), currentDate.getMonth(), day);
    return filteredAppointments.filter(
      (app) => app.appointment_time && isSameDay(new Date(app.appointment_time), checkDate)
    );
  };

  const getDaysInMonth = (date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();
    return { firstDay: firstDay === 0 ? 6 : firstDay - 1, totalDays };
  };

  const { firstDay, totalDays } = getDaysInMonth(currentDate);

  const prevMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
  const nextMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
  const jumpToToday = () => {
    const now = new Date();
    setCurrentDate(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedDate(now);
  };

  const openCreateModal = () => {
    setEditingAppt(null);
    setFormError("");
    setConflictPrompt("");
    setForm({
      customer_name: "",
      customer_phone: "",
      customer_email: "",
      date: toLocalDateStr(selectedDate),
      time: "10:00",
      status: "confirmed",
      notes: ""
    });
    setShowModal(true);
  };

  const openEditModal = (app) => {
    const dt = app.appointment_time ? new Date(app.appointment_time) : new Date();
    setEditingAppt(app);
    setFormError("");
    setConflictPrompt("");
    setForm({
      customer_name: app.customer_name || "",
      customer_phone: app.customer_phone || "",
      customer_email: app.customer_email || "",
      date: toLocalDateStr(dt),
      time: toLocalTimeStr(dt),
      status: String(app.status || "confirmed").toLowerCase(),
      notes: app.notes || ""
    });
    setShowModal(true);
  };

  const handleSave = async (e, allowConflict = false) => {
    if (e && typeof e.preventDefault === "function") e.preventDefault();
    if (!form.customer_name.trim() || !form.customer_phone.trim()) {
      setFormError("Müşteri adı ve telefon numarası zorunludur.");
      return;
    }
    if (!form.date || !form.time) {
      setFormError("Randevu tarihi ve saati zorunludur.");
      return;
    }

    setSaving(true);
    setFormError("");
    if (!allowConflict) setConflictPrompt("");
    try {
      const payload = {
        customer_name: form.customer_name.trim(),
        customer_phone: form.customer_phone.trim(),
        customer_email: form.customer_email.trim() || null,
        appointment_time: `${form.date}T${form.time}:00`,
        status: form.status || "confirmed",
        notes: form.notes.trim() || null,
        allow_conflict: Boolean(allowConflict)
      };

      const url = editingAppt
        ? `${API_BASE}/api/appointments/${editingAppt.id}`
        : `${API_BASE}/api/appointments`;
      const method = editingAppt ? "PUT" : "POST";

      const res = await tenantFetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (res.status === 409) {
        const err = await res.json().catch(() => ({}));
        setConflictPrompt(err.detail || "Bu saatte başka bir randevu bulunuyor.");
        return;
      }

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setFormError(err.detail || "Randevu kaydedilemedi.");
        return;
      }

      setShowModal(false);
      setConflictPrompt("");
      const savedDt = new Date(`${form.date}T${form.time}:00`);
      if (!Number.isNaN(savedDt.getTime())) {
        setSelectedDate(savedDt);
        setCurrentDate(new Date(savedDt.getFullYear(), savedDt.getMonth(), 1));
      }
      await fetchAppointments();
      showToast(editingAppt ? "Randevu güncellendi." : "Yeni randevu oluşturuldu.");
    } catch {
      setFormError("Sunucuya bağlanılamadı.");
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (app, nextStatus) => {
    try {
      const res = await tenantFetch(`${API_BASE}/api/appointments/${app.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus, allow_conflict: true })
      });
      if (res.ok) {
        await fetchAppointments();
        showToast(`Randevu durumu '${getStatusMeta(nextStatus).label}' olarak güncellendi.`);
      }
    } catch {}
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await tenantFetch(`${API_BASE}/api/appointments/${deleteTarget.id}`, {
        method: "DELETE"
      });
      if (res.ok) {
        setDeleteTarget(null);
        await fetchAppointments();
        showToast("Randevu silindi.");
      }
    } catch {}
  };

  const handleCallCustomer = (phone) => {
    const clean = String(phone || "").replace(/[^\d+*#]/g, "");
    if (!clean) return;
    try {
      webphoneManager.makeCall(clean);
    } catch (e) {
      console.warn("[Calendar] Click-to-call error:", e);
    }
  };

  const handleDownloadIcs = (app) => {
    const startDt = new Date(app.appointment_time);
    if (Number.isNaN(startDt.getTime())) return;
    const endDt = new Date(startDt.getTime() + 30 * 60 * 1000);
    const esc = (s) => String(s || "").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Nornia//Randevu Takvimi//TR",
      "BEGIN:VEVENT",
      `UID:nornia-appt-${app.id}@nornia.local`,
      `DTSTAMP:${formatIcsDate(new Date())}`,
      `DTSTART:${formatIcsDate(startDt)}`,
      `DTEND:${formatIcsDate(endDt)}`,
      `SUMMARY:${esc(`Randevu: ${app.customer_name}`)}`,
      `DESCRIPTION:${esc(`Telefon: ${app.customer_phone}${app.customer_email ? ` | E-Posta: ${app.customer_email}` : ""}${app.notes ? ` | Not: ${app.notes}` : ""}`)}`,
      "END:VEVENT",
      "END:VCALENDAR"
    ].join("\r\n");

    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `randevu_${app.id}_${toLocalDateStr(startDt)}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportExcel = () => {
    const rows = filteredAppointments.map((a, idx) => {
      const dt = a.appointment_time ? new Date(a.appointment_time) : null;
      return {
        "#": idx + 1,
        "Tarih": dt ? dt.toLocaleDateString("tr-TR") : "-",
        "Saat": dt ? dt.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }) : "-",
        "Müşteri Adı": a.customer_name || "-",
        "Telefon": a.customer_phone || "-",
        "E-Posta": a.customer_email || "-",
        "Durum": getStatusMeta(a.status).label,
        "Notlar": a.notes || "",
        "Çağrı ID": a.call_id || ""
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Randevular");
    XLSX.writeFile(wb, `nornia_randevular_${toLocalDateStr(new Date())}.xlsx`);
  };

  const monthNames = [
    "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
    "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"
  ];
  const daysOfWeek = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];

  const cells = [];
  for (let i = 0; i < firstDay; i++) {
    cells.push(
      <div
        key={`empty-${i}`}
        className="min-h-[68px] bg-slate-50/50 dark:bg-slate-950/20 border border-slate-200/50 dark:border-slate-900/30 rounded-lg"
      />
    );
  }
  for (let day = 1; day <= totalDays; day++) {
    const dayDate = new Date(currentDate.getFullYear(), currentDate.getMonth(), day);
    const isSelected = isSameDay(dayDate, selectedDate);
    const isToday = isSameDay(dayDate, new Date());
    const dayApps = getAppointmentsForDay(day);
    const activeApps = dayApps.filter((a) => String(a.status || "confirmed").toLowerCase() !== "cancelled");

    cells.push(
      <button
        key={`day-${day}`}
        type="button"
        onClick={() => setSelectedDate(dayDate)}
        className={`min-h-[68px] border rounded-lg p-1.5 flex flex-col justify-between items-start transition relative group cursor-pointer ${
          isSelected
            ? `${lightBg} ${border} ring-1 ${ring} z-10`
            : isToday
            ? `bg-slate-50 dark:bg-slate-800/60 ${borderLight}`
            : "border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 bg-white dark:bg-slate-900/50"
        }`}
      >
        <span
          className={`text-xs font-semibold px-1.5 py-0.5 rounded-md ${
            isToday
              ? `${bg} text-white shadow-xs`
              : isSelected
              ? `${text} font-extrabold`
              : "text-slate-600 dark:text-slate-400"
          }`}
        >
          {day}
        </span>

        {dayApps.length > 0 && (
          <div className="flex gap-1 w-full justify-end items-center mt-1">
            <span
              className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${
                activeApps.length > 0
                  ? `${lightBg} ${text} ${borderLight}`
                  : "bg-rose-50 dark:bg-rose-950/30 text-rose-500 border-rose-200 dark:border-rose-900/40"
              }`}
            >
              {dayApps.length} Rnd
            </span>
            <span
              className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                activeApps.length > 0 ? bg : "bg-rose-400"
              }`}
            />
          </div>
        )}
      </button>
    );
  }

  return (
    <div className="w-full h-[calc(100vh-11rem)] flex flex-col gap-3 text-slate-800 dark:text-slate-100">
      {/* Alerts */}
      {(errorMsg || successMsg) && (
        <div className="shrink-0">
          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center justify-between">
              <span className="inline-flex items-center gap-2">
                <AlertTriangle size={14} /> {errorMsg}
              </span>
              <button type="button" onClick={() => setErrorMsg("")}><X size={13} /></button>
            </div>
          )}
          {successMsg && (
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 size={14} /> {successMsg}
            </div>
          )}
        </div>
      )}

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-5">
        {/* Left Side: Calendar Grid */}
        <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 flex flex-col overflow-hidden shadow-sm">
          {/* Header & Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 shrink-0">
            <div>
              <h3 className="font-extrabold text-sm tracking-wide flex items-center gap-2 text-slate-900 dark:text-white">
                <CalendarIcon className={text} size={18} />
                Randevu Takvimi
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-bold uppercase mt-0.5">
                {monthNames[currentDate.getMonth()]} {currentDate.getFullYear()} • Toplam {filteredAppointments.length} Randevu
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Search */}
              <div className="relative">
                <Search size={13} className="absolute left-2.5 top-2.5 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Müşteri veya telefon..."
                  className={`h-8 pl-8 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring} w-40 sm:w-48`}
                />
              </div>

              {/* Status Filter */}
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className={`h-8 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 ${ring}`}
              >
                <option value="all">Tüm Durumlar</option>
                <option value="confirmed">Onaylandı</option>
                <option value="pending">Bekliyor</option>
                <option value="completed">Tamamlandı</option>
                <option value="cancelled">İptal Edildi</option>
              </select>

              {/* Today Button */}
              <button
                type="button"
                onClick={jumpToToday}
                className="h-8 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 transition cursor-pointer"
              >
                Bugün
              </button>

              {/* Month Navigation */}
              <div className="flex items-center bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden h-8">
                <button
                  type="button"
                  onClick={prevMonth}
                  title="Önceki Ay"
                  className="px-2 h-full text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  <ChevronLeft size={15} />
                </button>
                <button
                  type="button"
                  onClick={nextMonth}
                  title="Sonraki Ay"
                  className="px-2 h-full text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  <ChevronRight size={15} />
                </button>
              </div>

              {/* Refresh */}
              <button
                type="button"
                onClick={fetchAppointments}
                title="Yenile"
                className="h-8 w-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 transition cursor-pointer"
              >
                <RefreshCw size={14} className={isLoading ? "animate-spin" : ""} />
              </button>

              {/* Export Excel */}
              <button
                type="button"
                onClick={handleExportExcel}
                title="Randevuları Excel Olarak İndir"
                className="h-8 w-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 transition cursor-pointer"
              >
                <Download size={14} />
              </button>

              {/* Unified Add Button (+) */}
              {canWrite && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  title="Yeni Randevu Ekle"
                  className={`${bg} ${hover} text-white rounded-xl h-8 w-8 flex items-center justify-center shrink-0 shadow-sm transition-all cursor-pointer`}
                >
                  <Plus size={16} />
                </button>
              )}
            </div>
          </div>

          {/* Days of week header */}
          <div className="grid grid-cols-7 text-center gap-1.5 mb-1.5 shrink-0">
            {daysOfWeek.map((day) => (
              <div
                key={day}
                className="text-[10px] font-bold text-slate-500 uppercase tracking-wider py-1.5 bg-slate-50 dark:bg-slate-950/40 rounded-lg"
              >
                {day}
              </div>
            ))}
          </div>

          {/* Calendar days cells grid */}
          <div className="grid grid-cols-7 gap-1.5 flex-1 overflow-y-auto min-h-0 bg-slate-50/40 dark:bg-slate-950/20 p-1.5 rounded-xl border border-slate-200/70 dark:border-slate-800 scrollbar-thin">
            {cells}
          </div>
        </div>

        {/* Right Side: Selected Day Appointment List */}
        <div className="w-full lg:w-96 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl flex flex-col overflow-hidden shrink-0 shadow-sm min-h-[320px]">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 flex items-center justify-between gap-2 shrink-0">
            <div>
              <h4 className="font-bold text-[10px] tracking-wider text-slate-400 dark:text-slate-500 uppercase">
                Seçili Gün Randevuları ({selectedDayAppointments.length})
              </h4>
              <p className={`text-xs font-extrabold ${text} mt-0.5`}>
                {selectedDate.toLocaleDateString("tr-TR", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                  weekday: "long"
                })}
              </p>
            </div>
            {canWrite && (
              <button
                type="button"
                onClick={openCreateModal}
                title="Bu Güne Yeni Randevu Ekle"
                className={`${bg} ${hover} text-white rounded-xl h-8 w-8 flex items-center justify-center shrink-0 shadow-sm transition-all cursor-pointer`}
              >
                <Plus size={16} />
              </button>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 scrollbar-thin">
            {isLoading ? (
              <div className="text-center py-10 text-xs text-slate-400 dark:text-slate-500 animate-pulse font-semibold">
                Randevular yükleniyor...
              </div>
            ) : selectedDayAppointments.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-slate-400 dark:text-slate-500 text-center">
                <CheckCircle2 size={32} className="text-slate-300 dark:text-slate-700 mb-2" />
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">Randevu Bulunmuyor</p>
                <p className="text-[11px] mt-1 font-medium">
                  Bu tarih için planlanmış randevu kaydı yok.
                </p>
              </div>
            ) : (
              selectedDayAppointments.map((app) => {
                const st = getStatusMeta(app.status);
                const normStatus = String(app.status || "confirmed").toLowerCase();
                return (
                  <div
                    key={app.id}
                    className={`bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 space-y-2.5 hover:${borderLight} transition shadow-2xs`}
                  >
                    {/* Time & Status header */}
                    <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 dark:border-slate-800 pb-2">
                      <div className={`flex items-center gap-1.5 text-xs ${text} font-extrabold font-mono`}>
                        <Clock size={12} />
                        <span>
                          {new Date(app.appointment_time).toLocaleTimeString("tr-TR", {
                            hour: "2-digit",
                            minute: "2-digit"
                          })}
                        </span>
                      </div>
                      <span className={`text-[9px] font-extrabold border px-2 py-0.5 rounded-full uppercase tracking-wide ${st.badgeCls}`}>
                        {st.label}
                      </span>
                    </div>

                    {/* Customer info fields */}
                    <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 font-semibold">
                      <div className="flex items-center gap-2">
                        <User size={12} className="text-slate-400 shrink-0" />
                        <span className="font-bold text-slate-900 dark:text-white truncate">{app.customer_name}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Phone size={12} className="text-slate-400 shrink-0" />
                          <span className="font-mono text-[11px] truncate">{app.customer_phone}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCallCustomer(app.customer_phone)}
                          title="Web Telefon ile Müşteriyi Ara"
                          className={`h-6 w-6 rounded-lg ${bg} ${hover} text-white flex items-center justify-center shrink-0 cursor-pointer transition`}
                        >
                          <PhoneCall size={11} />
                        </button>
                      </div>
                      {app.customer_email && (
                        <div className="flex items-center gap-2 truncate">
                          <Mail size={12} className="text-slate-400 shrink-0" />
                          <span className="truncate text-[11px]">{app.customer_email}</span>
                        </div>
                      )}
                      {app.notes && (
                        <div className="flex items-start gap-2 p-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed font-medium">
                          <StickyNote size={12} className="text-slate-400 mt-0.5 shrink-0" />
                          <p className="leading-normal">{app.notes}</p>
                        </div>
                      )}
                    </div>

                    {/* Action Bar */}
                    <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                      <div className="flex items-center gap-1">
                        {canWrite && normStatus !== "completed" && (
                          <button
                            type="button"
                            onClick={() => handleQuickStatus(app, "completed")}
                            title="Tamamlandı Olarak İşaretle"
                            className="p-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 hover:bg-sky-100 dark:hover:bg-sky-900/50 transition cursor-pointer"
                          >
                            <Check size={12} />
                          </button>
                        )}
                        {canWrite && normStatus !== "cancelled" && (
                          <button
                            type="button"
                            onClick={() => handleQuickStatus(app, "cancelled")}
                            title="Randevuyu İptal Et"
                            className="p-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition cursor-pointer"
                          >
                            <XCircle size={12} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDownloadIcs(app)}
                          title="Takvime Ekle (.ics İndir — Outlook / Google / Apple)"
                          className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white transition cursor-pointer"
                        >
                          <CalendarPlus size={12} />
                        </button>
                        {app.call_id && onOpenCallReport && (
                          <button
                            type="button"
                            onClick={() => onOpenCallReport(app.call_id)}
                            title={`İlgili Çağrı Raporunu Aç (${app.call_id.slice(0, 8)}...)`}
                            className={`px-2 py-1 rounded-lg ${lightBg} ${text} text-[10px] font-bold inline-flex items-center gap-1 hover:opacity-90 transition cursor-pointer`}
                          >
                            <PhoneCall size={10} /> Çağrı
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => openEditModal(app)}
                            title="Randevuyu Düzenle"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 transition cursor-pointer"
                          >
                            <Edit2 size={12} />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(app)}
                            title="Randevuyu Sil"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Create / Edit Appointment Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 animate-in fade-in duration-150"
          onClick={() => setShowModal(false)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <CalendarIcon size={16} className={text} />
                {editingAppt ? "Randevu Düzenle" : "Yeni Randevu Ekle"}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="h-7 w-7 rounded-full border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-rose-600 flex items-center justify-center cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>

            <form onSubmit={(e) => handleSave(e, false)} className="p-5 space-y-3.5 text-xs">
              {formError && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold flex items-center gap-2">
                  <AlertTriangle size={14} className="shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {conflictPrompt && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 space-y-2">
                  <div className="font-bold flex items-start gap-2">
                    <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                    <span>{conflictPrompt}</span>
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSave(null, true)}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] cursor-pointer"
                  >
                    Çakışmaya Rağmen Kaydet
                  </button>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Müşteri Adı Soyadı *
                </label>
                <input
                  type="text"
                  required
                  value={form.customer_name}
                  onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                  placeholder="Örn: Ahmet Yılmaz"
                  className={`w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Telefon Numarası *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.customer_phone}
                    onChange={(e) => setForm({ ...form, customer_phone: e.target.value })}
                    placeholder="0532 000 00 00"
                    className={`w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 ${ring}`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    E-Posta (Opsiyonel)
                  </label>
                  <input
                    type="email"
                    value={form.customer_email}
                    onChange={(e) => setForm({ ...form, customer_email: e.target.value })}
                    placeholder="ornek@firma.com"
                    className={`w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Tarih *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className={`w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Saat *
                  </label>
                  <input
                    type="time"
                    required
                    value={form.time}
                    onChange={(e) => setForm({ ...form, time: e.target.value })}
                    className={`w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Durum
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className={`w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                  >
                    <option value="confirmed">Onaylandı</option>
                    <option value="pending">Bekliyor</option>
                    <option value="completed">Tamamlandı</option>
                    <option value="cancelled">İptal Edildi</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Randevu Notu
                </label>
                <textarea
                  rows={3}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Görüşme konusu, talep veya özel not..."
                  className={`w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${ring}`}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className={`px-5 py-2 rounded-xl ${bg} ${hover} text-white font-bold shadow-sm cursor-pointer disabled:opacity-50`}
                >
                  {saving ? "Kaydediliyor..." : editingAppt ? "Güncelle" : "Kaydet"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Custom Delete Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Randevuyu Sil"
        message={
          deleteTarget
            ? `'${deleteTarget.customer_name}' adına kayıtlı randevuyu silmek istediğinize emin misiniz?`
            : "Bu randevuyu silmek istediğinize emin misiniz?"
        }
      />
    </div>
  );
}
