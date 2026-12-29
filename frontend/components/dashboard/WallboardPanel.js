import React, { useState, useEffect, useRef } from "react";
import {
  Monitor,
  Users,
  PhoneCall,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Volume2,
  ShieldCheck,
  Headphones,
  Mic,
  Bot,
  Send,
  X,
  LayoutGrid,
  Sparkles,
  RotateCcw,
  GripVertical,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Trophy,
  Coffee,
  PhoneMissed,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneForwarded,
  ArrowUpRight,
  ArrowDownLeft,
  Loader2,
  Timer,
  Search,
  AlertTriangle,
  Layers,
  Palette,
  Shield,
  Megaphone,
  Shuffle,
  LogOut,
  Play,
  List,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  Activity,
  BarChart3
} from "lucide-react";
import { useTheme } from "../../utils/theme";
import { AnimatedNumber, AnimatedMetricText } from "../../utils/uiMotion";
import AgentQualityDrawer from "../supervisor/AgentQualityDrawer";
import WallboardChartsMode from "./WallboardChartsMode";
import {
  QueueRebalanceModal,
  SupervisorBroadcastModal,
  LiveScreenWatchModal,
} from "../supervisor/SupervisorModals";

export const DEFAULT_STATUS_COLORS = {
  available: "#10b981", // Yeşil (Login / Müsait)
  busy: "#ef4444",      // Kırmızı (Meşgul / Görüşmede)
  break: "#eab308",     // Sarı (Molada - Genel Varsayılan)
  autoBreak: "#334155", // Antrasit / Siyah (Otomatik Mola - Çağrı Kaçırma / Kopma)
  breakColors: {}       // Mola bazlı kişisel renk tercihleri: { [breakId_or_breakName]: "#..." }
};

export const COLOR_SWATCHES = [
  { hex: "#10b981", label: "Yeşil" },
  { hex: "#ef4444", label: "Kırmızı" },
  { hex: "#eab308", label: "Sarı" },
  { hex: "#f97316", label: "Turuncu" },
  { hex: "#3b82f6", label: "Mavi" },
  { hex: "#a855f7", label: "Mor" },
  { hex: "#334155", label: "Antrasit" },
  { hex: "#06b6d4", label: "Turkuaz" },
  { hex: "#e11d48", label: "Gül" },
  { hex: "#6366f1", label: "İndigo" },
  { hex: "#ec4899", label: "Pembe" },
  { hex: "#0f172a", label: "Siyah" }
];

export function isAutoBreakState(state) {
  if (!state || state.status !== "Molada") return false;
  if (state.isAutoBreak) return true;
  const bt = String(state.breakType || "").trim().toLowerCase();
  return (
    bt.startsWith("otomatik mola") ||
    bt.startsWith("auto_pause") ||
    bt.startsWith("auto pause") ||
    bt.includes("çağrı kaçırma") ||
    bt.includes("bağlantı koptu")
  );
}

export function hexToRgba(hex, alpha = 1) {
  const clean = String(hex || "#10b981").replace("#", "").trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) || 16;
    const g = parseInt(clean[1] + clean[1], 16) || 185;
    const b = parseInt(clean[2] + clean[2], 16) || 129;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  if (isNaN(r) || isNaN(g) || isNaN(b)) {
    return `rgba(16, 185, 129, ${alpha})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function resolveAgentStatusHex(state, statusColors = DEFAULT_STATUS_COLORS) {
  const colors = statusColors || DEFAULT_STATUS_COLORS;
  const st = state?.status || "Müsait";
  if (st === "Görüşmede" || st === "Meşgul") {
    return colors.busy || DEFAULT_STATUS_COLORS.busy;
  }
  if (st === "ACW / İşlemde") {
    return "#8b5cf6";
  }
  if (st === "Molada") {
    if (isAutoBreakState(state)) {
      return colors.autoBreak || DEFAULT_STATUS_COLORS.autoBreak;
    }
    const bcMap = colors.breakColors || {};
    const bIdKey = state?.breakId != null ? String(state.breakId) : "";
    const bNameKey = state?.breakType ? String(state.breakType).trim() : "";
    if (bIdKey && bcMap[bIdKey]) return bcMap[bIdKey];
    if (bNameKey && bcMap[bNameKey]) return bcMap[bNameKey];
    return colors.break || DEFAULT_STATUS_COLORS.break;
  }
  return colors.available || DEFAULT_STATUS_COLORS.available;
}

export const DEFAULT_KPI_CARDS = [
  { id: "queue_waiting", label: "Sırada Bekleyen", unit: "Kişi", enabled: true },
  { id: "ai_resolved", label: "AI Başarılı Çözüm", unit: "Çağrı", enabled: true },
  { id: "service_level", label: "Servis Seviyesi", unit: "SL %", enabled: true },
  { id: "available_agents", label: "Müsait", unit: "Temsilci", enabled: true },
  { id: "busy_agents", label: "Meşgul", unit: "Görüşmede", enabled: true },
  { id: "break_agents", label: "Molada", unit: "Temsilci", enabled: true },
  { id: "missed_calls", label: "Cevapsız Çağrı", unit: "Bugün", enabled: false },
  { id: "avg_talk_time", label: "Ort. Konuşma (AHT)", unit: "Saniye", enabled: false },
  { id: "total_calls", label: "Toplam Çağrı", unit: "Bugün", enabled: false }
];

export const DEFAULT_MAIN_WIDGETS = [
  {
    id: "agents_grid",
    title: "Temsilci & AI Çağrı Meşguliyet Durumları",
    description: "Tüm insan ve AI temsilcilerin anlık meşguliyet, mola ve dinleme kartları",
    enabled: true,
    colSpan: 12
  },
  {
    id: "active_calls_table",
    title: "Canlı Aktif Görüşmeler Listesi",
    description: "Devam eden çağrıların arayan, aranan, süre ve hızlı müdahale tablosu",
    enabled: false,
    colSpan: 6
  },
  {
    id: "queues_table",
    title: "Canlı Kuyruk (ACD) Durum Tablosu",
    description: "Kuyruk bazlı temsilci dağılımı, müsaitlik ve strateji özeti",
    enabled: false,
    colSpan: 6
  },
  {
    id: "leaderboard",
    title: "Günün En'leri (Performans Sıralaması)",
    description: "Bugün en çok çağrı karşılayan temsilcilerin canlı sıralaması",
    enabled: false,
    colSpan: 6
  },
  {
    id: "break_tracker",
    title: "Canlı Mola Takip Kutusu",
    description: "Moladaki temsilciler, mola türleri ve mola süresi aşım uyarıları",
    enabled: false,
    colSpan: 6
  }
];

export const DEFAULT_THRESHOLDS = {
  maxQueueWaiters: 3,
  minServiceLevel: 80,
  serviceLevelSeconds: 20,
  maxCallDurationSec: 300,
  maxBreakDurationSec: 900
};

export const AGENT_VIEW_MODES = [
  { id: "list", label: "Satır (Liste)", desc: "Tam genişlikte tablo/satır görünümü" },
  { id: "detailed", label: "Büyük Kart", desc: "Geniş kutucuk, büyük sayaç ve çağrı özeti" },
  { id: "standard", label: "Standart", desc: "Dengeli orta boy temsilci kartları" },
  { id: "compact", label: "Kompakt", desc: "Çoklu temsilci için yoğun mini kartlar" }
];

export const AGENT_GROUP_BY_OPTIONS = [
  { id: "none", label: "Kapalı", desc: "Düz görünüm (gruplama yok)" },
  { id: "department", label: "Departman", desc: "Departmanlara göre ayrı gruplar" },
  { id: "subscriber_group", label: "Abone Grubu", desc: "Üye olunan abone gruplarına göre" },
  { id: "status", label: "Durum", desc: "Görüşmede, Müsait, Molada grupları" },
  { id: "break_status", label: "Mola Durumu", desc: "Mola türlerine ve aktiflere göre" }
];

export const DEFAULT_AGENT_CARD_FIELDS = {
  extension: true,
  status_badge: true,
  activity_detail: true,
  live_duration: true,
  login_shift: true,
  department: true,
  subscriber_group: true,
  call_stats: true,
  transfer_out: true,
  transfer_in: true,
  total_calls: true,
  break_usage: true
};

export const AGENT_CARD_FIELD_OPTIONS = [
  { id: "extension", label: "Dahili No", desc: "Temsilci dahili numarası" },
  { id: "status_badge", label: "Durum Rozeti", desc: "Müsait / Görüşmede / Molada etiketi" },
  { id: "activity_detail", label: "Aktivite / Detay", desc: "Arayan numara veya aktif mola adı" },
  { id: "live_duration", label: "Canlı Süre", desc: "Mevcut durumun anlık sayacı" },
  { id: "login_shift", label: "Login / Mesai", desc: "İlk giriş saati ve canlı toplam mesai süresi" },
  { id: "department", label: "Departman", desc: "Temsilcinin bağlı olduğu departman" },
  { id: "subscriber_group", label: "Abone Grubu", desc: "Üye olduğu abone grubu bilgisi" },
  { id: "call_stats", label: "Gelen / Giden / Yanıtsız", desc: "Günlük çağrı yönü sayaçları" },
  { id: "transfer_out", label: "Transfer Ettiği", desc: "Temsilcinin başka dahiliye aktardığı çağrı adedi" },
  { id: "transfer_in", label: "Transferden Aldığı", desc: "Temsilcinin transfer ile devraldığı çağrı adedi" },
  { id: "total_calls", label: "Toplam Çağrı", desc: "Bugün karşılanan toplam çağrı adedi" },
  { id: "break_usage", label: "Mola Kullanım Süreleri", desc: "Hangi molayı ne kadar süre kullandığı" }
];

export const DEFAULT_AGENT_LIST_COLUMNS = [
  { id: "agent", label: "Temsilci", desc: "Avatar, isim ve dahili numarası", enabled: true, minPx: 165, track: "minmax(165px, 1.5fr)" },
  { id: "department", label: "Departman", desc: "Temsilcinin bağlı olduğu departman", enabled: true, minPx: 105, track: "minmax(105px, 0.95fr)" },
  { id: "subscriber_group", label: "Abone Grubu", desc: "Üye olduğu abone grubu bilgisi", enabled: true, minPx: 105, track: "minmax(105px, 0.95fr)" },
  { id: "status", label: "Durum", desc: "Müsait / Görüşmede / Molada rozeti", enabled: true, minPx: 88, track: "minmax(88px, 0.75fr)" },
  { id: "activity", label: "Aktivite", desc: "Canlı süre ve çağrı bekliyor / arayan / mola detayı", enabled: true, minPx: 120, track: "minmax(120px, 1.1fr)" },
  { id: "login_shift", label: "Login / Mesai", desc: "Giriş saati ve canlı toplam mesai süresi", enabled: true, minPx: 112, track: "minmax(112px, 0.95fr)" },
  { id: "calls", label: "Çağrılar (G/Ç/Y)", desc: "Günlük gelen, giden ve yanıtsız çağrı adetleri", enabled: true, minPx: 138, track: "minmax(138px, 1.05fr)" },
  { id: "transfer_out", label: "Transfer Ettiği", desc: "Temsilcinin transfer ettiği çağrı adedi", enabled: true, minPx: 94, track: "minmax(94px, 0.78fr)" },
  { id: "transfer_in", label: "Transferden Aldığı", desc: "Temsilcinin transferden aldığı çağrı adedi", enabled: true, minPx: 102, track: "minmax(102px, 0.82fr)" },
  { id: "total_calls", label: "Toplam", desc: "Bugün karşılanan toplam çağrı adedi", enabled: true, minPx: 74, track: "minmax(74px, 0.6fr)" },
  { id: "actions", label: "İşlem", desc: "Süpervizör durum ve canlı dinleme butonları", enabled: true, minPx: 72, track: "72px" }
];

export function resolveEffectiveListColumns(savedColumns, systemBreaks = []) {
  const safeBreaks = Array.isArray(systemBreaks) ? systemBreaks : [];
  const breakCols = [];
  const seenBreakIds = new Set();

  safeBreaks.forEach((b) => {
    if (!b || typeof b !== "object") return;
    const bName = String(b.name || "").trim();
    if (!bName) return;
    const bIdStr = b.id != null && String(b.id).trim() !== "" ? String(b.id).trim() : bName;
    const colId = `break:${bIdStr}`;
    if (seenBreakIds.has(colId)) return;
    seenBreakIds.add(colId);
    breakCols.push({
      id: colId,
      altId: `break:${bName}`,
      breakId: b.id != null ? String(b.id) : "",
      breakName: bName,
      breakColor: b.color || "",
      label: bName,
      desc: "Günlük mola kullanım süresi",
      isBreak: true,
      enabled: true,
      minPx: 84,
      track: "minmax(84px, 0.7fr)"
    });
  });

  // Build full catalog (insert break columns before "actions" by default)
  const defaultCatalog = [];
  DEFAULT_AGENT_LIST_COLUMNS.forEach((c) => {
    if (c.id === "actions") {
      breakCols.forEach((bc) => defaultCatalog.push(bc));
    }
    defaultCatalog.push({ ...c });
  });

  if (!Array.isArray(savedColumns) || savedColumns.length === 0) {
    return defaultCatalog;
  }

  const catalogById = new Map();
  defaultCatalog.forEach((c) => {
    catalogById.set(c.id, c);
    if (c.altId) catalogById.set(c.altId, c);
  });

  const usedCanonicalIds = new Set();
  const ordered = [];

  savedColumns.forEach((sc) => {
    if (!sc || typeof sc !== "object" || !sc.id) return;
    const match = catalogById.get(String(sc.id));
    if (match && !usedCanonicalIds.has(match.id)) {
      usedCanonicalIds.add(match.id);
      ordered.push({
        ...match,
        enabled: sc.enabled !== false
      });
    }
  });

  // Append any newly discovered columns (place transfer columns right after "calls", others before "actions")
  const missingCols = defaultCatalog.filter((c) => !usedCanonicalIds.has(c.id));
  if (missingCols.length > 0) {
    const missingTransferCols = missingCols.filter((c) => c.id === "transfer_out" || c.id === "transfer_in");
    const otherMissingCols = missingCols.filter((c) => c.id !== "transfer_out" && c.id !== "transfer_in");
    if (missingTransferCols.length > 0) {
      const callsIdx = ordered.findIndex((c) => c.id === "calls");
      if (callsIdx >= 0) {
        ordered.splice(callsIdx + 1, 0, ...missingTransferCols);
      } else {
        otherMissingCols.unshift(...missingTransferCols);
      }
    }
    if (otherMissingCols.length > 0) {
      const actionsIdx = ordered.findIndex((c) => c.id === "actions");
      if (actionsIdx >= 0) {
        ordered.splice(actionsIdx, 0, ...otherMissingCols);
      } else {
        ordered.push(...otherMissingCols);
      }
    }
  }

  return ordered;
}

export function getAgentGridColsClass(density, colSpan = 12) {
  const span = Number(colSpan) || 12;
  if (density === "detailed") {
    if (span <= 4) return "grid-cols-1 gap-4";
    if (span <= 6) return "grid-cols-1 lg:grid-cols-2 gap-4";
    if (span <= 8) return "grid-cols-1 md:grid-cols-2 xl:grid-cols-2 gap-4";
    return "grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4";
  }
  if (density === "compact") {
    if (span <= 4) return "grid-cols-1 sm:grid-cols-2 gap-2.5";
    if (span <= 6) return "grid-cols-2 xl:grid-cols-3 gap-2.5";
    if (span <= 8) return "grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5";
    return "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-2.5";
  }
  // standard
  if (span <= 4) return "grid-cols-1 gap-3.5";
  if (span <= 6) return "grid-cols-1 sm:grid-cols-2 gap-3.5";
  if (span <= 8) return "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5";
  return "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5";
}

export const PRESET_TEMPLATES = {
  standard: {
    name: "Standart",
    description: "6 temel KPI kartı ve tam genişlikte orta boy Standart temsilci kartları",
    kpiCards: DEFAULT_KPI_CARDS,
    mainWidgets: DEFAULT_MAIN_WIDGETS,
    agentCardDensity: "standard",
    agentSortBy: "status"
  },
  supervisor: {
    name: "Süpervizör",
    description: "Tüm KPI sayaçları, Büyük/Detaylı Temsilci Kartları, Aktif Görüşmeler, Kuyruklar ve Mola Takibi",
    kpiCards: DEFAULT_KPI_CARDS.map((c) => ({ ...c, enabled: true })),
    mainWidgets: [
      { ...DEFAULT_MAIN_WIDGETS[0], enabled: true, colSpan: 8 },
      { ...DEFAULT_MAIN_WIDGETS[1], enabled: true, colSpan: 4 },
      { ...DEFAULT_MAIN_WIDGETS[2], enabled: true, colSpan: 4 },
      { ...DEFAULT_MAIN_WIDGETS[3], enabled: true, colSpan: 4 },
      { ...DEFAULT_MAIN_WIDGETS[4], enabled: true, colSpan: 4 }
    ],
    agentCardDensity: "detailed",
    agentSortBy: "status"
  },
  queue_focus: {
    name: "Kuyruk & Çağrı",
    description: "Kuyruk performansı, aktif çağrı tablosu ve Satır (Liste) görünümünde temsilciler",
    kpiCards: DEFAULT_KPI_CARDS.map((c) => ({
      ...c,
      enabled: ["queue_waiting", "service_level", "available_agents", "busy_agents", "missed_calls", "total_calls"].includes(c.id)
    })),
    mainWidgets: [
      { ...DEFAULT_MAIN_WIDGETS[1], enabled: true, colSpan: 6 },
      { ...DEFAULT_MAIN_WIDGETS[2], enabled: true, colSpan: 6 },
      { ...DEFAULT_MAIN_WIDGETS[0], enabled: true, colSpan: 12 },
      { ...DEFAULT_MAIN_WIDGETS[3], enabled: false, colSpan: 6 },
      { ...DEFAULT_MAIN_WIDGETS[4], enabled: false, colSpan: 6 }
    ],
    agentCardDensity: "list",
    agentSortBy: "calls_desc"
  },
  compact_dense: {
    name: "Kompakt",
    description: "Çok sayıda temsilciyi tek ekranda yoğun Mini Kompakt kartlar ve liderlik tablosuyla izleyin",
    kpiCards: DEFAULT_KPI_CARDS,
    mainWidgets: [
      { ...DEFAULT_MAIN_WIDGETS[0], enabled: true, colSpan: 8 },
      { ...DEFAULT_MAIN_WIDGETS[3], enabled: true, colSpan: 4 },
      { ...DEFAULT_MAIN_WIDGETS[1], enabled: false, colSpan: 6 },
      { ...DEFAULT_MAIN_WIDGETS[2], enabled: false, colSpan: 6 },
      { ...DEFAULT_MAIN_WIDGETS[4], enabled: false, colSpan: 6 }
    ],
    agentCardDensity: "compact",
    agentSortBy: "status"
  }
};

export function normalizeWallboardLayout(saved) {
  let kpiCards = DEFAULT_KPI_CARDS;
  let mainWidgets = DEFAULT_MAIN_WIDGETS;
  let agentCardDensity = "standard";
  let agentSortBy = "status";
  let agentGroupBy = "none";
  let agentStatusFilter = "ALL";
  let agentCardFields = { ...DEFAULT_AGENT_CARD_FIELDS };
  let agentListColumns = null;
  let thresholds = DEFAULT_THRESHOLDS;
  let statusColors = { ...DEFAULT_STATUS_COLORS, breakColors: {} };
  let activePresetKey = "standard";

  if (saved && typeof saved === "object") {
    if (Array.isArray(saved.kpiCards) && saved.kpiCards.length > 0) {
      const savedMap = new Map(saved.kpiCards.map((c) => [c.id, c]));
      const ordered = [];
      saved.kpiCards.forEach((sc) => {
        const def = DEFAULT_KPI_CARDS.find((d) => d.id === sc.id);
        if (def) ordered.push({ ...def, enabled: Boolean(sc.enabled) });
      });
      DEFAULT_KPI_CARDS.forEach((def) => {
        if (!savedMap.has(def.id)) ordered.push(def);
      });
      kpiCards = ordered;
    }

    if (Array.isArray(saved.mainWidgets) && saved.mainWidgets.length > 0) {
      const savedMap = new Map(saved.mainWidgets.map((w) => [w.id, w]));
      const ordered = [];
      saved.mainWidgets.forEach((sw) => {
        const def = DEFAULT_MAIN_WIDGETS.find((d) => d.id === sw.id);
        if (def) {
          ordered.push({
            ...def,
            enabled: Boolean(sw.enabled),
            colSpan: Number(sw.colSpan) || def.colSpan
          });
        }
      });
      DEFAULT_MAIN_WIDGETS.forEach((def) => {
        if (!savedMap.has(def.id)) ordered.push(def);
      });
      mainWidgets = ordered;
    }

    if (saved.agentCardDensity) agentCardDensity = saved.agentCardDensity;
    if (saved.agentSortBy) agentSortBy = saved.agentSortBy;
    if (
      saved.agentGroupBy &&
      AGENT_GROUP_BY_OPTIONS.some((opt) => opt.id === saved.agentGroupBy)
    ) {
      agentGroupBy = saved.agentGroupBy;
    }
    if (saved.agentStatusFilter && saved.agentStatusFilter !== "Çevrimdışı") {
      agentStatusFilter = saved.agentStatusFilter;
    }
    if (saved.agentCardFields && typeof saved.agentCardFields === "object") {
      agentCardFields = { ...DEFAULT_AGENT_CARD_FIELDS };
      Object.keys(saved.agentCardFields).forEach((k) => {
        if (
          (Object.prototype.hasOwnProperty.call(DEFAULT_AGENT_CARD_FIELDS, k) || String(k).startsWith("break:")) &&
          typeof saved.agentCardFields[k] === "boolean"
        ) {
          agentCardFields[k] = saved.agentCardFields[k];
        }
      });
    }
    if (Array.isArray(saved.agentListColumns) && saved.agentListColumns.length > 0) {
      agentListColumns = saved.agentListColumns
        .filter((c) => c && typeof c === "object" && c.id)
        .map((c) => ({ id: String(c.id), enabled: c.enabled !== false }));
    }
    if (saved.thresholds && typeof saved.thresholds === "object") {
      const mergedThr = { ...DEFAULT_THRESHOLDS, ...saved.thresholds };
      mergedThr.serviceLevelSeconds = Math.min(300, Math.max(5, Number(mergedThr.serviceLevelSeconds) || 20));
      thresholds = mergedThr;
    }
    if (saved.statusColors && typeof saved.statusColors === "object") {
      statusColors = {
        available: saved.statusColors.available || DEFAULT_STATUS_COLORS.available,
        busy: saved.statusColors.busy || DEFAULT_STATUS_COLORS.busy,
        break: saved.statusColors.break || DEFAULT_STATUS_COLORS.break,
        autoBreak: saved.statusColors.autoBreak || DEFAULT_STATUS_COLORS.autoBreak,
        breakColors:
          saved.statusColors.breakColors && typeof saved.statusColors.breakColors === "object"
            ? { ...saved.statusColors.breakColors }
            : {}
      };
    }
    if (saved.activePresetKey) activePresetKey = saved.activePresetKey;
  }

  return {
    kpiCards,
    mainWidgets,
    agentCardDensity,
    agentSortBy,
    agentGroupBy,
    agentStatusFilter,
    agentCardFields,
    agentListColumns,
    thresholds,
    statusColors,
    activePresetKey
  };
}

/**
 * WallboardStudioSettings: Rendered inside the Profile Settings Modal ("Canlı İzleme Paneli" tab)
 */
export function WallboardStudioSettings({
  backendHost = "localhost:8000",
  currentUserId = "admin",
  currentUser = null,
  deferPersist = false,
  draftLayout = null,
  onDraftLayoutChange = null
}) {
  const { bg, hover, text, border, lightBg, borderLight } = useTheme();
  const effectiveUid = String(
    currentUser?.id ||
      currentUserId ||
      (typeof window !== "undefined" ? sessionStorage.getItem("current_user_id") || localStorage.getItem("current_user_id") : null) ||
      "admin"
  );

  const initialStudioNorm = (() => {
    if (draftLayout && typeof draftLayout === "object" && Object.keys(draftLayout).length > 0) {
      return normalizeWallboardLayout(draftLayout);
    }
    if (currentUser?.wallboard_layout && typeof currentUser.wallboard_layout === "object" && Object.keys(currentUser.wallboard_layout).length > 0) {
      return normalizeWallboardLayout(currentUser.wallboard_layout);
    }
    if (typeof window !== "undefined") {
      try {
        const localRaw = localStorage.getItem(`wallboard_layout_${effectiveUid}`);
        if (localRaw) return normalizeWallboardLayout(JSON.parse(localRaw));
      } catch (e) {}
    }
    return null;
  })();

  const [customizerTab, setCustomizerTab] = useState("colors"); // 'colors' | 'widgets' | 'cards' | 'thresholds'
  const [kpiCards, setKpiCards] = useState(() => initialStudioNorm?.kpiCards || DEFAULT_KPI_CARDS);
  const [mainWidgets, setMainWidgets] = useState(() => initialStudioNorm?.mainWidgets || DEFAULT_MAIN_WIDGETS);
  const [agentCardDensity, setAgentCardDensity] = useState(() => initialStudioNorm?.agentCardDensity || "standard");
  const [agentSortBy, setAgentSortBy] = useState(() => initialStudioNorm?.agentSortBy || "status");
  const [agentGroupBy, setAgentGroupBy] = useState(() => initialStudioNorm?.agentGroupBy || "none");
  const [agentStatusFilter, setAgentStatusFilter] = useState(() => initialStudioNorm?.agentStatusFilter || "ALL");
  const [agentCardFields, setAgentCardFields] = useState(() => initialStudioNorm?.agentCardFields || { ...DEFAULT_AGENT_CARD_FIELDS });
  const [agentListColumns, setAgentListColumns] = useState(() => initialStudioNorm?.agentListColumns || null);
  const [thresholds, setThresholds] = useState(() => initialStudioNorm?.thresholds || DEFAULT_THRESHOLDS);
  const [statusColors, setStatusColors] = useState(() => initialStudioNorm?.statusColors || { ...DEFAULT_STATUS_COLORS, breakColors: {} });
  const [systemBreaks, setSystemBreaks] = useState([]);
  const [activePresetKey, setActivePresetKey] = useState(() => initialStudioNorm?.activePresetKey || "standard");
  const [draggedKpiIndex, setDraggedKpiIndex] = useState(null);
  const [draggedWidgetIndex, setDraggedWidgetIndex] = useState(null);
  const [draggedListColIndex, setDraggedListColIndex] = useState(null);

  const API_BASE = typeof window !== "undefined" ? `${window.location.protocol}//${backendHost}` : "";

  useEffect(() => {
    try {
      if (draftLayout && typeof draftLayout === "object" && Object.keys(draftLayout).length > 0) {
        const norm = normalizeWallboardLayout(draftLayout);
        setKpiCards(norm.kpiCards);
        setMainWidgets(norm.mainWidgets);
        setAgentCardDensity(norm.agentCardDensity);
        setAgentSortBy(norm.agentSortBy);
        setAgentGroupBy(norm.agentGroupBy);
        setAgentStatusFilter(norm.agentStatusFilter);
        setAgentCardFields(norm.agentCardFields);
        setAgentListColumns(norm.agentListColumns);
        setThresholds(norm.thresholds);
        setStatusColors(norm.statusColors);
        setActivePresetKey(norm.activePresetKey);
      } else {
        const localRaw = typeof window !== "undefined" ? localStorage.getItem(`wallboard_layout_${effectiveUid}`) : null;
        if (localRaw) {
          const norm = normalizeWallboardLayout(JSON.parse(localRaw));
          setKpiCards(norm.kpiCards);
          setMainWidgets(norm.mainWidgets);
          setAgentCardDensity(norm.agentCardDensity);
          setAgentSortBy(norm.agentSortBy);
          setAgentGroupBy(norm.agentGroupBy);
          setAgentStatusFilter(norm.agentStatusFilter);
          setAgentCardFields(norm.agentCardFields);
          setAgentListColumns(norm.agentListColumns);
          setThresholds(norm.thresholds);
          setStatusColors(norm.statusColors);
          setActivePresetKey(norm.activePresetKey);
        } else if (currentUser?.wallboard_layout && Object.keys(currentUser.wallboard_layout).length > 0) {
          const norm = normalizeWallboardLayout(currentUser.wallboard_layout);
          setKpiCards(norm.kpiCards);
          setMainWidgets(norm.mainWidgets);
          setAgentCardDensity(norm.agentCardDensity);
          setAgentSortBy(norm.agentSortBy);
          setAgentGroupBy(norm.agentGroupBy);
          setAgentStatusFilter(norm.agentStatusFilter);
          setAgentCardFields(norm.agentCardFields);
          setAgentListColumns(norm.agentListColumns);
          setThresholds(norm.thresholds);
          setStatusColors(norm.statusColors);
          setActivePresetKey(norm.activePresetKey);
        }
      }
    } catch (e) {}

    fetch(`${API_BASE}/api/settings/breaks`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        const list = Array.isArray(data) ? data : data?.breaks || [];
        setSystemBreaks(list);
      })
      .catch(() => {});

    if (!deferPersist) {
      fetch(`${API_BASE}/api/wallboard/layout?user_id=${encodeURIComponent(effectiveUid)}`, {
        headers: { "X-User-ID": effectiveUid }
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.layout) {
            const norm = normalizeWallboardLayout(data.layout);
            setKpiCards(norm.kpiCards);
            setMainWidgets(norm.mainWidgets);
            setAgentCardDensity(norm.agentCardDensity);
            setAgentSortBy(norm.agentSortBy);
            setAgentGroupBy(norm.agentGroupBy);
            setAgentStatusFilter(norm.agentStatusFilter);
            setAgentCardFields(norm.agentCardFields);
            setAgentListColumns(norm.agentListColumns);
            setThresholds(norm.thresholds);
            setStatusColors(norm.statusColors);
            setActivePresetKey(norm.activePresetKey);
            if (typeof window !== "undefined") {
              localStorage.setItem(`wallboard_layout_${effectiveUid}`, JSON.stringify(norm));
            }
          }
        })
        .catch(() => {});
    }
  }, [effectiveUid, API_BASE, deferPersist]);

  const syncLayout = (nextPatch = {}) => {
    const payload = {
      kpiCards: nextPatch.kpiCards ?? kpiCards,
      mainWidgets: nextPatch.mainWidgets ?? mainWidgets,
      agentCardDensity: nextPatch.agentCardDensity ?? agentCardDensity,
      agentSortBy: nextPatch.agentSortBy ?? agentSortBy,
      agentGroupBy: nextPatch.agentGroupBy ?? agentGroupBy,
      agentStatusFilter: nextPatch.agentStatusFilter ?? agentStatusFilter,
      agentCardFields: nextPatch.agentCardFields ?? agentCardFields,
      agentListColumns: "agentListColumns" in nextPatch ? nextPatch.agentListColumns : agentListColumns,
      thresholds: nextPatch.thresholds ?? thresholds,
      statusColors: nextPatch.statusColors ?? statusColors,
      activePresetKey: nextPatch.activePresetKey ?? activePresetKey
    };

    if (deferPersist) {
      onDraftLayoutChange?.(payload);
      return;
    }

    if (typeof window !== "undefined") {
      localStorage.setItem(`wallboard_layout_${effectiveUid}`, JSON.stringify(payload));
      window.dispatchEvent(new CustomEvent("wallboard-layout-updated", { detail: payload }));
    }

    fetch(`${API_BASE}/api/wallboard/layout`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-User-ID": effectiveUid
      },
      body: JSON.stringify({
        user_id: effectiveUid,
        layout: payload
      })
    }).catch(() => {});
  };

  const effectiveStudioListColumns = resolveEffectiveListColumns(agentListColumns, systemBreaks);

  const buildCardFieldsFromColumns = (cols, prevFields = DEFAULT_AGENT_CARD_FIELDS) => {
    const next = { ...DEFAULT_AGENT_CARD_FIELDS, ...(prevFields || {}) };
    let hasBreakCols = false;
    let anyBreakEnabled = false;
    cols.forEach((c) => {
      const on = c.enabled !== false;
      if (c.id === "department") next.department = on;
      else if (c.id === "subscriber_group") next.subscriber_group = on;
      else if (c.id === "status") next.status_badge = on;
      else if (c.id === "activity") {
        next.activity_detail = on;
        next.live_duration = on;
      } else if (c.id === "login_shift") next.login_shift = on;
      else if (c.id === "calls") next.call_stats = on;
      else if (c.id === "transfer_out") next.transfer_out = on;
      else if (c.id === "transfer_in") next.transfer_in = on;
      else if (c.id === "total_calls") next.total_calls = on;
      else if (c.isBreak || String(c.id).startsWith("break:")) {
        hasBreakCols = true;
        if (on) anyBreakEnabled = true;
        next[c.id] = on;
        if (c.altId) next[c.altId] = on;
      }
    });
    if (hasBreakCols) {
      next.break_usage = anyBreakEnabled;
    }
    return next;
  };

  const persistStudioListColumns = (nextCols) => {
    const compactCols = nextCols.map((c) => ({ id: c.id, enabled: c.enabled !== false }));
    const syncedFields = buildCardFieldsFromColumns(nextCols, agentCardFields);
    setAgentListColumns(compactCols);
    setAgentCardFields(syncedFields);
    syncLayout({ agentListColumns: compactCols, agentCardFields: syncedFields });
  };

  const toggleStudioListColumn = (colId) => {
    const next = effectiveStudioListColumns.map((c) =>
      c.id === colId ? { ...c, enabled: !c.enabled } : c
    );
    persistStudioListColumns(next);
  };

  const moveStudioListColumn = (index, direction) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= effectiveStudioListColumns.length) return;
    const updated = [...effectiveStudioListColumns];
    const [moved] = updated.splice(index, 1);
    updated.splice(targetIdx, 0, moved);
    persistStudioListColumns(updated);
  };

  const handleStudioListColumnDrop = (targetIdx) => {
    if (draggedListColIndex === null || draggedListColIndex === targetIdx) return;
    const updated = [...effectiveStudioListColumns];
    const [moved] = updated.splice(draggedListColIndex, 1);
    updated.splice(targetIdx, 0, moved);
    setDraggedListColIndex(null);
    persistStudioListColumns(updated);
  };

  const applyPreset = (presetKey) => {
    const preset = PRESET_TEMPLATES[presetKey];
    if (!preset) return;
    setKpiCards(preset.kpiCards);
    setMainWidgets(preset.mainWidgets);
    setAgentCardDensity(preset.agentCardDensity);
    setAgentSortBy(preset.agentSortBy);
    setActivePresetKey(presetKey);
    syncLayout({
      kpiCards: preset.kpiCards,
      mainWidgets: preset.mainWidgets,
      agentCardDensity: preset.agentCardDensity,
      agentSortBy: preset.agentSortBy,
      activePresetKey: presetKey
    });
  };

  const handleResetDefault = () => {
    const defaultColors = { ...DEFAULT_STATUS_COLORS, breakColors: {} };
    const defaultFields = { ...DEFAULT_AGENT_CARD_FIELDS };
    setThresholds(DEFAULT_THRESHOLDS);
    setStatusColors(defaultColors);
    setAgentCardFields(defaultFields);
    setAgentListColumns(null);
    const preset = PRESET_TEMPLATES.standard;
    setKpiCards(preset.kpiCards);
    setMainWidgets(preset.mainWidgets);
    setAgentCardDensity(preset.agentCardDensity);
    setAgentSortBy(preset.agentSortBy);
    setAgentGroupBy("none");
    setAgentStatusFilter("ALL");
    setActivePresetKey("standard");
    syncLayout({
      kpiCards: preset.kpiCards,
      mainWidgets: preset.mainWidgets,
      agentCardDensity: preset.agentCardDensity,
      agentSortBy: preset.agentSortBy,
      agentGroupBy: "none",
      agentStatusFilter: "ALL",
      agentCardFields: defaultFields,
      agentListColumns: null,
      thresholds: DEFAULT_THRESHOLDS,
      statusColors: defaultColors,
      activePresetKey: "standard"
    });
  };

  const toggleKpiCard = (id) => {
    const next = kpiCards.map((c) => (c.id === id ? { ...c, enabled: !c.enabled } : c));
    setKpiCards(next);
    setActivePresetKey("custom");
    syncLayout({ kpiCards: next, activePresetKey: "custom" });
  };

  const moveKpiCard = (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= kpiCards.length) return;
    const updated = [...kpiCards];
    const [moved] = updated.splice(index, 1);
    updated.splice(targetIndex, 0, moved);
    setKpiCards(updated);
    setActivePresetKey("custom");
    syncLayout({ kpiCards: updated, activePresetKey: "custom" });
  };

  const handleKpiDrop = (targetIdx) => {
    if (draggedKpiIndex === null || draggedKpiIndex === targetIdx) return;
    const updated = [...kpiCards];
    const [moved] = updated.splice(draggedKpiIndex, 1);
    updated.splice(targetIdx, 0, moved);
    setKpiCards(updated);
    setDraggedKpiIndex(null);
    setActivePresetKey("custom");
    syncLayout({ kpiCards: updated, activePresetKey: "custom" });
  };

  const toggleMainWidget = (id) => {
    const next = mainWidgets.map((w) => (w.id === id ? { ...w, enabled: !w.enabled } : w));
    setMainWidgets(next);
    setActivePresetKey("custom");
    syncLayout({ mainWidgets: next, activePresetKey: "custom" });
  };

  const setWidgetColSpan = (id, colSpan) => {
    const next = mainWidgets.map((w) => (w.id === id ? { ...w, colSpan: Number(colSpan) } : w));
    setMainWidgets(next);
    setActivePresetKey("custom");
    syncLayout({ mainWidgets: next, activePresetKey: "custom" });
  };

  const moveMainWidget = (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= mainWidgets.length) return;
    const updated = [...mainWidgets];
    const [moved] = updated.splice(index, 1);
    updated.splice(targetIndex, 0, moved);
    setMainWidgets(updated);
    setActivePresetKey("custom");
    syncLayout({ mainWidgets: updated, activePresetKey: "custom" });
  };

  const handleWidgetDrop = (targetIdx) => {
    if (draggedWidgetIndex === null || draggedWidgetIndex === targetIdx) return;
    const updated = [...mainWidgets];
    const [moved] = updated.splice(draggedWidgetIndex, 1);
    updated.splice(targetIdx, 0, moved);
    setMainWidgets(updated);
    setDraggedWidgetIndex(null);
    setActivePresetKey("custom");
    syncLayout({ mainWidgets: updated, activePresetKey: "custom" });
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Top Bar: Presets & Reset */}
      <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-950/40 border border-slate-200/70 dark:border-slate-800 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles size={15} className={text} />
              <h5 className="text-xs font-extrabold text-slate-800 dark:text-white uppercase tracking-wider">
                Temsilci İzleme Paneli (Wallboard) Görünüm Şablonları
              </h5>
            </div>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">
              Hazır şablonlardan birini seçin veya aşağıdaki sekmelerden kendi özel panelinizi oluşturun.
            </p>
          </div>

          <button
            type="button"
            onClick={handleResetDefault}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
            title="Varsayılan Standart Görünüme Dön"
          >
            <RotateCcw size={12} />
            <span>Sıfırla</span>
          </button>
        </div>

        <div className="flex items-center bg-white dark:bg-slate-900 p-1 rounded-2xl border border-slate-200 dark:border-slate-700 w-fit max-w-full overflow-x-auto">
          {[
            { key: "standard", label: "Standart" },
            { key: "supervisor", label: "Süpervizör" },
            { key: "queue_focus", label: "Kuyruk & Çağrı" },
            { key: "compact_dense", label: "Kompakt" }
          ].map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => applyPreset(p.key)}
              className={`px-3.5 py-1.5 rounded-xl text-[10px] font-extrabold transition-all whitespace-nowrap cursor-pointer ${
                activePresetKey === p.key
                  ? `${bg} text-white shadow-sm`
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {PRESET_TEMPLATES[activePresetKey]?.description && (
          <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 pt-0.5">
            <span className={`font-extrabold ${text}`}>{PRESET_TEMPLATES[activePresetKey].name}:</span>{" "}
            {PRESET_TEMPLATES[activePresetKey].description}
          </p>
        )}
      </div>

      {/* Studio Sub-tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: "colors", label: "Durum & Mola Renkleri", icon: <Palette size={13} /> },
          { id: "widgets", label: "Ana Modüller & Genişlik", icon: <LayoutGrid size={13} /> },
          { id: "cards", label: "Üst KPI Sayaç Kartları", icon: <Layers size={13} /> },
          { id: "thresholds", label: "Kart Görünümü & Alarm Eşikleri", icon: <AlertTriangle size={13} /> }
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setCustomizerTab(t.id)}
            className={`px-3.5 py-2 rounded-xl text-[11px] font-extrabold flex items-center gap-1.5 border transition-all ${
              customizerTab === t.id
                ? `${lightBg} ${text} ${borderLight}`
                : "bg-slate-50 dark:bg-slate-950 text-slate-500 border-slate-200/60 dark:border-slate-800"
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* Tab 0: Status & Break Colors Customization */}
      {customizerTab === "colors" && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h5 className="text-[11px] font-extrabold text-slate-800 dark:text-white uppercase tracking-wider">
                  Temsilci Durum Kutucuğu Renkleri
                </h5>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Canlı İzleme Panelindeki temsilci kartlarının durum renklerini kendinize göre özelleştirin (Varsayılan: Müsait Yeşil, Meşgul Kırmızı, Mola Sarı).
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const resetColors = { ...DEFAULT_STATUS_COLORS, breakColors: {} };
                  setStatusColors(resetColors);
                  syncLayout({ statusColors: resetColors });
                }}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 shrink-0"
              >
                <RotateCcw size={11} />
                <span>Varsayılan Renkler</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                {
                  key: "available",
                  title: "Login / Müsait",
                  subtitle: "Çağrı Bekleyen Temsilci",
                  badge: "MÜSAİT",
                  defaultHex: DEFAULT_STATUS_COLORS.available
                },
                {
                  key: "busy",
                  title: "Meşgul / Görüşmede",
                  subtitle: "Aktif Çağrıdaki Temsilci",
                  badge: "MEŞGUL",
                  defaultHex: DEFAULT_STATUS_COLORS.busy
                },
                {
                  key: "break",
                  title: "Molada (Genel)",
                  subtitle: "Varsayılan Mola Rengi",
                  badge: "MOLADA",
                  defaultHex: DEFAULT_STATUS_COLORS.break
                },
                {
                  key: "autoBreak",
                  title: "Otomatik Mola",
                  subtitle: "Çağrı Kaçırma / Kopma",
                  badge: "OTO MOLA",
                  defaultHex: DEFAULT_STATUS_COLORS.autoBreak
                }
              ].map((item) => {
                const currentHex = statusColors?.[item.key] || item.defaultHex;
                return (
                  <div
                    key={item.key}
                    style={{
                      backgroundColor: hexToRgba(currentHex, 0.10),
                      borderColor: hexToRgba(currentHex, 0.55)
                    }}
                    className="p-3.5 rounded-2xl border space-y-3 transition-all"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          style={{ backgroundColor: currentHex }}
                          className="w-3 h-3 rounded-full shrink-0 shadow-sm"
                        />
                        <div className="truncate">
                          <p className="text-xs font-extrabold text-slate-800 dark:text-white truncate">{item.title}</p>
                          <p className="text-[9px] font-bold text-slate-500 dark:text-slate-400 truncate">{item.subtitle}</p>
                        </div>
                      </div>
                      <span
                        style={{
                          backgroundColor: hexToRgba(currentHex, 0.18),
                          borderColor: hexToRgba(currentHex, 0.5),
                          color: currentHex
                        }}
                        className="px-2 py-0.5 rounded-lg border text-[8px] font-extrabold uppercase shrink-0"
                      >
                        {item.badge}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/50 dark:border-slate-800/50">
                      <div className="flex flex-wrap items-center gap-1">
                        {COLOR_SWATCHES.slice(0, 8).map((sw) => (
                          <button
                            key={sw.hex}
                            type="button"
                            title={sw.label}
                            onClick={() => {
                              const next = { ...statusColors, [item.key]: sw.hex };
                              setStatusColors(next);
                              syncLayout({ statusColors: next });
                            }}
                            style={{ backgroundColor: sw.hex }}
                            className={`w-4 h-4 rounded-full border transition-transform ${
                              currentHex.toLowerCase() === sw.hex.toLowerCase()
                                ? "scale-125 ring-2 ring-slate-800 dark:ring-white border-white"
                                : "border-black/10 hover:scale-110"
                            }`}
                          />
                        ))}
                      </div>

                      <label
                        title={`Renk Paletinden Özel Renk Seç (${currentHex})`}
                        className="relative inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-primary/60 cursor-pointer shrink-0 shadow-sm transition-all"
                      >
                        <Palette size={12} className={text} />
                        <span
                          className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                          style={{ backgroundColor: currentHex }}
                        />
                        <span className="text-[9px] font-extrabold text-slate-700 dark:text-slate-200">
                          Palet
                        </span>
                        <input
                          type="color"
                          value={currentHex}
                          onChange={(e) => {
                            const next = { ...statusColors, [item.key]: e.target.value };
                            setStatusColors(next);
                            syncLayout({ statusColors: next });
                          }}
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Per-Break Custom Colors */}
          <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800 space-y-3">
            <div>
              <h5 className="text-[11px] font-extrabold text-slate-800 dark:text-white uppercase tracking-wider">
                Mola Türlerine Özel Renkler
              </h5>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                Her bir mola türü için ayrı bir kutucuk rengi belirleyebilirsiniz. Özel seçim yapılmayan molalar yukarıdaki genel <strong>Molada (Sarı)</strong> rengini kullanır.
              </p>
            </div>

            {systemBreaks.length === 0 ? (
              <div className="py-4 text-center text-xs text-slate-400 italic">
                Sistemde tanımlı mola türü bulunamadı.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {systemBreaks.map((b) => {
                  const bIdStr = String(b.id ?? "");
                  const bNameStr = String(b.name || "").trim();
                  const bcMap = statusColors?.breakColors || {};
                  const customHex = (bIdStr && bcMap[bIdStr]) || (bNameStr && bcMap[bNameStr]) || "";
                  const effectiveHex = customHex || statusColors?.break || DEFAULT_STATUS_COLORS.break;

                  const handleSetBreakColor = (newHex) => {
                    const nextBreakColors = { ...(statusColors?.breakColors || {}) };
                    if (bIdStr) nextBreakColors[bIdStr] = newHex;
                    if (bNameStr) nextBreakColors[bNameStr] = newHex;
                    const next = { ...statusColors, breakColors: nextBreakColors };
                    setStatusColors(next);
                    syncLayout({ statusColors: next });
                  };

                  const handleResetBreakColor = () => {
                    const nextBreakColors = { ...(statusColors?.breakColors || {}) };
                    if (bIdStr) delete nextBreakColors[bIdStr];
                    if (bNameStr) delete nextBreakColors[bNameStr];
                    const next = { ...statusColors, breakColors: nextBreakColors };
                    setStatusColors(next);
                    syncLayout({ statusColors: next });
                  };

                  return (
                    <div
                      key={b.id || b.name}
                      style={{
                        backgroundColor: hexToRgba(effectiveHex, 0.08),
                        borderColor: hexToRgba(effectiveHex, 0.45)
                      }}
                      className="p-3 rounded-2xl border flex flex-col justify-between gap-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            style={{ backgroundColor: effectiveHex }}
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                          />
                          <span className="text-xs font-extrabold text-slate-800 dark:text-white truncate">
                            {b.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {customHex && (
                            <button
                              type="button"
                              onClick={handleResetBreakColor}
                              className="text-[9px] font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white underline"
                              title="Genel Mola Rengine Döndür"
                            >
                              Varsayılan
                            </button>
                          )}
                          <span
                            style={{
                              backgroundColor: hexToRgba(effectiveHex, 0.18),
                              borderColor: hexToRgba(effectiveHex, 0.45),
                              color: effectiveHex
                            }}
                            className="px-1.5 py-0.5 rounded-md border text-[8px] font-extrabold uppercase"
                          >
                            {customHex ? "Özel Renk" : "Genel Mola Rengi"}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/40 dark:border-slate-800/40">
                        <div className="flex flex-wrap items-center gap-1">
                          {COLOR_SWATCHES.slice(0, 8).map((sw) => (
                            <button
                              key={sw.hex}
                              type="button"
                              title={sw.label}
                              onClick={() => handleSetBreakColor(sw.hex)}
                              style={{ backgroundColor: sw.hex }}
                              className={`w-3.5 h-3.5 rounded-full border transition-transform ${
                                effectiveHex.toLowerCase() === sw.hex.toLowerCase()
                                  ? "scale-125 ring-2 ring-slate-800 dark:ring-white border-white"
                                  : "border-black/10 hover:scale-110"
                              }`}
                            />
                          ))}
                        </div>

                        <label
                          title={`${b.name} için renk paletinden özel renk seç (${effectiveHex})`}
                          className="relative inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-primary/60 cursor-pointer shrink-0 shadow-sm transition-all"
                        >
                          <Palette size={12} className={text} />
                          <span
                            className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                            style={{ backgroundColor: effectiveHex }}
                          />
                          <span className="text-[9px] font-extrabold text-slate-700 dark:text-slate-200">
                            Palet
                          </span>
                          <input
                            type="color"
                            value={effectiveHex}
                            onChange={(e) => handleSetBreakColor(e.target.value)}
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 1: Main Widgets Management */}
      {customizerTab === "widgets" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {mainWidgets.map((w, idx) => (
            <div
              key={w.id}
              draggable
              onDragStart={() => setDraggedWidgetIndex(idx)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleWidgetDrop(idx)}
              className={`p-3.5 rounded-2xl border transition-all flex flex-col justify-between gap-3 cursor-grab active:cursor-grabbing ${
                w.enabled
                  ? "bg-slate-50/70 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800"
                  : "bg-slate-50/30 dark:bg-slate-950/20 border-slate-200/40 dark:border-slate-800/40 opacity-60"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  <GripVertical size={15} className="text-slate-400 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-xs font-extrabold text-slate-800 dark:text-white">{w.title}</p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">{w.description}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleMainWidget(w.id)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold flex items-center gap-1 shrink-0 ${
                    w.enabled
                      ? "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                      : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                  }`}
                >
                  {w.enabled ? <Eye size={11} /> : <EyeOff size={11} />}
                  <span>{w.enabled ? "Açık" : "Gizli"}</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-800/60">
                <div className="flex items-center gap-1">
                  <span className="text-[9px] font-bold text-slate-400 uppercase mr-1">Genişlik:</span>
                  {[
                    { span: 4, label: "1/3" },
                    { span: 6, label: "1/2" },
                    { span: 8, label: "2/3" },
                    { span: 12, label: "Tam" }
                  ].map((sz) => (
                    <button
                      key={sz.span}
                      type="button"
                      onClick={() => setWidgetColSpan(w.id, sz.span)}
                      className={`px-2 py-0.5 rounded text-[9px] font-extrabold border ${
                        Number(w.colSpan) === sz.span
                          ? `${bg} text-white border-transparent`
                          : "bg-white dark:bg-slate-900 text-slate-500 border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      {sz.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveMainWidget(idx, -1)}
                    className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 disabled:opacity-30 hover:bg-white dark:hover:bg-slate-800"
                    title="Yukarı / Öne Taşı"
                  >
                    <ArrowUp size={12} />
                  </button>
                  <button
                    type="button"
                    disabled={idx === mainWidgets.length - 1}
                    onClick={() => moveMainWidget(idx, 1)}
                    className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 disabled:opacity-30 hover:bg-white dark:hover:bg-slate-800"
                    title="Aşağı / Arkaya Taşı"
                  >
                    <ArrowDown size={12} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab 2: KPI Cards Selection & Ordering */}
      {customizerTab === "cards" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 items-start">
          {kpiCards.map((c, idx) => {
            const isSlCard = c.id === "service_level";
            const currentSlSec = Math.min(300, Math.max(5, Number(thresholds?.serviceLevelSeconds) || 20));
            const updateSlSec = (rawVal) => {
              const clamped = Math.min(300, Math.max(5, parseInt(rawVal, 10) || 20));
              const next = { ...thresholds, serviceLevelSeconds: clamped };
              setThresholds(next);
              syncLayout({ thresholds: next });
            };
            return (
              <div
                key={c.id}
                draggable
                onDragStart={() => setDraggedKpiIndex(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleKpiDrop(idx)}
                className={`p-3 rounded-2xl border flex flex-col gap-2.5 cursor-grab active:cursor-grabbing ${
                  c.enabled
                    ? "bg-slate-50/80 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800"
                    : "bg-slate-50/30 dark:bg-slate-950/20 border-slate-200/40 dark:border-slate-800/40 opacity-60"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <GripVertical size={14} className="text-slate-400 shrink-0" />
                    <div className="truncate">
                      <p className="text-xs font-extrabold text-slate-800 dark:text-white truncate">{c.label}</p>
                      <p className="text-[9px] font-bold text-slate-400 uppercase">
                        {isSlCard ? `SL ${currentSlSec} SN • %` : c.unit}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveKpiCard(idx, -1)}
                      className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 disabled:opacity-30 cursor-pointer"
                      title="Sola Taşı"
                    >
                      <ArrowLeft size={11} />
                    </button>
                    <button
                      type="button"
                      disabled={idx === kpiCards.length - 1}
                      onClick={() => moveKpiCard(idx, 1)}
                      className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 disabled:opacity-30 cursor-pointer"
                      title="Sağa Taşı"
                    >
                      <ArrowRight size={11} />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleKpiCard(c.id)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-extrabold cursor-pointer ${
                        c.enabled
                          ? "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                          : "bg-slate-200 dark:bg-slate-800 text-slate-500"
                      }`}
                    >
                      {c.enabled ? "Açık" : "Gizli"}
                    </button>
                  </div>
                </div>

                {isSlCard && c.enabled && (
                  <div
                    draggable={false}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    className="pt-2.5 border-t border-slate-200/70 dark:border-slate-800/80 space-y-2 cursor-default"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                        SL Hedef Süresi (5–300 sn)
                      </span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min="5"
                          max="300"
                          value={thresholds?.serviceLevelSeconds ?? 20}
                          onChange={(e) => {
                            const raw = e.target.value;
                            if (raw === "") {
                              setThresholds((prev) => ({ ...prev, serviceLevelSeconds: "" }));
                              return;
                            }
                            const num = parseInt(raw, 10);
                            if (!Number.isNaN(num)) {
                              const next = { ...thresholds, serviceLevelSeconds: num };
                              setThresholds(next);
                              if (num >= 5 && num <= 300) {
                                syncLayout({ thresholds: next });
                              }
                            }
                          }}
                          onBlur={(e) => updateSlSec(e.target.value)}
                          className="w-16 px-2 py-1 text-center text-[11px] font-mono font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-white focus:outline-none focus:border-primary"
                        />
                        <span className="text-[10px] font-bold text-slate-400">sn</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {[10, 15, 20, 30, 60, 120].map((sec) => {
                        const isSel = currentSlSec === sec;
                        return (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => updateSlSec(sec)}
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                              isSel
                                ? `${bg} text-white ${border} shadow-2xs`
                                : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-primary"
                            }`}
                          >
                            SL {sec}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Tab 3: View Mode, Filter, Grouping, Sort, Thresholds & Unified Fields/Columns */}
      {customizerTab === "thresholds" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
            {/* Left Card: View Mode, Status Filter & Grouping */}
            <div className="space-y-3.5 p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800 flex flex-col justify-between">
              <div className="space-y-3.5">
                <h5 className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 uppercase">
                  Görünüm, Filtre &amp; Gruplama
                </h5>

                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold text-slate-500">Kart Boyutu / Görünüm Modu</label>
                  <div className="grid grid-cols-2 gap-2">
                    {AGENT_VIEW_MODES.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        title={d.desc}
                        onClick={() => {
                          setAgentCardDensity(d.id);
                          syncLayout({ agentCardDensity: d.id });
                        }}
                        className={`py-2 px-3 rounded-xl text-[10px] font-extrabold border flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          agentCardDensity === d.id
                            ? `${bg} text-white border-transparent shadow-sm`
                            : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300"
                        }`}
                      >
                        {d.id === "list" ? <List size={12} className="shrink-0" /> : <LayoutGrid size={12} className="shrink-0" />}
                        <span className="whitespace-nowrap">{d.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-slate-200/60 dark:border-slate-800/80">
                  <label className="block text-[10px] font-bold text-slate-500">Aktif Temsilci Durum Filtresi</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {[
                      { id: "ALL", label: "Tüm Aktifler" },
                      { id: "Müsait", label: "Müsait" },
                      { id: "Görüşmede", label: "Görüşmede" },
                      { id: "Molada", label: "Molada" }
                    ].map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          setAgentStatusFilter(st.id);
                          syncLayout({ agentStatusFilter: st.id });
                        }}
                        className={`py-1.5 px-2 rounded-xl text-[10px] font-extrabold border cursor-pointer transition-all ${
                          agentStatusFilter === st.id
                            ? `${bg} text-white border-transparent shadow-sm`
                            : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300"
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-slate-200/60 dark:border-slate-800/80">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-[10px] font-bold text-slate-500">
                      Temsilci Gruplama (Satır &amp; Kutucuk)
                    </label>
                    <span className="text-[9px] font-bold text-slate-400">
                      {agentGroupBy === "none" ? "Kapalı" : "Açık"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {AGENT_GROUP_BY_OPTIONS.map((gOpt) => {
                      const isSelected = agentGroupBy === gOpt.id;
                      return (
                        <button
                          key={gOpt.id}
                          type="button"
                          title={gOpt.desc}
                          onClick={() => {
                            setAgentGroupBy(gOpt.id);
                            syncLayout({ agentGroupBy: gOpt.id });
                          }}
                          className={`py-1.5 px-2 rounded-xl text-[10px] font-extrabold border cursor-pointer transition-all ${
                            isSelected
                              ? gOpt.id === "none"
                                ? "bg-slate-700 text-white border-transparent shadow-sm"
                                : `${bg} text-white border-transparent shadow-sm`
                              : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300"
                          }`}
                        >
                          {gOpt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Card: Default Sort & Personal Visual Alarm Thresholds */}
            <div className="space-y-3.5 p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800 flex flex-col justify-between">
              <div className="space-y-3.5">
                <h5 className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 uppercase">
                  Sıralama &amp; Görsel Alarm Eşikleri
                </h5>

                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold text-slate-500">Varsayılan Temsilci Sıralaması</label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {[
                      { id: "status", label: "Duruma Göre" },
                      { id: "calls_desc", label: "En Çok Çağrı" },
                      { id: "name", label: "İsme Göre" },
                      { id: "extension", label: "Dahili No" },
                      { id: "subscriber_group", label: "Abone Grubu" },
                      { id: "department", label: "Departman" }
                    ].map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setAgentSortBy(s.id);
                          syncLayout({ agentSortBy: s.id });
                        }}
                        className={`py-1.5 px-2 rounded-xl text-[10px] font-extrabold border cursor-pointer transition-all ${
                          agentSortBy === s.id
                            ? `${lightBg} ${text} ${borderLight}`
                            : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300"
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-200/60 dark:border-slate-800/80">
                  <label className="block text-[10px] font-bold text-slate-500">Kişisel Görsel Alarm Eşikleri</label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">
                        Sırada Bekleyen Eşiği (Kişi)
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={thresholds.maxQueueWaiters}
                        onChange={(e) => {
                          const next = { ...thresholds, maxQueueWaiters: Math.max(1, Number(e.target.value) || 1) };
                          setThresholds(next);
                          syncLayout({ thresholds: next });
                        }}
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">
                        Min. Servis Seviyesi (%)
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="100"
                        value={thresholds.minServiceLevel}
                        onChange={(e) => {
                          const next = { ...thresholds, minServiceLevel: Math.max(1, Number(e.target.value) || 80) };
                          setThresholds(next);
                          syncLayout({ thresholds: next });
                        }}
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">
                        SL Hedef Süresi (5–300 Sn)
                      </label>
                      <input
                        type="number"
                        min="5"
                        max="300"
                        value={thresholds.serviceLevelSeconds ?? 20}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw === "") {
                            setThresholds((prev) => ({ ...prev, serviceLevelSeconds: "" }));
                            return;
                          }
                          const num = parseInt(raw, 10);
                          if (!Number.isNaN(num)) {
                            const next = { ...thresholds, serviceLevelSeconds: num };
                            setThresholds(next);
                            if (num >= 5 && num <= 300) syncLayout({ thresholds: next });
                          }
                        }}
                        onBlur={(e) => {
                          const clamped = Math.min(300, Math.max(5, parseInt(e.target.value, 10) || 20));
                          const next = { ...thresholds, serviceLevelSeconds: clamped };
                          setThresholds(next);
                          syncLayout({ thresholds: next });
                        }}
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">
                        Uzun Görüşme Uyarısı (Sn)
                      </label>
                      <input
                        type="number"
                        min="30"
                        value={thresholds.maxCallDurationSec}
                        onChange={(e) => {
                          const next = { ...thresholds, maxCallDurationSec: Math.max(30, Number(e.target.value) || 300) };
                          setThresholds(next);
                          syncLayout({ thresholds: next });
                        }}
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">
                        Uzun Mola Uyarısı (Sn)
                      </label>
                      <input
                        type="number"
                        min="60"
                        value={thresholds.maxBreakDurationSec}
                        onChange={(e) => {
                          const next = { ...thresholds, maxBreakDurationSec: Math.max(60, Number(e.target.value) || 900) };
                          setThresholds(next);
                          syncLayout({ thresholds: next });
                        }}
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Unified Fields & Column Order Panel (Applies to BOTH List & Card Views) */}
          <div className="space-y-3 p-4 rounded-2xl bg-slate-50/70 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h5 className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 uppercase">
                  Gösterilecek Bilgiler &amp; Sütun Sıralaması (Satır &amp; Kutucuk)
                </h5>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Hem satır (liste) hem de kutucuk görünümlerindeki alanları ve mola türlerini tek yerden açıp kapatın; sürükleyerek veya oklarla sütun sırasını düzenleyin.
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    const allEnabled = effectiveStudioListColumns.map((c) => ({ ...c, enabled: true }));
                    persistStudioListColumns(allEnabled);
                  }}
                  className="px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Tümünü Aç
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const minimalIds = new Set(["agent", "status", "activity", "actions"]);
                    const minimalCols = effectiveStudioListColumns.map((c) => ({
                      ...c,
                      enabled: minimalIds.has(c.id)
                    }));
                    persistStudioListColumns(minimalCols);
                  }}
                  className="px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Sade Görünüm
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const defaultCols = resolveEffectiveListColumns(null, systemBreaks);
                    const defaultFields = buildCardFieldsFromColumns(defaultCols, DEFAULT_AGENT_CARD_FIELDS);
                    setAgentListColumns(null);
                    setAgentCardFields(defaultFields);
                    syncLayout({ agentListColumns: null, agentCardFields: defaultFields });
                  }}
                  className="px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw size={10} />
                  <span>Varsayılan Sıra</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {effectiveStudioListColumns.map((col, idx) => {
                const bcMap = statusColors?.breakColors || {};
                const breakHex = col.isBreak
                  ? ((col.breakId && bcMap[col.breakId]) || (col.breakName && bcMap[col.breakName]) || col.breakColor || statusColors?.break || DEFAULT_STATUS_COLORS.break)
                  : "";

                return (
                  <div
                    key={col.id}
                    draggable
                    onDragStart={() => setDraggedListColIndex(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleStudioListColumnDrop(idx)}
                    className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing transition-all ${
                      col.enabled
                        ? "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-xs"
                        : "bg-slate-100/50 dark:bg-slate-950/30 border-slate-200/50 dark:border-slate-800/50 opacity-60"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <GripVertical size={13} className="text-slate-400 shrink-0" />
                      <span className="text-[9px] font-mono font-extrabold text-slate-400 w-4 shrink-0">
                        {idx + 1}.
                      </span>
                      {col.isBreak && (
                        <span
                          style={{ backgroundColor: breakHex }}
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-extrabold text-slate-800 dark:text-white truncate">
                          {col.label}
                        </p>
                        <p className="text-[9px] font-bold text-slate-400 truncate">
                          {col.isBreak ? "Mola Türü" : col.desc}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveStudioListColumn(idx, -1)}
                        className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 disabled:opacity-30 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        title="Öne / Sola Taşı"
                      >
                        <ArrowLeft size={11} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === effectiveStudioListColumns.length - 1}
                        onClick={() => moveStudioListColumn(idx, 1)}
                        className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 disabled:opacity-30 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        title="Arkaya / Sağa Taşı"
                      >
                        <ArrowRight size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleStudioListColumn(col.id)}
                        className={`px-2 py-1 rounded-lg text-[9px] font-extrabold flex items-center gap-1 cursor-pointer transition-all ${
                          col.enabled
                            ? `${lightBg} ${text} border ${borderLight}`
                            : "bg-slate-200 dark:bg-slate-800 text-slate-500 border border-transparent"
                        }`}
                      >
                        {col.enabled ? <Eye size={10} /> : <EyeOff size={10} />}
                        <span>{col.enabled ? "Açık" : "Gizli"}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function WallboardPanel({ backendHost = "localhost:8000", currentUser: propCurrentUser = null }) {
  const { bg, hover, text, border, lightBg, borderLight } = useTheme();
  const [authorized, setAuthorized] = useState(true);
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [breaks, setBreaks] = useState([]);
  const [queues, setQueues] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [subscriberGroups, setSubscriberGroups] = useState([]);
  const [aiAgents, setAiAgents] = useState([]);
  const [activeCallsList, setActiveCallsList] = useState([]);

  // Monitor permissions & current user info
  const [currentUserExt, setCurrentUserExt] = useState("");
  const [currentUserId, setCurrentUserId] = useState(() =>
    String(
      propCurrentUser?.id ||
        (typeof window !== "undefined" ? sessionStorage.getItem("current_user_id") || localStorage.getItem("current_user_id") : null) ||
        ""
    )
  );
  const [monitorPerms, setMonitorPerms] = useState({
    listen: true,
    whisper: true,
    barge: true
  });
  const [isSupervisor, setIsSupervisor] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [supManagedUsers, setSupManagedUsers] = useState([]);
  const [supManagedQueues, setSupManagedQueues] = useState([]);

  // Dropdown & Toast states for Call Monitoring (Araya Gir / Sufle / Fısılda) & Supervisor State Control
  const [openMenuCardId, setOpenMenuCardId] = useState(null);
  const [openSupMenuCardId, setOpenSupMenuCardId] = useState(null);
  const [rebalanceAgent, setRebalanceAgent] = useState(null);
  const [broadcastModalOpen, setBroadcastModalOpen] = useState(false);
  const [canUseTvMode, setCanUseTvMode] = useState(false);
  const [tvMode, setTvMode] = useState(false);
  const [panelViewMode, setPanelViewMode] = useState(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("nornia_wallboard_view_mode");
        if (saved === "charts" || saved === "ops") return saved;
      } catch (_) {}
    }
    return "ops";
  });
  const handleChangePanelViewMode = (mode) => {
    setPanelViewMode(mode);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("nornia_wallboard_view_mode", mode);
      } catch (_) {}
    }
  };
  const wallboardTvRef = useRef(null);

  useEffect(() => {
    if (!tvMode) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setTvMode(false);
    };
    const onFs = () => {
      if (!document.fullscreenElement) setTvMode(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFs);
    };
  }, [tvMode]);
  const [watchScreenAgent, setWatchScreenAgent] = useState(null);
  const [qualityDrawerAgent, setQualityDrawerAgent] = useState(null);
  const [monitorStatus, setMonitorStatus] = useState(null);
  const [monitorLoadingId, setMonitorLoadingId] = useState(null);
  const [aiWhisperTargetCall, setAiWhisperTargetCall] = useState(null);
  const [aiWhisperInput, setAiWhisperInput] = useState("");
  const [sendingAiWhisper, setSendingAiWhisper] = useState(false);
  const menuContainerRef = useRef(null);

  // Real-time wallboard metrics
  const [queueCount, setQueueCount] = useState(0);
  const [aiResolvedCount, setAiResolvedCount] = useState(0);
  const [activeCallsCount, setActiveCallsCount] = useState(0);
  const [avgHoldTime, setAvgHoldTime] = useState(0);
  const [serviceLevel, setServiceLevel] = useState(100.0);
  const [missedCallsCount, setMissedCallsCount] = useState(0);
  const [shortAbandonedCount, setShortAbandonedCount] = useState(0);
  const [totalTodayCalls, setTotalTodayCalls] = useState(0);
  const [agentsState, setAgentsState] = useState({});

  const initialPanelNorm = (() => {
    const initUid = String(
      propCurrentUser?.id ||
        (typeof window !== "undefined" ? sessionStorage.getItem("current_user_id") || localStorage.getItem("current_user_id") : null) ||
        "admin"
    );
    if (propCurrentUser?.wallboard_layout && typeof propCurrentUser.wallboard_layout === "object" && Object.keys(propCurrentUser.wallboard_layout).length > 0) {
      return normalizeWallboardLayout(propCurrentUser.wallboard_layout);
    }
    if (typeof window !== "undefined") {
      try {
        const localRaw = localStorage.getItem(`wallboard_layout_${initUid}`);
        if (localRaw) return normalizeWallboardLayout(JSON.parse(localRaw));
      } catch (e) {}
    }
    return null;
  })();

  // Personal Layout States (Configured via Profile Settings -> Canlı İzleme Paneli tab)
  const [kpiCards, setKpiCards] = useState(() => initialPanelNorm?.kpiCards || DEFAULT_KPI_CARDS);
  const [mainWidgets, setMainWidgets] = useState(() => initialPanelNorm?.mainWidgets || DEFAULT_MAIN_WIDGETS);
  const [agentCardDensity, setAgentCardDensity] = useState(() => initialPanelNorm?.agentCardDensity || "standard");
  const [agentSortBy, setAgentSortBy] = useState(() => initialPanelNorm?.agentSortBy || "status");
  const [agentGroupBy, setAgentGroupBy] = useState(() => initialPanelNorm?.agentGroupBy || "none");
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const [agentStatusFilter, setAgentStatusFilter] = useState(() => initialPanelNorm?.agentStatusFilter || "ALL");
  const [agentCardFields, setAgentCardFields] = useState(() => initialPanelNorm?.agentCardFields || { ...DEFAULT_AGENT_CARD_FIELDS });
  const [agentListColumns, setAgentListColumns] = useState(() => initialPanelNorm?.agentListColumns || null);
  const [agentSearchQuery, setAgentSearchQuery] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [agentCallModal, setAgentCallModal] = useState(null); // { user, state, category }
  const [agentCallDetailData, setAgentCallDetailData] = useState(null);
  const [agentCallDetailLoading, setAgentCallDetailLoading] = useState(false);
  const [agentCallDetailSearch, setAgentCallDetailSearch] = useState("");
  const [playingDetailCallId, setPlayingDetailCallId] = useState(null);
  const [thresholds, setThresholds] = useState(() => initialPanelNorm?.thresholds || DEFAULT_THRESHOLDS);
  const [statusColors, setStatusColors] = useState(() => initialPanelNorm?.statusColors || { ...DEFAULT_STATUS_COLORS, breakColors: {} });

  const API_BASE = `${window.location.protocol}//${backendHost}`;

  const fetchAgentCallDetail = async (extension, category = "all") => {
    if (!extension) return;
    setAgentCallDetailLoading(true);
    try {
      const res = await fetch(
        `${API_BASE}/api/reports/agents/${encodeURIComponent(String(extension))}/calls?category=${encodeURIComponent(category)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = await res.json();
        setAgentCallDetailData(data);
      } else {
        setAgentCallDetailData({ extension: String(extension), category, counts: {}, calls: [] });
      }
    } catch (err) {
      console.error("Failed to fetch agent call details:", err);
      setAgentCallDetailData({ extension: String(extension), category, counts: {}, calls: [] });
    } finally {
      setAgentCallDetailLoading(false);
    }
  };

  const openAgentCallDetailModal = (u, state, category = "inbound") => {
    setOpenMenuCardId(null);
    setOpenSupMenuCardId(null);
    setAgentCallDetailSearch("");
    setPlayingDetailCallId(null);
    setAgentCallModal({ user: u, state, category });
    setAgentCallDetailData(null);
    fetchAgentCallDetail(u?.extension || state?.extension, category);
  };

  const handleSwitchDetailCategory = (nextCat) => {
    if (!agentCallModal) return;
    setPlayingDetailCallId(null);
    setAgentCallModal((prev) => (prev ? { ...prev, category: nextCat } : null));
    fetchAgentCallDetail(agentCallModal.user?.extension || agentCallModal.state?.extension, nextCat);
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target)) {
        setOpenMenuCardId(null);
        setOpenSupMenuCardId(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const applyLoadedLayout = (saved) => {
    const norm = normalizeWallboardLayout(saved);
    setKpiCards(norm.kpiCards);
    setMainWidgets(norm.mainWidgets);
    setAgentCardDensity(norm.agentCardDensity);
    setAgentSortBy(norm.agentSortBy);
    setAgentGroupBy(norm.agentGroupBy);
    setAgentStatusFilter(norm.agentStatusFilter);
    setAgentCardFields(norm.agentCardFields);
    setAgentListColumns(norm.agentListColumns);
    setThresholds(norm.thresholds);
    setStatusColors(norm.statusColors);
  };

  useEffect(() => {
    if (propCurrentUser?.wallboard_layout && typeof propCurrentUser.wallboard_layout === "object" && Object.keys(propCurrentUser.wallboard_layout).length > 0) {
      applyLoadedLayout(propCurrentUser.wallboard_layout);
    }
  }, [propCurrentUser?.id, propCurrentUser?.wallboard_layout]);

  useEffect(() => {
    const handleLayoutUpdated = (e) => {
      if (e?.detail) {
        applyLoadedLayout(e.detail);
      }
    };
    window.addEventListener("wallboard-layout-updated", handleLayoutUpdated);
    return () => window.removeEventListener("wallboard-layout-updated", handleLayoutUpdated);
  }, []);

  const loadUserLayout = async (uid) => {
    const effectiveUid = String(uid || "admin");
    try {
      const localRaw = typeof window !== "undefined" ? localStorage.getItem(`wallboard_layout_${effectiveUid}`) : null;
      if (localRaw) {
        applyLoadedLayout(JSON.parse(localRaw));
      } else if (propCurrentUser?.wallboard_layout && Object.keys(propCurrentUser.wallboard_layout).length > 0) {
        applyLoadedLayout(propCurrentUser.wallboard_layout);
      }
    } catch (e) {}

    try {
      const res = await fetch(`${API_BASE}/api/wallboard/layout?user_id=${encodeURIComponent(effectiveUid)}`, {
        headers: { "X-User-ID": effectiveUid }
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.layout) {
          applyLoadedLayout(data.layout);
          if (typeof window !== "undefined") {
            localStorage.setItem(`wallboard_layout_${effectiveUid}`, JSON.stringify(data.layout));
          }
        }
      }
    } catch (err) {
      console.error("Wallboard layout load error:", err);
    }
  };

  const checkAccess = async () => {
    try {
      const storedUserId =
        propCurrentUser?.id ||
        (typeof window !== "undefined" ? sessionStorage.getItem("current_user_id") || localStorage.getItem("current_user_id") : null);
      const resStatus = await fetch(`${API_BASE}/api/agent/status`, { cache: "no-store" });
      const statusData = await resStatus.json();

      const [resUsers, resRoles] = await Promise.all([
        fetch(`${API_BASE}/api/settings/users`),
        fetch(`${API_BASE}/api/settings/roles`)
      ]);
      const usersDataRaw = await resUsers.json();
      const usersList = Array.isArray(usersDataRaw) ? usersDataRaw : (usersDataRaw?.users || []);
      const rolesDataRaw = await resRoles.json();
      const rolesList = Array.isArray(rolesDataRaw) ? rolesDataRaw : (rolesDataRaw?.roles || []);

      const resolvedUid = storedUserId || (statusData.is_logged_in ? statusData.user_id : "admin");
      const uidStr = String(resolvedUid || "admin");
      setCurrentUserId(uidStr);
      loadUserLayout(uidStr);

      if (uidStr.toLowerCase() === "admin") {
        setAuthorized(true);
        setIsSupervisor(true);
        setIsSuperAdmin(true);
        setCanUseTvMode(true);
        setSupManagedUsers([]);
        setSupManagedQueues([]);
        setMonitorPerms({ listen: true, whisper: true, barge: true });
        return;
      }

      const currentUser = usersList.find(
        (u) => String(u.id) === uidStr || String(u.extension) === uidStr
      );
      if (!currentUser) {
        setAuthorized(true);
        setIsSupervisor(true);
        setIsSuperAdmin(true);
        setCanUseTvMode(true);
        setMonitorPerms({ listen: true, whisper: true, barge: true });
        return;
      }

      if (currentUser.extension) {
        setCurrentUserExt(String(currentUser.extension));
      }

      const mUsers = Array.isArray(currentUser.managed_users)
        ? currentUser.managed_users.map((x) => String(x))
        : [];
      const mQueues = Array.isArray(currentUser.managed_queues)
        ? currentUser.managed_queues.map((x) => String(x))
        : [];
      setSupManagedUsers(mUsers);
      setSupManagedQueues(mQueues);

      const currentRole = rolesList.find(
        (r) => String(r.role_code || "").toLowerCase() === String(currentUser.role || "").toLowerCase()
      );
      if (!currentRole || String(currentRole.role_code).toLowerCase() === "admin") {
        setAuthorized(true);
        setIsSupervisor(true);
        setIsSuperAdmin(true);
        setCanUseTvMode(true);
        setMonitorPerms({ listen: true, whisper: true, barge: true });
        return;
      }

      setIsSuperAdmin(false);
      const perms = Array.isArray(currentRole.permissions) ? currentRole.permissions : [];
      const hasSupPerm =
        String(currentRole.role_code || "").toLowerCase() === "supervisor" ||
        perms.some((p) => String(p || "").startsWith("supervisor"));
      setIsSupervisor(hasSupPerm);
      setCanUseTvMode(perms.includes("wallboard:tv_mode"));

      const hasAccess = hasSupPerm || perms.includes("wallboard:access") || perms.includes("wallboard");
      setAuthorized(hasAccess);

      const hasLegacyAiWhisper =
        perms.includes("ai_whisper:write") ||
        perms.includes("ai_whisper:access") ||
        perms.includes("ai_whisper");

      setMonitorPerms({
        listen: perms.includes("call_monitor:listen") || perms.includes("ai_whisper:read") || hasLegacyAiWhisper,
        whisper: perms.includes("call_monitor:whisper") || hasLegacyAiWhisper,
        barge: perms.includes("call_monitor:barge") || hasLegacyAiWhisper
      });
    } catch (err) {
      console.error("Wallboard access check failed:", err);
      setAuthorized(true);
    }
  };

  const fetchInitialData = async () => {
    try {
      const [resUsers, resRoles, resBreaks, resQueues, resAi, resDepts, resSubGroups] = await Promise.all([
        fetch(`${API_BASE}/api/settings/users`),
        fetch(`${API_BASE}/api/settings/roles`),
        fetch(`${API_BASE}/api/settings/breaks`),
        fetch(`${API_BASE}/api/settings/queues`).catch(() => null),
        fetch(`${API_BASE}/api/settings/ai-agents`).catch(() => null),
        fetch(`${API_BASE}/api/settings/departments`).catch(() => null),
        fetch(`${API_BASE}/api/settings/subscriber_groups`).catch(() => null)
      ]);
      const usersData = await resUsers.json();
      setUsers(Array.isArray(usersData) ? usersData : (usersData?.users || []));

      const rolesData = await resRoles.json();
      setRoles(Array.isArray(rolesData) ? rolesData : (rolesData?.roles || []));

      const breaksData = await resBreaks.json();
      setBreaks(Array.isArray(breaksData) ? breaksData : (breaksData?.breaks || []));

      if (resQueues && resQueues.ok) {
        const qData = await resQueues.json();
        setQueues(Array.isArray(qData) ? qData : (qData?.queues || []));
      }

      if (resAi && resAi.ok) {
        const aiData = await resAi.json();
        setAiAgents(Array.isArray(aiData) ? aiData : (aiData?.agents || []));
      }

      if (resDepts && resDepts.ok) {
        const dData = await resDepts.json();
        setDepartments(Array.isArray(dData) ? dData : (dData?.departments || []));
      }

      if (resSubGroups && resSubGroups.ok) {
        const sgData = await resSubGroups.json();
        setSubscriberGroups(Array.isArray(sgData) ? sgData : (sgData?.subscriber_groups || []));
      }
    } catch (err) {
      console.error("Wallboard initial load failed:", err);
    }
  };

  const fetchActiveCalls = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/calls/active`, { cache: "no-store" });
      const data = await res.json();
      if (Array.isArray(data)) {
        setActiveCallsList(data);
        setActiveCallsCount(data.length);
      }
    } catch (err) {
      console.error("Wallboard active calls poll error:", err);
    }
  };

  useEffect(() => {
    fetchInitialData();
    checkAccess();
    fetchActiveCalls();
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      fetchActiveCalls();
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  const effectiveSlSeconds = Math.min(300, Math.max(5, Number(thresholds?.serviceLevelSeconds) || 20));

  useEffect(() => {
    const fetchWallboardData = async () => {
      try {
        const [wbRes, agentsRes] = await Promise.all([
          fetch(`${API_BASE}/api/reports/wallboard?sl_seconds=${effectiveSlSeconds}`, { cache: "no-store" }),
          fetch(`${API_BASE}/api/reports/agents`, { cache: "no-store" })
        ]);

        if (wbRes.ok) {
          const wbData = await wbRes.json();
          setQueueCount(wbData.queueCount || 0);
          setAiResolvedCount(wbData.aiResolvedCount || 0);
          setActiveCallsCount(wbData.activeCallsCount || 0);
          setAvgHoldTime(wbData.avgHoldTime || 0);
          setServiceLevel(wbData.serviceLevel ?? 100.0);
          setMissedCallsCount(wbData.missedCallsCount || 0);
          setShortAbandonedCount(wbData.shortAbandonedCount || 0);
          setTotalTodayCalls(wbData.totalTodayCalls || 0);
        }

        if (agentsRes.ok) {
          const agentsData = await agentsRes.json();
          setAgentsState(agentsData);
        }
      } catch (err) {
        console.error("Failed to fetch wallboard data:", err);
      }
    };

    fetchWallboardData();
    const interval = setInterval(fetchWallboardData, 2000);
    return () => clearInterval(interval);
  }, [effectiveSlSeconds]);

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const getLiveDuration = (state) => {
    if (!state) return 0;
    if (state.status_since_utc) {
      const ms = nowMs - new Date(state.status_since_utc).getTime();
      if (!isNaN(ms) && ms >= 0) {
        return Math.floor(ms / 1000);
      }
    }
    return Math.max(0, Number(state.duration) || 0);
  };

  const canMonitorAny = monitorPerms.listen || monitorPerms.whisper || monitorPerms.barge;

  const handleTriggerMonitor = async ({ mode, callId, targetExt, callerNumber, label, isAiCall = false }) => {
    setOpenMenuCardId(null);
    setMonitorStatus(null);

    const modeTitles = {
      barge: "Araya Girme",
      whisper: "Sufle Verme",
      listen: "Fısıldama (Sessiz Dinleme)"
    };
    const modeTitle = modeTitles[mode] || "Canlı Dinleme";

    if (!callId && !targetExt && !callerNumber) {
      setMonitorStatus({
        type: "error",
        text: `${label || "Seçilen temsilci"} şu anda aktif bir görüşmede değil.`
      });
      setTimeout(() => setMonitorStatus(null), 4000);
      return;
    }

    const effectiveCallId = callId || "active";
    setMonitorLoadingId(`${effectiveCallId}-${targetExt || callerNumber}`);

    try {
      const res = await fetch(`${API_BASE}/api/calls/${encodeURIComponent(effectiveCallId)}/spy`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-User-ID": currentUserId || localStorage.getItem("current_user_id") || "admin"
        },
        body: JSON.stringify({
          mode,
          agent_ext: currentUserExt || undefined,
          target_ext: targetExt || undefined,
          caller_number: callerNumber || undefined,
          user_id: currentUserId || localStorage.getItem("current_user_id") || "admin"
        })
      });
      const data = await res.json();
      if (res.ok) {
        setMonitorStatus({
          type: "success",
          text: `${modeTitle} başlatıldı (${label})! Web Telefon veya masa telefonunuz otomatik olarak çağrıya bağlanıyor.`
        });
        if (isAiCall && mode === "whisper" && callId) {
          setAiWhisperTargetCall({ id: callId, label });
        }
      } else {
        setMonitorStatus({
          type: "error",
          text: data.detail || `${modeTitle} başlatılamadı.`
        });
      }
    } catch (err) {
      setMonitorStatus({
        type: "error",
        text: "Sunucu bağlantı hatası oluştu."
      });
    } finally {
      setMonitorLoadingId(null);
      setTimeout(() => setMonitorStatus(null), 6000);
    }
  };

  const handleSendAiWhisperPrompt = async (e) => {
    e.preventDefault();
    if (!aiWhisperTargetCall?.id || !aiWhisperInput.trim()) return;
    setSendingAiWhisper(true);
    try {
      const res = await fetch(`${API_BASE}/api/calls/${encodeURIComponent(aiWhisperTargetCall.id)}/whisper`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: aiWhisperInput.trim() })
      });
      const data = await res.json();
      if (res.ok) {
        setMonitorStatus({
          type: "success",
          text: `Yapay zekaya sufle iletildi: "${aiWhisperInput.trim()}"`
        });
        setAiWhisperInput("");
        setAiWhisperTargetCall(null);
      } else {
        setMonitorStatus({
          type: "error",
          text: data.detail || "AI sufle iletilemedi."
        });
      }
    } catch (err) {
      setMonitorStatus({
        type: "error",
        text: "Bağlantı hatası oluştu."
      });
    } finally {
      setSendingAiWhisper(false);
    }
  };

  const handleSupervisorAgentAction = async (targetUser, actionType, breakObj = null) => {
    setOpenSupMenuCardId(null);
    setOpenMenuCardId(null);
    if (!targetUser) return;

    // Supervisors cannot perform Login
    if (actionType === "login") return;

    const uName = targetUser.full_name || targetUser.name || `Dahili ${targetUser.extension}`;
    try {
      const payload = {
        user_id: String(targetUser.id),
        extension: String(targetUser.extension || ""),
        is_logged_in: actionType !== "logout",
        status: actionType === "logout" ? "offline" : actionType === "break" ? "break" : "online",
        current_break: actionType === "break" ? breakObj : null,
        by_supervisor: true
      };

      const res = await fetch(`${API_BASE}/api/agent/status`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-User-ID": currentUserId || "admin"
        },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        const actionDesc =
          actionType === "logout"
            ? "Oturumu Kapatıldı (Logout)"
            : actionType === "break"
              ? `Molaya Çıkarıldı (${breakObj?.name || "Mola"})`
              : "Moladan Döndürüldü (Müsait)";
        setMonitorStatus({
          type: "success",
          text: `Supervizor Müdahalesi: ${uName} (${targetUser.extension}) → ${actionDesc}`
        });
        const agentsRes = await fetch(`${API_BASE}/api/reports/agents`, { cache: "no-store" });
        if (agentsRes.ok) {
          const agentsData = await agentsRes.json();
          setAgentsState(agentsData);
        }
      } else {
        setMonitorStatus({
          type: "error",
          text: `${uName} temsilci durumu güncellenemedi.`
        });
      }
    } catch (err) {
      setMonitorStatus({
        type: "error",
        text: "Sunucu bağlantı hatası oluştu."
      });
    } finally {
      setTimeout(() => setMonitorStatus(null), 5000);
    }
  };

  const formatSeconds = (sec) => {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    if (hrs > 0) {
      return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    }
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  };

  const scopedQueues =
    !isSuperAdmin && isSupervisor && supManagedQueues.length > 0
      ? queues.filter(
          (q) =>
            supManagedQueues.includes(String(q.id)) ||
            supManagedQueues.includes(String(q.name)) ||
            supManagedQueues.includes(String(q.queue_name)) ||
            supManagedQueues.includes(String(q.extension))
        )
      : queues;

  const scopedUsers =
    !isSuperAdmin && isSupervisor && supManagedUsers.length > 0
      ? users.filter(
          (u) =>
            supManagedUsers.includes(String(u.id)) ||
            supManagedUsers.includes(String(u.extension))
        )
      : users;

  const loggedInUsers = scopedUsers.filter((u) => {
    const st = agentsState[u.id] || agentsState[String(u.id)] || agentsState[String(u.extension)];
    return Boolean(st?.is_logged_in) && st?.status && st.status !== "Çevrimdışı";
  });

  const availableCount = loggedInUsers.filter((u) => {
    const st = agentsState[u.id] || agentsState[String(u.id)] || agentsState[String(u.extension)];
    return st?.status === "Müsait";
  }).length;

  const aiOnlyCallsList = activeCallsList.filter((ac) => {
    if (typeof ac?.is_ai_active === "boolean") return ac.is_ai_active;
    const st = String(ac?.stage || "").toLowerCase();
    if (st && st !== "ai_talking") return false;
    const hb = String(ac?.handled_by || "").toLowerCase();
    return hb !== "human" && hb !== "agent" && hb !== "queue" && hb !== "conference";
  });

  const queueWaitingCallsList = activeCallsList.filter(
    (ac) => String(ac?.stage || "").toLowerCase() === "queue_waiting"
  );

  const busyCount =
    loggedInUsers.filter((u) => {
      const st = agentsState[u.id] || agentsState[String(u.id)] || agentsState[String(u.extension)];
      return st?.status === "Görüşmede" || st?.status === "Meşgul";
    }).length + aiOnlyCallsList.length;

  const breakCount = loggedInUsers.filter((u) => {
    const st = agentsState[u.id] || agentsState[String(u.id)] || agentsState[String(u.extension)];
    return st?.status === "Molada";
  }).length;

  const availHex = statusColors?.available || DEFAULT_STATUS_COLORS.available;
  const busyHex = statusColors?.busy || DEFAULT_STATUS_COLORS.busy;
  const breakHex = statusColors?.break || DEFAULT_STATUS_COLORS.break;

  // Render individual KPI Card data
  const getKpiCardMeta = (cardId) => {
    const isQueueAlarm = queueCount >= (Number(thresholds.maxQueueWaiters) || 3) && queueCount > 0;
    const isSlAlarm = serviceLevel < (Number(thresholds.minServiceLevel) || 80);

    switch (cardId) {
      case "queue_waiting":
        return {
          title: "SIRADA BEKLEYEN",
          value: queueCount,
          unit: "Kişi",
          icon: <Users size={14} />,
          iconClass: "bg-rose-50 dark:bg-rose-950/20 text-rose-500",
          barClass: `from-rose-500 to-pink-500 ${queueCount > 0 ? "animate-pulse" : "opacity-60"}`,
          alarm: isQueueAlarm,
          alarmText: "Eşik Aşıldı"
        };
      case "ai_resolved":
        return {
          title: "AI BAŞARILI ÇÖZÜM",
          value: aiResolvedCount,
          unit: "Çağrı",
          icon: <CheckCircle2 size={14} />,
          iconClass: "bg-violet-50 dark:bg-violet-950/20 text-violet-500",
          barClass: "from-violet-500 to-indigo-500",
          alarm: false
        };
      case "service_level":
        return {
          title: `SERVİS SEVİYESİ (SL ${effectiveSlSeconds})`,
          value: `${serviceLevel}%`,
          unit: `≤ ${effectiveSlSeconds} sn`,
          badge: `Ort. ${avgHoldTime}s`,
          icon: <Clock size={14} />,
          iconClass: "bg-amber-50 dark:bg-amber-950/20 text-amber-500",
          barClass: "from-amber-500 to-orange-500",
          alarm: isSlAlarm,
          alarmText: `SL${effectiveSlSeconds} < %${thresholds.minServiceLevel}`
        };
      case "available_agents":
        return {
          title: "MÜSAİT",
          value: availableCount,
          unit: "Temsilci",
          icon: <ShieldCheck size={14} />,
          customHex: availHex,
          alarm: false
        };
      case "busy_agents":
        return {
          title: "MEŞGUL",
          value: busyCount,
          unit: "Görüşmede",
          icon: <PhoneCall size={14} />,
          customHex: busyHex,
          alarm: false
        };
      case "break_agents":
        return {
          title: "MOLADA",
          value: breakCount,
          unit: "Temsilci",
          icon: <Clock size={14} />,
          customHex: breakHex,
          alarm: false
        };
      case "missed_calls":
        return {
          title: "CEVAPSIZ ÇAĞRI",
          value: missedCallsCount,
          unit: shortAbandonedCount > 0 ? `Çağrı (+${shortAbandonedCount} kısa terk hariç)` : "Çağrı",
          icon: <PhoneMissed size={14} />,
          iconClass: "bg-red-50 dark:bg-red-950/20 text-red-500",
          barClass: "from-red-500 to-rose-500",
          alarm: false
        };
      case "avg_talk_time":
        return {
          title: "ORT. KONUŞMA (AHT)",
          value: `${avgHoldTime}s`,
          unit: "Süre",
          icon: <Timer size={14} />,
          iconClass: "bg-cyan-50 dark:bg-cyan-950/20 text-cyan-500",
          barClass: "from-cyan-500 to-sky-500",
          alarm: false
        };
      case "total_calls":
        return {
          title: "BUGÜNKÜ TOPLAM",
          value: totalTodayCalls,
          unit: "Çağrı",
          icon: <PhoneIncoming size={14} />,
          iconClass: "bg-blue-50 dark:bg-blue-950/20 text-blue-500",
          barClass: "from-blue-500 to-indigo-500",
          alarm: false
        };
      default:
        return null;
    }
  };

  const resolveAgentDepartment = (u, st) => {
    const fromState = String(st?.department || "").trim();
    if (fromState) return fromState;
    const deptId = String(u?.department_id || st?.departmentId || "").trim();
    if (!deptId) return "";
    const matched = departments.find((d) => String(d.id) === deptId);
    return String(matched?.name || "").trim();
  };

  const resolveAgentSubscriberGroups = (u, st) => {
    if (Array.isArray(st?.subscriberGroups) && st.subscriberGroups.length > 0) {
      return st.subscriberGroups.filter(Boolean);
    }
    const uid = String(u?.id || "").trim();
    const uext = String(u?.extension || "").trim();
    const list = [];
    subscriberGroups.forEach((sg) => {
      const members = sg?.extensions || sg?.members || [];
      if (Array.isArray(members) && members.some((m) => String(m).trim() === uid || String(m).trim() === uext)) {
        const nm = String(sg?.name || "").trim();
        if (nm && !list.includes(nm)) list.push(nm);
      }
    });
    return list;
  };

  const getLiveBreakItemSeconds = (bItem) => {
    if (!bItem) return 0;
    if (bItem.active && bItem.active_since_utc) {
      const ms = nowMs - new Date(bItem.active_since_utc).getTime();
      const liveAdd = !isNaN(ms) && ms >= 0 ? Math.floor(ms / 1000) : 0;
      return (Number(bItem.completed_seconds) || 0) + liveAdd;
    }
    return Math.max(0, Number(bItem.seconds) || 0);
  };

  const resolveLoginTimeLabel = (state) => {
    if (!state) return "-";
    if (state.loginTime && String(state.loginTime).trim()) {
      return String(state.loginTime).trim();
    }
    const isoCandidate =
      state.login_since_utc ||
      state.shiftActiveSinceUtc ||
      (state.is_logged_in ? state.status_since_utc : null);
    if (isoCandidate) {
      const d = new Date(isoCandidate);
      if (!isNaN(d.getTime())) {
        try {
          return d.toLocaleTimeString("tr-TR", {
            hour12: false,
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit"
          });
        } catch {
          return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
        }
      }
    }
    return "-";
  };

  const getLiveShiftSeconds = (state) => {
    if (!state) return 0;
    const baseCompleted = Number(state.shiftCompletedSeconds) || 0;
    if (state.shiftActiveSinceUtc) {
      const ms = nowMs - new Date(state.shiftActiveSinceUtc).getTime();
      const liveAdd = !isNaN(ms) && ms >= 0 ? Math.floor(ms / 1000) : 0;
      return baseCompleted + liveAdd;
    }
    if (state.login_since_utc) {
      const ms = nowMs - new Date(state.login_since_utc).getTime();
      if (!isNaN(ms) && ms >= 0) return Math.floor(ms / 1000);
    }
    const staticShift = Math.max(0, Number(state.shiftSeconds) || 0);
    if (staticShift > 0) return staticShift;
    if (state.is_logged_in && state.status_since_utc) {
      const ms = nowMs - new Date(state.status_since_utc).getTime();
      if (!isNaN(ms) && ms >= 0) return Math.floor(ms / 1000);
    }
    if (state.is_logged_in && Number(state.duration) > 0) {
      return Math.floor(Number(state.duration));
    }
    return 0;
  };

  const formatShiftSeconds = (sec) => {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  };

  // Filtered & Sorted Logged-in Human Agents for `agents_grid`
  const getFilteredAndSortedUsers = () => {
    const statusPriority = {
      Görüşmede: 1,
      Meşgul: 1,
      Müsait: 2,
      Molada: 3
    };

    return loggedInUsers
      .filter((u) => {
        const st = agentsState[u.id] || agentsState[String(u.id)] || agentsState[String(u.extension)] || { status: "Çevrimdışı" };
        if (agentStatusFilter !== "ALL" && st.status !== agentStatusFilter) {
          return false;
        }
        if (agentSearchQuery.trim()) {
          const q = agentSearchQuery.toLowerCase();
          const matchName = String(u.full_name || "").toLowerCase().includes(q);
          const matchExt = String(u.extension || "").toLowerCase().includes(q);
          const matchDept = resolveAgentDepartment(u, st).toLowerCase().includes(q);
          const matchGroup = resolveAgentSubscriberGroups(u, st).join(" ").toLowerCase().includes(q);
          return matchName || matchExt || matchDept || matchGroup;
        }
        return true;
      })
      .sort((a, b) => {
        const stA = agentsState[a.id] || agentsState[String(a.id)] || agentsState[String(a.extension)] || { status: "Çevrimdışı", callsToday: 0 };
        const stB = agentsState[b.id] || agentsState[String(b.id)] || agentsState[String(b.extension)] || { status: "Çevrimdışı", callsToday: 0 };

        if (agentSortBy === "calls_desc") {
          return (Number(stB.callsToday) || 0) - (Number(stA.callsToday) || 0);
        }
        if (agentSortBy === "name") {
          return String(a.full_name || "").localeCompare(String(b.full_name || ""), "tr");
        }
        if (agentSortBy === "extension") {
          return String(a.extension || "").localeCompare(String(b.extension || ""), undefined, { numeric: true });
        }
        if (agentSortBy === "department") {
          const dA = resolveAgentDepartment(a, stA);
          const dB = resolveAgentDepartment(b, stB);
          if (Boolean(dA) !== Boolean(dB)) return dA ? -1 : 1;
          const cmp = dA.localeCompare(dB, "tr");
          if (cmp !== 0) return cmp;
          return String(a.full_name || "").localeCompare(String(b.full_name || ""), "tr");
        }
        if (agentSortBy === "subscriber_group") {
          const gA = resolveAgentSubscriberGroups(a, stA).join(", ");
          const gB = resolveAgentSubscriberGroups(b, stB).join(", ");
          if (Boolean(gA) !== Boolean(gB)) return gA ? -1 : 1;
          const cmp = gA.localeCompare(gB, "tr");
          if (cmp !== 0) return cmp;
          return String(a.full_name || "").localeCompare(String(b.full_name || ""), "tr");
        }
        const pA = statusPriority[stA.status] || 99;
        const pB = statusPriority[stB.status] || 99;
        if (pA !== pB) return pA - pB;
        return String(a.full_name || "").localeCompare(String(b.full_name || ""), "tr");
      });
  };

  const enabledKpiCards = kpiCards.filter((c) => c.enabled);
  const enabledMainWidgets = mainWidgets.filter((w) => w.enabled);

  const getColSpanClass = (span) => {
    switch (Number(span)) {
      case 4:
        return "xl:col-span-4";
      case 6:
        return "xl:col-span-6";
      case 8:
        return "xl:col-span-8";
      case 12:
      default:
        return "xl:col-span-12";
    }
  };

  if (!authorized) {
    return (
      <div className="h-full w-full flex items-center justify-center p-6 bg-slate-50 dark:bg-slate-950">
        <div className="w-full max-w-md p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl text-center space-y-4">
          <div className="h-16 w-16 bg-rose-50 dark:bg-rose-950/20 text-primary rounded-full flex items-center justify-center mx-auto shadow-inner animate-pulse">
            <ShieldAlert size={30} />
          </div>
          <h3 className="font-extrabold text-slate-800 dark:text-white uppercase tracking-wider text-sm">YETKİSİZ ERİŞİM</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
            Bu kullanıcı rolü için **Temsilci İzleme Paneli (Wallboard)** modülüne erişim yetkisi bulunmamaktadır. Lütfen yetkilendirme ayarlarınızı kontrol edin.
          </p>
        </div>
      </div>
    );
  }

  const filteredUsers = getFilteredAndSortedUsers();
  const onBreakUsers = loggedInUsers.filter((u) => {
    const st = agentsState[u.id] || agentsState[String(u.id)] || agentsState[String(u.extension)];
    return st?.status === "Molada";
  });

  const rankedLeaderboardUsers = [...loggedInUsers]
    .map((u) => {
      const st = agentsState[u.id] || agentsState[String(u.id)] || agentsState[String(u.extension)] || { status: "Çevrimdışı", callsToday: 0 };
      return { ...u, state: st, callsToday: Number(st.callsToday) || 0 };
    })
    .sort((a, b) => b.callsToday - a.callsToday);

  const maxCallsToday = Math.max(1, ...(rankedLeaderboardUsers.map((u) => u.callsToday) || [1]));

  return (
    <div ref={menuContainerRef} className="w-full space-y-5 max-h-[90vh] overflow-y-auto pr-1">
      {/* Monitor Status Notification Banner */}
      {monitorStatus && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center justify-between gap-3 animate-in fade-in duration-200 ${
            monitorStatus.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-300"
              : "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/50 text-rose-700 dark:text-rose-300"
          }`}
        >
          <div className="flex items-center gap-2">
            <Headphones size={15} className="shrink-0" />
            <span>{monitorStatus.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setMonitorStatus(null)}
            className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Optional Quick AI Text Sufle Bar when Sufle is selected on an AI Call */}
      {aiWhisperTargetCall && (
        <form
          onSubmit={handleSendAiWhisperPrompt}
          className="p-4 bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/50 rounded-2xl flex flex-col sm:flex-row sm:items-center gap-3 animate-in fade-in duration-200"
        >
          <div className="flex items-center gap-2 shrink-0">
            <Bot size={16} className="text-amber-600 dark:text-amber-400" />
            <span className="text-xs font-extrabold text-amber-800 dark:text-amber-300">
              AI Sufle ({aiWhisperTargetCall.label}):
            </span>
          </div>
          <input
            type="text"
            value={aiWhisperInput}
            onChange={(e) => setAiWhisperInput(e.target.value)}
            placeholder="Yapay zekaya anlık yazılı sufle / yönlendirme komutu gönderin..."
            className="flex-1 px-3 py-1.5 rounded-xl border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 focus:outline-none"
          />
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              disabled={sendingAiWhisper || !aiWhisperInput.trim()}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold text-white ${bg} ${hover} disabled:opacity-50 flex items-center gap-1.5`}
            >
              <Send size={12} />
              <span>{sendingAiWhisper ? "İletiliyor..." : "Sufle Gönder"}</span>
            </button>
            <button
              type="button"
              onClick={() => setAiWhisperTargetCall(null)}
              className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </form>
      )}

      {/* Dynamic Wallboard Content */}
      <div
        ref={wallboardTvRef}
        className={
          tvMode
            ? "fixed inset-0 z-[140] overflow-y-auto bg-slate-50 dark:bg-slate-950 p-6 md:p-8 space-y-6 wallboard-tv-kiosk"
            : "w-full space-y-6"
        }
        style={tvMode ? { zoom: 1.22 } : undefined}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Operasyon Modu / Grafik Modu Geçiş Anahtarı */}
          <div className="inline-flex items-center bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <button
              type="button"
              onClick={() => handleChangePanelViewMode("ops")}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition flex items-center gap-1.5 cursor-pointer ${
                panelViewMode === "ops"
                  ? `${bg} text-white shadow-sm`
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
              title="Canlı temsilci kartları, kuyruk tablosu ve KPI sayaçları"
            >
              <LayoutGrid size={13} />
              <span>Operasyon Modu</span>
            </button>
            <button
              type="button"
              onClick={() => handleChangePanelViewMode("charts")}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition flex items-center gap-1.5 cursor-pointer ${
                panelViewMode === "charts"
                  ? `${bg} text-white shadow-sm`
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
              title="Temsilci yükü, kuyruk trafiği ve 8 temel KPI zaman serisi grafikleri"
            >
              <BarChart3 size={13} />
              <span>Grafik Modu</span>
            </button>
          </div>

          {(isSupervisor || canUseTvMode || tvMode) && (
            <div className="flex items-center justify-end gap-2">
              {(canUseTvMode || tvMode) && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !tvMode;
                    setTvMode(next);
                    try {
                      if (next && wallboardTvRef.current && wallboardTvRef.current.requestFullscreen) {
                        wallboardTvRef.current.requestFullscreen().catch(() => {});
                      } else if (!next && document.fullscreenElement && document.exitFullscreen) {
                        document.exitFullscreen().catch(() => {});
                      }
                    } catch (_) {}
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 shadow-sm cursor-pointer border ${
                    tvMode
                      ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-800 dark:border-slate-200"
                      : `${lightBg} ${text} ${borderLight} hover:opacity-90`
                  }`}
                  title={tvMode ? "TV / Kiosk Modundan Çık (ESC)" : "TV / Kiosk Modu: Tam ekran ve büyük puntolu görünüm"}
                >
                  {tvMode ? <X size={14} /> : <Monitor size={14} />}
                  <span>{tvMode ? "TV Modundan Çık" : "TV Modu"}</span>
                </button>
              )}
              {isSupervisor && !tvMode && (
                <button
                  type="button"
                  onClick={() => setBroadcastModalOpen(true)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold text-white transition flex items-center gap-1.5 shadow-sm cursor-pointer ${bg} ${hover}`}
                  title="Kuyruğunuza veya tüm ekibinize anlık kriz duyurusu / uyarı şeridi gönderin"
                >
                  <Megaphone size={14} />
                  <span>Ekibe Duyuru Gönder</span>
                </button>
              )}
            </div>
          )}
        </div>

        {panelViewMode === "charts" ? (
          <WallboardChartsMode
            apiBase={API_BASE}
            effectiveSlSeconds={effectiveSlSeconds}
            thresholds={thresholds}
            statusColors={statusColors}
            scopedQueues={scopedQueues}
            liveKpis={{
              queueCount: Math.max(queueCount, queueWaitingCallsList.length),
              aiResolvedCount,
              serviceLevel,
              availableCount,
              busyCount,
              breakCount,
              missedCallsCount,
              shortAbandonedCount,
              avgHoldTime,
              totalTodayCalls,
            }}
          />
        ) : (
          <>
        {/* Customizable KPI Counter Cards Grid */}
        {enabledKpiCards.length > 0 && (
          <div
            className={`grid grid-cols-2 sm:grid-cols-3 ${
              enabledKpiCards.length >= 6
                ? "lg:grid-cols-6"
                : enabledKpiCards.length === 5
                  ? "lg:grid-cols-5"
                  : enabledKpiCards.length === 4
                    ? "lg:grid-cols-4"
                    : "lg:grid-cols-3"
            } gap-4`}
          >
            {enabledKpiCards.map((card) => {
              const meta = getKpiCardMeta(card.id);
              if (!meta) return null;

              return (
                <div
                  key={card.id}
                  className={`p-4 bg-white dark:bg-slate-900 border rounded-2xl shadow-sm space-y-2 relative overflow-hidden group transition-all ${
                    meta.alarm
                      ? "border-rose-400 dark:border-rose-600 ring-2 ring-rose-500/20"
                      : "border-slate-200 dark:border-slate-800"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-widest truncate">
                      {meta.title}
                    </span>
                    <div
                      style={
                        meta.customHex
                          ? {
                              backgroundColor: hexToRgba(meta.customHex, 0.14),
                              color: meta.customHex
                            }
                          : undefined
                      }
                      className={`p-2 rounded-xl shrink-0 ${meta.customHex ? "" : meta.iconClass}`}
                    >
                      {meta.icon}
                    </div>
                  </div>
                  <div className="flex items-baseline gap-1.5 justify-between">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl font-black text-slate-850 dark:text-white tracking-tight font-mono">
                        <AnimatedMetricText value={meta.value} />
                      </span>
                      {meta.unit && (
                        <span className="text-[9px] font-bold text-slate-400 uppercase">{meta.unit}</span>
                      )}
                    </div>
                    {meta.badge && (
                      <span className="text-[8px] font-extrabold text-slate-450 dark:text-slate-500 uppercase bg-slate-50 dark:bg-slate-950/50 px-1.5 py-0.5 rounded border border-slate-100 dark:border-slate-850/60 shrink-0">
                        <AnimatedMetricText value={meta.badge} />
                      </span>
                    )}
                    {meta.alarm && meta.alarmText && (
                      <span className="text-[8px] font-extrabold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50 px-1.5 py-0.5 rounded border border-rose-200 dark:border-rose-800 animate-pulse shrink-0">
                        {meta.alarmText}
                      </span>
                    )}
                  </div>
                  {meta.customHex ? (
                    <span
                      style={{ backgroundColor: meta.customHex }}
                      className="absolute bottom-0 inset-x-0 h-1"
                    />
                  ) : (
                    <span className={`absolute bottom-0 inset-x-0 h-1 bg-gradient-to-r ${meta.barClass}`} />
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Customizable 12-Column Main Widgets Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {enabledMainWidgets.map((widget) => {
            const colClass = getColSpanClass(widget.colSpan);

            /* WIDGET 1: Temsilci & AI Çağrı Meşguliyet Durumları */
            if (widget.id === "agents_grid") {
              const gridColsClass = getAgentGridColsClass(agentCardDensity, widget.colSpan);
              const isListMode = agentCardDensity === "list";
              const isDetailedMode = agentCardDensity === "detailed";
              const isCompactMode = agentCardDensity === "compact";

              const renderAiMonitorButton = (ac, cardId, isMenuOpen, callerDisplay, btnSize = "h-7 w-7", iconSize = 13) => {
                if (!canMonitorAny) return null;
                return (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenMenuCardId(isMenuOpen ? null : cardId);
                      }}
                      title="Çağrıya Müdahale Et (Araya Gir / Sufle / Fısılda)"
                      className={`${btnSize} rounded-lg border flex items-center justify-center transition-all cursor-pointer ${
                        isMenuOpen
                          ? `${bg} text-white border-transparent shadow-sm`
                          : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-purple-400"
                      }`}
                    >
                      <Headphones size={iconSize} />
                    </button>

                    {isMenuOpen && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-0 top-8 z-50 w-36 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl py-1 animate-in fade-in zoom-in-95 duration-150"
                      >
                        {monitorPerms.barge && (
                          <button
                            type="button"
                            onClick={() =>
                              handleTriggerMonitor({
                                mode: "barge",
                                callId: ac.id,
                                targetExt: ac.callee_number || "200",
                                callerNumber: ac.caller_number,
                                label: `AI Çağrısı (${callerDisplay})`,
                                isAiCall: true
                              })
                            }
                            className="w-full px-3 py-1.5 text-left text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 transition-colors"
                          >
                            <PhoneCall size={12} className="text-rose-500 shrink-0" />
                            <span>Araya Gir</span>
                          </button>
                        )}
                        {monitorPerms.whisper && (
                          <button
                            type="button"
                            onClick={() =>
                              handleTriggerMonitor({
                                mode: "whisper",
                                callId: ac.id,
                                targetExt: ac.callee_number || "200",
                                callerNumber: ac.caller_number,
                                label: `AI Çağrısı (${callerDisplay})`,
                                isAiCall: true
                              })
                            }
                            className="w-full px-3 py-1.5 text-left text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 transition-colors"
                          >
                            <Mic size={12} className="text-amber-500 shrink-0" />
                            <span>Sufle</span>
                          </button>
                        )}
                        {monitorPerms.listen && (
                          <button
                            type="button"
                            onClick={() =>
                              handleTriggerMonitor({
                                mode: "listen",
                                callId: ac.id,
                                targetExt: ac.callee_number || "200",
                                callerNumber: ac.caller_number,
                                label: `AI Çağrısı (${callerDisplay})`,
                                isAiCall: true
                              })
                            }
                            className="w-full px-3 py-1.5 text-left text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 transition-colors"
                          >
                            <Headphones size={12} className="text-indigo-500 shrink-0" />
                            <span>Fısılda</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              };

              const renderHumanActionButtons = (u, state, cardId, isMenuOpen, btnSize = "h-7 w-7", iconSize = 13) => (
                <>
                  {isSupervisor && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuCardId(null);
                          setOpenSupMenuCardId(openSupMenuCardId === cardId ? null : cardId);
                        }}
                        title="Supervizor Durum Müdahalesi (Mola / Müsait / Logout)"
                        className={`${btnSize} rounded-lg border flex items-center justify-center transition-all cursor-pointer ${
                          openSupMenuCardId === cardId
                            ? `${bg} text-white border-transparent shadow-sm`
                            : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400"
                        }`}
                      >
                        <Shield size={iconSize} />
                      </button>

                      {openSupMenuCardId === cardId && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 top-8 z-50 w-48 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl py-1.5 animate-in fade-in zoom-in-95 duration-150"
                        >
                          <div className="px-3 py-1 border-b border-slate-100 dark:border-slate-800 text-[9px] font-extrabold text-slate-400 uppercase tracking-wider">
                            Durum Müdahalesi
                          </div>

                          {(state.status === "Molada" || state.status === "ACW / İşlemde") && (
                            <button
                              type="button"
                              onClick={() => handleSupervisorAgentAction(u, "online")}
                              className="w-full px-3 py-1.5 text-left text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 flex items-center gap-2 transition-colors"
                            >
                              <Play size={12} className="shrink-0" />
                              <span>{state.status === "ACW / İşlemde" ? "ACW Bitir (Müsait)" : "Moladan Döndür (Müsait)"}</span>
                            </button>
                          )}

                          <div className="px-3 pt-1.5 pb-0.5 text-[9px] font-bold text-slate-400 uppercase">
                            Molaya Çıkar
                          </div>
                          {(breaks && breaks.length > 0
                            ? breaks
                            : [
                                { id: "default_1", name: "Kısa Mola" },
                                { id: "default_2", name: "Yemek Molası" },
                                { id: "default_3", name: "İhtiyaç Molası" }
                              ]
                          ).map((b) => (
                            <button
                              key={b.id || b.name}
                              type="button"
                              onClick={() =>
                                handleSupervisorAgentAction(u, "break", {
                                  id: b.id || b.name,
                                  name: b.name
                                })
                              }
                              className="w-full px-3 py-1.5 text-left text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-amber-950/30 flex items-center gap-2 transition-colors"
                            >
                              <Coffee size={12} className="text-amber-500 shrink-0" />
                              <span className="truncate">{b.name}</span>
                            </button>
                          ))}

                          <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                          <button
                            type="button"
                            onClick={() => {
                              setOpenSupMenuCardId(null);
                              setQualityDrawerAgent(u);
                            }}
                            className="w-full px-3 py-1.5 text-left text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 transition-colors"
                          >
                            <Activity size={12} className={`shrink-0 ${text}`} />
                            <span>Ses Kalitesi & Son Çağrılar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenSupMenuCardId(null);
                              setRebalanceAgent(u);
                            }}
                            className="w-full px-3 py-1.5 text-left text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 transition-colors"
                          >
                            <Shuffle size={12} className={`shrink-0 ${text}`} />
                            <span>Kuyruk Kaydır (Destek)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenSupMenuCardId(null);
                              setWatchScreenAgent(u);
                            }}
                            className="w-full px-3 py-1.5 text-left text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 transition-colors"
                          >
                            <Monitor size={12} className={`shrink-0 ${text}`} />
                            <span>Ekranı İzle (Canlı)</span>
                          </button>
                          <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                          <button
                            type="button"
                            onClick={() => handleSupervisorAgentAction(u, "logout")}
                            className="w-full px-3 py-1.5 text-left text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-2 transition-colors"
                          >
                            <LogOut size={12} className="shrink-0" />
                            <span>Oturumu Kapat (Logout)</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {canMonitorAny && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenSupMenuCardId(null);
                          setOpenMenuCardId(isMenuOpen ? null : cardId);
                        }}
                        title="Dinleme / Müdahale Seçenekleri (Araya Gir - Sufle - Fısılda)"
                        className={`${btnSize} rounded-lg border flex items-center justify-center transition-all cursor-pointer ${
                          isMenuOpen
                            ? `${bg} text-white border-transparent shadow-sm`
                            : state.status === "Görüşmede"
                              ? `${lightBg} ${text} ${borderLight} hover:opacity-90`
                              : "bg-white dark:bg-slate-900 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 border-slate-200 dark:border-slate-800"
                        }`}
                      >
                        <Headphones size={iconSize} />
                      </button>

                      {isMenuOpen && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 top-8 z-50 w-36 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl py-1 animate-in fade-in zoom-in-95 duration-150"
                        >
                          {monitorPerms.barge && (
                            <button
                              type="button"
                              onClick={() =>
                                handleTriggerMonitor({
                                  mode: "barge",
                                  callId: state.call_id || "active",
                                  targetExt: String(u.extension || ""),
                                  callerNumber: state.caller || "",
                                  label: `${u.full_name} (${u.extension})`
                                })
                              }
                              className="w-full px-3 py-1.5 text-left text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 transition-colors"
                            >
                              <PhoneCall size={12} className="text-rose-500 shrink-0" />
                              <span>Araya Gir</span>
                            </button>
                          )}
                          {monitorPerms.whisper && (
                            <button
                              type="button"
                              onClick={() =>
                                handleTriggerMonitor({
                                  mode: "whisper",
                                  callId: state.call_id || "active",
                                  targetExt: String(u.extension || ""),
                                  callerNumber: state.caller || "",
                                  label: `${u.full_name} (${u.extension})`
                                })
                              }
                              className="w-full px-3 py-1.5 text-left text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 transition-colors"
                            >
                              <Mic size={12} className="text-amber-500 shrink-0" />
                              <span>Sufle</span>
                            </button>
                          )}
                          {monitorPerms.listen && (
                            <button
                              type="button"
                              onClick={() =>
                                handleTriggerMonitor({
                                  mode: "listen",
                                  callId: state.call_id || "active",
                                  targetExt: String(u.extension || ""),
                                  callerNumber: state.caller || "",
                                  label: `${u.full_name} (${u.extension})`
                                })
                              }
                              className="w-full px-3 py-1.5 text-left text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 transition-colors"
                            >
                              <Headphones size={12} className="text-indigo-500 shrink-0" />
                              <span>Fısılda</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </>
              );

              const showAiCalls = agentStatusFilter === "ALL" || agentStatusFilter === "Görüşmede";
              const showField = (key) => agentCardFields?.[key] !== false;

              const renderOrgBadges = (deptName, subGroupsList, compact = false) => {
                const hasDept = showField("department") && Boolean(deptName);
                const hasGroup = showField("subscriber_group") && Array.isArray(subGroupsList) && subGroupsList.length > 0;
                if (!hasDept && !hasGroup) return null;
                return (
                  <div className={`flex flex-wrap items-center ${compact ? "gap-1" : "gap-1.5"}`}>
                    {hasDept && (
                      <span
                        title={`Departman: ${deptName}`}
                        className={`inline-flex items-center gap-1 rounded-md bg-white/85 dark:bg-slate-900/85 border border-slate-200/70 dark:border-slate-800 font-bold text-slate-600 dark:text-slate-300 max-w-full ${
                          compact ? "px-1.5 py-0.5 text-[8px]" : "px-2 py-0.5 text-[9px]"
                        }`}
                      >
                        <Building2 size={compact ? 9 : 10} className="text-indigo-500 shrink-0" />
                        <span className="truncate">{deptName}</span>
                      </span>
                    )}
                    {hasGroup && (
                      <span
                        title={`Abone Grubu: ${subGroupsList.join(", ")}`}
                        className={`inline-flex items-center gap-1 rounded-md bg-white/85 dark:bg-slate-900/85 border border-slate-200/70 dark:border-slate-800 font-bold text-slate-600 dark:text-slate-300 max-w-full ${
                          compact ? "px-1.5 py-0.5 text-[8px]" : "px-2 py-0.5 text-[9px]"
                        }`}
                      >
                        <Users size={compact ? 9 : 10} className="text-cyan-600 dark:text-cyan-400 shrink-0" />
                        <span className="truncate">{subGroupsList.join(", ")}</span>
                      </span>
                    )}
                  </div>
                );
              };

              const renderCallStatsBadges = (u, state, mode = "standard") => {
                const showCallStats = showField("call_stats");
                const showTransferOut = showField("transfer_out");
                const showTransferIn = showField("transfer_in");
                if (!showCallStats && !showTransferOut && !showTransferIn) return null;

                const inCnt = Number(state.inboundCalls) || 0;
                const outCnt = Number(state.outboundCalls) || 0;
                const missCnt = Number(state.missedCalls) || 0;
                const trOutCnt = Number(state.transferredOutCalls) || 0;
                const trInCnt = Number(state.transferredInCalls) || 0;
                const isWide = mode === "detailed" || mode === "list";
                const isTiny = mode === "compact";
                const sizeCls = isTiny ? "px-1 py-0.5 text-[8px]" : "px-1.5 py-0.5 text-[9px]";
                const iconSz = isTiny ? 9 : 10;

                return (
                  <div className={`flex flex-wrap items-center ${isTiny ? "gap-1" : "gap-1.5"}`}>
                    {showCallStats && (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openAgentCallDetailModal(u, state, "inbound");
                          }}
                          title={`Gelen Çağrı: ${inCnt} — Detay için tıklayın`}
                          className={`inline-flex items-center gap-1 rounded-md bg-emerald-500/10 dark:bg-emerald-500/15 hover:bg-emerald-500/20 dark:hover:bg-emerald-500/25 border border-emerald-500/30 hover:border-emerald-500/60 text-emerald-700 dark:text-emerald-300 font-extrabold font-mono cursor-pointer transition-all hover:scale-[1.03] active:scale-95 ${sizeCls}`}
                        >
                          <PhoneIncoming size={iconSz} className="shrink-0" />
                          <span>{isWide ? "Gelen: " : "G:"}<AnimatedNumber value={inCnt} /></span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openAgentCallDetailModal(u, state, "outbound");
                          }}
                          title={`Giden Çağrı: ${outCnt} — Detay için tıklayın`}
                          className={`inline-flex items-center gap-1 rounded-md bg-sky-500/10 dark:bg-sky-500/15 hover:bg-sky-500/20 dark:hover:bg-sky-500/25 border border-sky-500/30 hover:border-sky-500/60 text-sky-700 dark:text-sky-300 font-extrabold font-mono cursor-pointer transition-all hover:scale-[1.03] active:scale-95 ${sizeCls}`}
                        >
                          <PhoneOutgoing size={iconSz} className="shrink-0" />
                          <span>{isWide ? "Giden: " : "Ç:"}<AnimatedNumber value={outCnt} /></span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openAgentCallDetailModal(u, state, "missed");
                          }}
                          title={`Cevapsız Çağrı: ${missCnt} — Detay için tıklayın`}
                          className={`inline-flex items-center gap-1 rounded-md bg-rose-500/10 dark:bg-rose-500/15 hover:bg-rose-500/20 dark:hover:bg-rose-500/25 border border-rose-500/30 hover:border-rose-500/60 text-rose-700 dark:text-rose-300 font-extrabold font-mono cursor-pointer transition-all hover:scale-[1.03] active:scale-95 ${sizeCls}`}
                        >
                          <PhoneMissed size={iconSz} className="shrink-0" />
                          <span>{isWide ? "Cevapsız: " : "Y:"}<AnimatedNumber value={missCnt} /></span>
                        </button>
                      </>
                    )}
                    {showTransferOut && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openAgentCallDetailModal(u, state, "transfer_out");
                        }}
                        title={`Transfer Ettiği Çağrı: ${trOutCnt} — Detay için tıklayın`}
                        className={`inline-flex items-center gap-1 rounded-md bg-amber-500/10 dark:bg-amber-500/15 hover:bg-amber-500/20 dark:hover:bg-amber-500/25 border border-amber-500/35 hover:border-amber-500/65 text-amber-700 dark:text-amber-300 font-extrabold font-mono cursor-pointer transition-all hover:scale-[1.03] active:scale-95 ${sizeCls}`}
                      >
                        <ArrowUpRight size={iconSz} className="shrink-0" />
                        <span>{isWide ? "Trf. Etti: " : "T↗:"}<AnimatedNumber value={trOutCnt} /></span>
                      </button>
                    )}
                    {showTransferIn && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openAgentCallDetailModal(u, state, "transfer_in");
                        }}
                        title={`Transferden Aldığı Çağrı: ${trInCnt} — Detay için tıklayın`}
                        className={`inline-flex items-center gap-1 rounded-md bg-violet-500/10 dark:bg-violet-500/15 hover:bg-violet-500/20 dark:hover:bg-violet-500/25 border border-violet-500/35 hover:border-violet-500/65 text-violet-700 dark:text-violet-300 font-extrabold font-mono cursor-pointer transition-all hover:scale-[1.03] active:scale-95 ${sizeCls}`}
                      >
                        <ArrowDownLeft size={iconSz} className="shrink-0" />
                        <span>{isWide ? "Trf. Aldı: " : "T↙:"}<AnimatedNumber value={trInCnt} /></span>
                      </button>
                    )}
                  </div>
                );
              };

              const renderLoginShiftBadge = (state, mode = "standard") => {
                if (!showField("login_shift")) return null;
                const loginTimeLabel = resolveLoginTimeLabel(state);
                const liveShiftSec = getLiveShiftSeconds(state);
                const shiftStr = formatShiftSeconds(liveShiftSec);

                if (mode === "detailed") {
                  return (
                    <div
                      title={`İlk Giriş (Login): ${loginTimeLabel} • Toplam Mesai: ${shiftStr}`}
                      className="px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/75 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2 text-[10px] font-mono"
                    >
                      <span className="inline-flex items-center gap-1.5 font-extrabold text-slate-700 dark:text-slate-200 min-w-0">
                        <Clock size={12} className="text-emerald-500 shrink-0" />
                        <span className="text-[9px] font-sans font-extrabold uppercase text-slate-400">Login:</span>
                        <span className="truncate">{loginTimeLabel}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-extrabold text-slate-700 dark:text-slate-200 shrink-0">
                        <span className="text-[9px] font-sans font-extrabold uppercase text-slate-400">Mesai:</span>
                        <span>{shiftStr}</span>
                      </span>
                    </div>
                  );
                }

                if (mode === "compact") {
                  return (
                    <div
                      title={`İlk Giriş (Login): ${loginTimeLabel} • Toplam Mesai: ${shiftStr}`}
                      className="flex items-center justify-between gap-1 px-1.5 py-1 rounded-lg bg-white/75 dark:bg-slate-900/75 border border-slate-200/60 dark:border-slate-800 text-[8px] font-mono font-bold text-slate-600 dark:text-slate-300"
                    >
                      <span className="inline-flex items-center gap-1 truncate">
                        <Clock size={9} className="text-emerald-500 shrink-0" />
                        <span>{loginTimeLabel}</span>
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 shrink-0">{shiftStr}</span>
                    </div>
                  );
                }

                return (
                  <div
                    title={`İlk Giriş (Login): ${loginTimeLabel} • Toplam Mesai: ${shiftStr}`}
                    className="px-2.5 py-1.5 rounded-xl bg-white/80 dark:bg-slate-900/75 border border-slate-200/65 dark:border-slate-800 flex items-center justify-between gap-2 text-[9px] font-mono"
                  >
                    <span className="inline-flex items-center gap-1 font-extrabold text-slate-700 dark:text-slate-200 truncate">
                      <Clock size={10} className="text-emerald-500 shrink-0" />
                      <span>Login: {loginTimeLabel}</span>
                    </span>
                    <span className="font-bold text-slate-500 dark:text-slate-400 shrink-0">
                      Mesai: {shiftStr}
                    </span>
                  </div>
                );
              };

              const renderBreakUsageBadges = (state, mode = "standard") => {
                if (!showField("break_usage")) return null;
                const breakdownList = Array.isArray(state.breakBreakdown) ? state.breakBreakdown : [];
                const isTiny = mode === "compact";
                const isWide = mode === "detailed" || mode === "list";
                const bcMap = statusColors?.breakColors || {};

                // Combine configured system breaks (respecting per-break toggles) + any used/active runtime breaks
                const items = [];
                const seenNamesLower = new Set();

                (Array.isArray(breaks) ? breaks : []).forEach((b) => {
                  if (!b || typeof b !== "object") return;
                  const bName = String(b.name || "").trim();
                  if (!bName) return;
                  const bIdStr = b.id != null && String(b.id).trim() !== "" ? String(b.id).trim() : bName;
                  const keyId = `break:${bIdStr}`;
                  const altKey = `break:${bName}`;
                  if (agentCardFields?.[keyId] === false || (altKey !== keyId && agentCardFields?.[altKey] === false)) {
                    return;
                  }
                  const normLower = bName.toLowerCase();
                  if (seenNamesLower.has(normLower)) return;
                  seenNamesLower.add(normLower);

                  const matched = breakdownList.find(
                    (item) => String(item?.name || "").trim().toLowerCase() === normLower
                  );
                  const sec = matched ? getLiveBreakItemSeconds(matched) : 0;
                  const isActive = Boolean(matched?.active);
                  const count = matched?.count || 0;
                  const bHex =
                    bcMap[bName] ||
                    bcMap[bIdStr] ||
                    b.color ||
                    statusColors?.break ||
                    DEFAULT_STATUS_COLORS.break;

                  items.push({ name: bName, sec, isActive, count, hex: bHex });
                });

                // Include any extra/auto breaks recorded today that are not in the system breaks list
                breakdownList.forEach((bItem) => {
                  const bName = String(bItem?.name || "").trim();
                  if (!bName) return;
                  const normLower = bName.toLowerCase();
                  if (seenNamesLower.has(normLower)) return;
                  if (agentCardFields?.[`break:${bName}`] === false) return;
                  seenNamesLower.add(normLower);

                  const sec = getLiveBreakItemSeconds(bItem);
                  const isAuto = isAutoBreakState({ status: "Molada", breakType: bName });
                  const bHex = isAuto
                    ? (statusColors?.autoBreak || DEFAULT_STATUS_COLORS.autoBreak)
                    : (bcMap[bName] || statusColors?.break || DEFAULT_STATUS_COLORS.break);
                  items.push({
                    name: bName,
                    sec,
                    isActive: Boolean(bItem.active),
                    count: bItem.count || 1,
                    hex: bHex
                  });
                });

                if (items.length === 0) {
                  return null;
                }

                const totalLiveBreakSec = items.reduce((acc, item) => acc + (item.sec || 0), 0);

                return (
                  <div className="flex flex-wrap items-center gap-1">
                    {items.map((bItem, bi) => {
                      const hasUsage = bItem.sec > 0 || bItem.isActive;
                      return (
                        <span
                          key={`${bItem.name}-${bi}`}
                          title={`${bItem.name}: ${formatSeconds(bItem.sec)}${bItem.count > 0 ? ` (${bItem.count} kez)` : ""}${bItem.isActive ? " • Şu an molada" : ""}`}
                          style={
                            hasUsage
                              ? {
                                  backgroundColor: hexToRgba(bItem.hex, bItem.isActive ? 0.20 : 0.12),
                                  borderColor: hexToRgba(bItem.hex, bItem.isActive ? 0.55 : 0.35)
                                }
                              : undefined
                          }
                          className={`inline-flex items-center gap-1 rounded-md border font-bold ${
                            hasUsage
                              ? "text-slate-700 dark:text-slate-200"
                              : "bg-white/70 dark:bg-slate-900/60 border-slate-200/70 dark:border-slate-800 text-slate-400 dark:text-slate-500"
                          } ${isTiny ? "px-1.5 py-0.5 text-[8px]" : "px-2 py-0.5 text-[9px]"}`}
                        >
                          <span
                            style={{ backgroundColor: bItem.hex }}
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              bItem.isActive ? "animate-pulse" : hasUsage ? "" : "opacity-65"
                            }`}
                          />
                          <span className="truncate max-w-[92px]">{bItem.name}:</span>
                          <span
                            className={`font-mono shrink-0 ${
                              bItem.isActive || bItem.sec > 0 ? "font-extrabold" : "font-semibold"
                            }`}
                          >
                            {formatSeconds(bItem.sec)}
                          </span>
                        </span>
                      );
                    })}
                    {isWide && totalLiveBreakSec > 0 && items.length > 1 && (
                      <span className="text-[9px] font-mono font-bold text-slate-500 dark:text-slate-400 ml-0.5">
                        (Top: {formatSeconds(totalLiveBreakSec)})
                      </span>
                    )}
                  </div>
                );
              };

              const isGroupingActive = Boolean(agentGroupBy && agentGroupBy !== "none");
              const toggleGroupCollapsed = (gKey) => {
                setCollapsedGroups((prev) => ({ ...prev, [gKey]: !prev[gKey] }));
              };

              const buildAgentGroups = (usersList) => {
                const groupsMap = new Map();
                const ensureGroup = (key, label, meta = {}) => {
                  if (!groupsMap.has(key)) {
                    groupsMap.set(key, {
                      key,
                      label,
                      iconType: meta.iconType || "dot",
                      accentHex: meta.accentHex || "#6366f1",
                      sortOrder: meta.sortOrder ?? 1,
                      users: [],
                      counts: { total: 0, available: 0, busy: 0, onBreak: 0 }
                    });
                  }
                  return groupsMap.get(key);
                };

                const pushUserToGroup = (grp, u, st) => {
                  grp.users.push(u);
                  grp.counts.total += 1;
                  if (st?.status === "Müsait") grp.counts.available += 1;
                  else if (st?.status === "Görüşmede" || st?.status === "Meşgul") grp.counts.busy += 1;
                  else if (st?.status === "Molada") grp.counts.onBreak += 1;
                };

                usersList.forEach((u) => {
                  const st =
                    agentsState[u.id] ||
                    agentsState[String(u.id)] ||
                    agentsState[String(u.extension)] || { status: "Müsait", duration: 0, callsToday: 0 };

                  if (agentGroupBy === "department") {
                    const dName = resolveAgentDepartment(u, st);
                    const grp = dName
                      ? ensureGroup(`dept:${dName}`, dName, { iconType: "department", accentHex: "#6366f1", sortOrder: 1 })
                      : ensureGroup("dept:__none__", "Departmansız", { iconType: "department", accentHex: "#94a3b8", sortOrder: 2 });
                    pushUserToGroup(grp, u, st);
                    return;
                  }

                  if (agentGroupBy === "subscriber_group") {
                    const sgList = resolveAgentSubscriberGroups(u, st);
                    if (sgList.length === 0) {
                      const grp = ensureGroup("sgrp:__none__", "Abone Grubu Yok", {
                        iconType: "subscriber_group",
                        accentHex: "#94a3b8",
                        sortOrder: 2
                      });
                      pushUserToGroup(grp, u, st);
                    } else {
                      sgList.forEach((sgName) => {
                        const grp = ensureGroup(`sgrp:${sgName}`, sgName, {
                          iconType: "subscriber_group",
                          accentHex: "#0891b2",
                          sortOrder: 1
                        });
                        pushUserToGroup(grp, u, st);
                      });
                    }
                    return;
                  }

                  if (agentGroupBy === "status") {
                    const stLabel = String(st?.status || "Müsait");
                    const statusOrderMap = {
                      Görüşmede: { order: 1, hex: busyHex },
                      Meşgul: { order: 1, hex: busyHex },
                      "ACW / İşlemde": { order: 2, hex: "#6366f1" },
                      Müsait: { order: 3, hex: availHex },
                      Molada: { order: 4, hex: breakHex }
                    };
                    const stMeta = statusOrderMap[stLabel] || { order: 99, hex: "#64748b" };
                    const grp = ensureGroup(`status:${stLabel}`, stLabel, {
                      iconType: "dot",
                      accentHex: stMeta.hex,
                      sortOrder: stMeta.order
                    });
                    pushUserToGroup(grp, u, st);
                    return;
                  }

                  if (agentGroupBy === "break_status") {
                    if (st?.status === "Molada") {
                      const bLabel = st.breakType || (isAutoBreakState(st) ? "Otomatik Mola" : "Mola");
                      const bHex = resolveAgentStatusHex(st, statusColors);
                      const grp = ensureGroup(`break:${bLabel}`, bLabel, {
                        iconType: "break",
                        accentHex: bHex,
                        sortOrder: 1
                      });
                      pushUserToGroup(grp, u, st);
                    } else {
                      const grp = ensureGroup("break:__active__", "Aktif / Mola Dışı", {
                        iconType: "dot",
                        accentHex: availHex,
                        sortOrder: 2
                      });
                      pushUserToGroup(grp, u, st);
                    }
                  }
                });

                return Array.from(groupsMap.values()).sort((a, b) => {
                  if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
                  return String(a.label || "").localeCompare(String(b.label || ""), "tr");
                });
              };

              const agentGroups = isGroupingActive ? buildAgentGroups(filteredUsers) : [];

              const renderGroupHeader = (group, isList = false) => {
                const isCollapsed = Boolean(collapsedGroups[group.key]);
                return (
                  <button
                    key={`grp-hdr-${group.key}`}
                    type="button"
                    onClick={() => toggleGroupCollapsed(group.key)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl border transition-all cursor-pointer text-left ${
                      isList
                        ? "bg-slate-100/85 dark:bg-slate-800/75 border-slate-200/80 dark:border-slate-700/80 hover:bg-slate-100 dark:hover:bg-slate-800 mt-1.5"
                        : "bg-slate-50/90 dark:bg-slate-950/75 border-slate-200/80 dark:border-slate-800 hover:bg-slate-100/80 dark:hover:bg-slate-900"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-slate-400 shrink-0">
                        {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                      </span>
                      {group.iconType === "department" ? (
                        <Building2 size={13} style={{ color: group.accentHex }} className="shrink-0" />
                      ) : group.iconType === "subscriber_group" ? (
                        <Users size={13} style={{ color: group.accentHex }} className="shrink-0" />
                      ) : group.iconType === "ai" ? (
                        <Bot size={13} className="text-purple-500 shrink-0" />
                      ) : group.iconType === "queue" ? (
                        <Clock size={13} className="text-amber-500 shrink-0" />
                      ) : group.iconType === "break" ? (
                        <span
                          style={{ backgroundColor: group.accentHex }}
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                        />
                      ) : (
                        <span
                          style={{ backgroundColor: group.accentHex }}
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                        />
                      )}
                      <span className="text-[11px] font-extrabold text-slate-800 dark:text-white uppercase tracking-wide truncate">
                        {group.label}
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-[9px] font-extrabold font-mono text-slate-600 dark:text-slate-300 shrink-0">
                        <AnimatedNumber value={group.counts.total} /> {group.iconType === "ai" || group.iconType === "queue" ? "Çağrı" : "Temsilci"}
                      </span>
                    </div>

                    {group.iconType !== "ai" && group.iconType !== "queue" && (
                      <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                        {group.counts.busy > 0 && (
                          <span
                            style={{
                              backgroundColor: hexToRgba(busyHex, 0.14),
                              borderColor: hexToRgba(busyHex, 0.35),
                              color: busyHex
                            }}
                            className="px-1.5 py-0.5 rounded-md border text-[9px] font-extrabold font-mono"
                          >
                            <AnimatedNumber value={group.counts.busy} /> Görüşmede
                          </span>
                        )}
                        {group.counts.available > 0 && (
                          <span
                            style={{
                              backgroundColor: hexToRgba(availHex, 0.14),
                              borderColor: hexToRgba(availHex, 0.35),
                              color: availHex
                            }}
                            className="px-1.5 py-0.5 rounded-md border text-[9px] font-extrabold font-mono"
                          >
                            <AnimatedNumber value={group.counts.available} /> Müsait
                          </span>
                        )}
                        {group.counts.onBreak > 0 && (
                          <span
                            style={{
                              backgroundColor: hexToRgba(breakHex, 0.14),
                              borderColor: hexToRgba(breakHex, 0.35),
                              color: breakHex
                            }}
                            className="px-1.5 py-0.5 rounded-md border text-[9px] font-extrabold font-mono"
                          >
                            <AnimatedNumber value={group.counts.onBreak} /> Molada
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                );
              };

              return (
                <div
                  key={widget.id}
                  className={`${colClass} p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm space-y-4 min-h-[380px]`}
                >
                  {/* Widget Header with Right-Aligned Magnifying Glass Search Icon */}
                  <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/60 pb-3.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Volume2 size={15} className="text-violet-500 shrink-0" />
                      <h4 className="font-extrabold text-xs text-slate-850 dark:text-white uppercase tracking-wider">
                        Temsilci & AI Çağrı Meşguliyet Durumları
                      </h4>
                      <span className="px-2 py-0.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/50 dark:border-slate-800 text-[9px] font-extrabold text-slate-500 uppercase">
                        {agentStatusFilter === "ALL" && !agentSearchQuery.trim()
                          ? `${loggedInUsers.length} Aktif Temsilci`
                          : `${filteredUsers.length}/${loggedInUsers.length} Aktif Temsilci`}
                        {aiOnlyCallsList.length > 0 ? ` • ${aiOnlyCallsList.length} AI` : ""}
                        {queueWaitingCallsList.length > 0 ? ` • ${queueWaitingCallsList.length} Kuyrukta` : ""}
                      </span>
                    </div>

                    {/* Right-aligned Magnifying Glass Icon */}
                    <div className="flex items-center gap-1.5">
                      {(isSearchOpen || agentSearchQuery) && (
                        <div className="relative flex items-center animate-in fade-in duration-150">
                          <input
                            type="text"
                            autoFocus
                            value={agentSearchQuery}
                            onChange={(e) => setAgentSearchQuery(e.target.value)}
                            placeholder="İsim, dahili, grup..."
                            className="pl-2.5 pr-6 py-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-[10px] font-bold text-slate-700 dark:text-slate-200 focus:outline-none w-40"
                          />
                          {agentSearchQuery && (
                            <button
                              type="button"
                              onClick={() => {
                                setAgentSearchQuery("");
                                setIsSearchOpen(false);
                              }}
                              className="absolute right-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-white"
                            >
                              <X size={11} />
                            </button>
                          )}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (isSearchOpen && agentSearchQuery) {
                            setAgentSearchQuery("");
                          }
                          setIsSearchOpen(!isSearchOpen);
                        }}
                        title="Temsilci Ara"
                        className={`h-7 w-7 rounded-xl border flex items-center justify-center transition-all cursor-pointer ${
                          isSearchOpen || agentSearchQuery
                            ? `${bg} text-white border-transparent shadow-sm`
                            : "bg-slate-50 dark:bg-slate-950 text-slate-500 hover:text-slate-800 dark:hover:text-white border-slate-200/70 dark:border-slate-800"
                        }`}
                      >
                        <Search size={13} />
                      </button>
                    </div>
                  </div>

                  {filteredUsers.length === 0 && aiOnlyCallsList.length === 0 && queueWaitingCallsList.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-400 italic">
                      {loggedInUsers.length === 0
                        ? "Şu anda çağrı merkezi oturumu açmış (Login) aktif temsilci bulunmuyor."
                        : "Seçilen filtreye uygun aktif temsilci bulunamadı."}
                    </div>
                  ) : isListMode ? (
                    /* SATIR (LİSTE) GÖRÜNÜMÜ — Özelleştirilebilir & Sıralanabilir Sütunlar (Her Mola Ayrı Sütun) */
                    (() => {
                      const effectiveListCols = resolveEffectiveListColumns(agentListColumns, breaks);
                      const visibleColsRaw = effectiveListCols.filter((c) => c.enabled);
                      const visibleCols = visibleColsRaw.length > 0 ? visibleColsRaw : effectiveListCols.slice(0, 1);
                      const listGridTemplate = visibleCols.map((c) => c.track || "minmax(90px, 1fr)").join(" ");
                      const tracksMinSum = visibleCols.reduce((acc, c) => acc + (Number(c.minPx) || 90), 0);
                      const gapsPx = Math.max(0, visibleCols.length - 1) * 8;
                      const listMinWidthPx = tracksMinSum + gapsPx + 32;
                      const bcMap = statusColors?.breakColors || {};

                      const resolveBreakColHex = (col) => {
                        const isAuto = isAutoBreakState({ status: "Molada", breakType: col.breakName || col.label });
                        if (isAuto) return statusColors?.autoBreak || DEFAULT_STATUS_COLORS.autoBreak;
                        return (
                          (col.breakId && bcMap[col.breakId]) ||
                          (col.breakName && bcMap[col.breakName]) ||
                          col.breakColor ||
                          statusColors?.break ||
                          DEFAULT_STATUS_COLORS.break
                        );
                      };

                      const listSections = isGroupingActive
                        ? agentGroups
                        : [{ key: "__flat__", isFlat: true, users: filteredUsers }];

                      return (
                        <div className={`overflow-x-auto ${openMenuCardId || openSupMenuCardId ? "pb-48 -mb-44" : "pb-2"}`}>
                          <div className="space-y-2 w-full" style={{ minWidth: `${listMinWidthPx}px` }}>
                            {/* Dynamic Column Headers */}
                            <div
                              style={{ gridTemplateColumns: listGridTemplate }}
                              className="grid items-center gap-2 px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/60 dark:border-slate-800/70 text-[10px] font-extrabold text-slate-400 uppercase tracking-wide"
                            >
                              {visibleCols.map((col) => {
                                const isRight = col.id === "actions";
                                const isCenter =
                                  col.id === "total_calls" ||
                                  col.id === "transfer_out" ||
                                  col.id === "transfer_in" ||
                                  col.isBreak;
                                const bHex = col.isBreak ? resolveBreakColHex(col) : "";
                                return (
                                  <div
                                    key={col.id}
                                    className={`flex items-center gap-1 min-w-0 ${
                                      isRight ? "justify-end text-right" : isCenter ? "justify-center text-center" : ""
                                    }`}
                                    title={col.desc || col.label}
                                  >
                                    {col.isBreak && (
                                      <span
                                        style={{ backgroundColor: bHex }}
                                        className="w-2 h-2 rounded-full shrink-0"
                                      />
                                    )}
                                    <span className="truncate">{col.label}</span>
                                  </div>
                                );
                              })}
                            </div>

                            {/* Active AI Calls Group Header (when grouping is active) */}
                            {isGroupingActive && showAiCalls && aiOnlyCallsList.length > 0 &&
                              renderGroupHeader(
                                {
                                  key: "__ai_calls__",
                                  label: "AI Asistan Çağrıları",
                                  iconType: "ai",
                                  accentHex: "#9333ea",
                                  counts: {
                                    total: aiOnlyCallsList.length,
                                    available: 0,
                                    busy: aiOnlyCallsList.length,
                                    onBreak: 0
                                  }
                                },
                                true
                              )}

                            {/* Active AI Calls Rows */}
                            {showAiCalls &&
                              !(isGroupingActive && collapsedGroups["__ai_calls__"]) &&
                              aiOnlyCallsList.map((ac) => {
                                const cardId = `ai-call-${ac.id}`;
                                const isMenuOpen = openMenuCardId === cardId;
                                const callerDisplay = ac.caller_name
                                  ? `${ac.caller_name} (${ac.caller_number})`
                                  : ac.caller_number || "Bilinmeyen Numara";

                                return (
                                  <div
                                    key={cardId}
                                    style={{ gridTemplateColumns: listGridTemplate }}
                                    className="grid items-center gap-2 px-3 py-2.5 rounded-2xl bg-purple-50/45 dark:bg-purple-950/20 border border-purple-200/80 dark:border-purple-900/40 border-l-4 border-l-purple-500 relative transition-all"
                                  >
                                    {visibleCols.map((col) => {
                                      if (col.id === "agent") {
                                        return (
                                          <div key={col.id} className="flex items-center gap-3 min-w-0">
                                            <div className="relative shrink-0">
                                              <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-900/50 border border-purple-200 dark:border-purple-800 flex items-center justify-center text-purple-600 dark:text-purple-300">
                                                <Bot size={20} />
                                              </div>
                                              <span className="absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full bg-white dark:bg-slate-900 flex items-center justify-center">
                                                <span className="relative flex h-2.5 w-2.5">
                                                  <span className="absolute inline-flex h-full w-full rounded-full opacity-75 bg-purple-500 animate-ping" />
                                                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-purple-600" />
                                                </span>
                                              </span>
                                            </div>
                                            <div className="min-w-0 flex-1">
                                              <div className="flex items-center gap-1.5 min-w-0">
                                                <p className="text-xs font-extrabold text-slate-800 dark:text-white truncate">
                                                  AI Asistan
                                                </p>
                                                <span className="px-1.5 py-0.5 rounded bg-white/85 dark:bg-slate-900/85 border border-purple-200/70 dark:border-purple-800 text-[9px] font-mono font-bold text-purple-600 dark:text-purple-400 shrink-0">
                                                  {ac.callee_number || "200"}
                                                </span>
                                              </div>
                                            </div>
                                          </div>
                                        );
                                      }
                                      if (col.id === "status") {
                                        return (
                                          <div key={col.id} className="min-w-0">
                                            <span className="inline-flex px-2.5 py-0.5 rounded-lg border text-[9px] font-extrabold uppercase bg-purple-100/80 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800">
                                              AI Görüşmede
                                            </span>
                                          </div>
                                        );
                                      }
                                      if (col.id === "activity") {
                                        return (
                                          <div key={col.id} className="min-w-0">
                                            <p className="font-mono text-xs font-black text-purple-700 dark:text-purple-300">
                                              CANLI
                                            </p>
                                            <p className="text-[10px] font-bold text-purple-600 dark:text-purple-400 truncate">
                                              {callerDisplay}
                                            </p>
                                          </div>
                                        );
                                      }
                                      if (col.id === "calls") {
                                        return (
                                          <div key={col.id}>
                                            <span className="px-2 py-0.5 rounded-lg bg-white/90 dark:bg-slate-900/90 border border-purple-200/70 dark:border-purple-800 text-[9px] font-extrabold text-purple-700 dark:text-purple-300">
                                              AI Sesli Kanal
                                            </span>
                                          </div>
                                        );
                                      }
                                      if (col.id === "actions") {
                                        return (
                                          <div key={col.id} className="flex items-center justify-end gap-1">
                                            {renderAiMonitorButton(ac, cardId, isMenuOpen, callerDisplay, "h-7 w-7", 13)}
                                          </div>
                                        );
                                      }
                                      return (
                                        <div
                                          key={col.id}
                                          className={`text-[10px] font-bold text-slate-400 ${
                                            col.id === "total_calls" ||
                                            col.id === "transfer_out" ||
                                            col.id === "transfer_in" ||
                                            col.isBreak
                                              ? "text-center"
                                              : ""
                                          }`}
                                        >
                                          —
                                        </div>
                                      );
                                    })}
                                  </div>
                                );
                              })}

                            {/* Queue Waiting Calls Group Header (when grouping is active) */}
                            {isGroupingActive && queueWaitingCallsList.length > 0 &&
                              renderGroupHeader(
                                {
                                  key: "__queue_waiting_calls__",
                                  label: "Kuyrukta Bekleyen Çağrılar",
                                  iconType: "queue",
                                  accentHex: "#f59e0b",
                                  counts: {
                                    total: queueWaitingCallsList.length,
                                    available: 0,
                                    busy: 0,
                                    onBreak: 0
                                  }
                                },
                                true
                              )}

                            {/* Queue Waiting Calls Rows */}
                            {!(isGroupingActive && collapsedGroups["__queue_waiting_calls__"]) &&
                              queueWaitingCallsList.map((ac) => {
                                const cardId = `queue-call-${ac.id}`;
                                const isMenuOpen = openMenuCardId === cardId;
                                const callerDisplay = ac.caller_name
                                  ? `${ac.caller_name} (${ac.caller_number})`
                                  : ac.caller_number || "Bilinmeyen Numara";
                                const qLabel = ac.queue_name || "Çağrı Kuyruğu";
                                const qExt = ac.queue_extension || ac.callee_number || "";

                                return (
                                  <div
                                    key={cardId}
                                    style={{ gridTemplateColumns: listGridTemplate }}
                                    className="grid items-center gap-2 px-3 py-2.5 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/40 border-l-4 border-l-amber-500 relative transition-all"
                                  >
                                    {visibleCols.map((col) => {
                                      if (col.id === "agent") {
                                        return (
                                          <div key={col.id} className="flex items-center gap-3 min-w-0">
                                            <div className="relative shrink-0">
                                              <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/50 border border-amber-200 dark:border-amber-800 flex items-center justify-center text-amber-600 dark:text-amber-300">
                                                <Clock size={18} />
                                              </div>
                                              <span className="absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full bg-white dark:bg-slate-900 flex items-center justify-center">
                                                <span className="relative flex h-2.5 w-2.5">
                                                  <span className="absolute inline-flex h-full w-full rounded-full opacity-75 bg-amber-500 animate-ping" />
                                                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500" />
                                                </span>
                                              </span>
                                            </div>
                                            <div className="min-w-0 flex-1">
                                              <div className="flex items-center gap-1.5 min-w-0">
                                                <p className="text-xs font-extrabold text-slate-800 dark:text-white truncate">
                                                  {qLabel}
                                                </p>
                                                {qExt && (
                                                  <span className="px-1.5 py-0.5 rounded bg-white/85 dark:bg-slate-900/85 border border-amber-200/70 dark:border-amber-800 text-[9px] font-mono font-bold text-amber-700 dark:text-amber-400 shrink-0">
                                                    {qExt}
                                                  </span>
                                                )}
                                              </div>
                                            </div>
                                          </div>
                                        );
                                      }
                                      if (col.id === "status") {
                                        return (
                                          <div key={col.id} className="min-w-0">
                                            <span className="inline-flex px-2.5 py-0.5 rounded-lg border text-[9px] font-extrabold uppercase bg-amber-100/80 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800">
                                              Kuyrukta Bekliyor
                                            </span>
                                          </div>
                                        );
                                      }
                                      if (col.id === "activity") {
                                        return (
                                          <div key={col.id} className="min-w-0">
                                            <p className="font-mono text-xs font-black text-amber-700 dark:text-amber-300">
                                              BEKLİYOR
                                            </p>
                                            <p className="text-[10px] font-bold text-amber-700/90 dark:text-amber-400 truncate">
                                              {callerDisplay}
                                            </p>
                                          </div>
                                        );
                                      }
                                      if (col.id === "calls") {
                                        return (
                                          <div key={col.id}>
                                            <span className="px-2 py-0.5 rounded-lg bg-white/90 dark:bg-slate-900/90 border border-amber-200/70 dark:border-amber-800 text-[9px] font-extrabold text-amber-700 dark:text-amber-300">
                                              Kuyruk Bekleme
                                            </span>
                                          </div>
                                        );
                                      }
                                      if (col.id === "actions") {
                                        return (
                                          <div key={col.id} className="flex items-center justify-end gap-1">
                                            {renderAiMonitorButton(ac, cardId, isMenuOpen, callerDisplay, "h-7 w-7", 13)}
                                          </div>
                                        );
                                      }
                                      return (
                                        <div
                                          key={col.id}
                                          className={`text-[10px] font-bold text-slate-400 ${
                                            col.id === "total_calls" ||
                                            col.id === "transfer_out" ||
                                            col.id === "transfer_in" ||
                                            col.isBreak
                                              ? "text-center"
                                              : ""
                                          }`}
                                        >
                                          —
                                        </div>
                                      );
                                    })}
                                  </div>
                                );
                              })}

                            {/* Human Agent Rows (Flat or Grouped) */}
                            {listSections.map((sec) => (
                              <React.Fragment key={sec.key}>
                                {!sec.isFlat && renderGroupHeader(sec, true)}
                                {(sec.isFlat || !collapsedGroups[sec.key]) &&
                                  sec.users.map((u) => {
                                    const state = agentsState[u.id] ||
                                      agentsState[String(u.id)] ||
                                      agentsState[String(u.extension)] || { status: "Müsait", duration: 0, callsToday: 0 };
                                    const rowKey = sec.isFlat ? u.id : `${sec.key}-${u.id}`;
                                    const cardId = sec.isFlat ? `user-${u.id}` : `user-${sec.key}-${u.id}`;
                                    const isMenuOpen = openMenuCardId === cardId;
                              const liveDuration = getLiveDuration(state);
                              const deptName = resolveAgentDepartment(u, state);
                              const subGroupsList = resolveAgentSubscriberGroups(u, state);
                              const breakBreakdownList = Array.isArray(state.breakBreakdown) ? state.breakBreakdown : [];

                              const isLongCallAlarm =
                                state.status === "Görüşmede" &&
                                liveDuration >= (Number(thresholds.maxCallDurationSec) || 300);
                              const isBreakLimitExceeded =
                                state.status === "Molada" &&
                                Number(state.breakMaxMinutes) > 0 &&
                                liveDuration > Number(state.breakMaxMinutes) * 60;
                              const isLongBreakAlarm =
                                state.status === "Molada" &&
                                (isBreakLimitExceeded || liveDuration >= (Number(thresholds.maxBreakDurationSec) || 900));

                              const activeHex = resolveAgentStatusHex(state, statusColors);
                              const isAlarm = isLongCallAlarm || isLongBreakAlarm;

                              let activityLabel = "Çağrı bekliyor";
                              if (state.status === "Görüşmede") {
                                activityLabel = state.caller || "Aktif Görüşme";
                              } else if (state.status === "ACW / İşlemde") {
                                activityLabel = "Çağrı Sonrası İşlem (ACW)";
                              } else if (state.status === "Molada") {
                                activityLabel = `${state.breakType || "Mola"}${isBreakLimitExceeded ? " • SÜRE AŞIMI!" : ""}`;
                              }

                              const inCnt = Number(state.inboundCalls) || 0;
                              const outCnt = Number(state.outboundCalls) || 0;
                              const missCnt = Number(state.missedCalls) || 0;
                              const trOutCnt = Number(state.transferredOutCalls) || 0;
                              const trInCnt = Number(state.transferredInCalls) || 0;

                              return (
                                <div
                                  key={rowKey}
                                  style={{
                                    gridTemplateColumns: listGridTemplate,
                                    backgroundColor: hexToRgba(activeHex, 0.08),
                                    borderColor: isAlarm ? "#ef4444" : hexToRgba(activeHex, 0.45),
                                    borderLeftColor: isAlarm ? "#ef4444" : activeHex
                                  }}
                                  className={`grid items-center gap-2 px-3 py-2.5 rounded-2xl border border-l-4 relative transition-all ${
                                    isAlarm ? "ring-2 ring-rose-500/30" : ""
                                  }`}
                                >
                                  {visibleCols.map((col) => {
                                    /* 1. TEMSİLCİ: Avatar + İsim + Dahili No */
                                    if (col.id === "agent") {
                                      return (
                                        <div key={col.id} className="flex items-center gap-3 min-w-0">
                                          <div className="relative shrink-0">
                                            <img
                                              src={u.avatar || "https://api.dicebear.com/7.x/avataaars/svg"}
                                              alt={u.full_name}
                                              className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/50 object-cover"
                                            />
                                            <span className="absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full bg-white dark:bg-slate-900 flex items-center justify-center border border-slate-100/50">
                                              <span className="relative flex h-2.5 w-2.5">
                                                <span
                                                  style={{ backgroundColor: activeHex }}
                                                  className="absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping"
                                                />
                                                <span
                                                  style={{ backgroundColor: activeHex }}
                                                  className="relative inline-flex rounded-full h-2.5 w-2.5"
                                                />
                                              </span>
                                            </span>
                                          </div>
                                          <div className="min-w-0 flex-1">
                                            <p className="text-xs font-extrabold text-slate-800 dark:text-white truncate">
                                              {u.full_name}
                                            </p>
                                            <p className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                                              Dahili: {u.extension}
                                            </p>
                                          </div>
                                        </div>
                                      );
                                    }

                                    /* 2. DEPARTMAN */
                                    if (col.id === "department") {
                                      return (
                                        <div key={col.id} className="min-w-0">
                                          {deptName ? (
                                            <span
                                              title={`Departman: ${deptName}`}
                                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/85 dark:bg-slate-900/85 border border-slate-200/70 dark:border-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-200 max-w-full"
                                            >
                                              <Building2 size={11} className="text-indigo-500 shrink-0" />
                                              <span className="truncate">{deptName}</span>
                                            </span>
                                          ) : (
                                            <span className="text-[10px] font-bold text-slate-400">—</span>
                                          )}
                                        </div>
                                      );
                                    }

                                    /* 3. ABONE GRUBU */
                                    if (col.id === "subscriber_group") {
                                      return (
                                        <div key={col.id} className="min-w-0">
                                          {subGroupsList.length > 0 ? (
                                            <span
                                              title={`Abone Grubu: ${subGroupsList.join(", ")}`}
                                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/85 dark:bg-slate-900/85 border border-slate-200/70 dark:border-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-200 max-w-full"
                                            >
                                              <Users size={11} className="text-cyan-600 dark:text-cyan-400 shrink-0" />
                                              <span className="truncate">{subGroupsList.join(", ")}</span>
                                            </span>
                                          ) : (
                                            <span className="text-[10px] font-bold text-slate-400">—</span>
                                          )}
                                        </div>
                                      );
                                    }

                                    /* 4. DURUM */
                                    if (col.id === "status") {
                                      return (
                                        <div key={col.id} className="min-w-0">
                                          <span
                                            style={{
                                              backgroundColor: hexToRgba(activeHex, 0.18),
                                              borderColor: hexToRgba(activeHex, 0.5),
                                              color: activeHex
                                            }}
                                            className="inline-flex px-2.5 py-1 rounded-xl border text-[9px] font-extrabold uppercase shrink-0"
                                          >
                                            {isAutoBreakState(state) ? "Otomatik Mola" : state.status}
                                          </span>
                                        </div>
                                      );
                                    }

                                    /* 5. AKTİVİTE (Canlı Süre + Çağrı bekliyor / Arayan / Mola) */
                                    if (col.id === "activity") {
                                      return (
                                        <div key={col.id} className="min-w-0 space-y-0.5">
                                          <p
                                            className={`font-mono text-xs font-black leading-tight ${
                                              isAlarm
                                                ? "text-rose-600 dark:text-rose-400 animate-pulse"
                                                : "text-slate-800 dark:text-white"
                                            }`}
                                          >
                                            {formatSeconds(liveDuration)}
                                          </p>
                                          <p
                                            className={`text-[10px] font-bold truncate flex items-center gap-1 ${
                                              isAlarm
                                                ? "text-rose-600 dark:text-rose-400"
                                                : "text-slate-600 dark:text-slate-300"
                                            }`}
                                          >
                                            {state.status === "Molada" && (
                                              <span
                                                style={{ backgroundColor: activeHex }}
                                                className="w-1.5 h-1.5 rounded-full shrink-0"
                                              />
                                            )}
                                            <span className="truncate">{activityLabel}</span>
                                          </p>
                                        </div>
                                      );
                                    }

                                    /* 5b. LOGİN SAATİ & CANLI MESAİ SÜRESİ */
                                    if (col.id === "login_shift") {
                                      const liveShiftSec = getLiveShiftSeconds(state);
                                      const loginTimeLabel = resolveLoginTimeLabel(state);
                                      return (
                                        <div key={col.id} className="min-w-0 space-y-0.5">
                                          <p
                                            title={`İlk Giriş (Login): ${loginTimeLabel}`}
                                            className="text-[10px] font-mono font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1 leading-tight"
                                          >
                                            <Clock size={10} className="text-emerald-500 shrink-0" />
                                            <span className="truncate">{loginTimeLabel}</span>
                                          </p>
                                          <p
                                            title={`Toplam Mesai Süresi: ${formatShiftSeconds(liveShiftSec)}`}
                                            className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 truncate"
                                          >
                                            Mesai: {formatShiftSeconds(liveShiftSec)}
                                          </p>
                                        </div>
                                      );
                                    }

                                    /* 6. ÇAĞRILAR (Gelen / Giden / Yanıtsız) */
                                    if (col.id === "calls") {
                                      return (
                                        <div key={col.id} className="flex flex-wrap items-center gap-1">
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              openAgentCallDetailModal(u, state, "inbound");
                                            }}
                                            title={`Gelen Çağrı: ${inCnt} — Detay için tıklayın`}
                                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-500/10 dark:bg-emerald-500/15 hover:bg-emerald-500/20 dark:hover:bg-emerald-500/25 border border-emerald-500/30 hover:border-emerald-500/60 text-emerald-700 dark:text-emerald-300 text-[9px] font-extrabold font-mono cursor-pointer transition-all hover:scale-[1.04] active:scale-95"
                                          >
                                            <PhoneIncoming size={10} className="shrink-0" />
                                            <span>G:{inCnt}</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              openAgentCallDetailModal(u, state, "outbound");
                                            }}
                                            title={`Giden Çağrı: ${outCnt} — Detay için tıklayın`}
                                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-sky-500/10 dark:bg-sky-500/15 hover:bg-sky-500/20 dark:hover:bg-sky-500/25 border border-sky-500/30 hover:border-sky-500/60 text-sky-700 dark:text-sky-300 text-[9px] font-extrabold font-mono cursor-pointer transition-all hover:scale-[1.04] active:scale-95"
                                          >
                                            <PhoneOutgoing size={10} className="shrink-0" />
                                            <span>Ç:{outCnt}</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              openAgentCallDetailModal(u, state, "missed");
                                            }}
                                            title={`Cevapsız Çağrı: ${missCnt} — Detay için tıklayın`}
                                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-500/10 dark:bg-rose-500/15 hover:bg-rose-500/20 dark:hover:bg-rose-500/25 border border-rose-500/30 hover:border-rose-500/60 text-rose-700 dark:text-rose-300 text-[9px] font-extrabold font-mono cursor-pointer transition-all hover:scale-[1.04] active:scale-95"
                                          >
                                            <PhoneMissed size={10} className="shrink-0" />
                                            <span>Y:{missCnt}</span>
                                          </button>
                                        </div>
                                      );
                                    }

                                    /* 6b. TRANSFER ETTİĞİ ÇAĞRILAR */
                                    if (col.id === "transfer_out") {
                                      return (
                                        <div key={col.id} className="flex items-center justify-center">
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              openAgentCallDetailModal(u, state, "transfer_out");
                                            }}
                                            title={`Transfer Ettiği Çağrı: ${trOutCnt} — Detay için tıklayın`}
                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/10 dark:bg-amber-500/15 hover:bg-amber-500/20 dark:hover:bg-amber-500/25 border border-amber-500/35 hover:border-amber-500/65 text-amber-700 dark:text-amber-300 text-[9px] font-extrabold font-mono cursor-pointer transition-all hover:scale-[1.04] active:scale-95"
                                          >
                                            <ArrowUpRight size={10} className="shrink-0" />
                                            <span>{trOutCnt}</span>
                                          </button>
                                        </div>
                                      );
                                    }

                                    /* 6c. TRANSFERDEN ALDIĞI ÇAĞRILAR */
                                    if (col.id === "transfer_in") {
                                      return (
                                        <div key={col.id} className="flex items-center justify-center">
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              openAgentCallDetailModal(u, state, "transfer_in");
                                            }}
                                            title={`Transferden Aldığı Çağrı: ${trInCnt} — Detay için tıklayın`}
                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-500/10 dark:bg-violet-500/15 hover:bg-violet-500/20 dark:hover:bg-violet-500/25 border border-violet-500/35 hover:border-violet-500/65 text-violet-700 dark:text-violet-300 text-[9px] font-extrabold font-mono cursor-pointer transition-all hover:scale-[1.04] active:scale-95"
                                          >
                                            <ArrowDownLeft size={10} className="shrink-0" />
                                            <span>{trInCnt}</span>
                                          </button>
                                        </div>
                                      );
                                    }

                                    /* 7. TOPLAM ÇAĞRI */
                                    if (col.id === "total_calls") {
                                      return (
                                        <div key={col.id} className="text-center">
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              openAgentCallDetailModal(u, state, "all");
                                            }}
                                            title={`Bugün Toplam ${state.callsToday || 0} Çağrı — Detay için tıklayın`}
                                            className="inline-flex items-center justify-center px-2 py-0.5 rounded-lg bg-white/90 dark:bg-slate-900/90 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/70 dark:border-slate-700 text-[10px] font-extrabold font-mono text-slate-700 dark:text-slate-200 cursor-pointer transition-all hover:scale-[1.03] active:scale-95"
                                          >
                                            {state.callsToday || 0} Çağrı
                                          </button>
                                        </div>
                                      );
                                    }

                                    /* 8. HER MOLA TÜRÜ İÇİN AYRI SÜTUN */
                                    if (col.isBreak) {
                                      const targetLower = String(col.breakName || col.label || "").trim().toLowerCase();
                                      const matchedBrk = breakBreakdownList.find(
                                        (bItem) => String(bItem?.name || "").trim().toLowerCase() === targetLower
                                      );
                                      const sec = matchedBrk ? getLiveBreakItemSeconds(matchedBrk) : 0;
                                      const isCurrentlyOnThisBreak = Boolean(
                                        matchedBrk?.active ||
                                        (state.status === "Molada" &&
                                          String(state.breakType || "").trim().toLowerCase() === targetLower)
                                      );
                                      const effectiveSec = sec > 0 ? sec : (isCurrentlyOnThisBreak ? liveDuration : 0);
                                      const bHex = resolveBreakColHex(col);

                                      return (
                                        <div key={col.id} className="flex items-center justify-center">
                                          {effectiveSec > 0 || isCurrentlyOnThisBreak ? (
                                            <span
                                              title={`${col.label}: ${formatSeconds(effectiveSec)}${matchedBrk?.count ? ` (${matchedBrk.count} kez)` : ""}${isCurrentlyOnThisBreak ? " • Aktif mola" : ""}`}
                                              style={{
                                                backgroundColor: hexToRgba(bHex, isCurrentlyOnThisBreak ? 0.22 : 0.13),
                                                borderColor: hexToRgba(bHex, isCurrentlyOnThisBreak ? 0.65 : 0.38)
                                              }}
                                              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg border text-[10px] font-mono font-extrabold text-slate-800 dark:text-white"
                                            >
                                              <span
                                                style={{ backgroundColor: bHex }}
                                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${isCurrentlyOnThisBreak ? "animate-pulse" : ""}`}
                                              />
                                              <span>{formatSeconds(effectiveSec)}</span>
                                            </span>
                                          ) : (
                                            <span className="text-[10px] font-mono font-bold text-slate-400/70 dark:text-slate-600">
                                              00:00
                                            </span>
                                          )}
                                        </div>
                                      );
                                    }

                                    /* 9. İŞLEM */
                                    if (col.id === "actions") {
                                      return (
                                        <div key={col.id} className="flex items-center justify-end gap-1 shrink-0">
                                          {renderHumanActionButtons(u, state, cardId, isMenuOpen, "h-7 w-7", 13)}
                                        </div>
                                      );
                                    }

                                    return <div key={col.id} />;
                                  })}
                                </div>
                              );
                            })}
                              </React.Fragment>
                            ))}
                          </div>
                        </div>
                      );
                    })()
                  ) : (
                    /* KART GÖRÜNÜMLERİ: BÜYÜK (detailed) / STANDART (standard) / KOMPAKT (compact) */
                    (() => {
                      const renderAiCard = (ac) => {
                          const cardId = `ai-call-${ac.id}`;
                          const isMenuOpen = openMenuCardId === cardId;
                          const callerDisplay = ac.caller_name
                            ? `${ac.caller_name} (${ac.caller_number})`
                            : ac.caller_number || "Bilinmeyen Numara";

                          if (isCompactMode) {
                            return (
                              <div
                                key={cardId}
                                className="p-2.5 bg-purple-50/40 dark:bg-purple-950/20 border border-purple-200/80 dark:border-purple-900/40 rounded-xl flex flex-col gap-2 relative"
                              >
                                <div className="flex items-center justify-between gap-1.5">
                                  <div className="flex items-center gap-2 min-w-0 flex-1">
                                    <div className="w-7 h-7 rounded-lg bg-purple-100 dark:bg-purple-900/50 border border-purple-200 dark:border-purple-800 flex items-center justify-center text-purple-600 dark:text-purple-300 shrink-0">
                                      <Bot size={14} />
                                    </div>
                                    <p className="text-[11px] font-extrabold text-slate-800 dark:text-white truncate">
                                      AI {showField("extension") ? `(${ac.callee_number || "200"})` : ""}
                                    </p>
                                  </div>
                                  {renderAiMonitorButton(ac, cardId, isMenuOpen, callerDisplay, "h-6 w-6", 11)}
                                </div>
                                <div className="flex items-center justify-between gap-1.5">
                                  {showField("status_badge") && (
                                    <span className="px-1.5 py-0.5 rounded-md border text-[8px] font-extrabold uppercase bg-purple-100/80 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800 shrink-0">
                                      AI Görüşmede
                                    </span>
                                  )}
                                  {showField("activity_detail") && (
                                    <span className="text-[9px] font-bold text-purple-600 dark:text-purple-400 truncate">
                                      {callerDisplay}
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          }

                          if (isDetailedMode) {
                            return (
                              <div
                                key={cardId}
                                className="p-4 sm:p-5 bg-purple-50/45 dark:bg-purple-950/20 border border-purple-200/80 dark:border-purple-900/40 rounded-2xl flex flex-col justify-between gap-3.5 shadow-sm relative"
                              >
                                <div className="absolute inset-x-0 top-0 h-1.5 rounded-t-2xl overflow-hidden pointer-events-none">
                                  <div className="w-full h-full bg-purple-500" />
                                </div>
                                <div className="flex items-start justify-between gap-3 pt-1">
                                  <div className="flex items-center gap-3 min-w-0 flex-1">
                                    <div className="relative shrink-0">
                                      <div className="w-12 h-12 rounded-2xl bg-purple-100 dark:bg-purple-900/50 border border-purple-200 dark:border-purple-800 flex items-center justify-center text-purple-600 dark:text-purple-300 shadow-sm">
                                        <Bot size={24} />
                                      </div>
                                      <span className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-white dark:bg-slate-900 flex items-center justify-center">
                                        <span className="relative flex h-2.5 w-2.5">
                                          <span className="absolute inline-flex h-full w-full rounded-full opacity-75 bg-purple-500 animate-ping" />
                                          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-purple-600" />
                                        </span>
                                      </span>
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <p className="text-sm font-extrabold text-slate-800 dark:text-white truncate">
                                        AI Asistan {showField("extension") ? `(${ac.callee_number || "200"})` : ""}
                                      </p>
                                      {showField("status_badge") && (
                                        <span className="inline-flex mt-1 px-2.5 py-0.5 rounded-lg border text-[10px] font-extrabold uppercase bg-purple-100/80 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800">
                                          AI Görüşmede
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  {renderAiMonitorButton(ac, cardId, isMenuOpen, callerDisplay, "h-8 w-8", 14)}
                                </div>
                                {showField("activity_detail") && (
                                  <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/75 border border-purple-200/60 dark:border-purple-900/50 flex items-center justify-between gap-2">
                                    <div className="min-w-0">
                                      <p className="text-[9px] font-extrabold uppercase tracking-wider text-purple-500">
                                        Aktif Arayan
                                      </p>
                                      <p className="text-xs font-extrabold text-slate-800 dark:text-white truncate mt-0.5">
                                        {callerDisplay}
                                      </p>
                                    </div>
                                    <span className="font-mono text-xs font-black text-purple-600 dark:text-purple-300 shrink-0">
                                      CANLI
                                    </span>
                                  </div>
                                )}
                              </div>
                            );
                          }

                          return (
                            <div
                              key={cardId}
                              className="p-3.5 bg-purple-50/40 dark:bg-purple-950/20 border border-purple-200/80 dark:border-purple-900/40 rounded-2xl flex items-center justify-between gap-2 shadow-inner relative"
                            >
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                <div className="relative shrink-0">
                                  <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-900/50 border border-purple-200 dark:border-purple-800 flex items-center justify-center text-purple-600 dark:text-purple-300">
                                    <Bot size={20} />
                                  </div>
                                  <span className="absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full bg-white dark:bg-slate-900 flex items-center justify-center border border-slate-100/50">
                                    <span className="relative flex h-2.5 w-2.5">
                                      <span className="absolute inline-flex h-full w-full rounded-full opacity-75 bg-purple-500 animate-ping" />
                                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-purple-600" />
                                    </span>
                                  </span>
                                </div>

                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-extrabold text-slate-800 dark:text-white truncate">
                                    AI Asistan {showField("extension") ? `(${ac.callee_number || "200"})` : ""}
                                  </p>
                                  {showField("activity_detail") && (
                                    <p className="text-[10px] font-bold text-purple-600 dark:text-purple-400 truncate mt-0.5">
                                      {callerDisplay}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {showField("status_badge") && (
                                  <span className="px-1.5 py-0.5 rounded-lg border text-[8px] font-extrabold uppercase bg-purple-100/80 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800">
                                    AI Görüşmede
                                  </span>
                                )}
                                {renderAiMonitorButton(ac, cardId, isMenuOpen, callerDisplay, "h-7 w-7", 13)}
                              </div>
                            </div>
                          );
                      };

                      const renderHumanCard = (u, groupKey = "") => {
                        const state = agentsState[u.id] ||
                          agentsState[String(u.id)] ||
                          agentsState[String(u.extension)] || { status: "Müsait", duration: 0, callsToday: 0 };
                        const cardKey = groupKey ? `${groupKey}-${u.id}` : u.id;
                        const cardId = groupKey ? `user-${groupKey}-${u.id}` : `user-${u.id}`;
                        const isMenuOpen = openMenuCardId === cardId;

                        const liveDuration = getLiveDuration(state);
                        const deptName = resolveAgentDepartment(u, state);
                        const subGroupsList = resolveAgentSubscriberGroups(u, state);

                        const isLongCallAlarm =
                          state.status === "Görüşmede" &&
                          liveDuration >= (Number(thresholds.maxCallDurationSec) || 300);
                        const isBreakLimitExceeded =
                          state.status === "Molada" &&
                          Number(state.breakMaxMinutes) > 0 &&
                          liveDuration > Number(state.breakMaxMinutes) * 60;
                        const isLongBreakAlarm =
                          state.status === "Molada" &&
                          (isBreakLimitExceeded || liveDuration >= (Number(thresholds.maxBreakDurationSec) || 900));

                        const activeHex = resolveAgentStatusHex(state, statusColors);
                        const isAlarm = isLongCallAlarm || isLongBreakAlarm;

                        let activityTitle = "Durum";
                        let activityValue = "Çağrı bekliyor";
                        if (state.status === "Görüşmede") {
                          activityTitle = "Aktif Görüşme";
                          activityValue = state.caller || "Aktif Çağrı";
                        } else if (state.status === "ACW / İşlemde") {
                          activityTitle = "ACW Süreci";
                          activityValue = "Çağrı Sonrası İşlem";
                        } else if (state.status === "Molada") {
                          activityTitle = isAutoBreakState(state) ? "Otomatik Mola" : "Mola Türü";
                          activityValue = `${state.breakType || "Mola"}${isBreakLimitExceeded ? " • SÜRE AŞIMI!" : ""}`;
                        }

                        const compactSubParts = [];
                        if (showField("activity_detail")) {
                          compactSubParts.push(
                            state.status === "Müsait"
                              ? (showField("extension") ? `Dahili: ${u.extension}` : "Çağrı bekliyor")
                              : activityValue
                          );
                        } else if (showField("extension")) {
                          compactSubParts.push(`Dahili: ${u.extension}`);
                        }
                        if (showField("live_duration")) {
                          compactSubParts.push(`(${formatSeconds(liveDuration)})`);
                        }
                        const detailsText = compactSubParts.join(" ");

                        /* KOMPAKT (MİNİ) KART */
                        if (isCompactMode) {
                          const orgBadges = renderOrgBadges(deptName, subGroupsList, true);
                          const loginShiftBadge = renderLoginShiftBadge(state, "compact");
                          const callBadges = renderCallStatsBadges(u, state, "compact");
                          const breakBadges = renderBreakUsageBadges(state, "compact");

                          return (
                            <div
                              key={cardKey}
                              style={{
                                backgroundColor: hexToRgba(activeHex, 0.10),
                                borderColor: isAlarm ? "#ef4444" : hexToRgba(activeHex, 0.55)
                              }}
                              className={`p-2.5 border rounded-xl flex flex-col justify-between gap-2 relative transition-all ${
                                isAlarm ? "ring-2 ring-rose-500/30" : ""
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                  <div className="relative shrink-0">
                                    <img
                                      src={u.avatar || "https://api.dicebear.com/7.x/avataaars/svg"}
                                      alt={u.full_name}
                                      className="w-7 h-7 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/40 object-cover"
                                    />
                                    <span
                                      style={{ backgroundColor: activeHex }}
                                      className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white dark:border-slate-900"
                                    />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <p className="text-[11px] font-extrabold text-slate-800 dark:text-white truncate leading-tight">
                                      {u.full_name}
                                    </p>
                                    {showField("extension") && (
                                      <p className="text-[9px] font-mono font-bold text-slate-500 dark:text-slate-400 truncate">
                                        Dahili: {u.extension}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  {renderHumanActionButtons(u, state, cardId, isMenuOpen, "h-6 w-6", 11)}
                                </div>
                              </div>

                              {orgBadges}

                              {showField("activity_detail") && (
                                <p
                                  className={`text-[9px] font-bold truncate flex items-center gap-1 ${
                                    isAlarm
                                      ? "text-rose-600 dark:text-rose-400"
                                      : "text-slate-600 dark:text-slate-300"
                                  }`}
                                >
                                  {state.status === "Molada" && (
                                    <span
                                      style={{ backgroundColor: activeHex }}
                                      className="w-1.5 h-1.5 rounded-full shrink-0"
                                    />
                                  )}
                                  <span className="truncate">{activityValue}</span>
                                </p>
                              )}

                              {loginShiftBadge}

                              {(showField("status_badge") || showField("live_duration") || showField("total_calls")) && (
                                <div
                                  style={{ borderColor: hexToRgba(activeHex, 0.22) }}
                                  className="pt-1.5 border-t flex items-center justify-between gap-1.5"
                                >
                                  {showField("status_badge") ? (
                                    <span
                                      style={{
                                        backgroundColor: hexToRgba(activeHex, 0.18),
                                        borderColor: hexToRgba(activeHex, 0.45),
                                        color: activeHex
                                      }}
                                      className="px-1.5 py-0.5 rounded-md border text-[8px] font-extrabold uppercase truncate max-w-[60%]"
                                    >
                                      {state.status === "Molada"
                                        ? (state.breakType || (isAutoBreakState(state) ? "Oto Mola" : "Molada"))
                                        : state.status}
                                    </span>
                                  ) : <span />}

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {showField("total_calls") && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openAgentCallDetailModal(u, state, "all");
                                        }}
                                        title={`Bugün Toplam ${state.callsToday || 0} Çağrı — Detay için tıklayın`}
                                        className="text-[8px] font-mono font-extrabold text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                                      >
                                        {state.callsToday || 0}ç
                                      </button>
                                    )}
                                    {showField("live_duration") && (
                                      <span
                                        className={`font-mono text-[10px] font-black shrink-0 ${
                                          isAlarm
                                            ? "text-rose-600 dark:text-rose-400 animate-pulse"
                                            : "text-slate-700 dark:text-slate-200"
                                        }`}
                                      >
                                        {formatSeconds(liveDuration)}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )}

                              {(callBadges || breakBadges) && (
                                <div
                                  style={{ borderColor: hexToRgba(activeHex, 0.20) }}
                                  className="pt-1.5 border-t space-y-1"
                                >
                                  {callBadges}
                                  {breakBadges}
                                </div>
                              )}
                            </div>
                          );
                        }

                        /* BÜYÜK / DETAYLI KART */
                        if (isDetailedMode) {
                          const orgBadges = renderOrgBadges(deptName, subGroupsList, false);
                          const loginShiftBadge = renderLoginShiftBadge(state, "detailed");
                          const callBadges = renderCallStatsBadges(u, state, "detailed");
                          const breakBadges = renderBreakUsageBadges(state, "detailed");

                          return (
                            <div
                              key={cardKey}
                              style={{
                                backgroundColor: hexToRgba(activeHex, 0.10),
                                borderColor: isAlarm ? "#ef4444" : hexToRgba(activeHex, 0.60),
                                boxShadow: `0 6px 18px -6px ${hexToRgba(activeHex, 0.24)}`
                              }}
                              className={`p-4 sm:p-5 border rounded-2xl flex flex-col justify-between gap-3 relative transition-all ${
                                isAlarm ? "ring-2 ring-rose-500/35" : ""
                              }`}
                            >
                              <div className="absolute inset-x-0 top-0 h-1.5 rounded-t-2xl overflow-hidden pointer-events-none">
                                <div
                                  style={{ backgroundColor: isAlarm ? "#ef4444" : activeHex }}
                                  className="w-full h-full"
                                />
                              </div>

                              <div className="flex items-start justify-between gap-3 pt-1">
                                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                                  <div className="relative shrink-0">
                                    <img
                                      src={u.avatar || "https://api.dicebear.com/7.x/avataaars/svg"}
                                      alt={u.full_name}
                                      className="w-12 h-12 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/50 object-cover shadow-sm"
                                    />
                                    <span className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-white dark:bg-slate-900 flex items-center justify-center border border-slate-100/60">
                                      <span className="relative flex h-2.5 w-2.5">
                                        <span
                                          style={{ backgroundColor: activeHex }}
                                          className="absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping"
                                        />
                                        <span
                                          style={{ backgroundColor: activeHex }}
                                          className="relative inline-flex rounded-full h-2.5 w-2.5"
                                        />
                                      </span>
                                    </span>
                                  </div>

                                  <div className="min-w-0 flex-1 space-y-1">
                                    <p className="text-sm font-extrabold text-slate-800 dark:text-white truncate">
                                      {u.full_name}
                                    </p>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {showField("status_badge") && (
                                        <span
                                          style={{
                                            backgroundColor: hexToRgba(activeHex, 0.18),
                                            borderColor: hexToRgba(activeHex, 0.50),
                                            color: activeHex
                                          }}
                                          className="px-2.5 py-0.5 rounded-lg border text-[10px] font-extrabold uppercase"
                                        >
                                          {isAutoBreakState(state) ? "Otomatik Mola" : state.status}
                                        </span>
                                      )}
                                      {showField("extension") && (
                                        <span className="px-2 py-0.5 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-800 text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300">
                                          Dahili: {u.extension}
                                        </span>
                                      )}
                                    </div>
                                    {orgBadges}
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {renderHumanActionButtons(u, state, cardId, isMenuOpen, "h-8 w-8", 14)}
                                </div>
                              </div>

                              {(showField("activity_detail") || showField("live_duration")) && (
                                <div
                                  style={{ borderColor: hexToRgba(activeHex, 0.25) }}
                                  className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/75 border flex items-center justify-between gap-3"
                                >
                                  {showField("activity_detail") ? (
                                    <div className="min-w-0 flex-1">
                                      <p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">
                                        {activityTitle}
                                      </p>
                                      <p
                                        className={`text-xs font-extrabold truncate mt-0.5 flex items-center gap-1.5 ${
                                          isAlarm
                                            ? "text-rose-600 dark:text-rose-400"
                                            : "text-slate-700 dark:text-slate-200"
                                        }`}
                                      >
                                        {state.status === "Molada" && (
                                          <span
                                            style={{ backgroundColor: activeHex }}
                                            className="w-2 h-2 rounded-full shrink-0"
                                          />
                                        )}
                                        <span className="truncate">{activityValue}</span>
                                      </p>
                                    </div>
                                  ) : <div className="flex-1" />}
                                  {showField("live_duration") && (
                                    <div className="text-right shrink-0">
                                      <p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">
                                        Süre
                                      </p>
                                      <p
                                        className={`font-mono text-sm font-black mt-0.5 ${
                                          isAlarm
                                            ? "text-rose-600 dark:text-rose-400 animate-pulse"
                                            : "text-slate-800 dark:text-white"
                                        }`}
                                      >
                                        {formatSeconds(liveDuration)}
                                      </p>
                                    </div>
                                  )}
                                </div>
                              )}

                              {loginShiftBadge}

                              {(callBadges || showField("total_calls") || isAlarm) && (
                                <div
                                  style={{ borderColor: hexToRgba(activeHex, 0.25) }}
                                  className="pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold text-slate-600 dark:text-slate-300"
                                >
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {isAlarm && (
                                      <span className="px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 text-[9px] font-extrabold text-rose-600 dark:text-rose-300 animate-pulse">
                                        SÜRE AŞIMI
                                      </span>
                                    )}
                                    {callBadges}
                                  </div>
                                  {showField("total_calls") && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openAgentCallDetailModal(u, state, "all");
                                      }}
                                      title={`Bugün Toplam ${state.callsToday || 0} Çağrı — Detay için tıklayın`}
                                      className="px-2.5 py-0.5 rounded-lg bg-white/95 dark:bg-slate-900/95 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/70 dark:border-slate-700 font-extrabold text-slate-800 dark:text-white font-mono shrink-0 cursor-pointer transition-all hover:scale-[1.03] active:scale-95"
                                    >
                                      Bugün: {state.callsToday || 0} Çağrı
                                    </button>
                                  )}
                                </div>
                              )}

                              {breakBadges && (
                                <div
                                  style={{ borderColor: hexToRgba(activeHex, 0.22) }}
                                  className="pt-2 border-t space-y-1.5"
                                >
                                  <p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">
                                    Mola Kullanımları
                                  </p>
                                  {breakBadges}
                                </div>
                              )}
                            </div>
                          );
                        }

                        /* STANDART KART */
                        const orgBadges = renderOrgBadges(deptName, subGroupsList, true);
                        const loginShiftBadge = renderLoginShiftBadge(state, "standard");
                        const callBadges = renderCallStatsBadges(u, state, "standard");
                        const breakBadges = renderBreakUsageBadges(state, "standard");

                        return (
                          <div
                            key={cardKey}
                            style={{
                              backgroundColor: hexToRgba(activeHex, 0.10),
                              borderColor: isAlarm ? "#ef4444" : hexToRgba(activeHex, 0.60),
                              boxShadow: `0 4px 14px -4px ${hexToRgba(activeHex, 0.18)}`
                            }}
                            className={`p-3.5 border rounded-2xl flex flex-col justify-between gap-2.5 relative transition-all ${
                              isAlarm ? "ring-2 ring-rose-500/30" : ""
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                <div className="relative shrink-0">
                                  <img
                                    src={u.avatar || "https://api.dicebear.com/7.x/avataaars/svg"}
                                    alt={u.full_name}
                                    className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/40 object-cover"
                                  />
                                  <span className="absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full bg-white dark:bg-slate-900 flex items-center justify-center border border-slate-100/50">
                                    <span className="relative flex h-2.5 w-2.5">
                                      <span
                                        style={{ backgroundColor: activeHex }}
                                        className="absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping"
                                      />
                                      <span
                                        style={{ backgroundColor: activeHex }}
                                        className="relative inline-flex rounded-full h-2.5 w-2.5"
                                      />
                                    </span>
                                  </span>
                                </div>

                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <p className="text-xs font-extrabold text-slate-800 dark:text-white truncate">
                                      {u.full_name}
                                    </p>
                                    {showField("extension") && (
                                      <span className="px-1.5 py-0.5 rounded-md bg-white/85 dark:bg-slate-900/85 border border-slate-200/70 dark:border-slate-800 text-[9px] font-mono font-bold text-slate-500 dark:text-slate-400 shrink-0">
                                        {u.extension}
                                      </span>
                                    )}
                                  </div>
                                  {(showField("activity_detail") || showField("live_duration")) && (
                                    <p className="text-[10px] font-bold text-slate-600 dark:text-slate-300 truncate mt-0.5 flex items-center gap-1">
                                      {state.status === "Molada" && (
                                        <span
                                          style={{ backgroundColor: activeHex }}
                                          className="w-1.5 h-1.5 rounded-full shrink-0"
                                        />
                                      )}
                                      {showField("activity_detail") && (
                                        <span className="truncate">{activityValue}</span>
                                      )}
                                      {showField("live_duration") && (
                                        <span
                                          className={`font-mono font-black shrink-0 ${
                                            isAlarm
                                              ? "text-rose-600 dark:text-rose-400 animate-pulse"
                                              : "text-slate-700 dark:text-slate-200"
                                          }`}
                                        >
                                          ({formatSeconds(liveDuration)})
                                        </span>
                                      )}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {showField("status_badge") && (
                                  <span
                                    style={{
                                      backgroundColor: hexToRgba(activeHex, 0.18),
                                      borderColor: hexToRgba(activeHex, 0.50),
                                      color: activeHex
                                    }}
                                    className="px-2 py-0.5 rounded-lg border text-[8px] font-extrabold uppercase shrink-0"
                                  >
                                    {isAutoBreakState(state) ? "Otomatik Mola" : state.status}
                                  </span>
                                )}

                                {renderHumanActionButtons(u, state, cardId, isMenuOpen, "h-7 w-7", 13)}
                              </div>
                            </div>

                            {orgBadges}

                            {loginShiftBadge}

                            {(callBadges || showField("total_calls")) && (
                              <div
                                style={{ borderColor: hexToRgba(activeHex, 0.22) }}
                                className="pt-2 border-t flex flex-wrap items-center justify-between gap-1.5"
                              >
                                {callBadges || <span />}
                                {showField("total_calls") && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openAgentCallDetailModal(u, state, "all");
                                    }}
                                    title={`Bugün Toplam ${state.callsToday || 0} Çağrı — Detay için tıklayın`}
                                    className="px-2 py-0.5 rounded-md bg-white/90 dark:bg-slate-900/90 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/70 dark:border-slate-700 text-[9px] font-extrabold font-mono text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer transition-all hover:scale-[1.03] active:scale-95"
                                  >
                                    Top: {state.callsToday || 0}
                                  </button>
                                )}
                              </div>
                            )}

                            {breakBadges && (
                              <div
                                style={{ borderColor: hexToRgba(activeHex, 0.20) }}
                                className="pt-1.5 border-t"
                              >
                                {breakBadges}
                              </div>
                            )}
                          </div>
                        );
                      };

                      const renderQueueWaitingCard = (ac) => {
                        const cardId = `queue-card-${ac.id}`;
                        const isMenuOpen = openMenuCardId === cardId;
                        const callerDisplay = ac.caller_name
                          ? `${ac.caller_name} (${ac.caller_number})`
                          : ac.caller_number || "Bilinmeyen Numara";
                        const qLabel = ac.queue_name || "Çağrı Kuyruğu";
                        const qExt = ac.queue_extension || ac.callee_number || "";
                        return (
                          <div
                            key={cardId}
                            className="p-3.5 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/40 flex flex-col justify-between gap-2.5 relative transition-all"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/50 border border-amber-200 dark:border-amber-800 flex items-center justify-center text-amber-600 dark:text-amber-300 shrink-0">
                                  <Clock size={18} />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <p className="text-xs font-extrabold text-slate-800 dark:text-white truncate">{qLabel}</p>
                                    {qExt && (
                                      <span className="px-1.5 py-0.5 rounded bg-white/85 dark:bg-slate-900/85 border border-amber-200 text-[9px] font-mono font-bold text-amber-700 dark:text-amber-400">
                                        {qExt}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[10px] font-bold text-amber-700 dark:text-amber-400 truncate mt-0.5">
                                    {callerDisplay}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <span className="px-2 py-0.5 rounded-lg border text-[9px] font-extrabold uppercase bg-amber-100/80 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800">
                                  Kuyrukta
                                </span>
                                {renderAiMonitorButton(ac, cardId, isMenuOpen, callerDisplay, "h-7 w-7", 13)}
                              </div>
                            </div>
                          </div>
                        );
                      };

                      if (!isGroupingActive) {
                        return (
                          <div className={`grid ${gridColsClass}`}>
                            {showAiCalls && aiOnlyCallsList.map((ac) => renderAiCard(ac))}
                            {queueWaitingCallsList.map((ac) => renderQueueWaitingCard(ac))}
                            {filteredUsers.map((u) => renderHumanCard(u, ""))}
                          </div>
                        );
                      }

                      return (
                        <div className="space-y-4">
                          {showAiCalls && aiOnlyCallsList.length > 0 && (
                            <div className="space-y-2.5">
                              {renderGroupHeader(
                                {
                                  key: "__ai_calls__",
                                  label: "AI Asistan Çağrıları",
                                  iconType: "ai",
                                  accentHex: "#9333ea",
                                  counts: {
                                    total: aiOnlyCallsList.length,
                                    available: 0,
                                    busy: aiOnlyCallsList.length,
                                    onBreak: 0
                                  }
                                },
                                false
                              )}
                              {!collapsedGroups["__ai_calls__"] && (
                                <div className={`grid ${gridColsClass}`}>
                                  {aiOnlyCallsList.map((ac) => renderAiCard(ac))}
                                </div>
                              )}
                            </div>
                          )}

                          {queueWaitingCallsList.length > 0 && (
                            <div className="space-y-2.5">
                              {renderGroupHeader(
                                {
                                  key: "__queue_waiting_calls__",
                                  label: "Kuyrukta Bekleyen Çağrılar",
                                  iconType: "queue",
                                  accentHex: "#f59e0b",
                                  counts: {
                                    total: queueWaitingCallsList.length,
                                    available: 0,
                                    busy: 0,
                                    onBreak: 0
                                  }
                                },
                                false
                              )}
                              {!collapsedGroups["__queue_waiting_calls__"] && (
                                <div className={`grid ${gridColsClass}`}>
                                  {queueWaitingCallsList.map((ac) => renderQueueWaitingCard(ac))}
                                </div>
                              )}
                            </div>
                          )}

                          {agentGroups.map((grp) => (
                            <div key={grp.key} className="space-y-2.5">
                              {renderGroupHeader(grp, false)}
                              {!collapsedGroups[grp.key] && (
                                <div className={`grid ${gridColsClass}`}>
                                  {grp.users.map((u) => renderHumanCard(u, grp.key))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      );
                    })()
                  )}
                </div>
              );
            }

            /* WIDGET 2: Canlı Aktif Görüşmeler Listesi */
            if (widget.id === "active_calls_table") {
              const busyHumanUsers = loggedInUsers.filter((u) => {
                const st = agentsState[u.id] || agentsState[String(u.id)] || agentsState[String(u.extension)];
                return st?.status === "Görüşmede";
              });

              return (
                <div
                  key={widget.id}
                  className={`${colClass} p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm space-y-4`}
                >
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/60 pb-3">
                    <div className="flex items-center gap-2">
                      <PhoneCall size={15} style={{ color: busyHex }} />
                      <h4 className="font-extrabold text-xs text-slate-850 dark:text-white uppercase tracking-wider">
                        Canlı Aktif Görüşmeler Listesi
                      </h4>
                    </div>
                    <span
                      style={{
                        backgroundColor: hexToRgba(busyHex, 0.14),
                        color: busyHex
                      }}
                      className="px-2 py-0.5 rounded-lg text-[9px] font-extrabold"
                    >
                      {aiOnlyCallsList.length + queueWaitingCallsList.length + busyHumanUsers.length} Aktif Görüşme
                    </span>
                  </div>

                  {aiOnlyCallsList.length === 0 && queueWaitingCallsList.length === 0 && busyHumanUsers.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-400 italic">
                      Şu anda devam eden aktif bir görüşme bulunmuyor.
                    </div>
                  ) : (
                    <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                      {queueWaitingCallsList.map((ac) => (
                        <div
                          key={`tbl-q-${ac.id}`}
                          className="p-3 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/40 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="p-2 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-600 dark:text-amber-300">
                              <Clock size={15} />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold text-slate-800 dark:text-white truncate">
                                {ac.caller_name || ac.caller_number || "Arayan Müşteri"} → {ac.queue_name || "Kuyruk"} ({ac.queue_extension || ac.callee_number || ""})
                              </p>
                              <p className="text-[10px] font-bold text-amber-700 dark:text-amber-400">
                                Durum: Kuyrukta Bekliyor • Müsait Temsilci Bekleniyor
                              </p>
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded-lg bg-amber-100/90 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-[9px] font-extrabold text-amber-700 dark:text-amber-300 shrink-0">
                            Kuyrukta
                          </span>
                        </div>
                      ))}

                      {aiOnlyCallsList.map((ac) => (
                        <div
                          key={`tbl-ai-${ac.id}`}
                          className="p-3 rounded-2xl bg-purple-50/40 dark:bg-purple-950/20 border border-purple-200/70 dark:border-purple-900/40 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="p-2 rounded-xl bg-purple-100 dark:bg-purple-900/50 text-purple-600 dark:text-purple-300">
                              <Bot size={15} />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold text-slate-800 dark:text-white truncate">
                                {ac.caller_name || ac.caller_number || "Arayan Müşteri"} → AI Asistan ({ac.callee_number || "200"})
                              </p>
                              <p className="text-[10px] font-bold text-purple-600 dark:text-purple-400">
                                Kanal: Yapay Zeka Sesli Asistan
                              </p>
                            </div>
                          </div>

                          {canMonitorAny && (
                            <div className="flex items-center gap-1 shrink-0">
                              {monitorPerms.barge && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleTriggerMonitor({
                                      mode: "barge",
                                      callId: ac.id,
                                      targetExt: ac.callee_number || "200",
                                      callerNumber: ac.caller_number,
                                      label: `AI (${ac.caller_number})`,
                                      isAiCall: true
                                    })
                                  }
                                  className="px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[9px] font-extrabold hover:bg-rose-100"
                                >
                                  Araya Gir
                                </button>
                              )}
                              {monitorPerms.whisper && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleTriggerMonitor({
                                      mode: "whisper",
                                      callId: ac.id,
                                      targetExt: ac.callee_number || "200",
                                      callerNumber: ac.caller_number,
                                      label: `AI (${ac.caller_number})`,
                                      isAiCall: true
                                    })
                                  }
                                  className="px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[9px] font-extrabold hover:bg-amber-100"
                                >
                                  Sufle
                                </button>
                              )}
                              {monitorPerms.listen && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleTriggerMonitor({
                                      mode: "listen",
                                      callId: ac.id,
                                      targetExt: ac.callee_number || "200",
                                      callerNumber: ac.caller_number,
                                      label: `AI (${ac.caller_number})`,
                                      isAiCall: true
                                    })
                                  }
                                  className="px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[9px] font-extrabold hover:bg-indigo-100"
                                >
                                  Fısılda
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      ))}

                      {busyHumanUsers.map((u) => {
                        const st = agentsState[u.id] || agentsState[String(u.id)] || agentsState[String(u.extension)] || {};
                        return (
                          <div
                            key={`tbl-hum-${u.id}`}
                            style={{
                              backgroundColor: hexToRgba(busyHex, 0.08),
                              borderColor: hexToRgba(busyHex, 0.45)
                            }}
                            className="p-3 rounded-2xl border flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <img
                                src={u.avatar || "https://api.dicebear.com/7.x/avataaars/svg"}
                                alt={u.full_name}
                                className="w-8 h-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-extrabold text-slate-800 dark:text-white truncate">
                                  {u.full_name} ({u.extension}) ↔ {st.caller || "Aktif Çağrı"}
                                </p>
                                <p style={{ color: busyHex }} className="text-[10px] font-bold">
                                  Süre: {formatSeconds(getLiveDuration(st))}
                                </p>
                              </div>
                            </div>

                            {canMonitorAny && (
                              <div className="flex items-center gap-1 shrink-0">
                                {monitorPerms.barge && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleTriggerMonitor({
                                        mode: "barge",
                                        callId: st.call_id || "active",
                                        targetExt: String(u.extension || ""),
                                        callerNumber: st.caller || "",
                                        label: `${u.full_name} (${u.extension})`
                                      })
                                    }
                                    className="px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[9px] font-extrabold"
                                  >
                                    Araya Gir
                                  </button>
                                )}
                                {monitorPerms.whisper && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleTriggerMonitor({
                                        mode: "whisper",
                                        callId: st.call_id || "active",
                                        targetExt: String(u.extension || ""),
                                        callerNumber: st.caller || "",
                                        label: `${u.full_name} (${u.extension})`
                                      })
                                    }
                                    className="px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[9px] font-extrabold"
                                  >
                                    Sufle
                                  </button>
                                )}
                                {monitorPerms.listen && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleTriggerMonitor({
                                        mode: "listen",
                                        callId: st.call_id || "active",
                                        targetExt: String(u.extension || ""),
                                        callerNumber: st.caller || "",
                                        label: `${u.full_name} (${u.extension})`
                                      })
                                    }
                                    className="px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[9px] font-extrabold"
                                  >
                                    Fısılda
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }

            /* WIDGET 3: Canlı Kuyruk (ACD) Durum Tablosu */
            if (widget.id === "queues_table") {
              return (
                <div
                  key={widget.id}
                  className={`${colClass} p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm space-y-4`}
                >
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/60 pb-3">
                    <div className="flex items-center gap-2">
                      <Users size={15} className="text-emerald-500" />
                      <h4 className="font-extrabold text-xs text-slate-850 dark:text-white uppercase tracking-wider">
                        Canlı Kuyruk (ACD) Durum Tablosu
                      </h4>
                    </div>
                    <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 text-[9px] font-extrabold">
                      <AnimatedNumber value={scopedQueues.length} /> Kuyruk
                    </span>
                  </div>

                  {scopedQueues.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-400 italic">Tanımlı çağrı kuyruğu bulunamadı.</div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-100 dark:border-slate-800 text-[9px] font-extrabold text-slate-400 uppercase">
                            <th className="py-2 pr-2">Kuyruk Adı</th>
                            <th className="py-2 px-2">Strateji</th>
                            <th className="py-2 px-2 text-center">Üye</th>
                            <th className="py-2 px-2 text-center">Müsait</th>
                            <th className="py-2 pl-2 text-right">Görüşmede</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs">
                          {scopedQueues.map((q) => {
                            const memberList = Array.isArray(q.members) ? q.members : [];
                            const qUsers = loggedInUsers.filter(
                              (u) =>
                                memberList.includes(String(u.extension)) ||
                                memberList.includes(String(u.id)) ||
                                memberList.includes(u.full_name)
                            );
                            const qAvail = qUsers.filter((u) => {
                              const st = agentsState[u.id] || agentsState[String(u.id)] || agentsState[String(u.extension)];
                              return st?.status === "Müsait";
                            }).length;
                            const qBusy = qUsers.filter((u) => {
                              const st = agentsState[u.id] || agentsState[String(u.id)] || agentsState[String(u.extension)];
                              return st?.status === "Görüşmede";
                            }).length;

                            return (
                              <tr key={q.id || q.name}>
                                <td className="py-2.5 pr-2 font-extrabold text-slate-800 dark:text-white">
                                  {q.name || q.queue_name}
                                </td>
                                <td className="py-2.5 px-2 text-[10px] font-bold text-slate-500 uppercase">
                                  {q.strategy || "ringall"}
                                </td>
                                <td className="py-2.5 px-2 text-center font-mono font-bold text-slate-700 dark:text-slate-300">
                                  <AnimatedNumber value={memberList.length || qUsers.length} />
                                </td>
                                <td className="py-2.5 px-2 text-center">
                                  <span
                                    style={{
                                      backgroundColor: hexToRgba(availHex, 0.14),
                                      color: availHex
                                    }}
                                    className="px-2 py-0.5 rounded-md font-mono text-[10px] font-extrabold"
                                  >
                                    <AnimatedNumber value={qAvail} />
                                  </span>
                                </td>
                                <td className="py-2.5 pl-2 text-right">
                                  <span
                                    style={{
                                      backgroundColor: hexToRgba(busyHex, 0.14),
                                      color: busyHex
                                    }}
                                    className="px-2 py-0.5 rounded-md font-mono text-[10px] font-extrabold"
                                  >
                                    <AnimatedNumber value={qBusy} />
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            }

            /* WIDGET 4: Günün En'leri (Performans Sıralaması) */
            if (widget.id === "leaderboard") {
              return (
                <div
                  key={widget.id}
                  className={`${colClass} p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm space-y-4`}
                >
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/60 pb-3">
                    <div className="flex items-center gap-2">
                      <Trophy size={15} className="text-amber-500" />
                      <h4 className="font-extrabold text-xs text-slate-850 dark:text-white uppercase tracking-wider">
                        Günün En'leri (Çağrı Liderlik Tablosu)
                      </h4>
                    </div>
                    <span className="text-[9px] font-extrabold text-slate-400 uppercase">Bugün (00:00'dan İtibaren)</span>
                  </div>

                  {rankedLeaderboardUsers.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-400 italic">
                      Şu anda oturumu açık temsilci bulunmuyor.
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                      {rankedLeaderboardUsers.slice(0, 8).map((u, idx) => {
                        const pct = Math.min(100, Math.round((u.callsToday / maxCallsToday) * 100));
                        return (
                          <div key={`lb-${u.id}`} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`w-5 h-5 rounded-lg flex items-center justify-center text-[10px] font-black ${
                                    idx === 0
                                      ? "bg-amber-100 text-amber-700"
                                      : idx === 1
                                        ? "bg-slate-200 text-slate-700"
                                        : idx === 2
                                          ? "bg-orange-100 text-orange-700"
                                          : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                                  }`}
                                >
                                  {idx + 1}
                                </span>
                                <span className="font-extrabold text-slate-800 dark:text-white truncate">{u.full_name}</span>
                                <span className="text-[10px] font-bold text-slate-400">({u.extension})</span>
                              </div>
                              <span className="font-mono font-black text-slate-800 dark:text-white">
                                <AnimatedNumber value={u.callsToday} /> <span className="text-[9px] font-bold text-slate-400 uppercase">Çağrı</span>
                              </span>
                            </div>
                            <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                              <div
                                style={{ width: `${pct}%` }}
                                className={`h-full rounded-full ${bg} transition-all duration-500`}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }

            /* WIDGET 5: Canlı Mola Takip Kutusu */
            if (widget.id === "break_tracker") {
              return (
                <div
                  key={widget.id}
                  className={`${colClass} p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm space-y-4`}
                >
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/60 pb-3">
                    <div className="flex items-center gap-2">
                      <Coffee size={15} style={{ color: breakHex }} />
                      <h4 className="font-extrabold text-xs text-slate-850 dark:text-white uppercase tracking-wider">
                        Canlı Mola Takip Kutusu
                      </h4>
                    </div>
                    <span
                      style={{
                        backgroundColor: hexToRgba(breakHex, 0.14),
                        color: breakHex
                      }}
                      className="px-2 py-0.5 rounded-lg text-[9px] font-extrabold"
                    >
                      <AnimatedNumber value={onBreakUsers.length} /> Temsilci Molada
                    </span>
                  </div>

                  {onBreakUsers.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-400 italic">
                      Şu anda molada olan temsilci bulunmuyor.
                    </div>
                  ) : (
                    <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                      {onBreakUsers.map((u) => {
                        const st = agentsState[u.id] || agentsState[String(u.id)] || agentsState[String(u.extension)] || {};
                        const liveBrkSec = getLiveDuration(st);
                        const exceeded = liveBrkSec >= (Number(thresholds.maxBreakDurationSec) || 900);
                        const itemBreakHex = resolveAgentStatusHex(st, statusColors);
                        return (
                          <div
                            key={`brk-${u.id}`}
                            style={{
                              backgroundColor: exceeded ? hexToRgba("#ef4444", 0.10) : hexToRgba(itemBreakHex, 0.10),
                              borderColor: exceeded ? "#ef4444" : hexToRgba(itemBreakHex, 0.50)
                            }}
                            className="p-3 rounded-2xl border flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <img
                                src={u.avatar || "https://api.dicebear.com/7.x/avataaars/svg"}
                                alt={u.full_name}
                                className="w-8 h-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-extrabold text-slate-800 dark:text-white truncate">
                                  {u.full_name} ({u.extension})
                                </p>
                                <p style={{ color: itemBreakHex }} className="text-[10px] font-bold">
                                  {st.breakType || "Mola"}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <div className="text-right">
                                <span
                                  className={`font-mono text-xs font-black ${
                                    exceeded ? "text-rose-600 dark:text-rose-400 animate-pulse" : "text-slate-700 dark:text-slate-200"
                                  }`}
                                >
                                  {formatSeconds(liveBrkSec)}
                                </span>
                                {exceeded && (
                                  <p className="text-[8px] font-extrabold text-rose-500 uppercase">Süre Aşıldı</p>
                                )}
                              </div>
                              {isSupervisor && (
                                <button
                                  type="button"
                                  onClick={() => handleSupervisorAgentAction(u, "online")}
                                  title="Moladan Döndür (Müsait Yap)"
                                  className="px-2 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-[9px] font-extrabold flex items-center gap-1 shadow-sm transition-colors"
                                >
                                  <Play size={10} />
                                  <span>Döndür</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }

            return null;
          })}
        </div>
          </>
        )}
      </div>

      {/* Agent Call & Transfer Detail Popup Modal */}
      {agentCallModal && (() => {
        const modalUser = agentCallModal.user || {};
        const modalState = agentCallModal.state || {};
        const activeCat = agentCallModal.category || "inbound";
        const modalExt = String(modalUser.extension || modalState.extension || "");
        const modalName = modalUser.full_name || modalState.name || `Dahili ${modalExt}`;
        const counts = agentCallDetailData?.counts || {
          inbound: Number(modalState.inboundCalls) || 0,
          outbound: Number(modalState.outboundCalls) || 0,
          missed: Number(modalState.missedCalls) || 0,
          transfer_out: Number(modalState.transferredOutCalls) || 0,
          transfer_in: Number(modalState.transferredInCalls) || 0,
          all: Number(modalState.callsToday) || 0
        };
        const rawCalls = Array.isArray(agentCallDetailData?.calls) ? agentCallDetailData.calls : [];
        const qNorm = agentCallDetailSearch.trim().toLowerCase();
        const filteredCalls = qNorm
          ? rawCalls.filter((c) => {
              const hay = [
                c.remote_number,
                c.remote_name,
                c.caller_number,
                c.callee_number,
                c.status_label,
                c.summary,
                c.transfer_info?.from_ext,
                c.transfer_info?.from_name,
                c.transfer_info?.to_ext,
                c.transfer_info?.to_name,
                c.transfer_info?.type_label,
                c.transfer_info?.customer_number,
                c.transfer_info?.customer_name
              ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();
              return hay.includes(qNorm);
            })
          : rawCalls;

        const categoryTabs = [
          {
            id: "inbound",
            label: "Gelen",
            count: counts.inbound ?? 0,
            icon: <PhoneIncoming size={12} />,
            activeCls: "bg-emerald-600 text-white border-transparent shadow-sm",
            idleCls: "bg-emerald-50/70 dark:bg-emerald-950/25 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/60 hover:bg-emerald-100/70"
          },
          {
            id: "outbound",
            label: "Giden",
            count: counts.outbound ?? 0,
            icon: <PhoneOutgoing size={12} />,
            activeCls: "bg-sky-600 text-white border-transparent shadow-sm",
            idleCls: "bg-sky-50/70 dark:bg-sky-950/25 text-sky-700 dark:text-sky-300 border-sky-200/80 dark:border-sky-800/60 hover:bg-sky-100/70"
          },
          {
            id: "missed",
            label: "Cevapsız",
            count: counts.missed ?? 0,
            icon: <PhoneMissed size={12} />,
            activeCls: "bg-rose-600 text-white border-transparent shadow-sm",
            idleCls: "bg-rose-50/70 dark:bg-rose-950/25 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-800/60 hover:bg-rose-100/70"
          },
          {
            id: "transfer_out",
            label: "Transfer Ettiği",
            count: counts.transfer_out ?? 0,
            icon: <ArrowUpRight size={12} />,
            activeCls: "bg-amber-600 text-white border-transparent shadow-sm",
            idleCls: "bg-amber-50/70 dark:bg-amber-950/25 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/60 hover:bg-amber-100/70"
          },
          {
            id: "transfer_in",
            label: "Transferden Aldığı",
            count: counts.transfer_in ?? 0,
            icon: <ArrowDownLeft size={12} />,
            activeCls: "bg-violet-600 text-white border-transparent shadow-sm",
            idleCls: "bg-violet-50/70 dark:bg-violet-950/25 text-violet-700 dark:text-violet-300 border-violet-200/80 dark:border-violet-800/60 hover:bg-violet-100/70"
          },
          {
            id: "all",
            label: "Tümü",
            count: counts.all ?? 0,
            icon: <PhoneCall size={12} />,
            activeCls: `${bg} text-white border-transparent shadow-sm`,
            idleCls: "bg-slate-100/80 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-200/70"
          }
        ];

        return (
          <div
            onClick={() => {
              setAgentCallModal(null);
              setPlayingDetailCallId(null);
            }}
            className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-150"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-4xl max-h-[86vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150"
            >
              {/* Modal Header */}
              <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-950/40 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={modalUser.avatar || "https://api.dicebear.com/7.x/avataaars/svg"}
                    alt={modalName}
                    className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-extrabold text-slate-800 dark:text-white truncate">
                        {modalName}
                      </h3>
                      {modalExt && (
                        <span className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-mono font-extrabold text-slate-600 dark:text-slate-300">
                          Dahili: {modalExt}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                        Bugünkü Çağrı Detayları
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Temsilcinin gün içi gelen, giden, cevapsız ve transfer çağrı kayıtları.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => fetchAgentCallDetail(modalExt, activeCat)}
                    disabled={agentCallDetailLoading}
                    title="Listeyi Yenile"
                    className="h-8 w-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 hover:text-slate-800 dark:hover:text-white flex items-center justify-center cursor-pointer transition-colors disabled:opacity-50"
                  >
                    <RotateCcw size={14} className={agentCallDetailLoading ? "animate-spin" : ""} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAgentCallModal(null);
                      setPlayingDetailCallId(null);
                    }}
                    title="Kapat"
                    className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              {/* Category Tabs & Search */}
              <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 bg-white dark:bg-slate-900 shrink-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  {categoryTabs.map((tab) => {
                    const isActive = activeCat === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => handleSwitchDetailCategory(tab.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-extrabold transition-all cursor-pointer ${
                          isActive ? tab.activeCls : tab.idleCls
                        }`}
                      >
                        {tab.icon}
                        <span>{tab.label}</span>
                        <span
                          className={`px-1.5 py-0.2 rounded-md font-mono text-[10px] ${
                            isActive
                              ? "bg-white/20 text-white"
                              : "bg-white/80 dark:bg-slate-900/70 text-current"
                          }`}
                        >
                          {tab.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="relative w-full lg:w-56 shrink-0">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={agentCallDetailSearch}
                    onChange={(e) => setAgentCallDetailSearch(e.target.value)}
                    placeholder="Numara, kişi, hedef ara..."
                    className="w-full pl-8 pr-7 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none"
                  />
                  {agentCallDetailSearch && (
                    <button
                      type="button"
                      onClick={() => setAgentCallDetailSearch("")}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              </div>

              {/* Call List Body */}
              <div className="flex-1 overflow-y-auto p-5 bg-slate-50/40 dark:bg-slate-950/20">
                {agentCallDetailLoading ? (
                  <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-400">
                    <Loader2 size={24} className={`animate-spin ${text}`} />
                    <span className="text-xs font-bold">Çağrı kayıtları yükleniyor...</span>
                  </div>
                ) : filteredCalls.length === 0 ? (
                  <div className="py-16 text-center space-y-2">
                    <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
                      <PhoneCall size={22} />
                    </div>
                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                      {qNorm
                        ? "Arama kriterinize uygun çağrı kaydı bulunamadı."
                        : "Bugün bu kategoride kayıtlı çağrı bulunmuyor."}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {filteredCalls.map((call) => {
                      const tr = call.transfer_info;
                      const isMissedRow = activeCat === "missed" || call.categories?.includes("missed");
                      const isTrOutRow = activeCat === "transfer_out" || tr?.direction === "out";
                      const isTrInRow = activeCat === "transfer_in" || tr?.direction === "in";
                      const isPlaying = playingDetailCallId === call.row_key;

                      let badgeIcon = <PhoneIncoming size={14} />;
                      let badgeColor = "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
                      if (isTrOutRow && activeCat === "transfer_out") {
                        badgeIcon = <ArrowUpRight size={14} />;
                        badgeColor = "bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-500/30";
                      } else if (isTrInRow && activeCat === "transfer_in") {
                        badgeIcon = <ArrowDownLeft size={14} />;
                        badgeColor = "bg-violet-500/12 text-violet-600 dark:text-violet-400 border-violet-500/30";
                      } else if (isMissedRow) {
                        badgeIcon = <PhoneMissed size={14} />;
                        badgeColor = "bg-rose-500/12 text-rose-600 dark:text-rose-400 border-rose-500/30";
                      } else if (call.direction === "outbound") {
                        badgeIcon = <PhoneOutgoing size={14} />;
                        badgeColor = "bg-sky-500/12 text-sky-600 dark:text-sky-400 border-sky-500/30";
                      }

                      return (
                        <div
                          key={call.row_key}
                          className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-all space-y-2.5 shadow-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${badgeColor}`}>
                                {badgeIcon}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-extrabold text-slate-800 dark:text-white truncate">
                                    {call.remote_name ? `${call.remote_name}` : call.remote_number}
                                  </span>
                                  {call.remote_name && call.remote_number && (
                                    <span className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400">
                                      ({call.remote_number})
                                    </span>
                                  )}
                                  <span
                                    className={`px-2 py-0.5 rounded-md text-[9px] font-extrabold uppercase border ${
                                      isMissedRow
                                        ? "bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 border-rose-200 dark:border-rose-800"
                                        : call.status === "transferred"
                                          ? "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                                          : call.status === "in_progress" || call.status === "ongoing"
                                            ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 animate-pulse"
                                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                                    }`}
                                  >
                                    {call.status_label}
                                  </span>
                                </div>

                                <div className="flex items-center gap-3 mt-0.5 text-[10px] font-bold text-slate-500 dark:text-slate-400 flex-wrap">
                                  <span className="inline-flex items-center gap-1 font-mono">
                                    <Clock size={10} className="text-slate-400" />
                                    {call.start_time_tr}
                                  </span>
                                  <span className="inline-flex items-center gap-1 font-mono">
                                    <Timer size={10} className="text-slate-400" />
                                    Konuşma: {formatSeconds(call.talk_duration)}
                                  </span>
                                  <span className="font-mono text-slate-400">
                                    {call.caller_number} ➔ {call.callee_number}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {call.has_recording && call.recording_url && (
                              <button
                                type="button"
                                onClick={() => setPlayingDetailCallId(isPlaying ? null : call.row_key)}
                                className={`px-2.5 py-1.5 rounded-xl border text-[10px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-all shrink-0 ${
                                  isPlaying
                                    ? `${bg} text-white border-transparent shadow-sm`
                                    : `${lightBg} ${text} ${borderLight} hover:opacity-90`
                                }`}
                              >
                                <Play size={11} />
                                <span>{isPlaying ? "Kapat" : "Dinle"}</span>
                              </button>
                            )}
                          </div>

                          {/* Transfer Flow Details Box */}
                          {tr && (
                            <div
                              className={`px-3 py-2 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-[11px] ${
                                tr.direction === "out"
                                  ? "bg-amber-50/70 dark:bg-amber-950/20 border-amber-200/80 dark:border-amber-800/50 text-amber-900 dark:text-amber-200"
                                  : "bg-violet-50/70 dark:bg-violet-950/20 border-violet-200/80 dark:border-violet-800/50 text-violet-900 dark:text-violet-200"
                              }`}
                            >
                              <div className="flex items-center gap-2 flex-wrap">
                                <PhoneForwarded size={13} className="shrink-0" />
                                <span className="font-extrabold">
                                  {tr.from_name} ({tr.from_ext}) ➔ {tr.to_name} ({tr.to_ext})
                                </span>
                                <span className="px-1.5 py-0.5 rounded-md bg-white/80 dark:bg-slate-900/70 border border-current/15 text-[9px] font-extrabold">
                                  {tr.type_label}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 text-[10px] font-mono opacity-80">
                                {tr.timestamp_tr && <span>Saat: {tr.timestamp_tr}</span>}
                                {tr.device_source && <span>• {tr.device_source}</span>}
                              </div>
                            </div>
                          )}

                          {/* Optional Summary */}
                          {call.summary && (
                            <p className="text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 px-3 py-1.5 rounded-xl border border-slate-100 dark:border-slate-800/80">
                              {call.summary}
                            </p>
                          )}

                          {/* Inline Audio Player */}
                          {isPlaying && call.recording_url && (
                            <div className="pt-1">
                              <audio
                                controls
                                autoPlay
                                src={`${API_BASE}${call.recording_url}`}
                                className="w-full h-9 rounded-xl"
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3 shrink-0">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  Gösterilen kayıt: <strong className="text-slate-800 dark:text-white font-mono">{filteredCalls.length}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAgentCallModal(null);
                    setPlayingDetailCallId(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-extrabold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
                >
                  Kapat
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      <QueueRebalanceModal
        isOpen={Boolean(rebalanceAgent)}
        onClose={() => setRebalanceAgent(null)}
        agent={rebalanceAgent}
        backendHost={backendHost}
        currentUser={{
          id: propCurrentUser?.id || currentUserId,
          extension: propCurrentUser?.extension || currentUserExt,
          full_name: propCurrentUser?.full_name || propCurrentUser?.name || currentUserId,
          role: propCurrentUser?.role || (isSuperAdmin ? "admin" : "supervisor"),
        }}
        onSuccess={() => {
          setMonitorStatus({ type: "success", text: "Kuyruk ataması canlı olarak güncellendi." });
        }}
      />

      <SupervisorBroadcastModal
        isOpen={broadcastModalOpen}
        onClose={() => setBroadcastModalOpen(false)}
        backendHost={backendHost}
        currentUser={{
          id: propCurrentUser?.id || currentUserId,
          extension: propCurrentUser?.extension || currentUserExt,
          full_name: propCurrentUser?.full_name || propCurrentUser?.name || currentUserId,
          role: propCurrentUser?.role || (isSuperAdmin ? "admin" : "supervisor"),
        }}
        availableQueues={queues}
      />

      <LiveScreenWatchModal
        isOpen={Boolean(watchScreenAgent)}
        onClose={() => setWatchScreenAgent(null)}
        agent={watchScreenAgent}
        backendHost={backendHost}
        currentUser={{
          id: propCurrentUser?.id || currentUserId,
          extension: propCurrentUser?.extension || currentUserExt,
          full_name: propCurrentUser?.full_name || propCurrentUser?.name || currentUserId,
          role: propCurrentUser?.role || (isSuperAdmin ? "admin" : "supervisor"),
        }}
      />

      <AgentQualityDrawer
        isOpen={Boolean(qualityDrawerAgent)}
        onClose={() => setQualityDrawerAgent(null)}
        agent={qualityDrawerAgent}
        agentState={
          qualityDrawerAgent
            ? agentsState[qualityDrawerAgent.id] ||
              agentsState[String(qualityDrawerAgent.id)] ||
              agentsState[String(qualityDrawerAgent.extension)] ||
              {}
            : {}
        }
        backendHost={backendHost}
        breaks={breaks}
        isSupervisor={isSupervisor}
        monitorPerms={monitorPerms}
        onTriggerMonitor={handleTriggerMonitor}
        onSupervisorAction={handleSupervisorAgentAction}
        onOpenRebalance={(ag) => setRebalanceAgent(ag)}
        onOpenWatchScreen={(ag) => setWatchScreenAgent(ag)}
      />
    </div>
  );
}
