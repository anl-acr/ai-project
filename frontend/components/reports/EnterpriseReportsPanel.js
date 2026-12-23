import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Coffee,
  MessageSquare,
  Tag,
  PhoneOutgoing,
  Target,
  Repeat,
  Building2,
  Activity,
  RefreshCw,
  Download,
  Search,
  Filter,
  Clock,
  Users,
  CheckCircle2,
  AlertTriangle,
  Bot,
  Headphones,
  Wifi,
  ArrowUpRight,
  PhoneIncoming,
  PhoneMissed,
  PhoneForwarded,
  Eye,
  ShieldAlert,
  Database,
  Calendar,
  Mail,
  Smartphone,
  Lock,
  Award,
  Sliders,
  ChevronRight,
  ChevronLeft,
  ArrowDown,
  ArrowUp,
  Play,
  Phone,
  PhoneCall,
  X,
  Volume2
} from "lucide-react";
import * as XLSX from "../../utils/excelHelper";
import { useTheme } from "../../utils/theme";
import { trackUserAudit } from "../../utils/auditActivity";
import { getApiBaseUrl, tenantFetch } from "../../utils/apiHost";
import WfmShiftPlannerCard from "./WfmShiftPlannerCard";
import WfmForecastPanel from "./WfmForecastPanel";
import {
  AnimatedMetricText,
  PanelShimmerSkeleton,
  useStageRevealObserver
} from "../../utils/uiMotion";
import DateTimePickerInput from "../common/DateTimePickerInput";
import WaveformAudioPlayer from "../common/WaveformAudioPlayer";
import StudioAudioPlayerModal from "../common/StudioAudioPlayerModal";
import TableColumnGearButton from "../common/TableColumnGearButton";
import TablePagination from "../ui/TablePagination";
import { ReportChartToggleButton } from "./ReportChartsKit";
import EnterprisePbxCharts, { ENTERPRISE_PBX_CHART_TYPES } from "./EnterprisePbxCharts";
import EnterpriseCcAiCharts, { ENTERPRISE_CC_AI_CHART_TYPES } from "./EnterpriseCcAiCharts";

const DualListBox = ({
  title,
  availableItems,
  selectedIds,
  onChangeSelectedIds,
  columns,
  renderRow,
  bg,
  hover,
  text,
  border,
  lightBg,
  ring,
  borderLight,
}) => {
  const [availableSearch, setAvailableSearch] = useState("");
  const [selectedSearch, setSelectedSearch] = useState("");
  const [checkedAvailable, setCheckedAvailable] = useState([]);
  const [checkedSelected, setCheckedSelected] = useState([]);

  const unselectedItems = (availableItems || []).filter((i) => !selectedIds.includes(i.id));
  const selectedItems = selectedIds
    .map((id) => (availableItems || []).find((i) => i.id === id))
    .filter(Boolean);

  const filteredAvailable = unselectedItems.filter((i) =>
    Object.values(i).some((v) => String(v).toLowerCase().includes(availableSearch.toLowerCase()))
  );
  const filteredSelected = selectedItems.filter((i) =>
    Object.values(i).some((v) => String(v).toLowerCase().includes(selectedSearch.toLowerCase()))
  );

  const toggleAvailable = (id) => {
    setCheckedAvailable((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelected = (id) => {
    setCheckedSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const moveRight = (e) => {
    e.preventDefault();
    onChangeSelectedIds([...selectedIds, ...checkedAvailable]);
    setCheckedAvailable([]);
  };

  const moveLeft = (e) => {
    e.preventDefault();
    onChangeSelectedIds(selectedIds.filter((id) => !checkedSelected.includes(id)));
    setCheckedSelected([]);
  };

  return (
    <div className="flex flex-col gap-2.5">
      <h4 className="text-xs font-bold text-slate-800 dark:text-white">{title}</h4>
      <div className="flex flex-col md:flex-row items-stretch gap-3 w-full">
        {/* Available List */}
        <div className={"flex-1 rounded-xl flex flex-col overflow-hidden h-[220px] border " + borderLight + " " + lightBg}>
          <div className={"flex items-center justify-between p-2.5 border-b bg-slate-50 dark:bg-slate-900/50 " + borderLight}>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-400">
              <input
                type="checkbox"
                checked={checkedAvailable.length === filteredAvailable.length && filteredAvailable.length > 0}
                onChange={(e) => setCheckedAvailable(e.target.checked ? filteredAvailable.map((i) => i.id) : [])}
                className={"w-4 h-4 rounded border-slate-300 text-" + ring.replace("ring-", "") + " focus:" + ring}
              />
              {filteredAvailable.length} Öğe
            </label>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Müsait</span>
          </div>
          <div className={"p-2 border-b " + borderLight}>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={13} />
              <input
                type="text"
                placeholder="Arama..."
                value={availableSearch}
                onChange={(e) => setAvailableSearch(e.target.value)}
                className={"w-full pl-8 pr-3 py-1 text-xs rounded-lg border focus:outline-none bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 " + borderLight}
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto px-2 pb-2 pt-1">
            <table className="w-full text-left text-xs border-collapse">
              {columns && columns.length > 1 && (
                <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-900 border-b border-slate-200/70 dark:border-slate-800">
                  <tr>
                    <th className="p-1.5 w-7 bg-slate-50 dark:bg-slate-900"></th>
                    {columns.map((col, idx) => (
                      <th key={idx} className="p-1.5 font-semibold text-slate-500 bg-slate-50 dark:bg-slate-900">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
              )}
              <tbody className="divide-y divide-slate-100/60 dark:divide-slate-800/60">
                {filteredAvailable.map((item) => (
                  <tr
                    key={item.id}
                    className={`cursor-pointer transition-colors duration-150 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 ${checkedAvailable.includes(item.id) ? lightBg : ""}`}
                    onClick={() => toggleAvailable(item.id)}
                  >
                    <td className="p-1.5 w-7">
                      <input
                        type="checkbox"
                        checked={checkedAvailable.includes(item.id)}
                        onChange={() => toggleAvailable(item.id)}
                        onClick={(e) => e.stopPropagation()}
                        className={"w-4 h-4 rounded border-slate-300 text-" + ring.replace("ring-", "") + " focus:" + ring}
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
        <div className="flex flex-row md:flex-col items-center justify-center gap-2 px-1">
          <button
            onClick={moveRight}
            disabled={checkedAvailable.length === 0}
            className={`p-2 rounded-lg border ${checkedAvailable.length > 0 ? "text-slate-800 dark:text-white cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700" : "text-slate-300 dark:text-slate-600 cursor-not-allowed"} transition-colors bg-slate-50 dark:bg-slate-800 ` + borderLight}
          >
            <ChevronRight size={16} className="hidden md:block" />
            <ArrowDown size={16} className="block md:hidden" />
          </button>
          <button
            onClick={moveLeft}
            disabled={checkedSelected.length === 0}
            className={`p-2 rounded-lg border ${checkedSelected.length > 0 ? "text-slate-800 dark:text-white cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700" : "text-slate-300 dark:text-slate-600 cursor-not-allowed"} transition-colors bg-slate-50 dark:bg-slate-800 ` + borderLight}
          >
            <ChevronLeft size={16} className="hidden md:block" />
            <ArrowUp size={16} className="block md:hidden" />
          </button>
        </div>

        {/* Selected List */}
        <div className={"flex-1 rounded-xl flex flex-col overflow-hidden h-[220px] border " + borderLight + " " + lightBg}>
          <div className={"flex items-center justify-between p-2.5 border-b bg-slate-50 dark:bg-slate-900/50 " + borderLight}>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-400">
              <input
                type="checkbox"
                checked={checkedSelected.length === filteredSelected.length && filteredSelected.length > 0}
                onChange={(e) => setCheckedSelected(e.target.checked ? filteredSelected.map((i) => i.id) : [])}
                className={"w-4 h-4 rounded border-slate-300 text-" + ring.replace("ring-", "") + " focus:" + ring}
              />
              {filteredSelected.length} Öğe
            </label>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Seçili</span>
          </div>
          <div className={"p-2 border-b " + borderLight}>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={13} />
              <input
                type="text"
                placeholder="Arama..."
                value={selectedSearch}
                onChange={(e) => setSelectedSearch(e.target.value)}
                className={"w-full pl-8 pr-3 py-1 text-xs rounded-lg border focus:outline-none bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 " + borderLight}
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto px-2 pb-2 pt-1">
            <table className="w-full text-left text-xs border-collapse">
              {columns && columns.length > 1 && (
                <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-900 border-b border-slate-200/70 dark:border-slate-800">
                  <tr>
                    <th className="p-1.5 w-7 bg-slate-50 dark:bg-slate-900"></th>
                    {columns.map((col, idx) => (
                      <th key={idx} className="p-1.5 font-semibold text-slate-500 bg-slate-50 dark:bg-slate-900">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
              )}
              <tbody className="divide-y divide-slate-100/60 dark:divide-slate-800/60">
                {filteredSelected.map((item) => (
                  <tr
                    key={item.id}
                    className={`cursor-pointer transition-colors duration-150 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 ${checkedSelected.includes(item.id) ? lightBg : ""}`}
                    onClick={() => toggleSelected(item.id)}
                  >
                    <td className="p-1.5 w-7">
                      <input
                        type="checkbox"
                        checked={checkedSelected.includes(item.id)}
                        onChange={() => toggleSelected(item.id)}
                        onClick={(e) => e.stopPropagation()}
                        className={"w-4 h-4 rounded border-slate-300 text-" + ring.replace("ring-", "") + " focus:" + ring}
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

const REPORT_META = {
  "breaks-attendance": {
    title: "Mola & Vardiya Puantaj Raporu",
    subtitle: "Temsilci ilk giriş / son çıkış saatleri, mola türü kırılımları, limit aşımı ve doluluk (Occupancy) analizi",
    endpoint: "/api/reports/enterprise/breaks-attendance",
    icon: Coffee
  },
  omnichannel: {
    title: "Omnichannel Kanal & SLA Raporu",
    subtitle: "WhatsApp, Instagram, Telegram, Facebook ve E-Posta hacmi, İlk Yanıt Süresi (FRT) ve AI otonom çözüm oranı",
    endpoint: "/api/reports/enterprise/omnichannel",
    icon: MessageSquare
  },
  disposition: {
    title: "Çağrı Sonuç Kodları (Disposition) Raporu",
    subtitle: "Görüşme sonu sonuç kodu (Wrap-up) dağılımı, satış/onay dönüşüm yüzdesi ve eksik kodlama denetimi",
    endpoint: "/api/reports/enterprise/disposition",
    icon: Tag
  },
  "dialer-callback": {
    title: "Kampanya (Dialer) & Geri Arama Raporu",
    subtitle: "Otomatik dış arama kampanya penetrasyonu, isabet oranı ve cevapsız çağrı geri kazanım (Callback) süresi",
    endpoint: "/api/reports/enterprise/dialer-callback",
    icon: PhoneOutgoing
  },
  "queue-sla": {
    title: "Kuyruk SLA & Cevaplama Hızı Dilimleri",
    subtitle: "Hedef saniye bazlı Hizmet Seviyesi (SLA %), kısa terk (Short Abandon) filtresi ve bekleme hızı dilimleri",
    endpoint: "/api/reports/enterprise/queue-sla",
    icon: Target
  },
  "repeat-callers": {
    title: "Tekrar Eden Arayanlar (Kronik Çağrı) Raporu",
    subtitle: "Belirlenen dönemde birden fazla kez arayan dış numaralar, risk seviyesi ve çözümsüz çağrı takibi",
    endpoint: "/api/reports/enterprise/repeat-callers",
    icon: Repeat
  },
  "dept-pickup": {
    title: "Departman, Lokasyon & Çağrı Toplama Raporu",
    subtitle: "Birim/şube bazlı telefon trafiği ve grup çağrı çekme (*8 / **dahili) performans sıralaması",
    endpoint: "/api/reports/enterprise/dept-pickup",
    icon: Building2
  },
  "voip-quality": {
    title: "VoIP & WebRTC Ses Kalitesi (MOS) Raporu",
    subtitle: "Çağrı ve dahili bazlı MOS puanı (1.0–4.5), Jitter (ms), Paket Kaybı (%) ve Gecikme (RTT) telemetrisi",
    endpoint: "/api/reports/enterprise/voip-quality",
    icon: Wifi
  },
  "forwarding-gsm": {
    title: "Çağrı Yönlendirme (Follow-Me / GSM) Raporu",
    subtitle: "Abone yönlendirme kuralları (*21* / *67* / *61*), mobil GSM köprüleme çağrıları ve dış hat dakika maliyeti",
    endpoint: "/api/reports/enterprise/forwarding-gsm",
    icon: PhoneForwarded
  },
  "supervisor-audit": {
    title: "Süpervizör Dinleme & Müdahale Raporu",
    subtitle: "Canlı çağrı sessiz dinleme (*551*), sufle/fısıldama (*552*), araya girme (*553*) ve temsilci durum müdahale denetimi",
    endpoint: "/api/reports/enterprise/supervisor-audit",
    icon: Eye
  },
  "blacklist-security": {
    title: "Engellenen Çağrı & İhlal Raporu",
    subtitle: "Kara liste numara engellemeleri, yasaklı kelime / uygunsuz dil tespitleri ve en çok ihlal yapan numaralar",
    endpoint: "/api/reports/enterprise/blacklist-security",
    icon: ShieldAlert
  },
  "ai-appointments-rag": {
    title: "AI Randevu & Bilgi Bankası (RAG) Raporu",
    subtitle: "Yapay zeka tarafından oluşturulan randevular, otonom çözüm yüzdesi, bilgi bankası kaynakları ve bilgi açığı analizi",
    endpoint: "/api/reports/enterprise/ai-appointments-rag",
    icon: Bot
  },
  voicemail: {
    title: "Sesli Posta Raporu",
    subtitle: "Dahili bazlı sesli posta kutuları, e-posta yönlendirme durumu ve bırakılan mesajlara geri dönüş (Callback) takibi",
    endpoint: "/api/reports/enterprise/voicemail",
    icon: Mail
  },
  conferences: {
    title: "Konferans Odası Kullanım Raporu",
    subtitle: "Konferans köprüleri (3000–3999), toplantı oturum sayıları, zirve katılımcı kapasitesi ve toplam toplantı dakikaları",
    endpoint: "/api/reports/enterprise/conferences",
    icon: Users
  },
  "recording-access": {
    title: "Ses Kaydı Erişim & Dinleme Raporu",
    subtitle: "KVKK kapsamında ses kaydı dinleme ve indirme onaylarının kullanıcı, çağrı ve kaynak ekran bazlı denetim dökümü",
    endpoint: "/api/reports/enterprise/recording-access",
    icon: Headphones
  }
};

function formatDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  if (s < 60) return `${s} sn`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h} sa ${m} dk`;
  return rem > 0 ? `${m} dk ${rem} sn` : `${m} dk`;
}

function formatLocalYMD(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function EnterpriseReportsPanel({ backendHost, reportType = "breaks-attendance" }) {
  const { bg, hover, text, border, ring, lightBg, lightText, borderLight } = useTheme();
  const API_BASE = getApiBaseUrl(backendHost);
  const fallbackMeta = Object.values(REPORT_META)[0];
  const meta = REPORT_META[reportType] || fallbackMeta;
  const HeaderIcon = meta.icon || Activity;

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const reportStageRef = useRef(null);

  // Default range: Last 7 days so managers immediately see rich historical context
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return formatLocalYMD(d);
  });
  const [endDate, setEndDate] = useState(() => formatLocalYMD(new Date()));
  const [startTime, setStartTime] = useState("00:00");
  const [endTime, setEndTime] = useState("23:59");

  // Report-specific parameters
  const [maxBreakMinutes, setMaxBreakMinutes] = useState(60);
  const [selectedChannel, setSelectedChannel] = useState("all");
  const [slaSeconds, setSlaSeconds] = useState(20);
  const [shortAbandonSeconds, setShortAbandonSeconds] = useState(0);
  const [minRepeatCalls, setMinRepeatCalls] = useState(2);
  const [fcrWindowDays, setFcrWindowDays] = useState(7);
  const [minuteRateTl, setMinuteRateTl] = useState(0.85);
  const [recordingActionFilter, setRecordingActionFilter] = useState("all");
  const [activeSubView, setActiveSubView] = useState("primary");
  const [showCharts, setShowCharts] = useState(false);
  const supportsPbxCharts = ENTERPRISE_PBX_CHART_TYPES.has(reportType);
  const supportsCcAiCharts = ENTERPRISE_CC_AI_CHART_TYPES.has(reportType);
  const supportsAnyCharts = supportsPbxCharts || supportsCcAiCharts;

  useEffect(() => {
    setShowCharts(false);
  }, [reportType]);

  // Unified Detailed Filter Modal states
  const [usersList, setUsersList] = useState([]);
  const [queuesList, setQueuesList] = useState([]);
  const [selectedQueues, setSelectedQueues] = useState([]);
  const [selectedExtensions, setSelectedExtensions] = useState([]);
  const [selectedDispositionCodes, setSelectedDispositionCodes] = useState([]);
  const [selectedApptStatuses, setSelectedApptStatuses] = useState([]);
  const [selectedRagSourceTypes, setSelectedRagSourceTypes] = useState([]);
  const [selectedGapReasons, setSelectedGapReasons] = useState([]);
  const [vmCallbackStatus, setVmCallbackStatus] = useState("All");
  const [vmEmailStatus, setVmEmailStatus] = useState("All");
  const [callerFilter, setCallerFilter] = useState("");
  const [activePlayingVm, setActivePlayingVm] = useState(null);

  const APPT_STATUS_FILTER_ITEMS = useMemo(
    () => [
      { id: "confirmed", name: "Onaylı", dot: "bg-emerald-500" },
      { id: "upcoming", name: "Yaklaşan (İleri Tarihli)", dot: "bg-blue-500" },
      { id: "cancelled", name: "İptal Edildi", dot: "bg-rose-500" },
    ],
    []
  );

  const RAG_SOURCE_TYPE_FILTER_ITEMS = useMemo(
    () => [
      { id: "document", name: "Doküman / Dosya", dot: "bg-indigo-500" },
      { id: "web_url", name: "Web URL", dot: "bg-sky-500" },
    ],
    []
  );

  const GAP_REASON_FILTER_ITEMS = useMemo(
    () => [
      { id: "transfer", name: "Canlı Temsilciye Aktarım", dot: "bg-amber-500" },
      { id: "rag_gap", name: "RAG Bilgi Eksikliği İpucu", dot: "bg-purple-500" },
      { id: "negative_sentiment", name: "Olumsuz Müşteri Duygusu", dot: "bg-rose-500" },
    ],
    []
  );

  useEffect(() => {
    setActiveSubView("primary");
    setSearchQuery("");
    setSelectedQueues([]);
    setSelectedExtensions([]);
    setSelectedDispositionCodes([]);
    setSelectedApptStatuses([]);
    setSelectedRagSourceTypes([]);
    setSelectedGapReasons([]);
    setVmCallbackStatus("All");
    setVmEmailStatus("All");
    setCallerFilter("");
    setActivePlayingVm(null);
    setDialerCampaignFilter("all");
    setDialerStatusFilter("all");
    setDialerAudioTarget(null);
    setRecordingActionFilter("all");
  }, [reportType]);

  const [dialerCampaignFilter, setDialerCampaignFilter] = useState("all");
  const [dialerStatusFilter, setDialerStatusFilter] = useState("all");
  const [callbackCategoryFilter, setCallbackCategoryFilter] = useState("all");
  const [dialerAudioTarget, setDialerAudioTarget] = useState(null);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      tenantFetch(`${API_BASE}/api/settings/users`).then((res) => (res.ok ? res.json() : [])).catch(() => []),
      tenantFetch(`${API_BASE}/api/settings/queues`).then((res) => (res.ok ? res.json() : [])).catch(() => [])
    ]).then(([uData, qData]) => {
      if (!mounted) return;
      const uArr = Array.isArray(uData) ? uData : uData?.users || [];
      const qArr = Array.isArray(qData) ? qData : qData?.queues || [];
      setUsersList(uArr);
      setQueuesList(qArr);
    });
    return () => {
      mounted = false;
    };
  }, [API_BASE]);

  const queueFilterItems = useMemo(() => {
    const map = new Map();
    (queuesList || []).forEach((q) => {
      const ext = String(q.extension || "").trim();
      const id = ext || String(q.id || "").trim();
      if (!id) return;
      const nm = String(q.name || (ext ? `Kuyruk ${ext}` : id)).trim();
      map.set(id, {
        id,
        extension: ext,
        name: nm,
        display: ext ? `${nm} (${ext})` : nm,
      });
    });
    (data?.queues || []).forEach((q) => {
      const ext = String(q.queue_extension || "").trim();
      if (ext && !map.has(ext)) {
        const nm = String(q.queue_name || `Kuyruk ${ext}`).trim();
        map.set(ext, {
          id: ext,
          extension: ext,
          name: nm,
          display: `${nm} (${ext})`,
        });
      }
    });
    return Array.from(map.values());
  }, [queuesList, data?.queues]);

  const extensionFilterItems = useMemo(() => {
    const stripTrailingExt = (rawName, ext) => {
      const cleaned = String(rawName || "").trim();
      if (!cleaned || !ext) return cleaned;
      const escapedExt = ext.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return cleaned.replace(new RegExp(`\\s*\\(\\s*${escapedExt}\\s*\\)\\s*$`), "").trim();
    };
    const map = new Map();
    (data?.by_extension || []).forEach((b) => {
      const ext = String(b.extension || "").trim();
      if (ext) {
        const cleanName = stripTrailingExt(b.full_name, ext);
        map.set(ext, {
          id: ext,
          extension: ext,
          name: cleanName || `Dahili ${ext}`,
        });
      }
    });
    (usersList || []).forEach((u) => {
      const ext = String(u.extension || "").trim();
      if (ext && !map.has(ext)) {
        const cleanName = stripTrailingExt(u.full_name || u.name, ext);
        map.set(ext, {
          id: ext,
          extension: ext,
          name: cleanName || `Dahili ${ext}`,
        });
      }
    });
    return Array.from(map.values());
  }, [data?.by_extension, usersList]);

  const dispositionCodeFilterItems = useMemo(() => {
    const map = new Map();
    const registerCode = (codeStr, queueLabel) => {
      const clean = String(codeStr || "").trim();
      if (!clean) return;
      if (!map.has(clean)) {
        map.set(clean, { id: clean, code: clean, queues: [] });
      }
      if (queueLabel) {
        const entry = map.get(clean);
        if (!entry.queues.includes(queueLabel)) {
          entry.queues.push(queueLabel);
        }
      }
    };

    // Pull disposition codes dynamically from EVERY queue
    (queuesList || []).forEach((q) => {
      const qExt = String(q.extension || "").trim();
      const qNm = String(q.name || (qExt ? `Kuyruk ${qExt}` : "Kuyruk")).trim();
      const qLabel = qExt ? `${qNm} (${qExt})` : qNm;
      let dcs = q.disposition_codes;
      if (typeof dcs === "string") {
        try {
          dcs = JSON.parse(dcs);
        } catch (e) {
          dcs = [];
        }
      }
      if (Array.isArray(dcs)) {
        dcs.forEach((dc) => registerCode(dc, qLabel));
      }
    });

    // Merge backend available_codes (includes historical codes & untagged wrap-up)
    (data?.available_codes || []).forEach((ac) => {
      const cStr = typeof ac === "string" ? ac : ac?.code;
      const qArr = Array.isArray(ac?.queues) ? ac.queues : [];
      if (qArr.length > 0) {
        qArr.forEach((ql) => registerCode(cStr, ql));
      } else {
        registerCode(cStr, "");
      }
    });

    const UNTAGGED = "Kod Girilmedi (Eksik Wrap-up)";
    if (!map.has(UNTAGGED)) {
      registerCode(UNTAGGED, "Sistem");
    }

    return Array.from(map.values()).map((entry) => ({
      id: entry.id,
      code: entry.code,
      queuesLabel: entry.queues.length > 0 ? entry.queues.join(", ") : "Genel",
    }));
  }, [queuesList, data?.available_codes]);

  const datePresets = useMemo(() => {
    const todayStr = formatLocalYMD(new Date());
    const y = new Date();
    y.setDate(y.getDate() - 1);
    const yestStr = formatLocalYMD(y);
    const w = new Date();
    w.setDate(w.getDate() - 6);
    const sevenAgoStr = formatLocalYMD(w);
    const m = new Date();
    m.setDate(m.getDate() - 29);
    const thirtyAgoStr = formatLocalYMD(m);

    const setRange = (s, e) => {
      setStartDate(s);
      setEndDate(e);
      setStartTime("00:00");
      setEndTime("23:59");
    };

    return [
      {
        label: "Bugün",
        isActive: startDate === todayStr && endDate === todayStr && startTime === "00:00" && endTime === "23:59",
        apply: () => {
          const t = formatLocalYMD(new Date());
          setRange(t, t);
        },
        onSelect: () => {
          const t = formatLocalYMD(new Date());
          setRange(t, t);
        },
      },
      {
        label: "Dün",
        isActive: startDate === yestStr && endDate === yestStr && startTime === "00:00" && endTime === "23:59",
        apply: () => {
          const yd = new Date();
          yd.setDate(yd.getDate() - 1);
          const ys = formatLocalYMD(yd);
          setRange(ys, ys);
        },
        onSelect: () => {
          const yd = new Date();
          yd.setDate(yd.getDate() - 1);
          const ys = formatLocalYMD(yd);
          setRange(ys, ys);
        },
      },
      {
        label: "Son 7 Gün",
        isActive: startDate === sevenAgoStr && endDate === todayStr && startTime === "00:00" && endTime === "23:59",
        apply: () => {
          const n = new Date();
          const wd = new Date();
          wd.setDate(wd.getDate() - 6);
          setRange(formatLocalYMD(wd), formatLocalYMD(n));
        },
        onSelect: () => {
          const n = new Date();
          const wd = new Date();
          wd.setDate(wd.getDate() - 6);
          setRange(formatLocalYMD(wd), formatLocalYMD(n));
        },
      },
      {
        label: "Son 30 Gün",
        isActive: startDate === thirtyAgoStr && endDate === todayStr && startTime === "00:00" && endTime === "23:59",
        apply: () => {
          const n = new Date();
          const md = new Date();
          md.setDate(md.getDate() - 29);
          setRange(formatLocalYMD(md), formatLocalYMD(n));
        },
        onSelect: () => {
          const n = new Date();
          const md = new Date();
          md.setDate(md.getDate() - 29);
          setRange(formatLocalYMD(md), formatLocalYMD(n));
        },
      },
    ];
  }, [startDate, endDate, startTime, endTime]);

  const handleClearFilters = () => {
    const now = new Date();
    const w = new Date();
    w.setDate(w.getDate() - 6);
    const defStart = formatLocalYMD(w);
    const defEnd = formatLocalYMD(now);
    setStartDate(defStart);
    setEndDate(defEnd);
    setStartTime("00:00");
    setEndTime("23:59");
    setSelectedQueues([]);
    setSelectedExtensions([]);
    setSelectedDispositionCodes([]);
    setSelectedApptStatuses([]);
    setSelectedRagSourceTypes([]);
    setSelectedGapReasons([]);
    setVmCallbackStatus("All");
    setVmEmailStatus("All");
    setCallerFilter("");
    setSearchQuery("");
    setMaxBreakMinutes(60);
    setSelectedChannel("all");
    setSlaSeconds(20);
    setShortAbandonSeconds(0);
    setMinRepeatCalls(2);
    setMinuteRateTl(0.85);
    setRecordingActionFilter("all");
    if (reportType === "disposition") {
      fetchReport({
        startDate: defStart,
        endDate: defEnd,
        startTime: "00:00",
        endTime: "23:59",
        queues: [],
        extensions: [],
        codes: [],
        number: "",
      });
    } else if (reportType === "queue-sla") {
      fetchReport({
        startDate: defStart,
        endDate: defEnd,
        startTime: "00:00",
        endTime: "23:59",
        queues: [],
        slaSeconds: 20,
        shortAbandonSeconds: 0,
      });
    } else if (reportType === "ai-appointments-rag") {
      fetchReport({
        startDate: defStart,
        endDate: defEnd,
        startTime: "00:00",
        endTime: "23:59",
        apptStatuses: [],
        ragSourceTypes: [],
        gapReasons: [],
      });
    }
  };

  const fetchReport = async (overrides = null) => {
    setLoading(true);
    try {
      const effStart = overrides?.startDate !== undefined ? overrides.startDate : startDate;
      const effEnd = overrides?.endDate !== undefined ? overrides.endDate : endDate;
      const effStartTime = overrides?.startTime !== undefined ? overrides.startTime : startTime;
      const effEndTime = overrides?.endTime !== undefined ? overrides.endTime : endTime;
      const effQueues = overrides?.queues !== undefined ? overrides.queues : selectedQueues;
      const effSlaSeconds = overrides?.slaSeconds !== undefined ? overrides.slaSeconds : slaSeconds;
      const effShortAbandon = overrides?.shortAbandonSeconds !== undefined ? overrides.shortAbandonSeconds : shortAbandonSeconds;
      const effExtensions = overrides?.extensions !== undefined ? overrides.extensions : selectedExtensions;
      const effCodes = overrides?.codes !== undefined ? overrides.codes : selectedDispositionCodes;
      const effNumber = overrides?.number !== undefined ? overrides.number : callerFilter;
      const effApptStatuses = overrides?.apptStatuses !== undefined ? overrides.apptStatuses : selectedApptStatuses;
      const effRagSourceTypes = overrides?.ragSourceTypes !== undefined ? overrides.ragSourceTypes : selectedRagSourceTypes;
      const effGapReasons = overrides?.gapReasons !== undefined ? overrides.gapReasons : selectedGapReasons;

      const params = new URLSearchParams();
      if (effStart) params.set("start_date", effStart);
      if (effEnd) params.set("end_date", effEnd);
      if (effStartTime) params.set("start_time", effStartTime);
      if (effEndTime) params.set("end_time", effEndTime);

      if (reportType === "breaks-attendance") {
        params.set("max_break_minutes", String(maxBreakMinutes));
      } else if (reportType === "omnichannel" && selectedChannel !== "all") {
        params.set("channel", selectedChannel);
      } else if (reportType === "disposition") {
        if (Array.isArray(effQueues) && effQueues.length > 0) {
          params.set("queues", effQueues.join(","));
        }
        if (Array.isArray(effCodes) && effCodes.length > 0) {
          params.set("codes", JSON.stringify(effCodes));
        }
        if (Array.isArray(effExtensions) && effExtensions.length > 0) {
          params.set("extensions", effExtensions.join(","));
        }
        if (String(effNumber || "").trim()) {
          params.set("number", String(effNumber).trim());
        }
      } else if (reportType === "queue-sla") {
        params.set("sla_seconds", String(effSlaSeconds));
        if (Number(effShortAbandon) > 0) {
          params.set("short_abandon_seconds", String(effShortAbandon));
        }
        if (Array.isArray(effQueues) && effQueues.length > 0) {
          params.set("queues", effQueues.join(","));
        }
      } else if (reportType === "ai-appointments-rag") {
        if (Array.isArray(effApptStatuses) && effApptStatuses.length > 0) {
          params.set("appointment_statuses", effApptStatuses.join(","));
        }
        if (Array.isArray(effRagSourceTypes) && effRagSourceTypes.length > 0) {
          params.set("rag_source_types", effRagSourceTypes.join(","));
        }
        if (Array.isArray(effGapReasons) && effGapReasons.length > 0) {
          params.set("gap_reasons", effGapReasons.join(","));
        }
      } else if (reportType === "repeat-callers") {
        params.set("min_calls", String(minRepeatCalls));
        params.set("fcr_window_days", String(fcrWindowDays));
      } else if (reportType === "forwarding-gsm") {
        params.set("minute_rate_tl", String(minuteRateTl));
      } else if (reportType === "recording-access") {
        if (recordingActionFilter && recordingActionFilter !== "all") {
          params.set("action_type", recordingActionFilter);
        }
      }

      const res = await tenantFetch(`${API_BASE}${meta.endpoint}?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (err) {
      console.error("[EnterpriseReportsPanel] Fetch error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReport();
  }, [
    reportType,
    startDate,
    endDate,
    startTime,
    endTime,
    maxBreakMinutes,
    selectedChannel,
    slaSeconds,
    shortAbandonSeconds,
    minRepeatCalls,
    fcrWindowDays,
    minuteRateTl,
    recordingActionFilter
  ]);

  const buildEnterpriseAuditFilters = () => {
    const f = {};
    if (startDate || endDate) {
      f["Tarih / Saat Aralığı"] = `${startDate || "..."} ${startTime || "00:00"} → ${endDate || "..."} ${endTime || "23:59"}`;
    }
    if (searchQuery?.trim()) f["Arama Metni"] = searchQuery.trim();
    if (reportType === "breaks-attendance") f["Maks. Mola Eşiği"] = `${maxBreakMinutes} dk`;
    if (reportType === "omnichannel-sla") f["Kanal"] = selectedChannel === "all" ? "Tüm Kanallar" : selectedChannel;
    if (reportType === "queue-sla-abandoned") {
      f["SLA Hedefi"] = `${slaSeconds} sn`;
      f["Kısa Terk Eşiği"] = `${shortAbandonSeconds} sn`;
    }
    if (reportType === "repeat-callers") f["Minimum Tekrar Arama"] = `${minRepeatCalls}+ Çağrı`;
    if (reportType === "forwarding-gsm") f["Dakika Birim Maliyeti"] = `${minuteRateTl} TL/dk`;
    if (reportType === "recording-access") {
      f["İşlem Türü"] =
        recordingActionFilter === "play"
          ? "Sadece Dinleme"
          : recordingActionFilter === "download"
          ? "Sadece İndirme"
          : "Tümü (Dinleme + İndirme)";
    }
    return f;
  };

  const handleExportExcel = () => {
    if (!data) return;
    const outFile = `aida_${reportType}_${startDate || "rapor"}.xlsx`;
    const activeFilters = buildEnterpriseAuditFilters();
    trackUserAudit({
      backendHost,
      action: "REPORT_EXPORT",
      module: "Reports",
      screenName: meta.title || reportType,
      summary: `'${meta.title || reportType}' raporunu Excel olarak dışa aktardı (${outFile}).`,
      details: {
        report_name: meta.title || reportType,
        view_mode: reportType,
        export: {
          format: "XLSX",
          filename: outFile,
          row_count: Array.isArray(data.items)
            ? data.items.length
            : Array.isArray(data.agents)
            ? data.agents.length
            : Array.isArray(data.queues)
            ? data.queues.length
            : undefined,
        },
        filters: activeFilters,
      },
      dedupKey: `ent_export:${reportType}:${outFile}`,
      dedupWindowMs: 2000,
    });
    const wb = XLSX.utils.book_new();

    if (reportType === "breaks-attendance") {
      const agentSheet = (data.agents || []).map((a) => ({
        Dahili: a.extension,
        Temsilci: a.agent_name,
        "Aktif Gün": a.active_days,
        "Planlanan Vardiya": a.planned_shift || "-",
        "İlk Aktivite / Giriş": a.first_login,
        "Son Aktivite / Çıkış": a.last_logout,
        "Oturum Süresi (dk)": Math.round((a.session_seconds || 0) / 60),
        "Geç Giriş (dk)": a.late_login_minutes || 0,
        "Erken Çıkış (dk)": a.early_logout_minutes || 0,
        "Kesinti Sayısı": a.disconnect_count || 0,
        "Vardiya Uyumu (Adherence %)": a.adherence_pct ?? 100,
        "Cevaplanan Çağrı": a.answered_calls,
        "Konuşma Süresi (sn)": a.talk_seconds,
        "Hold Süresi (sn)": a.hold_seconds || 0,
        "ACW Süresi (sn)": a.acw_seconds || 0,
        "Hazır Süre (dk)": Math.round((a.ready_seconds || 0) / 60),
        "Mola Adedi": a.break_count,
        "Otomatik Mola": a.auto_pause_count,
        "Limit Aşımı": a.overlimit_count,
        "Toplam Mola (dk)": Math.round((a.total_break_seconds || 0) / 60),
        "Doluluk (Occupancy %)": a.occupancy_pct,
        "Verimlilik (Utilization %)": a.utilization_pct ?? 0,
        "Mola Dağılımı": a.break_summary
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(agentSheet), "Temsilci Puantaj WFM");
      if ((data.sessions || []).length > 0) {
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.sessions), "Oturum Hareketleri");
      }
      if ((data.items || []).length > 0) {
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.items), "Mola Kayitlari");
      }
    } else if (reportType === "omnichannel") {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.by_channel || []), "Kanal Ozeti");
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.items || []), "Oturum Detaylari");
    } else if (reportType === "disposition") {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.by_code || []), "Sonuc Kodlari");
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.by_agent || []), "Temsilci Kodlama");
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.items || []), "Cagri Detaylari");
    } else if (reportType === "dialer-callback") {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.campaigns || []), "Kampanyalar");
      if ((data.lead_details || []).length > 0) {
        XLSX.utils.book_append_sheet(
          wb,
          XLSX.utils.json_to_sheet(
            (data.lead_details || []).map((l) => ({
              "Kampanya": l.campaign_name,
              "Musteri": l.customer_name,
              "Telefon": l.phone,
              "Durum": l.status,
              "Deneme": l.retries,
              "Konusma Suresi (sn)": l.talk_duration || 0,
              "Temsilci / AI": l.agent_name,
              "Sonuc Kodu": l.disposition,
              "Son Arama": l.last_call,
            }))
          ),
          "Numara Bazli Detay"
        );
      }
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.callbacks || []), "Geri Aramalar");
    } else if (reportType === "queue-sla") {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.queues || []), "Kuyruk SLA");
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.buckets || []), "Hiz Dilimleri");
      if ((data.daily_volume || []).length > 0) {
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.daily_volume), "Gunluk Hacim");
      }
      if ((data.customer_wait_rows || []).length > 0) {
        XLSX.utils.book_append_sheet(
          wb,
          XLSX.utils.json_to_sheet(
            data.customer_wait_rows.map((c) => ({
              "Musteri Numarasi": c.caller_number,
              "Cagri Adedi": c.call_count,
              "Cevaplanan": c.answered_count,
              "Terk": c.abandoned_count,
              "Toplam Bekleme (dk)": c.total_wait_minutes,
              "Ort. Bekleme (sn)": c.avg_wait_seconds,
              "Maks. Bekleme (sn)": c.max_wait_seconds,
            }))
          ),
          "Musteri Bazli Bekleme"
        );
      }
      if ((data.weekly_volume || []).length > 0) {
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.weekly_volume), "Haftalik Hacim");
      }
    } else if (reportType === "repeat-callers") {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.items || []), "Tekrar Arayanlar");
    } else if (reportType === "dept-pickup") {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.by_department || []), "Departmanlar");
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.by_location || []), "Lokasyonlar");
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.by_picker || []), "Cagri Toplayanlar");
    } else if (reportType === "voip-quality") {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.by_extension || []), "Dahili Kalite");
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.items || []), "Cagri MOS Detay");
    } else if (reportType === "forwarding-gsm") {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.subscribers || []), "Abone Yonlendirme Kurallari");
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.items || []), "Yonlendirilen Cagrilar");
    } else if (reportType === "supervisor-audit") {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.by_supervisor || []), "Supervizor Ozeti");
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.items || []), "Mudahale Denetim Kayitlari");
    } else if (reportType === "blacklist-security") {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.top_offenders || []), "En Cok Ihlal Yapanlar");
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.blacklist_rules || []), "Aktif Kara Liste");
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.items || []), "Engellenen Cagrilar");
    } else if (reportType === "ai-appointments-rag") {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.appointments || []), "AI Randevular");
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.rag_sources || []), "RAG Bilgi Bankasi");
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.knowledge_gaps || []), "Bilgi Acigi Analizi");
    } else if (reportType === "voicemail") {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.by_extension || []), "Sesli Posta Kutulari");
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.items || []), "Sesli Mesajlar");
    } else if (reportType === "conferences") {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.rooms || []), "Konferans Odalari");
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.sessions || []), "Konferans Oturumlari");
    } else if (reportType === "recording-access") {
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(
          (data.items || []).map((r) => ({
            "Tarih / Saat": r.timestamp_tr,
            "Kullanıcı": r.user_id,
            "İşlem": r.action_label,
            "Arayan / Müşteri": r.caller_number,
            "Görüşen": r.conversant,
            "Çağrı ID": r.call_id,
            "Çağrı Tarihi": r.call_date,
            "Kayıt / Segment": r.segment,
            "Kaynak Ekran": r.source_report,
            "KVKK Onayı": r.consent_confirmed ? "Onaylandı" : "Belirtilmedi",
            "Erişim Gerekçesi": r.reason,
            "IP Adresi": r.ip_address
          }))
        ),
        "Erisim Kayitlari"
      );
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(
          (data.by_user || []).map((u) => ({
            "Kullanıcı": u.user_id,
            "Dinleme Adedi": u.play_count,
            "İndirme Adedi": u.download_count,
            "Toplam Erişim": u.total_count,
            "Farklı Çağrı Sayısı": u.unique_calls_count,
            "Son Erişim": u.last_access_at,
            "Son IP": u.last_ip
          }))
        ),
        "Kullanici Ozeti"
      );
    }

    XLSX.writeFile(wb, `aida_${reportType}_${startDate || "rapor"}.xlsx`);
  };

  const qLower = searchQuery.trim().toLowerCase();
  const matchSearch = (obj, fields) => {
    if (!qLower) return true;
    return fields.some((f) => String(obj?.[f] || "").toLowerCase().includes(qLower));
  };

  const summary = data?.summary || {};
  useStageRevealObserver(reportStageRef, `${reportType}-${activeSubView}-${Boolean(data)}`);

  return (
    <div ref={reportStageRef} key={reportType} className="w-full space-y-5 aida-panel-enter">
      {/* Header Card (Unified with ReportsPanel) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className={`p-2.5 rounded-2xl ${lightBg} ${lightText} border ${borderLight} shrink-0`}>
              <HeaderIcon size={20} />
            </div>
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                {meta.title}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {meta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Charts Toggle Button (All Enterprise reports) */}
            {supportsAnyCharts && (
              <ReportChartToggleButton
                showCharts={showCharts}
                onToggle={() => setShowCharts((prev) => !prev)}
                titleOff={`${meta.title} — Grafik Görünümü`}
              />
            )}

            {/* Column Visibility Gear Button */}
            {(!supportsAnyCharts || !showCharts) && (
              <TableColumnGearButton
                containerRef={reportStageRef}
                storageKey={`enterprise_${reportType}_${activeSubView}`}
                refreshKey={`${reportType}_${activeSubView}_${Boolean(data)}_${loading}`}
              />
            )}

            {/* Excel Export Button */}
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={!data || loading}
              title="Excel'e Dışa Aktar"
              className="h-8 w-8 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download size={14} />
            </button>

            {/* Filter Button (Opens Detaylı Filtreleme Modal like all other reports) */}
            <button
              type="button"
              onClick={() => setIsFilterOpen(true)}
              title="Filtrele"
              className={`relative h-8 w-8 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer transition-all duration-200 ${bg} ${hover} text-white ${border} shadow-sm`}
            >
              <Filter size={14} />
              {reportType === "disposition" &&
                selectedQueues.length + selectedExtensions.length + selectedDispositionCodes.length + (callerFilter.trim() ? 1 : 0) > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[9px] font-extrabold flex items-center justify-center shadow-sm">
                    {selectedQueues.length + selectedExtensions.length + selectedDispositionCodes.length + (callerFilter.trim() ? 1 : 0)}
                  </span>
                )}
              {reportType === "queue-sla" && selectedQueues.length > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[9px] font-extrabold flex items-center justify-center shadow-sm">
                  {selectedQueues.length}
                </span>
              )}
              {reportType === "ai-appointments-rag" &&
                selectedApptStatuses.length + selectedRagSourceTypes.length + selectedGapReasons.length + (searchQuery.trim() ? 1 : 0) > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[9px] font-extrabold flex items-center justify-center shadow-sm">
                    {selectedApptStatuses.length + selectedRagSourceTypes.length + selectedGapReasons.length + (searchQuery.trim() ? 1 : 0)}
                  </span>
                )}
            </button>
          </div>
        </div>
      </div>

      {/* Modal Popup (Detaylı Filtreleme - Unified with ReportsPanel) */}
      {isFilterOpen && (
        <div className="fixed inset-0 bg-slate-955/65 backdrop-blur-sm z-50 flex items-center justify-center animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-850 rounded-3xl p-6 shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto flex flex-col gap-4 animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-2 border-b border-slate-105 dark:border-slate-800">
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Filter size={16} className="text-primary" />
                <span>Detaylı Filtreleme</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsFilterOpen(false)}
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex flex-col gap-4">
              {/* Unified Date & Time Range */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50/50 dark:bg-slate-955/20 p-3 rounded-2xl border border-slate-100 dark:border-slate-800/50">
                <DateTimePickerInput
                  label="Başlangıç Tarihi & Saati"
                  dateValue={startDate}
                  timeValue={startTime}
                  defaultTime="00:00"
                  onDateChange={(newDate) => {
                    setStartDate(newDate);
                    if (endDate && newDate > endDate) {
                      setEndDate(newDate);
                    }
                  }}
                  onTimeChange={setStartTime}
                  placeholder="Başlangıç"
                  allowClear={false}
                  presets={datePresets}
                />
                <DateTimePickerInput
                  label="Bitiş Tarihi & Saati"
                  dateValue={endDate}
                  timeValue={endTime}
                  defaultTime="23:59"
                  onDateChange={(newDate) => {
                    setEndDate(newDate);
                    if (startDate && newDate < startDate) {
                      setStartDate(newDate);
                    }
                  }}
                  onTimeChange={setEndTime}
                  placeholder="Bitiş"
                  allowClear={false}
                  presets={datePresets}
                />
              </div>

              {reportType === "disposition" && (
                <>
                  <DualListBox
                    title="Kuyruklar"
                    availableItems={queueFilterItems}
                    selectedIds={selectedQueues}
                    onChangeSelectedIds={setSelectedQueues}
                    columns={["Kuyruk"]}
                    bg={bg}
                    hover={hover}
                    text={text}
                    border={border}
                    lightBg={lightBg}
                    ring={ring}
                    borderLight={borderLight}
                    renderRow={(item) => (
                      <td className="p-1.5 text-slate-800 dark:text-slate-200 font-semibold text-xs">
                        {item.display}
                      </td>
                    )}
                  />

                  <DualListBox
                    title="Kullanıcılar / Temsilciler"
                    availableItems={extensionFilterItems}
                    selectedIds={selectedExtensions}
                    onChangeSelectedIds={setSelectedExtensions}
                    columns={["Dahili", "Kullanıcı / Temsilci"]}
                    bg={bg}
                    hover={hover}
                    text={text}
                    border={border}
                    lightBg={lightBg}
                    ring={ring}
                    borderLight={borderLight}
                    renderRow={(item) => (
                      <>
                        <td className="p-1.5 text-slate-600 dark:text-slate-400 font-mono text-xs">{item.extension}</td>
                        <td className="p-1.5 text-slate-800 dark:text-slate-200 font-medium">{item.name}</td>
                      </>
                    )}
                  />

                  <DualListBox
                    title="Çağrı Sonuç Kodları / Konu (Tüm Kuyruklar)"
                    availableItems={dispositionCodeFilterItems}
                    selectedIds={selectedDispositionCodes}
                    onChangeSelectedIds={setSelectedDispositionCodes}
                    columns={["Sonuç Kodu / Konu", "Kuyruk"]}
                    bg={bg}
                    hover={hover}
                    text={text}
                    border={border}
                    lightBg={lightBg}
                    ring={ring}
                    borderLight={borderLight}
                    renderRow={(item) => (
                      <>
                        <td className="p-1.5 text-slate-800 dark:text-slate-200 font-semibold text-xs">{item.code}</td>
                        <td className="p-1.5 text-slate-500 dark:text-slate-400 text-[11px]">{item.queuesLabel}</td>
                      </>
                    )}
                  />

                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-bold text-slate-400 dark:text-slate-555 uppercase tracking-wider">
                      Numara Ara (Arayan / Aranan)
                    </label>
                    <input
                      type="text"
                      placeholder="Örn: 0532..., 0850..., 1000..."
                      value={callerFilter}
                      onChange={(e) => setCallerFilter(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          fetchReport();
                          setIsFilterOpen(false);
                        }
                      }}
                      className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-primary font-semibold"
                    />
                  </div>
                </>
              )}

              {reportType === "voicemail" && (
                <>
                  <DualListBox
                    title="Kullanıcılar / Posta Kutusu (Dahili)"
                    availableItems={extensionFilterItems}
                    selectedIds={selectedExtensions}
                    onChangeSelectedIds={setSelectedExtensions}
                    columns={["Dahili", "Kullanıcı / Abone"]}
                    bg={bg}
                    hover={hover}
                    text={text}
                    border={border}
                    lightBg={lightBg}
                    ring={ring}
                    borderLight={borderLight}
                    renderRow={(item) => (
                      <>
                        <td className="p-1.5 text-slate-600 dark:text-slate-400 font-mono text-xs">{item.extension}</td>
                        <td className="p-1.5 text-slate-800 dark:text-slate-200 font-medium">{item.name}</td>
                      </>
                    )}
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] font-bold text-slate-400 dark:text-slate-555 uppercase tracking-wider">
                        Geri Dönüş Durumu
                      </label>
                      <select
                        value={vmCallbackStatus}
                        onChange={(e) => setVmCallbackStatus(e.target.value)}
                        className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-xl px-2.5 py-2 text-xs focus:outline-none focus:border-primary font-bold"
                      >
                        <option value="All">Tümü (Durum)</option>
                        <option value="returned">Geri Arandı</option>
                        <option value="pending">Bekliyor</option>
                      </select>
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] font-bold text-slate-400 dark:text-slate-555 uppercase tracking-wider">
                        E-Posta İletimi
                      </label>
                      <select
                        value={vmEmailStatus}
                        onChange={(e) => setVmEmailStatus(e.target.value)}
                        className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-xl px-2.5 py-2 text-xs focus:outline-none focus:border-primary font-bold"
                      >
                        <option value="All">Tümü (E-Posta İletimi)</option>
                        <option value="enabled">Gönderildi / Açık</option>
                        <option value="disabled">Kapalı</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-bold text-slate-400 dark:text-slate-555 uppercase tracking-wider">
                      Numara Ara
                    </label>
                    <input
                      type="text"
                      placeholder="örn. 0532..."
                      value={callerFilter}
                      onChange={(e) => setCallerFilter(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          fetchReport();
                          setIsFilterOpen(false);
                        }
                      }}
                      className="w-full bg-white dark:bg-slate-955 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-primary font-semibold"
                    />
                  </div>
                </>
              )}

              {reportType === "breaks-attendance" && (
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                    Tek Seferlik Mola Limit Eşiği (Dk)
                  </label>
                  <select
                    value={maxBreakMinutes}
                    onChange={(e) => setMaxBreakMinutes(Number(e.target.value))}
                    className={`w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 font-bold focus:outline-none focus:ring-2 ${ring}`}
                  >
                    <option value={15}>15 Dakika</option>
                    <option value={30}>30 Dakika</option>
                    <option value={45}>45 Dakika</option>
                    <option value={60}>60 Dakika</option>
                  </select>
                </div>
              )}

              {reportType === "omnichannel" && (
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                    İletişim Kanalı Filtresi
                  </label>
                  <select
                    value={selectedChannel}
                    onChange={(e) => setSelectedChannel(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 font-bold focus:outline-none focus:ring-2 ${ring}`}
                  >
                    <option value="all">Tüm Dijital Kanallar</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="instagram">Instagram Direct</option>
                    <option value="telegram">Telegram</option>
                    <option value="facebook">Facebook Messenger</option>
                    <option value="email">E-Posta</option>
                  </select>
                </div>
              )}

              {reportType === "queue-sla" && (
                <div className="space-y-3">
                  <DualListBox
                    title="Kuyruklar"
                    availableItems={queueFilterItems}
                    selectedIds={selectedQueues}
                    onChangeSelectedIds={setSelectedQueues}
                    columns={["Kuyruk"]}
                    bg={bg}
                    hover={hover}
                    text={text}
                    border={border}
                    lightBg={lightBg}
                    ring={ring}
                    borderLight={borderLight}
                    renderRow={(item) => (
                      <td className="p-1.5 text-slate-800 dark:text-slate-200 font-semibold text-xs">
                        {item.display}
                      </td>
                    )}
                  />
                  <div className="p-3.5 rounded-2xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                        Hizmet Seviyesi (SL) Hedefi (SL 5 – SL 600)
                      </label>
                      <span className={`px-2 py-0.5 rounded-lg text-[11px] font-extrabold ${lightBg} ${text} border ${borderLight}`}>
                        SL {slaSeconds} ({slaSeconds} sn)
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="relative flex items-center w-36 shrink-0">
                        <span className="absolute left-3 text-xs font-extrabold text-slate-400 select-none">SL</span>
                        <input
                          type="number"
                          min={5}
                          max={600}
                          step={5}
                          value={slaSeconds}
                          onChange={(e) => {
                            const raw = parseInt(e.target.value, 10);
                            if (Number.isNaN(raw)) return;
                            setSlaSeconds(Math.min(600, Math.max(5, raw)));
                          }}
                          onBlur={(e) => {
                            const raw = parseInt(e.target.value, 10);
                            setSlaSeconds(Number.isNaN(raw) ? 20 : Math.min(600, Math.max(5, raw)));
                          }}
                          className={`w-full pl-9 pr-8 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-extrabold focus:outline-none focus:ring-2 ${ring}`}
                        />
                        <span className="absolute right-2.5 text-[10px] font-bold text-slate-400 select-none">sn</span>
                      </div>
                      <input
                        type="range"
                        min={5}
                        max={600}
                        step={5}
                        value={slaSeconds}
                        onChange={(e) => setSlaSeconds(Math.min(600, Math.max(5, Number(e.target.value) || 20)))}
                        className="flex-1 accent-primary cursor-pointer"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[5, 10, 15, 20, 30, 60, 120, 300, 600].map((sec) => {
                        const active = Number(slaSeconds) === sec;
                        return (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => setSlaSeconds(sec)}
                            className={`px-2 py-1 rounded-lg text-[10px] font-extrabold transition-all cursor-pointer border ${
                              active
                                ? `${bg} text-white border-transparent shadow-sm`
                                : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                            }`}
                          >
                            SL {sec}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                      Kısa Terk (Hariç Tutulan Eşik)
                    </label>
                    <select
                      value={shortAbandonSeconds}
                      onChange={(e) => setShortAbandonSeconds(Number(e.target.value))}
                      className="w-full px-2.5 py-2 rounded-xl text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 font-bold"
                    >
                      <option value={0}>Kuyruk Ayarını Kullan (Otomatik)</option>
                      <option value={3}>Geçersiz Kıl: &lt; 3 Saniye</option>
                      <option value={5}>Geçersiz Kıl: &lt; 5 Saniye</option>
                      <option value={10}>Geçersiz Kıl: &lt; 10 Saniye</option>
                      <option value={15}>Geçersiz Kıl: &lt; 15 Saniye</option>
                      <option value={20}>Geçersiz Kıl: &lt; 20 Saniye</option>
                    </select>
                  </div>
                </div>
              )}

              {reportType === "repeat-callers" && (
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                    Minimum Tekrar Arama Sayısı
                  </label>
                  <select
                    value={minRepeatCalls}
                    onChange={(e) => setMinRepeatCalls(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 font-bold"
                  >
                    <option value={2}>2 ve üzeri arayanlar (2+)</option>
                    <option value={3}>3 ve üzeri arayanlar (3+)</option>
                    <option value={5}>5 ve üzeri kronik arayanlar (5+)</option>
                  </select>
                </div>
              )}

              {reportType === "forwarding-gsm" && (
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                    Operatör Birim Dakika Tarifesi (₺ / Dk)
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    value={minuteRateTl}
                    onChange={(e) => setMinuteRateTl(Math.max(0, Number(e.target.value) || 0))}
                    className={`w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 font-bold focus:outline-none focus:ring-2 ${ring}`}
                  />
                </div>
              )}

              {reportType === "recording-access" && (
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                    Erişim İşlem Türü
                  </label>
                  <select
                    value={recordingActionFilter}
                    onChange={(e) => setRecordingActionFilter(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 font-bold"
                  >
                    <option value="all">Tümü (Dinleme + İndirme)</option>
                    <option value="play">Sadece Dinleme</option>
                    <option value="download">Sadece İndirme</option>
                  </select>
                </div>
              )}

              {reportType === "ai-appointments-rag" && (
                <div className="space-y-3">
                  <DualListBox
                    title="Randevu Durumu"
                    availableItems={APPT_STATUS_FILTER_ITEMS}
                    selectedIds={selectedApptStatuses}
                    onChangeSelectedIds={setSelectedApptStatuses}
                    columns={["Durum"]}
                    bg={bg}
                    hover={hover}
                    text={text}
                    border={border}
                    lightBg={lightBg}
                    ring={ring}
                    borderLight={borderLight}
                    renderRow={(item) => (
                      <td className="p-1.5 text-slate-800 dark:text-slate-200 font-semibold text-xs">
                        <span className="inline-flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${item.dot}`} />
                          {item.name}
                        </span>
                      </td>
                    )}
                  />

                  <DualListBox
                    title="Bilgi Bankası (RAG) Kaynak Türü"
                    availableItems={RAG_SOURCE_TYPE_FILTER_ITEMS}
                    selectedIds={selectedRagSourceTypes}
                    onChangeSelectedIds={setSelectedRagSourceTypes}
                    columns={["Kaynak Türü"]}
                    bg={bg}
                    hover={hover}
                    text={text}
                    border={border}
                    lightBg={lightBg}
                    ring={ring}
                    borderLight={borderLight}
                    renderRow={(item) => (
                      <td className="p-1.5 text-slate-800 dark:text-slate-200 font-semibold text-xs">
                        <span className="inline-flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${item.dot}`} />
                          {item.name}
                        </span>
                      </td>
                    )}
                  />

                  <DualListBox
                    title="Aktarım & Bilgi Açığı Tespit Nedeni"
                    availableItems={GAP_REASON_FILTER_ITEMS}
                    selectedIds={selectedGapReasons}
                    onChangeSelectedIds={setSelectedGapReasons}
                    columns={["Tespit Nedeni"]}
                    bg={bg}
                    hover={hover}
                    text={text}
                    border={border}
                    lightBg={lightBg}
                    ring={ring}
                    borderLight={borderLight}
                    renderRow={(item) => (
                      <td className="p-1.5 text-slate-800 dark:text-slate-200 font-semibold text-xs">
                        <span className="inline-flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${item.dot}`} />
                          {item.name}
                        </span>
                      </td>
                    )}
                  />

                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-bold text-slate-400 dark:text-slate-555 uppercase tracking-wider">
                      Müşteri, Telefon, Doküman veya Konu Ara
                    </label>
                    <input
                      type="text"
                      placeholder="Örn: müşteri adı, 0532..., doküman adı, URL..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          fetchReport();
                          setIsFilterOpen(false);
                        }
                      }}
                      className="w-full bg-white dark:bg-slate-955 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-primary font-semibold"
                    />
                  </div>
                </div>
              )}

              {reportType !== "voicemail" && reportType !== "disposition" && reportType !== "queue-sla" && reportType !== "ai-appointments-rag" && (
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-400 dark:text-slate-555 uppercase tracking-wider">
                    Tabloda Temsilci, Dahili veya Numara Ara
                  </label>
                  <input
                    type="text"
                    placeholder="Örn: 1000, 0532..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-white dark:bg-slate-955 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-primary font-semibold"
                  />
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center gap-3 pt-3 border-t border-slate-105 dark:border-slate-800">
              <button
                type="button"
                onClick={handleClearFilters}
                className="flex-1 py-2 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-750 text-slate-550 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
              >
                Filtreleri Temizle
              </button>
              <button
                type="button"
                onClick={() => {
                  const activeFilters = buildEnterpriseAuditFilters();
                  const previewTxt = Object.entries(activeFilters)
                    .slice(0, 3)
                    .map(([k, v]) => `${k}: ${v}`)
                    .join(" • ");
                  trackUserAudit({
                    backendHost,
                    action: "REPORT_FILTER",
                    module: "Reports",
                    screenName: meta.title || reportType,
                    summary: previewTxt
                      ? `'${meta.title || reportType}' raporunda filtre uyguladı (${previewTxt}).`
                      : `'${meta.title || reportType}' raporunda filtre uyguladı.`,
                    details: {
                      report_name: meta.title || reportType,
                      view_mode: reportType,
                      filters: activeFilters,
                    },
                    dedupKey: `ent_filter:${reportType}:${JSON.stringify(activeFilters)}`,
                    dedupWindowMs: 1500,
                  });
                  fetchReport();
                  setIsFilterOpen(false);
                }}
                className="flex-1 py-2 bg-primary hover:bg-primary/90 text-white font-bold text-xs rounded-xl shadow-md transition cursor-pointer"
              >
                Uygula
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !data ? (
        <PanelShimmerSkeleton variant="table" />
      ) : supportsPbxCharts && showCharts ? (
        <EnterprisePbxCharts
          reportType={reportType}
          data={data}
          summary={summary}
          matchSearch={matchSearch}
          selectedExtensions={selectedExtensions}
          vmCallbackStatus={vmCallbackStatus}
          vmEmailStatus={vmEmailStatus}
          callerFilter={callerFilter}
        />
      ) : supportsCcAiCharts && showCharts ? (
        <EnterpriseCcAiCharts
          reportType={reportType}
          data={data}
          summary={summary}
          matchSearch={matchSearch}
          slaSeconds={slaSeconds}
        />
      ) : (
        <>
          {/* ============================================================== */}
          {/* 1. BREAKS & ATTENDANCE REPORT                                  */}
          {/* ============================================================== */}
          {reportType === "breaks-attendance" && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-6 gap-3.5">
                <KpiCard label="Aktif Temsilci" value={`${summary.active_agents || 0} / ${summary.total_agents || 0}`} sub={`Oturum: ${formatDuration(summary.total_session_seconds || 0)}`} icon={Users} theme={{ lightBg, lightText }} />
                <KpiCard label="Vardiya Uyumu (Adherence)" value={`%${summary.avg_adherence_pct ?? 0}`} sub="Planlı vardiya uyumu" icon={CheckCircle2} alert={(summary.avg_adherence_pct ?? 100) < 85 && (summary.active_agents || 0) > 0} theme={{ lightBg, lightText }} />
                <KpiCard label="Doluluk / Verimlilik" value={`%${summary.avg_occupancy_pct || 0} / %${summary.avg_utilization_pct || 0}`} sub={`Occupancy • Utilization (Mesai)`} icon={Activity} theme={{ lightBg, lightText }} />
                <KpiCard label="Geç Giriş / Erken Çıkış" value={`${summary.total_late_minutes || 0} / ${summary.total_early_minutes || 0} dk`} sub="Vardiya sapma toplamı" icon={Clock} alert={(summary.total_late_minutes || 0) + (summary.total_early_minutes || 0) > 0} theme={{ lightBg, lightText }} />
                <KpiCard label="Toplam Mola & Aşım" value={formatDuration(summary.total_break_seconds || 0)} sub={`${summary.total_breaks_count || 0} mola • ${summary.overlimit_count || 0} aşım`} icon={Coffee} alert={summary.overlimit_count > 0} theme={{ lightBg, lightText }} />
                <KpiCard label="Oturum Kesintisi & ACW" value={`${summary.total_disconnects || 0} Kesinti`} sub={`Toplam ACW: ${formatDuration(summary.total_acw_seconds || 0)}`} icon={AlertTriangle} alert={(summary.total_disconnects || 0) > 0} theme={{ lightBg, lightText }} />
              </div>

              {(data?.by_break_type || []).length > 0 && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                  <h3 className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider mb-3">
                    Mola Türü Kırılımı
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {(data.by_break_type || []).map((bt) => (
                      <div key={bt.break_name} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                        <div className="text-xs font-bold text-slate-800 dark:text-white truncate">{bt.break_name}</div>
                        <div className="mt-1 flex items-baseline justify-between">
                          <span className={`text-sm font-extrabold ${text}`}>{formatDuration(bt.total_seconds)}</span>
                          <span className="text-[11px] text-slate-500">{bt.count} kez</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <SubTabButton active={activeSubView === "primary"} onClick={() => setActiveSubView("primary")} bg={bg}>
                  Puantaj & Vardiya Uyumu ({(data?.agents || []).length})
                </SubTabButton>
                <SubTabButton active={activeSubView === "sessions"} onClick={() => setActiveSubView("sessions")} bg={bg}>
                  Giriş-Çıkış & Kesinti Hareketleri ({(data?.sessions || []).length})
                </SubTabButton>
                <SubTabButton active={activeSubView === "logs"} onClick={() => setActiveSubView("logs")} bg={bg}>
                  Detaylı Mola Hareketleri ({(data?.items || []).length})
                </SubTabButton>
                <SubTabButton active={activeSubView === "shifts"} onClick={() => setActiveSubView("shifts")} bg={bg}>
                  Vardiya Planı (WFM) Ayarları
                </SubTabButton>
                <SubTabButton active={activeSubView === "wfm-forecast"} onClick={() => setActiveSubView("wfm-forecast")} bg={bg}>
                  Shrinkage &amp; Erlang-C Tahmini
                </SubTabButton>
              </div>

              {activeSubView === "primary" ? (() => {
                const breakCols = Array.isArray(data?.break_columns) ? data.break_columns : [];
                return (
                <DataTable
                  ariaLabel="Temsilci Puantaj ve Vardiya Uyumu Tablosu"
                  headers={["Temsilci", "Planlı Vardiya", "İlk Giriş", "Son Çıkış", "Oturum Süresi", "Geç / Erken", "Kesinti", "Hazır Süre", "Mola Havuzu", "İş İçi / AUX", ...breakCols, "ACW", "İlk Kapatan (Agent)", "Red / Cevapsız", "Occupancy", "Utilization", "Adherence %"]}
                  rows={(data?.agents || []).filter((r) => matchSearch(r, ["extension", "agent_name", "break_summary", "planned_shift"]))}
                  renderRow={(r) => (
                    <tr key={r.extension} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition">
                      <td className="px-4 py-3 font-semibold text-slate-800 dark:text-white whitespace-nowrap">
                        {r.agent_name} <span className="text-[11px] text-slate-400 font-normal">({r.extension})</span>
                        <div className="text-[10px] text-slate-400 font-normal">{r.active_days} aktif gün • {r.answered_calls} cevap</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-mono text-[11px] font-bold">
                          {r.planned_shift || "09:00 - 18:00"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap text-xs">{r.first_login}</td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap text-xs">{r.last_logout}</td>
                      <td className="px-4 py-3 font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">{formatDuration(r.session_seconds || 0)}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {(r.late_login_minutes > 0 || r.early_logout_minutes > 0) ? (
                          <div className="flex flex-col gap-0.5 text-[11px] font-bold">
                            {r.late_login_minutes > 0 && (
                              <span className="text-rose-600 dark:text-rose-400">+{r.late_login_minutes} dk geç</span>
                            )}
                            {r.early_logout_minutes > 0 && (
                              <span className="text-amber-600 dark:text-amber-400">-{r.early_logout_minutes} dk erken</span>
                            )}
                          </div>
                        ) : (
                          <span className="text-emerald-600 dark:text-emerald-400 text-[11px] font-bold">Zamanında</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {(r.disconnect_count || 0) > 0 ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300">
                            {r.disconnect_count}
                          </span>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-emerald-700 dark:text-emerald-400 font-semibold whitespace-nowrap">{formatDuration(r.ready_seconds || 0)}</td>
                      <td className="px-4 py-3 font-semibold whitespace-nowrap">
                        {formatDuration(r.pool_break_seconds ?? r.total_break_seconds ?? 0)}
                        <div className="text-[10px] text-slate-400 font-normal">
                          {r.overlimit_count > 0 ? `${r.overlimit_count} aşım` : `${r.break_count} kez`}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatDuration(r.aux_break_seconds || 0)}
                      </td>
                      {breakCols.map((bc) => (
                        <td key={bc} className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap font-mono">
                          {formatDuration((r.break_breakdown || {})[bc] || 0)}
                        </td>
                      ))}
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">{formatDuration(r.acw_seconds || 0)}</td>
                      <td className="px-4 py-3 text-center font-bold whitespace-nowrap">
                        <span className={(r.agent_first_hangup_count || 0) > 0 ? "text-amber-600 dark:text-amber-400" : "text-slate-400"}>
                          {r.agent_first_hangup_count || 0}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center font-bold whitespace-nowrap">
                        <span className={(r.rejected_or_missed_count || 0) > 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-400"}>
                          {r.rejected_or_missed_count || 0}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`font-bold ${text}`}>%{r.occupancy_pct}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-bold text-slate-700 dark:text-slate-200">%{r.utilization_pct ?? 0}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-lg text-xs font-extrabold ${
                            (r.adherence_pct ?? 100) >= 90
                              ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300"
                              : (r.adherence_pct ?? 100) >= 75
                              ? "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300"
                              : "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300"
                          }`}
                        >
                          %{r.adherence_pct ?? 100}
                        </span>
                      </td>
                    </tr>
                  )}
                />
                );
              })() : activeSubView === "sessions" ? (
                <DataTable
                  ariaLabel="Temsilci Giriş-Çıkış ve Oturum Kesinti Kayıtları"
                  headers={["Temsilci", "Giriş Saati", "Çıkış Saati", "Oturum Süresi", "Çıkış Nedeni", "Kesinti", "IP Adresi"]}
                  rows={(data?.sessions || []).filter((r) => matchSearch(r, ["extension", "agent_name", "logout_reason", "ip_address"]))}
                  renderRow={(r) => (
                    <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-semibold text-slate-800 dark:text-white whitespace-nowrap">
                        {r.agent_name} <span className="text-[11px] text-slate-400 font-normal">({r.extension})</span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">{r.login_time}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {r.logout_time === "Aktif Oturum" ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                            Aktif Oturum
                          </span>
                        ) : (
                          r.logout_time
                        )}
                      </td>
                      <td className="px-4 py-3 font-bold whitespace-nowrap">{formatDuration(r.duration_seconds)}</td>
                      <td className="px-4 py-3 text-xs">
                        {r.logout_reason === "active"
                          ? "Çevrimiçi"
                          : r.logout_reason === "auto_logout"
                          ? "Otomatik / Yönetici Çıkışı"
                          : r.logout_reason === "day_rollover"
                          ? "Gün Sonu Kapanışı"
                          : r.logout_reason === "disconnect"
                          ? "Bağlantı Kesintisi"
                          : "Manuel Çıkış"}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {(r.disconnect_count || 0) > 0 ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                            {r.disconnect_count} kesinti
                          </span>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-500">{r.ip_address || "-"}</td>
                    </tr>
                  )}
                />
              ) : activeSubView === "shifts" ? (
                <WfmShiftPlannerCard
                  apiBase={API_BASE}
                  tenantFetch={tenantFetch}
                  onSaved={() => fetchReport()}
                />
              ) : activeSubView === "wfm-forecast" ? (
                <WfmForecastPanel
                  apiBase={API_BASE}
                  tenantFetch={tenantFetch}
                  agents={data?.agents || []}
                />
              ) : (
                <DataTable
                  ariaLabel="Detaylı Mola Kayıtları"
                  headers={["Temsilci", "Mola Tipi", "Başlangıç", "Bitiş", "Süre", "Durum"]}
                  rows={(data?.items || []).filter((r) => matchSearch(r, ["extension", "agent_name", "break_name"]))}
                  renderRow={(r) => (
                    <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-semibold text-slate-800 dark:text-white">
                        {r.agent_name} ({r.extension})
                      </td>
                      <td className="px-4 py-3">{r.break_name}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{r.start_time}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{r.end_time}</td>
                      <td className="px-4 py-3 font-semibold">{formatDuration(r.duration_seconds)}</td>
                      <td className="px-4 py-3">
                        {r.is_overlimit ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                            Süre Aşımı
                          </span>
                        ) : r.is_auto_pause ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                            Oto-Mola
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            Normal
                          </span>
                        )}
                      </td>
                    </tr>
                  )}
                />
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* 2. OMNICHANNEL CHANNEL & SLA REPORT                            */}
          {/* ============================================================== */}
          {reportType === "omnichannel" && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
                <KpiCard label="Toplam Sohbet Oturumu" value={summary.total_sessions || 0} sub={`${summary.total_messages || 0} toplam mesaj`} icon={MessageSquare} theme={{ lightBg, lightText }} />
                <KpiCard label="Ort. İlk Yanıt (FRT)" value={formatDuration(summary.avg_frt_seconds || 0)} sub="İlk müşteri mesajına dönüş" icon={Clock} theme={{ lightBg, lightText }} />
                <KpiCard label="AI Otonom Çözüm" value={`%${summary.ai_resolution_pct || 0}`} sub={`${summary.ai_only_sessions || 0} oturum`} icon={Bot} theme={{ lightBg, lightText }} />
                <KpiCard label="Canlı Temsilci Devir" value={`%${summary.handoff_pct || 0}`} sub={`${summary.human_handoff_sessions || 0} oturum`} icon={Headphones} theme={{ lightBg, lightText }} />
                <KpiCard label="Ort. Diyalog Süresi" value={formatDuration(summary.avg_duration_seconds || 0)} sub={`Ort. QA: ${summary.avg_qa_score || "-"}`} icon={Award} theme={{ lightBg, lightText }} />
              </div>

              {(data?.by_channel || []).length > 0 && (
                <DataTable
                  ariaLabel="Kanal Bazlı Performans"
                  headers={["Kanal", "Oturum Sayısı", "Gelen Mesaj", "Giden Mesaj", "AI Otonom Çözüm", "Temsilciye Devir", "AI Başarı %", "Ort. İlk Yanıt (FRT)"]}
                  rows={data.by_channel}
                  renderRow={(c) => (
                    <tr key={c.channel} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-bold uppercase text-slate-800 dark:text-white">{c.channel}</td>
                      <td className="px-4 py-3 font-semibold">{c.sessions}</td>
                      <td className="px-4 py-3">{c.inbound_messages}</td>
                      <td className="px-4 py-3">{c.outbound_messages}</td>
                      <td className="px-4 py-3 font-semibold">{c.ai_resolved}</td>
                      <td className="px-4 py-3">{c.human_handoff}</td>
                      <td className="px-4 py-3">
                        <span className={`font-bold ${text}`}>%{c.ai_rate_pct}</span>
                      </td>
                      <td className="px-4 py-3 font-semibold">{formatDuration(c.avg_frt_seconds)}</td>
                    </tr>
                  )}
                />
              )}

              <DataTable
                ariaLabel="Omnichannel Oturum Listesi"
                headers={["Son Mesaj", "Kanal", "Müşteri / Gönderen", "Hat / Alıcı", "Yöneten", "Mesaj (Gelen/Giden)", "İlk Yanıt (FRT)", "Süre"]}
                rows={(data?.items || []).filter((r) => matchSearch(r, ["channel", "sender_info", "recipient_info", "handler"]))}
                renderRow={(r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">{r.last_message_time}</td>
                    <td className="px-4 py-3 font-bold uppercase text-[11px]">{r.channel}</td>
                    <td className="px-4 py-3 font-semibold text-slate-800 dark:text-white">{r.sender_info}</td>
                    <td className="px-4 py-3 text-slate-500">{r.recipient_info}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${r.is_human_handoff ? `${lightBg} ${lightText}` : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"}`}>
                        {r.handler}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">{r.inbound_messages} / {r.outbound_messages}</td>
                    <td className="px-4 py-3">{r.frt_seconds !== null ? formatDuration(r.frt_seconds) : "-"}</td>
                    <td className="px-4 py-3">{formatDuration(r.duration_seconds)}</td>
                  </tr>
                )}
              />
            </div>
          )}

          {/* ============================================================== */}
          {/* 3. DISPOSITION / WRAP-UP CODES REPORT (UNIFIED REDESIGN)       */}
          {/* ============================================================== */}
          {reportType === "disposition" && (() => {
            const byCodeRows = Array.isArray(data?.by_code) ? data.by_code : [];
            const byAgentRows = Array.isArray(data?.by_agent) ? data.by_agent : [];
            const callDetailRows = Array.isArray(data?.items) ? data.items : [];
            const hasActiveDispFilters =
              selectedExtensions.length > 0 ||
              selectedDispositionCodes.length > 0 ||
              Boolean(callerFilter.trim());

            const barPalette = [
              "bg-primary",
              "bg-sky-500",
              "bg-violet-500",
              "bg-amber-500",
              "bg-teal-500",
              "bg-slate-400"
            ];

            const handleToggleQuickCodeFilter = (codeVal) => {
              const exists = selectedDispositionCodes.includes(codeVal);
              const nextCodes = exists
                ? selectedDispositionCodes.filter((c) => c !== codeVal)
                : [...selectedDispositionCodes, codeVal];
              setSelectedDispositionCodes(nextCodes);
              fetchReport({ codes: nextCodes });
            };

            return (
              <div className="space-y-5">
                {/* KPI Summary Row */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <KpiCard label="Cevaplanan Çağrı" value={summary.total_answered || 0} sub="Wrap-up beklenen toplam" icon={CheckCircle2} theme={{ lightBg, lightText }} />
                  <KpiCard label="Kod Girilen Çağrı" value={`${summary.tagged_calls || 0} (%${summary.wrapup_completion_pct || 0})`} sub={`Eksik Kodlama: ${summary.untagged_calls || 0}`} icon={Tag} theme={{ lightBg, lightText }} />
                  <KpiCard label="Olumlu Sonuç / Satış" value={summary.positive_outcomes || 0} sub={`Dönüşüm Oranı: %${summary.conversion_pct || 0}`} icon={Award} theme={{ lightBg, lightText }} />
                  <KpiCard label="Eksik Wrap-Up Çağrısı" value={summary.untagged_calls || 0} sub="Temsilci sonuç kodu seçmemiş" icon={AlertTriangle} alert={summary.untagged_calls > 0} theme={{ lightBg, lightText }} />
                </div>

                {/* Active Filter Chips Bar */}
                {hasActiveDispFilters && (
                  <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                      Aktif Filtreler:
                    </span>
                    {selectedExtensions.map((extId) => {
                      const extObj = extensionFilterItems.find((x) => x.id === extId);
                      return (
                        <span
                          key={`chip-ext-${extId}`}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold border ${lightBg} ${lightText} ${borderLight}`}
                        >
                          <Users size={11} />
                          {extObj?.name || `Dahili ${extId}`}
                          <button
                            type="button"
                            onClick={() => {
                              const next = selectedExtensions.filter((x) => x !== extId);
                              setSelectedExtensions(next);
                              fetchReport({ extensions: next });
                            }}
                            className="hover:opacity-75 cursor-pointer"
                          >
                            <X size={11} />
                          </button>
                        </span>
                      );
                    })}
                    {selectedDispositionCodes.map((codeVal) => (
                      <span
                        key={`chip-code-${codeVal}`}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold border ${lightBg} ${lightText} ${borderLight}`}
                      >
                        <Tag size={11} />
                        {codeVal}
                        <button
                          type="button"
                          onClick={() => handleToggleQuickCodeFilter(codeVal)}
                          className="hover:opacity-75 cursor-pointer"
                        >
                          <X size={11} />
                        </button>
                      </span>
                    ))}
                    {callerFilter.trim() && (
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold border ${lightBg} ${lightText} ${borderLight}`}
                      >
                        <Phone size={11} />
                        Numara: {callerFilter.trim()}
                        <button
                          type="button"
                          onClick={() => {
                            setCallerFilter("");
                            fetchReport({ number: "" });
                          }}
                          className="hover:opacity-75 cursor-pointer"
                        >
                          <X size={11} />
                        </button>
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={handleClearFilters}
                      className="ml-auto text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white underline cursor-pointer"
                    >
                      Tümünü Temizle
                    </button>
                  </div>
                )}

                {/* Unified Full-Width Merged Card (Sonuç Kodu Dağılımı + Temsilci Kodlama + Çağrı Listesi) */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
                  {/* Unified Top Tab Header */}
                  <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800/80 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-950/40">
                    <div className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70">
                      <button
                        type="button"
                        onClick={() => setActiveSubView("primary")}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                          activeSubView === "primary"
                            ? `${bg} text-white shadow-sm`
                            : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                        }`}
                      >
                        <Tag size={13} />
                        <span>Sonuç Kodu Dağılımı</span>
                        <span className={`px-1.5 py-0.2 rounded-md text-[10px] font-extrabold ${activeSubView === "primary" ? "bg-white/20 text-white" : "bg-white dark:bg-slate-900 text-slate-500"}`}>
                          {byCodeRows.length}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveSubView("agents")}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                          activeSubView === "agents"
                            ? `${bg} text-white shadow-sm`
                            : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                        }`}
                      >
                        <Users size={13} />
                        <span>Temsilci Kodlama</span>
                        <span className={`px-1.5 py-0.2 rounded-md text-[10px] font-extrabold ${activeSubView === "agents" ? "bg-white/20 text-white" : "bg-white dark:bg-slate-900 text-slate-500"}`}>
                          {byAgentRows.length}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveSubView("calls")}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                          activeSubView === "calls"
                            ? `${bg} text-white shadow-sm`
                            : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                        }`}
                      >
                        <PhoneCall size={13} />
                        <span>Çağrı Listesi</span>
                        <span className={`px-1.5 py-0.2 rounded-md text-[10px] font-extrabold ${activeSubView === "calls" ? "bg-white/20 text-white" : "bg-white dark:bg-slate-900 text-slate-500"}`}>
                          {callDetailRows.length}
                        </span>
                      </button>
                    </div>

                    <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      <span>
                        Kodlama Oranı: <strong className={text}>%{summary.wrapup_completion_pct || 0}</strong>
                      </span>
                      <span className="text-slate-300 dark:text-slate-700">|</span>
                      <span>
                        Dönüşüm: <strong className={text}>%{summary.conversion_pct || 0}</strong>
                      </span>
                    </div>
                  </div>

                  {/* Interactive Visual Distribution Strip */}
                  {byCodeRows.length > 0 && (
                    <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800/80 space-y-2.5 bg-white dark:bg-slate-900">
                      <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                        {byCodeRows.map((row, idx) => {
                          const wPct = Math.max(0, Number(row.share_pct) || 0);
                          if (wPct <= 0) return null;
                          const segColor = !row.is_tagged
                            ? "bg-slate-300 dark:bg-slate-600"
                            : barPalette[idx % barPalette.length];
                          return (
                            <div
                              key={`seg-${row.code}`}
                              style={{ width: `${wPct}%` }}
                              title={`${row.code}: ${row.count} (%${row.share_pct})`}
                              className={`${segColor} h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full`}
                            />
                          );
                        })}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {byCodeRows.slice(0, 8).map((row, idx) => {
                          const isSelectedCode = selectedDispositionCodes.includes(row.code);
                          const dotColor = !row.is_tagged
                            ? "bg-slate-400"
                            : barPalette[idx % barPalette.length];
                          return (
                            <button
                              key={`pill-${row.code}`}
                              type="button"
                              onClick={() => handleToggleQuickCodeFilter(row.code)}
                              title="Bu sonuç koduna göre filtrelemek için tıklayın"
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                                isSelectedCode
                                  ? `${lightBg} ${lightText} ${borderLight} shadow-xs`
                                  : "bg-slate-50/80 dark:bg-slate-950/60 border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                              }`}
                            >
                              <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                              <span className="truncate max-w-[180px]">{row.code}</span>
                              <span className="font-mono font-extrabold text-[10px] opacity-80">
                                {row.count} (%{row.share_pct})
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Embedded Unified Table View */}
                  {activeSubView === "primary" && (
                    <DataTable
                      embedded
                      ariaLabel="Sonuç Kodu Dağılımı"
                      headers={["Sonuç Kodu (Disposition)", "Kuyruklar", "Adet", "Dağılım / Pay (%)", "Ort. Konuşma", "Ort. QA"]}
                      rows={byCodeRows}
                      renderRow={(r) => (
                        <tr key={r.code} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border ${
                                r.is_tagged
                                  ? `${lightBg} ${lightText} ${borderLight}`
                                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                              }`}
                            >
                              <Tag size={11} />
                              {r.code}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-[11px] text-slate-500 dark:text-slate-400">
                            {Array.isArray(r.queues) && r.queues.length > 0 ? r.queues.join(", ") : "-"}
                          </td>
                          <td className="px-4 py-3 font-extrabold text-slate-800 dark:text-white">{r.count}</td>
                          <td className="px-4 py-3 min-w-[160px]">
                            <div className="flex items-center gap-2.5">
                              <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                <div
                                  style={{ width: `${Math.min(100, Number(r.share_pct) || 0)}%` }}
                                  className={`h-full rounded-full ${r.is_tagged ? bg : "bg-slate-400"}`}
                                />
                              </div>
                              <span className={`font-bold text-xs w-11 text-right ${r.is_tagged ? text : "text-slate-500"}`}>
                                %{r.share_pct}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono">{formatDuration(r.avg_talk_seconds)}</td>
                          <td className="px-4 py-3 font-semibold">{r.avg_qa_score ?? "-"}</td>
                        </tr>
                      )}
                    />
                  )}

                  {activeSubView === "agents" && (
                    <DataTable
                      embedded
                      ariaLabel="Temsilci Kodlama Disiplini"
                      headers={["Temsilci", "Cevaplanan", "Kodlanan", "Eksik", "Tamamlama %", "Dönüşüm %", "En Sık Seçilen Kod"]}
                      rows={byAgentRows}
                      renderRow={(r, idx) => (
                        <tr key={`${r.extension || ""}-${r.agent_name}-${idx}`} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-slate-800 dark:text-white">{r.agent_name}</span>
                              {r.extension && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400">
                                  {r.extension}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-bold text-slate-700 dark:text-slate-200">{r.answered_calls}</td>
                          <td className="px-4 py-3 font-bold text-slate-800 dark:text-white">{r.tagged_calls}</td>
                          <td className="px-4 py-3 font-bold text-rose-500">{r.untagged_calls}</td>
                          <td className="px-4 py-3 min-w-[150px]">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                <div
                                  style={{ width: `${Math.min(100, Number(r.completion_pct) || 0)}%` }}
                                  className={`h-full rounded-full ${bg}`}
                                />
                              </div>
                              <span className="font-bold text-xs w-11 text-right">%{r.completion_pct}</span>
                            </div>
                          </td>
                          <td className={`px-4 py-3 font-bold ${text}`}>%{r.conversion_pct}</td>
                          <td className="px-4 py-3">
                            {r.top_code && r.top_code !== "-" ? (
                              <span className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold border ${lightBg} ${lightText} ${borderLight}`}>
                                {r.top_code}
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                        </tr>
                      )}
                    />
                  )}

                  {activeSubView === "calls" && (
                    <DataTable
                      embedded
                      ariaLabel="Çağrı Sonuç Kodu Detay Listesi"
                      headers={["Tarih / Saat", "Arayan", "Aranan", "Kuyruk", "Temsilci", "Sonuç Kodu", "Konuşma", "QA"]}
                      rows={callDetailRows}
                      renderRow={(r) => (
                        <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                          <td className="px-4 py-3 font-mono text-[11px] whitespace-nowrap">{r.start_time || "-"}</td>
                          <td className="px-4 py-3 font-mono font-semibold text-slate-800 dark:text-white">{r.caller_number || "-"}</td>
                          <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-300">{r.callee_number || "-"}</td>
                          <td className="px-4 py-3 text-[11px] text-slate-500 dark:text-slate-400">{r.queue_name || "-"}</td>
                          <td className="px-4 py-3 font-semibold text-slate-800 dark:text-white">
                            {r.agent_name}
                            {r.extension ? <span className="ml-1 text-[10px] font-mono text-slate-400">({r.extension})</span> : null}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold border ${
                                r.is_tagged
                                  ? `${lightBg} ${lightText} ${borderLight}`
                                  : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                              }`}
                            >
                              {r.disposition_code}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono">{formatDuration(r.talk_seconds)}</td>
                          <td className="px-4 py-3 font-semibold">{r.qa_score ?? "-"}</td>
                        </tr>
                      )}
                    />
                  )}
                </div>
              </div>
            );
          })()}

          {/* ============================================================== */}
          {/* 4. DIALER CAMPAIGN & SMART CALLBACK REPORT                     */}
          {/* ============================================================== */}
          {reportType === "dialer-callback" && (() => {
            const allCampList = data?.all_campaigns || data?.campaigns || [];
            const filteredCampaigns = (data?.campaigns || []).filter((r) => {
              if (dialerCampaignFilter !== "all" && String(r.id) !== String(dialerCampaignFilter)) return false;
              return matchSearch(r, ["name", "status", "destination"]);
            });
            const filteredLeadDetails = (data?.lead_details || []).filter((l) => {
              if (dialerCampaignFilter !== "all" && String(l.campaign_id) !== String(dialerCampaignFilter)) return false;
              if (dialerStatusFilter !== "all") {
                if (dialerStatusFilter === "unreachable") {
                  if (!["no_answer", "busy", "failed"].includes(l.category)) return false;
                } else if (l.category !== dialerStatusFilter) {
                  return false;
                }
              }
              return matchSearch(l, ["campaign_name", "customer_name", "phone", "agent_name", "disposition", "status"]);
            });
            const dialerStatusLabel = (cat, st) => {
              if (cat === "answered") return { t: "Ulaşıldı", cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300" };
              if (cat === "pending") return { t: "Bekliyor", cls: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300" };
              if (cat === "retry") return { t: "Yeniden Dene", cls: "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300" };
              if (cat === "no_answer") return { t: "Cevapsız", cls: "bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300" };
              if (cat === "busy") return { t: "Meşgul", cls: "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300" };
              if (cat === "voicemail") return { t: "Telesekreter (AMD)", cls: "bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300" };
              if (cat === "dnc") return { t: "Kara Liste (DNC)", cls: "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300" };
              return { t: st || "Başarısız", cls: "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300" };
            };

            return (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-6 gap-3.5">
                <KpiCard label="Kampanya Penetrasyonu" value={`%${summary.penetration_pct || 0}`} sub={`${summary.dialed_leads || 0} / ${summary.total_leads || 0} kişi arandı`} icon={PhoneOutgoing} theme={{ lightBg, lightText }} />
                <KpiCard label="Kampanya İsabet (Hit)" value={`%${summary.hit_rate_pct || 0}`} sub={`${summary.connected_leads || 0} başarılı temas`} icon={CheckCircle2} theme={{ lightBg, lightText }} />
                <KpiCard label="Ort. Kampanya Süresi" value={formatDuration(summary.avg_talk_sec || 0)} sub={`AMD: ${summary.voicemail_leads || 0} • DNC: ${summary.dnc_leads || 0}`} icon={Activity} theme={{ lightBg, lightText }} />
                <KpiCard
                  label="Kaçan Tekil Müşteri"
                  value={summary.missed_customers || 0}
                  sub={
                    (summary.after_hours_missed > 0 || summary.ivr_abandoned_missed > 0)
                      ? `Mesai Dışı: ${summary.after_hours_missed || 0} • IVR Terk: ${summary.ivr_abandoned_missed || 0}`
                      : (summary.short_abandoned_excluded > 0 ? `${summary.short_abandoned_excluded} kısa terk hariç tutuldu` : "Dış hattan cevapsız kalan")
                  }
                  icon={PhoneMissed}
                  theme={{ lightBg, lightText }}
                />
                <KpiCard label="Geri Kazanım (Callback)" value={`%${summary.recovery_rate_pct || 0}`} sub={`${summary.recovered_customers || 0} geri kazanıldı / ${summary.unrecovered_customers || 0} bekliyor`} icon={ArrowUpRight} theme={{ lightBg, lightText }} />
                <KpiCard label="Ort. Geri Dönüş Süresi" value={`${summary.avg_callback_minutes || 0} dk`} sub="Cevapsızdan ilk temasa" icon={Clock} theme={{ lightBg, lightText }} />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <SubTabButton active={activeSubView === "primary"} onClick={() => setActiveSubView("primary")} bg={bg}>
                    Geri Arama (Callback) Takibi ({(data?.callbacks || []).length})
                  </SubTabButton>
                  <SubTabButton active={activeSubView === "campaigns"} onClick={() => setActiveSubView("campaigns")} bg={bg}>
                    Dış Arama Kampanyaları ({filteredCampaigns.length})
                  </SubTabButton>
                  <SubTabButton active={activeSubView === "leads"} onClick={() => setActiveSubView("leads")} bg={bg}>
                    Numara Bazlı Arama Dökümü ({filteredLeadDetails.length})
                  </SubTabButton>
                </div>

                {activeSubView === "primary" && (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={callbackCategoryFilter}
                      onChange={(e) => setCallbackCategoryFilter(e.target.value)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200"
                    >
                      <option value="all">Tüm Kaynaklar</option>
                      <option value="queue">Kuyruk Kayıp</option>
                      <option value="after_hours">Mesai Dışı / Tatil</option>
                      <option value="ivr_abandoned">Anons / IVR Terk</option>
                      <option value="direct">Direkt Cevapsız</option>
                    </select>
                  </div>
                )}

                {(activeSubView === "campaigns" || activeSubView === "leads") && (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={dialerCampaignFilter}
                      onChange={(e) => setDialerCampaignFilter(e.target.value)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200"
                    >
                      <option value="all">Tüm Kampanyalar</option>
                      {allCampList.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                    {activeSubView === "leads" && (
                      <select
                        value={dialerStatusFilter}
                        onChange={(e) => setDialerStatusFilter(e.target.value)}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200"
                      >
                        <option value="all">Tüm Durumlar</option>
                        <option value="answered">Ulaşıldı</option>
                        <option value="pending">Bekliyor</option>
                        <option value="retry">Yeniden Denenecek</option>
                        <option value="unreachable">Cevapsız / Meşgul / Hatalı</option>
                        <option value="voicemail">Telesekreter (AMD)</option>
                        <option value="dnc">Kara Liste (DNC)</option>
                      </select>
                    )}
                  </div>
                )}
              </div>

              {activeSubView === "campaigns" ? (
                <DataTable
                  ariaLabel="Dış Arama Kampanyaları"
                  headers={["Kampanya Adı", "Durum", "Mod", "Toplam Kayıt", "Aranan", "Ulaşılan", "Cevapsız/Meşgul", "AMD / DNC", "Penetrasyon %", "İsabet (Hit) %", "Ort. Süre", "Ort. Deneme"]}
                  rows={filteredCampaigns}
                  renderRow={(r) => (
                    <tr key={r.id || r.name} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-semibold text-slate-800 dark:text-white">{r.name}</td>
                      <td className="px-4 py-3 uppercase text-[11px] font-bold">{r.status}</td>
                      <td className="px-4 py-3">{r.dial_mode}</td>
                      <td className="px-4 py-3 font-semibold">{r.total_leads}</td>
                      <td className="px-4 py-3">{r.dialed_leads}</td>
                      <td className="px-4 py-3 font-semibold text-emerald-600 dark:text-emerald-400">{r.connected_leads}</td>
                      <td className="px-4 py-3 text-amber-600 dark:text-amber-400 font-semibold">{(r.no_answer_leads || 0) + (r.busy_leads || 0)}</td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{r.voicemail_leads || 0} / {r.dnc_leads || 0}</td>
                      <td className="px-4 py-3 font-bold">%{r.penetration_pct}</td>
                      <td className={`px-4 py-3 font-bold ${text}`}>%{r.hit_rate_pct}</td>
                      <td className="px-4 py-3 font-mono">{formatDuration(r.avg_talk_sec || 0)}</td>
                      <td className="px-4 py-3">{r.avg_retries}</td>
                    </tr>
                  )}
                />
              ) : activeSubView === "leads" ? (
                <DataTable
                  ariaLabel="Numara Bazlı Dış Arama Dökümü"
                  headers={["Kampanya", "Müşteri / Numara", "Durum", "Deneme", "Temsilci / AI", "Sonuç Kodu", "Konuşma Süresi", "Son Arama", "Ses Kaydı"]}
                  rows={filteredLeadDetails}
                  renderRow={(r) => {
                    const stMeta = dialerStatusLabel(r.category, r.status);
                    return (
                      <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-semibold text-slate-800 dark:text-white">{r.campaign_name}</td>
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-800 dark:text-white">{r.customer_name}</div>
                          <div className="text-[11px] font-mono text-slate-500">{r.phone}</div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${stMeta.cls}`}>{stMeta.t}</span>
                        </td>
                        <td className="px-4 py-3 text-center font-mono font-bold">{r.retries}</td>
                        <td className="px-4 py-3">{r.agent_name}</td>
                        <td className="px-4 py-3">{r.disposition}</td>
                        <td className="px-4 py-3 font-mono font-semibold">{r.talk_duration > 0 ? formatDuration(r.talk_duration) : "-"}</td>
                        <td className="px-4 py-3 whitespace-nowrap font-mono text-[11px]">{r.last_call}</td>
                        <td className="px-4 py-3 text-right">
                          {r.recording_path ? (
                            <button
                              type="button"
                              onClick={() =>
                                setDialerAudioTarget({
                                  src: r.recording_path.startsWith("http") ? r.recording_path : `${API_BASE}${r.recording_path}`,
                                  title: `${r.customer_name !== "-" ? r.customer_name : r.phone} (${r.campaign_name})`,
                                  subtitle: `${r.phone} • ${r.last_call}`,
                                  durationSeconds: r.talk_duration || 0,
                                })
                              }
                              className={`h-7 w-7 rounded-lg ${lightBg} ${text} inline-flex items-center justify-center cursor-pointer hover:opacity-90`}
                              title="Ses Kaydını Dinle"
                            >
                              <Volume2 size={13} />
                            </button>
                          ) : (
                            <span className="text-slate-300 dark:text-slate-600">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  }}
                />
              ) : (
                <DataTable
                  ariaLabel="Cevapsız Çağrı Geri Kazanım Tablosu"
                  headers={["Müşteri Numarası", "Kaynak", "İlk Cevapsız Zamanı", "Kaçırma Adedi", "Hedef Hat/Kuyruk", "Durum", "Geri Dönüş Zamanı", "İlgilenen", "Gecikme (Dk)"]}
                  rows={(data?.callbacks || []).filter((r) => {
                    if (callbackCategoryFilter !== "all" && (r.missed_category || "queue") !== callbackCategoryFilter) {
                      return false;
                    }
                    return matchSearch(r, ["customer_number", "target", "recovered_by", "missed_reason_label"]);
                  })}
                  renderRow={(r, idx) => {
                    const mCat = r.missed_category || "queue";
                    const srcBadgeCls =
                      mCat === "after_hours"
                        ? "bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300"
                        : mCat === "ivr_abandoned"
                        ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                        : mCat === "queue"
                        ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                        : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
                    return (
                    <tr key={`${r.customer_number}-${idx}`} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-bold text-slate-800 dark:text-white">{r.customer_number}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${srcBadgeCls}`}>
                          {r.missed_reason_label || "Kuyruk Kayıp"}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">{r.missed_at}</td>
                      <td className="px-4 py-3 text-center font-semibold">{r.missed_count}</td>
                      <td className="px-4 py-3">{r.target}</td>
                      <td className="px-4 py-3">
                        {r.recovered ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            Geri Kazanıldı
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                            Dönüş Bekliyor
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">{r.recovered_at}</td>
                      <td className="px-4 py-3">{r.recovered_by}</td>
                      <td className="px-4 py-3 font-semibold">{r.delay_minutes !== null ? `${r.delay_minutes} dk` : "-"}</td>
                    </tr>
                    );
                  }}
                />
              )}
              {dialerAudioTarget && (
                <StudioAudioPlayerModal
                  open={true}
                  onClose={() => setDialerAudioTarget(null)}
                  src={dialerAudioTarget.src}
                  title={dialerAudioTarget.title}
                  subtitle={dialerAudioTarget.subtitle}
                  initialDuration={dialerAudioTarget.durationSeconds}
                />
              )}
            </div>
            );
          })()}

          {/* ============================================================== */}
          {/* 5. QUEUE SLA & SPEED OF ANSWER BUCKETS REPORT                  */}
          {/* ============================================================== */}
          {reportType === "queue-sla" && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-6 gap-3.5">
                <KpiCard label={`Hizmet Seviyesi (SL${summary.sla_threshold_seconds || slaSeconds} • ≤${summary.sla_threshold_seconds || slaSeconds}sn)`} value={`%${summary.sla_pct ?? 100}`} sub={`${summary.answered_in_sla || 0} çağrı hedef sürede`} icon={Target} theme={{ lightBg, lightText }} />
                <KpiCard label="Gelen Kuyruk Çağrısı" value={summary.total_offered || 0} sub={`Cevaplanan: ${summary.total_answered || 0}`} icon={PhoneIncoming} theme={{ lightBg, lightText }} />
                <KpiCard label="Ort. Cevaplama Hızı (ASA)" value={`${summary.asa_seconds || 0} sn`} sub="Average Speed of Answer" icon={Clock} theme={{ lightBg, lightText }} />
                <KpiCard label="Gerçek AHT (Talk+Hold+ACW)" value={formatDuration(summary.aht_seconds || 0)} sub={`Hold: ${formatDuration(summary.avg_hold_seconds || 0)} • ACW: ${formatDuration(summary.avg_acw_seconds || 0)}`} icon={Activity} theme={{ lightBg, lightText }} />
                <KpiCard label="Terk (Abandon) Oranı" value={`%${summary.abandon_pct || 0}`} sub={`${summary.total_abandoned || 0} terk (${summary.short_abandoned || 0} kısa terk)`} icon={PhoneMissed} alert={(summary.abandon_pct || 0) > 15} theme={{ lightBg, lightText }} />
                <KpiCard label="Ort. Terk Sabrı (AWT)" value={`${summary.awt_seconds || 0} sn`} sub="Kapatmadan önce bekleme" icon={Clock} theme={{ lightBg, lightText }} />
              </div>

              {/* Speed Buckets Visual Distribution */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
                <h3 className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider mb-3">
                  Bekleme Süresi Dilimleri (Speed of Answer Buckets)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                  {(data?.buckets || []).map((b) => (
                    <div key={b.bucket} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
                        <span>{b.bucket}</span>
                        <span className={text}><AnimatedMetricText value={`%${b.share_pct ?? 0}`} /></span>
                      </div>
                      <div className="mt-2 h-2 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div className={`h-full ${bg}`} style={{ width: `${Math.min(100, b.share_pct || 0)}%` }} />
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold"><AnimatedMetricText value={`${b.answered || 0} Cevap`} /></span>
                        <span className="text-rose-500 font-semibold"><AnimatedMetricText value={`${b.abandoned || 0} Terk`} /></span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <SubTabButton active={activeSubView === "primary"} onClick={() => setActiveSubView("primary")} bg={bg}>
                  Kuyruk Bazlı SLA & AHT ({(data?.queues || []).length})
                </SubTabButton>
                <SubTabButton active={activeSubView === "daily"} onClick={() => setActiveSubView("daily")} bg={bg}>
                  Günlük Çağrı Hacmi ({(data?.daily_volume || []).length})
                </SubTabButton>
                <SubTabButton active={activeSubView === "weekly"} onClick={() => setActiveSubView("weekly")} bg={bg}>
                  Haftalık Çağrı Hacmi ({(data?.weekly_volume || []).length})
                </SubTabButton>
                <SubTabButton active={activeSubView === "customers"} onClick={() => setActiveSubView("customers")} bg={bg}>
                  Müşteri Bazlı Bekleme ({(data?.customer_wait_rows || []).length})
                </SubTabButton>
              </div>

              {activeSubView === "primary" ? (
                <DataTable
                  ariaLabel="Kuyruk Bazlı SLA Tablosu"
                  headers={["Kuyruk", "Gelen", "Cevaplanan", `SL${slaSeconds} İçi (≤${slaSeconds}s)`, "Terk", `SL${slaSeconds} %`, "ASA (sn)", "Ort. Konuşma", "Ort. Hold", "Ort. ACW", "AHT (İşlem)"]}
                  rows={(data?.queues || []).filter((r) => matchSearch(r, ["queue_extension", "queue_name"]))}
                  renderRow={(r) => (
                    <tr key={r.queue_extension} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-semibold text-slate-800 dark:text-white whitespace-nowrap">
                        {r.queue_name} <span className="text-[11px] text-slate-400">({r.queue_extension})</span>
                      </td>
                      <td className="px-4 py-3 font-bold">{r.offered}</td>
                      <td className="px-4 py-3 text-emerald-600 dark:text-emerald-400 font-semibold">{r.answered}</td>
                      <td className="px-4 py-3 font-semibold">{r.answered_in_sla}</td>
                      <td className="px-4 py-3 text-rose-500 font-semibold">
                        {r.abandoned}
                        {r.short_abandoned > 0 && <span className="text-[10px] text-slate-400 ml-1">({r.short_abandoned} kısa)</span>}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`font-extrabold ${text}`}>%{r.sla_pct}</span>
                      </td>
                      <td className="px-4 py-3">{r.asa_seconds} sn</td>
                      <td className="px-4 py-3">{formatDuration(r.avg_talk_seconds ?? r.aht_seconds)}</td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{formatDuration(r.avg_hold_seconds || 0)}</td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{formatDuration(r.avg_acw_seconds || 0)}</td>
                      <td className="px-4 py-3 font-extrabold text-slate-800 dark:text-white">{formatDuration(r.aht_seconds)}</td>
                    </tr>
                  )}
                />
              ) : activeSubView === "daily" ? (
                <DataTable
                  ariaLabel="Günlük Kuyruk Çağrı Hacmi"
                  headers={["Tarih", "Gelen Çağrı", "Cevaplanan", "Terk Edilen", "Cevaplama Oranı", `SL${slaSeconds} Oranı`]}
                  rows={data?.daily_volume || []}
                  renderRow={(r) => (
                    <tr key={r.date} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-bold text-slate-800 dark:text-white">{r.date}</td>
                      <td className="px-4 py-3 font-bold">{r.offered}</td>
                      <td className="px-4 py-3 text-emerald-600 dark:text-emerald-400 font-semibold">{r.answered}</td>
                      <td className="px-4 py-3 text-rose-500 font-semibold">{r.abandoned}</td>
                      <td className="px-4 py-3 font-bold">%{r.answer_rate_pct}</td>
                      <td className="px-4 py-3"><span className={`font-extrabold ${text}`}>%{r.sla_pct}</span></td>
                    </tr>
                  )}
                />
              ) : activeSubView === "customers" ? (
                <DataTable
                  ariaLabel="Müşteri Bazlı Bekleme Süresi Tablosu"
                  headers={["Müşteri Numarası", "Çağrı Adedi", "Cevaplanan", "Terk", "Toplam Bekleme", "Ort. Bekleme", "Maks. Bekleme", "Toplam Konuşma"]}
                  rows={(data?.customer_wait_rows || []).filter((r) => matchSearch(r, ["caller_number"]))}
                  renderRow={(r) => (
                    <tr key={r.caller_number} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-bold font-mono text-slate-800 dark:text-white whitespace-nowrap">{r.caller_number}</td>
                      <td className="px-4 py-3 font-bold">{r.call_count}</td>
                      <td className="px-4 py-3 text-emerald-600 dark:text-emerald-400 font-semibold">{r.answered_count}</td>
                      <td className="px-4 py-3 text-rose-500 font-semibold">{r.abandoned_count}</td>
                      <td className="px-4 py-3 font-bold text-slate-800 dark:text-white whitespace-nowrap">{formatDuration(r.total_wait_seconds || 0)}</td>
                      <td className="px-4 py-3 font-semibold whitespace-nowrap"><span className={text}>{formatDuration(Math.round(r.avg_wait_seconds || 0))}</span></td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">{formatDuration(r.max_wait_seconds || 0)}</td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">{formatDuration(r.total_talk_seconds || 0)}</td>
                    </tr>
                  )}
                />
              ) : (
                <DataTable
                  ariaLabel="Haftalık Kuyruk Çağrı Hacmi"
                  headers={["ISO Hafta", "Gelen Çağrı", "Cevaplanan", "Terk Edilen", "Cevaplama Oranı", `SL${slaSeconds} Oranı`]}
                  rows={data?.weekly_volume || []}
                  renderRow={(r) => (
                    <tr key={r.week} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-bold text-slate-800 dark:text-white">{r.week}</td>
                      <td className="px-4 py-3 font-bold">{r.offered}</td>
                      <td className="px-4 py-3 text-emerald-600 dark:text-emerald-400 font-semibold">{r.answered}</td>
                      <td className="px-4 py-3 text-rose-500 font-semibold">{r.abandoned}</td>
                      <td className="px-4 py-3 font-bold">%{r.answer_rate_pct}</td>
                      <td className="px-4 py-3"><span className={`font-extrabold ${text}`}>%{r.sla_pct}</span></td>
                    </tr>
                  )}
                />
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* 6. REPEAT / CHRONIC CALLERS REPORT                             */}
          {/* ============================================================== */}
          {reportType === "repeat-callers" && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <KpiCard label="Tekil Dış Arayan" value={summary.unique_external_callers || 0} sub="Farklı telefon numarası" icon={Users} theme={{ lightBg, lightText }} />
                <KpiCard label={`Tekrar Arayan (${minRepeatCalls}+)`} value={`${summary.repeat_callers_count || 0} (%${summary.repeat_rate_pct || 0})`} sub={`Toplam ${summary.total_repeat_calls || 0} çağrı üretti`} icon={Repeat} theme={{ lightBg, lightText }} />
                <KpiCard label="Kronik Arayan (5+ Çağrı)" value={summary.critical_repeat_count || 0} sub="Yüksek tekrar riski taşıyan numaralar" icon={AlertTriangle} alert={summary.critical_repeat_count > 0} theme={{ lightBg, lightText }} />
                <KpiCard label="Son Çağrısı Cevapsız" value={summary.unresolved_repeat_count || 0} sub="Geri dönüş bekleyen tekrar arayanlar" icon={PhoneMissed} alert={summary.unresolved_repeat_count > 0} theme={{ lightBg, lightText }} />
              </div>

              <DataTable
                ariaLabel="Tekrar Eden Arayanlar Tablosu"
                headers={["Telefon Numarası", "Rehber Kaydı", "Toplam Arama", "Cevaplanan", "Cevapsız", "Toplam Konuşma", "Farklı Temsilci", "Son Temsilci", "Son Arama", "Son Durum", "Risk Seviyesi"]}
                rows={(data?.items || []).filter((r) => matchSearch(r, ["phone_number", "contact_name", "last_agent", "targets"]))}
                renderRow={(r) => (
                  <tr key={r.phone_number} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-bold text-slate-800 dark:text-white">{r.phone_number}</td>
                    <td className="px-4 py-3">{r.contact_name}</td>
                    <td className={`px-4 py-3 text-center font-extrabold ${text}`}>{r.call_count}</td>
                    <td className="px-4 py-3 text-center text-emerald-600 font-semibold">{r.answered_count}</td>
                    <td className="px-4 py-3 text-center text-rose-500 font-semibold">{r.missed_count}</td>
                    <td className="px-4 py-3">{formatDuration(r.talk_seconds)}</td>
                    <td className="px-4 py-3 text-center">{r.distinct_agents}</td>
                    <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">{r.last_agent || "-"}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{r.last_call}</td>
                    <td className="px-4 py-3">
                      {r.is_unresolved ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                          Son Çağrı Cevapsız
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          Yanıtlandı
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          r.risk_level === "critical"
                            ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                            : r.risk_level === "high"
                            ? "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                            : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        {r.risk_level === "critical" ? "Kritik (5+)" : r.risk_level === "high" ? "Yüksek (3+)" : "Orta (2+)"}
                      </span>
                    </td>
                  </tr>
                )}
              />
            </div>
          )}

          {/* ============================================================== */}
          {/* 7. DEPARTMENT, LOCATION & CALL PICKUP REPORT                   */}
          {/* ============================================================== */}
          {reportType === "dept-pickup" && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <KpiCard label="Aktif Departman" value={summary.departments_count || 0} sub="Trafik üreten birim" icon={Building2} theme={{ lightBg, lightText }} />
                <KpiCard label="Aktif Lokasyon / Şube" value={summary.locations_count || 0} sub="Konum bazlı dağılım" icon={Activity} theme={{ lightBg, lightText }} />
                <KpiCard label="Toplam Çekilen Çağrı (Pickup)" value={summary.total_picked_calls || 0} sub="*8 / **dahili ile kurtarılan" icon={CheckCircle2} theme={{ lightBg, lightText }} />
                <KpiCard label="Çağrı Toplayan Personel" value={summary.active_pickers_count || 0} sub={`${summary.pickup_groups_count || 0} toplama grubu tanımlı`} icon={Users} theme={{ lightBg, lightText }} />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <DataTable
                  ariaLabel="Departman Bazlı Trafik"
                  headers={["Departman", "Gelen", "Giden", "Dahili", "Cevaplanan", "Cevapsız", "Konuşma"]}
                  rows={(data?.by_department || []).filter((r) => matchSearch(r, ["department"]))}
                  renderRow={(r) => (
                    <tr key={r.department} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-semibold text-slate-800 dark:text-white">{r.department}</td>
                      <td className="px-4 py-3 text-center">{r.inbound}</td>
                      <td className="px-4 py-3 text-center">{r.outbound}</td>
                      <td className="px-4 py-3 text-center">{r.internal}</td>
                      <td className="px-4 py-3 text-center text-emerald-600 font-semibold">{r.answered}</td>
                      <td className="px-4 py-3 text-center text-rose-500 font-semibold">{r.missed}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{formatDuration(r.talk_seconds)}</td>
                    </tr>
                  )}
                />

                <DataTable
                  ariaLabel="Lokasyon Bazlı Trafik"
                  headers={["Lokasyon / Şube", "Gelen", "Giden", "Dahili", "Cevaplanan", "Cevapsız", "Konuşma"]}
                  rows={(data?.by_location || []).filter((r) => matchSearch(r, ["location"]))}
                  renderRow={(r) => (
                    <tr key={r.location} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-semibold text-slate-800 dark:text-white">{r.location}</td>
                      <td className="px-4 py-3 text-center">{r.inbound}</td>
                      <td className="px-4 py-3 text-center">{r.outbound}</td>
                      <td className="px-4 py-3 text-center">{r.internal}</td>
                      <td className="px-4 py-3 text-center text-emerald-600 font-semibold">{r.answered}</td>
                      <td className="px-4 py-3 text-center text-rose-500 font-semibold">{r.missed}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{formatDuration(r.talk_seconds)}</td>
                    </tr>
                  )}
                />
              </div>

              <DataTable
                ariaLabel="Çağrı Toplama Liderlik Tablosu"
                headers={["Çağrıyı Çeken Personel", "Departman", "Toplama Grubu", "Çekilen Çağrı Adedi", "Toplam Konuşma Süresi"]}
                rows={(data?.by_picker || []).filter((r) => matchSearch(r, ["picker_extension", "picker_name", "department", "pickup_group"]))}
                renderRow={(r) => (
                  <tr key={r.picker_extension} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-semibold text-slate-800 dark:text-white">
                      {r.picker_name} <span className="text-[11px] text-slate-400">({r.picker_extension})</span>
                    </td>
                    <td className="px-4 py-3">{r.department}</td>
                    <td className="px-4 py-3">{r.pickup_group}</td>
                    <td className={`px-4 py-3 font-extrabold ${text}`}>{r.picked_count} Çağrı</td>
                    <td className="px-4 py-3">{formatDuration(r.talk_seconds)}</td>
                  </tr>
                )}
              />
            </div>
          )}

          {/* ============================================================== */}
          {/* 8. WEBRTC & VOIP QUALITY (MOS) REPORT                          */}
          {/* ============================================================== */}
          {reportType === "voip-quality" && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
                <KpiCard label="Ortalama MOS Puanı" value={`${summary.avg_mos ?? "4.40"} / 4.50`} sub="ITU-T G.107 E-Model" icon={Wifi} theme={{ lightBg, lightText }} />
                <KpiCard label="Ortalama Jitter" value={`${summary.avg_jitter_ms || 0} ms`} sub="Hedef: < 30 ms" icon={Activity} theme={{ lightBg, lightText }} />
                <KpiCard
                  label="Paket Kaybı (Loss)"
                  value={`%${summary.avg_packet_loss_pct || 0}`}
                  sub={
                    (summary.one_way_zero_rtp_calls || 0) > 0
                      ? `${summary.one_way_zero_rtp_calls} tek yönlü / sıfır RTP çağrı!`
                      : "Hedef: < %1.0"
                  }
                  icon={AlertTriangle}
                  alert={(summary.avg_packet_loss_pct || 0) >= 2 || (summary.one_way_zero_rtp_calls || 0) > 0}
                  theme={{ lightBg, lightText }}
                />
                <KpiCard label="Ortalama Gecikme (RTT)" value={`${summary.avg_rtt_ms || 0} ms`} sub="Uçtan uca RTP gecikmesi" icon={Clock} theme={{ lightBg, lightText }} />
                <KpiCard label="Analiz Edilen Medya" value={summary.total_analyzed_streams || 0} sub={`${summary.live_webrtc_samples || 0} canlı WebRTC örneği`} icon={Headphones} theme={{ lightBg, lightText }} />
              </div>

              {(data?.by_extension || []).length > 0 && (
                <DataTable
                  ariaLabel="Dahili Bazlı Ses Kalitesi"
                  headers={["Dahili / Temsilci", "Çağrı Adedi", "Ort. MOS", "Ort. Jitter (ms)", "Ort. Paket Kaybı (%)", "Ort. RTT (ms)", "Sorunlu Çağrı"]}
                  rows={(data?.by_extension || []).filter((r) => matchSearch(r, ["extension", "agent_name"]))}
                  renderRow={(r) => (
                    <tr key={r.extension} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-semibold text-slate-800 dark:text-white">
                        {r.agent_name} <span className="text-[11px] text-slate-400">({r.extension})</span>
                      </td>
                      <td className="px-4 py-3 text-center font-semibold">{r.calls}</td>
                      <td className="px-4 py-3">
                        <MosBadge mos={r.avg_mos} />
                      </td>
                      <td className="px-4 py-3">{r.avg_jitter_ms} ms</td>
                      <td className="px-4 py-3">%{r.avg_packet_loss_pct}</td>
                      <td className="px-4 py-3">{r.avg_rtt_ms} ms</td>
                      <td className="px-4 py-3 text-center">
                        {r.degraded_calls > 0 ? (
                          <span className="text-rose-500 font-bold">{r.degraded_calls}</span>
                        ) : (
                          <span className="text-emerald-600 font-semibold">0</span>
                        )}
                      </td>
                    </tr>
                  )}
                />
              )}

              <DataTable
                ariaLabel="Çağrı Bazlı Ses Kalitesi (MOS) Kayıtları"
                headers={["Tarih / Saat", "Temsilci / Dahili", "Karşı Numara", "Yön", "MOS Puanı", "Jitter (İndirme / Yükleme)", "Paket Kaybı (İnd. / Yük.)", "RTT", "Arayüz / Yol", "Hat Teşhisi", "Kaynak"]}
                rows={(data?.items || []).filter((r) => matchSearch(r, ["extension", "agent_name", "remote_number", "codec", "issue_direction", "network_interface", "root_cause_segment"]))}
                renderRow={(r) => {
                  const isTwoWay = r.source === "webrtc_rtcstats" || r.source === "asterisk_rtcp";
                  const rxJ = r.rx_jitter_ms ?? r.jitter_ms ?? 0;
                  const txJ = r.tx_jitter_ms ?? 0;
                  const rxL = r.rx_packet_loss_pct ?? r.packet_loss_pct ?? 0;
                  const txL = r.tx_packet_loss_pct ?? 0;
                  const iss = r.issue_direction || "none";
                  const rootSeg = r.root_cause_segment || "none";
                  const ifaceText = r.network_interface || "-";
                  const tunTooltip =
                    r.connection_path === "tunnel" && r.tunnel_jitter_ms != null
                      ? `Tünel (wg0): ±${r.tunnel_jitter_ms} ms (${r.tunnel_rtt_ms ?? 0} ms) | Kullanıcı Bacağı: ±${r.user_leg_jitter_ms ?? 0} ms | Kodek: ${r.codec}`
                      : `Kodek: ${r.codec || "-"}`;

                  let diagLabel = "Normal";
                  let diagCls = "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300";
                  let diagTip = "Gelen ve giden ses hatları sağlıklı.";
                  if (rootSeg === "zero_rtp_both") {
                    diagLabel = "Sıfır RTP (Sessiz)";
                    diagCls = "bg-rose-600 text-white";
                    diagTip = "Çağrı açıldı ancak çift yönde de hiç RTP ses paketi akmadı (NAT/Firewall port 10000-20000 engeli).";
                  } else if (rootSeg === "one_way_rx_zero") {
                    diagLabel = "Tek Yönlü (Gelen Yok)";
                    diagCls = "bg-rose-600 text-white";
                    diagTip = "Tek yönlü ses: Karşı taraftan hiç RTP ses paketi gelmedi (NAT / Firewall / SIP ALG kontrol edin).";
                  } else if (rootSeg === "one_way_tx_zero") {
                    diagLabel = "Tek Yönlü (Giden Yok)";
                    diagCls = "bg-rose-600 text-white";
                    diagTip = "Tek yönlü ses: Giden yönde hiç RTP ses paketi ulaşmadı (Upload firewall / NAT / mikrofon kontrol edin).";
                  } else if (rootSeg === "tunnel_link") {
                    diagLabel = "Tünel Hattı (wg0)";
                    diagCls = "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300";
                    diagTip = `Santral ↔ Tünel Hub (wg0) hattında dalgalanma (±${r.tunnel_jitter_ms ?? 0} ms)`;
                  } else if (rootSeg === "trunk_interface") {
                    diagLabel = "Trunk Arayüzü";
                    diagCls = "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300";
                    diagTip = `Operatör Trunk arayüzünde (${ifaceText}) Asterisk RTCP bozulması tespit edildi`;
                  } else if (rootSeg === "mixed") {
                    diagLabel = "Kullanıcı + Tünel";
                    diagCls = "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300";
                    diagTip = "Hem kullanıcı internetinde hem tünel bacağında dalgalanma tespit edildi";
                  } else if (iss === "upload") {
                    diagLabel = "Kullanıcı (Upload)";
                    diagCls = "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300";
                    diagTip = "Temsilcinin gönderme (Upload) hattında jitter veya paket kaybı tespit edildi";
                  } else if (iss === "download") {
                    diagLabel = "Kullanıcı (Download)";
                    diagCls = "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300";
                    diagTip = "Temsilciye gelen (Download) hatta jitter veya paket kaybı tespit edildi";
                  } else if (iss === "both" || rootSeg === "user_network") {
                    diagLabel = "Kullanıcı Ağı";
                    diagCls = "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300";
                    diagTip = "Kullanıcı internet / Wi-Fi hattında ses dalgalanması tespit edildi";
                  }

                  return (
                    <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">{r.timestamp}</td>
                      <td className="px-4 py-3 font-semibold text-slate-800 dark:text-white">
                        {r.agent_name} {r.extension !== "-" ? `(${r.extension})` : ""}
                      </td>
                      <td className="px-4 py-3">{r.remote_number}</td>
                      <td className="px-4 py-3 uppercase text-[11px] font-semibold">{r.direction === "inbound" ? "Gelen" : "Giden"}</td>
                      <td className="px-4 py-3">
                        <MosBadge mos={r.mos_score} />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-mono text-[11.5px]">
                        {isTwoWay ? (
                          <span title={`Gelen (Download): ${rxJ} ms | Giden (Upload): ${txJ} ms`}>
                            <span className={rxJ >= 30 ? "text-rose-600 font-bold" : ""}>↓ {rxJ}</span>
                            <span className="text-slate-400 mx-1">/</span>
                            <span className={txJ >= 30 ? "text-rose-600 font-bold" : ""}>↑ {txJ} ms</span>
                          </span>
                        ) : (
                          `${r.jitter_ms} ms`
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-mono text-[11.5px]">
                        {isTwoWay ? (
                          <span title={`Gelen (Download): %${rxL} | Giden (Upload): %${txL}`}>
                            <span className={rxL >= 1 ? "text-rose-600 font-bold" : ""}>↓ %{rxL}</span>
                            <span className="text-slate-400 mx-1">/</span>
                            <span className={txL >= 1 ? "text-rose-600 font-bold" : ""}>↑ %{txL}</span>
                          </span>
                        ) : (
                          `%${r.packet_loss_pct}`
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">{r.rtt_ms} ms</td>
                      <td className="px-4 py-3 whitespace-nowrap font-mono text-[11px] text-slate-700 dark:text-slate-300" title={tunTooltip}>
                        {ifaceText}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold ${diagCls}`} title={diagTip}>
                          {diagLabel}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-500 whitespace-nowrap" title={tunTooltip}>
                        {r.source === "webrtc_rtcstats"
                          ? "WebRTC Canlı"
                          : r.source === "asterisk_rtcp"
                          ? "Asterisk RTCP"
                          : "SIP Medya"}
                      </td>
                    </tr>
                  );
                }}
              />
            </div>
          )}

          {/* ============================================================== */}
          {/* 9. CALL FORWARDING (FOLLOW-ME / GSM) REPORT                    */}
          {/* ============================================================== */}
          {reportType === "forwarding-gsm" && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
                <KpiCard
                  label="Aktif Yönlendirme Kuralı"
                  value={`${summary.active_forwarding_users || 0} / ${summary.total_subscribers || 0}`}
                  sub={`${summary.mobile_transfer_users || 0} mobil transfer açık`}
                  icon={Smartphone}
                  theme={{ lightBg, lightText }}
                />
                <KpiCard
                  label="Yönlendirilen Çağrı"
                  value={summary.total_forwarded_calls || 0}
                  sub="Dış hat / GSM köprülenen"
                  icon={PhoneForwarded}
                  theme={{ lightBg, lightText }}
                />
                <KpiCard
                  label="GSM Cevaplanma Oranı"
                  value={`%${summary.answer_rate_pct || 0}`}
                  sub={`${summary.answered_forwarded_calls || 0} cevaplanan / ${summary.missed_forwarded_calls || 0} cevapsız`}
                  icon={CheckCircle2}
                  theme={{ lightBg, lightText }}
                />
                <KpiCard
                  label="Dış Hat GSM Konuşma"
                  value={`${summary.total_gsm_minutes || 0} dk`}
                  sub="Operatör trunk tüketimi"
                  icon={Clock}
                  theme={{ lightBg, lightText }}
                />
                <KpiCard
                  label="Tahmini Yönlendirme Maliyeti"
                  value={`₺${summary.estimated_cost_tl ?? "0.00"}`}
                  sub={`Birim tarife: ₺${summary.minute_rate_tl ?? minuteRateTl}/dk`}
                  icon={Activity}
                  theme={{ lightBg, lightText }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <SubTabButton active={activeSubView === "primary"} onClick={() => setActiveSubView("primary")} bg={bg}>
                  Abone Yönlendirme Matrisi ({(data?.subscribers || []).length})
                </SubTabButton>
                <SubTabButton active={activeSubView === "logs"} onClick={() => setActiveSubView("logs")} bg={bg}>
                  Yönlendirilen Çağrı Kayıtları ({(data?.items || []).length})
                </SubTabButton>
              </div>

              {activeSubView === "primary" ? (
                <DataTable
                  ariaLabel="Abone Yönlendirme Kuralları Matrisi"
                  headers={[
                    "Dahili / Abone",
                    "Kayıtlı GSM",
                    "Mobil Transfer",
                    "Her Zaman (*21*)",
                    "Meşgulde (*67*)",
                    "Cevapsızda (*61*)",
                    "Yönlendirilen",
                    "Cevaplanan",
                    "GSM Süre"
                  ]}
                  rows={(data?.subscribers || []).filter((r) =>
                    matchSearch(r, ["extension", "full_name", "gsm_number", "always_rule", "busy_rule", "no_answer_rule"])
                  )}
                  renderRow={(r) => (
                    <tr key={r.extension} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-semibold text-slate-800 dark:text-white">
                        {r.full_name} <span className="text-[11px] text-slate-400">({r.extension})</span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px]">{r.gsm_number}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            r.mobile_transfer_enabled
                              ? `${lightBg} ${lightText}`
                              : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                          }`}
                        >
                          {r.mobile_transfer_enabled ? "Aktif" : "Pasif"}
                        </span>
                      </td>
                      <td className="px-4 py-3">{r.always_rule}</td>
                      <td className="px-4 py-3">{r.busy_rule}</td>
                      <td className="px-4 py-3">{r.no_answer_rule}</td>
                      <td className="px-4 py-3 text-center font-bold">{r.forwarded_calls}</td>
                      <td className="px-4 py-3 text-center text-emerald-600 font-semibold">{r.answered_calls}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{formatDuration(r.talk_seconds)}</td>
                    </tr>
                  )}
                />
              ) : (
                <DataTable
                  ariaLabel="Yönlendirilen Çağrı Kayıtları"
                  headers={["Tarih / Saat", "Arayan Numara", "Abone / Dahili", "Hedef GSM / Dış Numara", "Tetiklenen Kural", "Trunk", "Durum", "Konuşma"]}
                  rows={(data?.items || []).filter((r) =>
                    matchSearch(r, ["caller_number", "extension", "agent_name", "target_gsm", "rule_type", "trunk_name"])
                  )}
                  renderRow={(r) => (
                    <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 whitespace-nowrap">{r.timestamp}</td>
                      <td className="px-4 py-3 font-mono">{r.caller_number}</td>
                      <td className="px-4 py-3 font-semibold text-slate-800 dark:text-white">
                        {r.agent_name} {r.extension !== "-" ? `(${r.extension})` : ""}
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold">{r.target_gsm}</td>
                      <td className="px-4 py-3">{r.rule_type}</td>
                      <td className="px-4 py-3 text-[11px]">{r.trunk_name}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            r.status === "answered"
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                          }`}
                        >
                          {r.status === "answered" ? "Cevaplandı" : "Cevapsız"}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">{formatDuration(r.talk_seconds)}</td>
                    </tr>
                  )}
                />
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* 10. SUPERVISOR LISTEN / WHISPER / BARGE AUDIT REPORT           */}
          {/* ============================================================== */}
          {reportType === "supervisor-audit" && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
                <KpiCard
                  label="Toplam Denetim / Müdahale"
                  value={summary.total_interventions || 0}
                  sub={`${summary.active_supervisors_count || 0} aktif süpervizör`}
                  icon={Eye}
                  theme={{ lightBg, lightText }}
                />
                <KpiCard
                  label={`Sessiz Dinleme (${summary.feature_codes?.listen || "*551*"})`}
                  value={summary.listen_count || 0}
                  sub="Müşteri & temsilci duymaz"
                  icon={Headphones}
                  theme={{ lightBg, lightText }}
                />
                <KpiCard
                  label={`Sufle / Fısıldama (${summary.feature_codes?.whisper || "*552*"})`}
                  value={summary.whisper_count || 0}
                  sub="Yalnızca temsilci duyar"
                  icon={MessageSquare}
                  theme={{ lightBg, lightText }}
                />
                <KpiCard
                  label={`Araya Girme (${summary.feature_codes?.barge || "*553*"})`}
                  value={summary.barge_count || 0}
                  sub="Üçlü konferans müdahalesi"
                  icon={PhoneOutgoing}
                  theme={{ lightBg, lightText }}
                />
                <KpiCard
                  label="Durum / Oturum Müdahalesi"
                  value={summary.status_override_count || 0}
                  sub={`Toplam dinleme: ${formatDuration(summary.total_monitor_seconds || 0)}`}
                  icon={Sliders}
                  theme={{ lightBg, lightText }}
                />
              </div>

              {(data?.by_supervisor || []).length > 0 && (
                <DataTable
                  ariaLabel="Süpervizör Bazlı Denetim Özeti"
                  headers={["Süpervizör", "Sessiz Dinleme", "Sufle / Fısıldama", "Araya Girme", "Durum Müdahalesi", "Toplam İşlem", "Dinleme Süresi"]}
                  rows={(data?.by_supervisor || []).filter((r) => matchSearch(r, ["supervisor"]))}
                  renderRow={(r) => (
                    <tr key={r.supervisor} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-semibold text-slate-800 dark:text-white">{r.supervisor}</td>
                      <td className="px-4 py-3 text-center">{r.listen}</td>
                      <td className="px-4 py-3 text-center">{r.whisper}</td>
                      <td className="px-4 py-3 text-center">{r.barge}</td>
                      <td className="px-4 py-3 text-center">{r.status_override}</td>
                      <td className={`px-4 py-3 text-center font-extrabold ${text}`}>{r.total}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{formatDuration(r.duration_seconds)}</td>
                    </tr>
                  )}
                />
              )}

              <DataTable
                ariaLabel="Kronolojik Süpervizör Müdahale Günlüğü"
                headers={["Tarih / Saat", "Süpervizör", "Müdahale Türü", "Hedef Temsilci / Dahili", "Süre", "Açıklama / Detay", "Kaynak IP"]}
                rows={(data?.items || []).filter((r) =>
                  matchSearch(r, ["supervisor", "type_label", "target_agent", "details", "ip_address"])
                )}
                renderRow={(r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 whitespace-nowrap">{r.timestamp}</td>
                    <td className="px-4 py-3 font-semibold text-slate-800 dark:text-white">{r.supervisor}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${lightBg} ${lightText}`}>
                        {r.type_label}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold">{r.target_agent}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{r.duration_seconds > 0 ? formatDuration(r.duration_seconds) : "-"}</td>
                    <td className="px-4 py-3 max-w-xs truncate" title={r.details}>{r.details}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-400">{r.ip_address}</td>
                  </tr>
                )}
              />
            </div>
          )}

          {/* ============================================================== */}
          {/* 11. BLACKLIST, BLOCKED CALLS & PROFANITY SECURITY REPORT       */}
          {/* ============================================================== */}
          {reportType === "blacklist-security" && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
                <KpiCard
                  label="Engellenen Çağrı Adedi"
                  value={summary.blocked_calls_count || 0}
                  sub="Kara liste / güvenlik reddi"
                  icon={ShieldAlert}
                  alert={(summary.blocked_calls_count || 0) > 0}
                  theme={{ lightBg, lightText }}
                />
                <KpiCard
                  label="Uygunsuz Dil / Küfür Tespiti"
                  value={summary.profanity_incidents_count || 0}
                  sub={`${summary.active_block_words_count || 0} yasaklı kelime aktif`}
                  icon={AlertTriangle}
                  alert={(summary.profanity_incidents_count || 0) > 0}
                  theme={{ lightBg, lightText }}
                />
                <KpiCard
                  label="Aktif Kara Liste Kuralı"
                  value={summary.active_blacklist_count || 0}
                  sub="Numara & e-posta engeli"
                  icon={Lock}
                  theme={{ lightBg, lightText }}
                />
                <KpiCard
                  label="Tekil İhlalci Numara"
                  value={summary.unique_offenders_count || 0}
                  sub="Tekrarlayan spam / taciz"
                  icon={PhoneMissed}
                  theme={{ lightBg, lightText }}
                />
                <KpiCard
                  label="Toplam Güvenlik Olayı"
                  value={summary.total_security_events || 0}
                  sub="Otomatik koruma kalkanı"
                  icon={Activity}
                  theme={{ lightBg, lightText }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <SubTabButton active={activeSubView === "primary"} onClick={() => setActiveSubView("primary")} bg={bg}>
                  İhlal & Engelleme Kayıtları ({(data?.items || []).length})
                </SubTabButton>
                <SubTabButton active={activeSubView === "offenders"} onClick={() => setActiveSubView("offenders")} bg={bg}>
                  En Çok İhlal Yapan Numaralar ({(data?.top_offenders || []).length})
                </SubTabButton>
                <SubTabButton active={activeSubView === "rules"} onClick={() => setActiveSubView("rules")} bg={bg}>
                  Aktif Kara Liste Kuralları ({(data?.blacklist_rules || []).length})
                </SubTabButton>
              </div>

              {activeSubView === "primary" && (
                <DataTable
                  ariaLabel="Engellenen Çağrı ve İhlal Kayıtları"
                  headers={["Tarih / Saat", "Arayan Numara", "Hedef Hat", "İhlal Türü", "Eşleşen Kural / Kelime", "Görüşme Özeti"]}
                  rows={(data?.items || []).filter((r) =>
                    matchSearch(r, ["caller_number", "callee_number", "incident_label", "matched_rule", "summary"])
                  )}
                  renderRow={(r) => (
                    <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 whitespace-nowrap">{r.timestamp}</td>
                      <td className="px-4 py-3 font-mono font-bold text-slate-800 dark:text-white">{r.caller_number}</td>
                      <td className="px-4 py-3 font-mono">{r.callee_number}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            r.incident_type === "blacklist"
                              ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                              : "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                          }`}
                        >
                          {r.incident_label}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-semibold">{r.matched_rule}</td>
                      <td className="px-4 py-3 max-w-sm truncate" title={r.summary}>{r.summary}</td>
                    </tr>
                  )}
                />
              )}

              {activeSubView === "offenders" && (
                <DataTable
                  ariaLabel="En Çok İhlal Yapan Numaralar"
                  headers={["Arayan Numara", "Toplam Deneme", "Kara Liste Reddi", "Küfür / Hakaret", "Son Görülme", "Gerekçe"]}
                  rows={(data?.top_offenders || []).filter((r) => matchSearch(r, ["caller_number", "reason"]))}
                  renderRow={(r) => (
                    <tr key={r.caller_number} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono font-bold text-slate-800 dark:text-white">{r.caller_number}</td>
                      <td className="px-4 py-3 text-center font-extrabold text-rose-600">{r.attempts}</td>
                      <td className="px-4 py-3 text-center">{r.blocked_count}</td>
                      <td className="px-4 py-3 text-center">{r.profanity_count}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{r.last_seen}</td>
                      <td className="px-4 py-3">{r.reason}</td>
                    </tr>
                  )}
                />
              )}

              {activeSubView === "rules" && (
                <DataTable
                  ariaLabel="Aktif Kara Liste Kuralları"
                  headers={["Engellenen Numara / Değer", "Tip", "Engellenme Gerekçesi", "Eklenme Tarihi", "Dönem İçi Yakalanan"]}
                  rows={(data?.blacklist_rules || []).filter((r) => matchSearch(r, ["value", "reason", "type"]))}
                  renderRow={(r) => (
                    <tr key={r.value} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-800 dark:text-white">{r.value}</td>
                      <td className="px-4 py-3 uppercase text-[11px]">{r.type}</td>
                      <td className="px-4 py-3">{r.reason}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{r.created_at}</td>
                      <td className="px-4 py-3 text-center font-bold">{r.hit_count}</td>
                    </tr>
                  )}
                />
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* 12. AI APPOINTMENTS & RAG KNOWLEDGE BASE REPORT                */}
          {/* ============================================================== */}
          {reportType === "ai-appointments-rag" && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
                <KpiCard
                  label="AI Onaylı Randevu"
                  value={summary.confirmed_appointments || 0}
                  sub={`${summary.upcoming_appointments || 0} yaklaşan / ${summary.cancelled_appointments || 0} iptal`}
                  icon={Calendar}
                  theme={{ lightBg, lightText }}
                />
                <KpiCard
                  label="Randevu Dönüşüm Oranı"
                  value={`%${summary.appointment_conversion_pct || 0}`}
                  sub={`${summary.ai_calls_count || 0} AI görüşmesi üzerinden`}
                  icon={Award}
                  theme={{ lightBg, lightText }}
                />
                <KpiCard
                  label="AI Otonom Çözüm Oranı"
                  value={`%${summary.ai_autonomous_rate_pct ?? 100}`}
                  sub={`${summary.human_transfer_count || 0} canlı temsilciye aktarım`}
                  icon={Bot}
                  theme={{ lightBg, lightText }}
                />
                <KpiCard
                  label="Bilgi Bankası Kaynağı"
                  value={summary.rag_sources_count || 0}
                  sub="Doküman & Web URL kaynağı"
                  icon={Database}
                  theme={{ lightBg, lightText }}
                />
                <KpiCard
                  label="Vektör Bilgi Parçası (Chunk)"
                  value={summary.rag_chunks_count || 0}
                  sub="pgvector 768-dim indeksli"
                  icon={CheckCircle2}
                  theme={{ lightBg, lightText }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <SubTabButton active={activeSubView === "primary"} onClick={() => setActiveSubView("primary")} bg={bg}>
                  AI Randevu Listesi ({(data?.appointments || []).length})
                </SubTabButton>
                <SubTabButton active={activeSubView === "rag"} onClick={() => setActiveSubView("rag")} bg={bg}>
                  Bilgi Bankası (RAG) Kaynakları ({(data?.rag_sources || []).length})
                </SubTabButton>
                <SubTabButton active={activeSubView === "gaps"} onClick={() => setActiveSubView("gaps")} bg={bg}>
                  Aktarım & Bilgi Açığı Analizi ({(data?.knowledge_gaps || []).length})
                </SubTabButton>
              </div>

              {activeSubView === "primary" && (
                <DataTable
                  ariaLabel="AI Tarafından Oluşturulan Randevular"
                  headers={["Randevu Zamanı", "Müşteri Adı", "Telefon", "E-Posta", "Durum", "Notlar / Detay"]}
                  rows={(data?.appointments || []).filter((r) =>
                    matchSearch(r, ["customer_name", "customer_phone", "customer_email", "notes", "status"])
                  )}
                  renderRow={(r) => (
                    <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 whitespace-nowrap font-semibold text-slate-800 dark:text-white">{r.appointment_time}</td>
                      <td className="px-4 py-3 font-semibold">{r.customer_name}</td>
                      <td className="px-4 py-3 font-mono">{r.customer_phone}</td>
                      <td className="px-4 py-3">{r.customer_email}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            r.status === "cancelled"
                              ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                              : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          }`}
                        >
                          {r.status === "cancelled" ? "İptal Edildi" : "Onaylı"}
                        </span>
                      </td>
                      <td className="px-4 py-3 max-w-xs truncate" title={r.notes}>{r.notes}</td>
                    </tr>
                  )}
                />
              )}

              {activeSubView === "rag" && (
                <DataTable
                  ariaLabel="Bilgi Bankası (RAG) Kaynak Envanteri"
                  headers={["Doküman / Web URL Kaynağı", "Kaynak Türü", "Vektör Parça (Chunk)", "Karakter Boyutu", "Tahmini Token"]}
                  rows={(data?.rag_sources || []).filter((r) => matchSearch(r, ["filename", "source_type"]))}
                  renderRow={(r) => (
                    <tr key={r.filename} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-semibold text-slate-800 dark:text-white max-w-md truncate" title={r.filename}>
                        {r.filename}
                      </td>
                      <td className="px-4 py-3">{r.source_type}</td>
                      <td className={`px-4 py-3 font-extrabold ${text}`}>{r.chunk_count}</td>
                      <td className="px-4 py-3">{(r.char_count || 0).toLocaleString("tr-TR")} kr</td>
                      <td className="px-4 py-3">~{(r.est_tokens || 0).toLocaleString("tr-TR")} tok</td>
                    </tr>
                  )}
                />
              )}

              {activeSubView === "gaps" && (
                <DataTable
                  ariaLabel="AI Temsilci Aktarım ve Bilgi Açığı Analizi"
                  headers={["Tarih / Saat", "Arayan Numara", "Tespit Nedeni", "Konu / Niyet", "Duygu", "AI Görüşme Özeti"]}
                  rows={(data?.knowledge_gaps || []).filter((r) =>
                    matchSearch(r, ["caller_number", "reason", "topic", "summary"])
                  )}
                  renderRow={(r) => (
                    <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 whitespace-nowrap">{r.timestamp}</td>
                      <td className="px-4 py-3 font-mono">{r.caller_number}</td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                          {r.reason}
                        </span>
                      </td>
                      <td className="px-4 py-3">{r.topic}</td>
                      <td className="px-4 py-3">{r.sentiment}</td>
                      <td className="px-4 py-3 max-w-sm truncate" title={r.summary}>{r.summary}</td>
                    </tr>
                  )}
                />
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* 13. VOICEMAIL & CALLBACK FOLLOW-UP REPORT                      */}
          {/* ============================================================== */}
          {reportType === "voicemail" && (() => {
            const filteredVmItems = (data?.items || []).filter((r) => {
              if (!matchSearch(r, ["caller_number", "extension", "agent_name", "callback_by"])) return false;
              if (selectedExtensions.length > 0 && !selectedExtensions.includes(String(r.extension || ""))) return false;
              if (vmCallbackStatus === "done" && !r.callback_done) return false;
              if (vmCallbackStatus === "pending" && r.callback_done) return false;
              if (vmEmailStatus === "sent" && !r.email_forwarded) return false;
              if (vmEmailStatus === "off" && r.email_forwarded) return false;
              if (callerFilter.trim() && !String(r.caller_number || "").toLowerCase().includes(callerFilter.trim().toLowerCase())) return false;
              return true;
            });

            const filteredVmBoxes = (data?.by_extension || []).filter((r) => {
              if (!matchSearch(r, ["extension", "full_name", "email"])) return false;
              if (selectedExtensions.length > 0 && !selectedExtensions.includes(String(r.extension || ""))) return false;
              if (vmEmailStatus === "sent" && !r.voicemail_to_email) return false;
              if (vmEmailStatus === "off" && r.voicemail_to_email) return false;
              return true;
            });

            return (
              <div className="space-y-5">
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
                  <KpiCard
                    label="Sesli Posta Aktif Dahili"
                    value={`${summary.voicemail_enabled_users || 0} / ${summary.total_extensions || 0}`}
                    sub={`${summary.voicemail_email_users || 0} e-posta iletimi açık`}
                    icon={Mail}
                    theme={{ lightBg, lightText }}
                  />
                  <KpiCard
                    label="Bırakılan Sesli Mesaj"
                    value={summary.total_voicemails || 0}
                    sub={`Ort. süre: ${formatDuration(summary.avg_duration_sec || 0)}`}
                    icon={PhoneIncoming}
                    theme={{ lightBg, lightText }}
                  />
                  <KpiCard
                    label="Geri Dönüş Yapılan"
                    value={summary.returned_callbacks || 0}
                    sub="Müşteriye geri arandı"
                    icon={CheckCircle2}
                    theme={{ lightBg, lightText }}
                  />
                  <KpiCard
                    label="Bekleyen Sesli Mesaj"
                    value={summary.pending_callbacks || 0}
                    sub="Henüz geri dönüş yapılmadı"
                    icon={AlertTriangle}
                    alert={(summary.pending_callbacks || 0) > 0}
                    theme={{ lightBg, lightText }}
                  />
                  <KpiCard
                    label="Geri Dönüş Oranı"
                    value={`%${summary.callback_rate_pct ?? 100}`}
                    sub="Sesli mesaj SLA takibi"
                    icon={Award}
                    theme={{ lightBg, lightText }}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <SubTabButton active={activeSubView === "primary"} onClick={() => setActiveSubView("primary")} bg={bg}>
                    Bırakılan Sesli Mesajlar ({filteredVmItems.length})
                  </SubTabButton>
                  <SubTabButton active={activeSubView === "boxes"} onClick={() => setActiveSubView("boxes")} bg={bg}>
                    Dahili Posta Kutusu Durumu ({filteredVmBoxes.length})
                  </SubTabButton>
                </div>

                {activeSubView === "primary" ? (
                  <DataTable
                    ariaLabel="Bırakılan Sesli Posta Kayıtları"
                    headers={[
                      "Tarih / Saat",
                      "Arayan Numara",
                      "Posta Kutusu (Dahili)",
                      "Mesaj Süresi",
                      "Ses Kaydı",
                      "E-Posta İletimi",
                      "Geri Dönüş Durumu",
                      "Dönüş Yapan / Zaman",
                    ]}
                    rows={filteredVmItems}
                    renderRow={(r) => {
                      const audioSrc = r.audio_url
                        ? `${API_BASE}${r.audio_url}`
                        : r.recording_path
                        ? `${API_BASE}/api/calls/${r.id}/recording`
                        : "";
                      return (
                        <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                          <td className="px-4 py-3 whitespace-nowrap">{r.timestamp}</td>
                          <td className="px-4 py-3 font-mono font-semibold text-slate-800 dark:text-white">{r.caller_number}</td>
                          <td className="px-4 py-3">
                            {r.agent_name} {r.extension !== "-" ? `(${r.extension})` : ""}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">{formatDuration(r.duration_seconds)}</td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {audioSrc ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setActivePlayingVm(
                                    activePlayingVm?.id === r.id ? null : { ...r, resolvedAudioSrc: audioSrc }
                                  )
                                }
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold text-xs transition shadow-sm border ${
                                  activePlayingVm?.id === r.id
                                    ? `${bg} text-white border-transparent`
                                    : `${lightBg} ${lightText} ${borderLight} hover:opacity-90`
                                }`}
                              >
                                <Play size={12} />
                                {activePlayingVm?.id === r.id ? "Oynatılıyor" : "Dinle"}
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled
                                title="Ses kaydı bulunmuyor"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold text-xs bg-slate-100 dark:bg-slate-800/60 text-slate-400 dark:text-slate-600 border border-slate-200/70 dark:border-slate-700/50 opacity-50 cursor-not-allowed select-none"
                              >
                                <Play size={12} />
                                Dinle
                              </button>
                            )}
                          </td>
                          <td className="px-4 py-3">{r.email_forwarded ? "Gönderildi" : "Kapalı"}</td>
                          <td className="px-4 py-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                r.callback_done
                                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                  : "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                              }`}
                            >
                              {r.callback_done ? "Geri Arandı" : "Bekliyor"}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-[11px]">
                            {r.callback_done ? `${r.callback_by} (${r.callback_at})` : "-"}
                          </td>
                        </tr>
                      );
                    }}
                  />
                ) : (
                  <DataTable
                    ariaLabel="Dahili Sesli Posta Kutuları"
                    headers={["Dahili / Abone", "E-Posta Adresi", "Sesli Posta", "E-Postaya İlet", "Gelen Mesaj", "Dönüş Yapılan", "Bekleyen"]}
                    rows={filteredVmBoxes}
                    renderRow={(r) => (
                      <tr key={r.extension} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-semibold text-slate-800 dark:text-white">
                          {r.full_name} <span className="text-[11px] text-slate-400">({r.extension})</span>
                        </td>
                        <td className="px-4 py-3">{r.email}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              r.voicemail_active
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                            }`}
                          >
                            {r.voicemail_active ? "Aktif" : "Pasif"}
                          </span>
                        </td>
                        <td className="px-4 py-3">{r.voicemail_to_email ? "Açık" : "Kapalı"}</td>
                        <td className="px-4 py-3 text-center font-bold">{r.messages_count}</td>
                        <td className="px-4 py-3 text-center text-emerald-600 font-semibold">{r.returned_count}</td>
                        <td className="px-4 py-3 text-center text-amber-600 font-semibold">{r.pending_count}</td>
                      </tr>
                    )}
                  />
                )}
              </div>
            );
          })()}

          {/* ============================================================== */}
          {/* 14. CONFERENCE ROOM UTILIZATION REPORT                         */}
          {/* ============================================================== */}
          {reportType === "conferences" && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
                <KpiCard
                  label="Tanımlı Konferans Odası"
                  value={summary.configured_rooms_count || 0}
                  sub={`${summary.active_rooms_count || 0} oda dönemde kullanıldı`}
                  icon={Building2}
                  theme={{ lightBg, lightText }}
                />
                <KpiCard
                  label="Gerçekleşen Toplantı"
                  value={summary.total_sessions || 0}
                  sub={`Ort. oturum: ${summary.avg_session_minutes || 0} dk`}
                  icon={Calendar}
                  theme={{ lightBg, lightText }}
                />
                <KpiCard
                  label="Toplam Katılımcı Girişi"
                  value={summary.total_participant_legs || 0}
                  sub={
                    summary.unique_participants_count
                      ? `${summary.unique_participants_count} tekil kişi / numara`
                      : "Dahili & dış hat katılımcılar"
                  }
                  icon={Users}
                  theme={{ lightBg, lightText }}
                />
                <KpiCard
                  label="Zirve Eşzamanlı Katılımcı"
                  value={summary.peak_participants || 0}
                  sub="Tek toplantıda en yüksek"
                  icon={Award}
                  theme={{ lightBg, lightText }}
                />
                <KpiCard
                  label="Toplam Konferans Dakikası"
                  value={`${summary.total_conference_minutes || 0} dk`}
                  sub="Katılımcı toplam ses süresi"
                  icon={Clock}
                  theme={{ lightBg, lightText }}
                />
              </div>

              <DataTable
                ariaLabel="Konferans Odaları Envanter ve Kullanım Özeti"
                headers={["Oda No", "Konferans Odası Adı", "PIN Koruması", "Ses Kaydı", "Kapasite", "Toplantı Sayısı", "Toplam Katılımcı", "Toplam Dakika", "Son Kullanım"]}
                rows={(data?.rooms || []).filter((r) => matchSearch(r, ["room_number", "name"]))}
                renderRow={(r) => (
                  <tr key={r.room_number} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className={`px-4 py-3 font-mono font-extrabold ${text}`}>{r.room_number}</td>
                    <td className="px-4 py-3 font-semibold text-slate-800 dark:text-white">{r.name}</td>
                    <td className="px-4 py-3">{r.pin_protected ? "PIN Korumalı" : "Açık"}</td>
                    <td className="px-4 py-3">{r.record_enabled ? "Aktif" : "Pasif"}</td>
                    <td className="px-4 py-3 text-center">{r.max_members} Kişi</td>
                    <td className="px-4 py-3 text-center font-bold">{r.sessions_count}</td>
                    <td className="px-4 py-3 text-center">
                      {r.unique_participants_count && r.unique_participants_count !== r.participants_count
                        ? `${r.unique_participants_count} Kişi (${r.participants_count} Giriş)`
                        : r.participants_count}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-semibold">{r.total_minutes} dk</td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-500">{r.last_used_at}</td>
                  </tr>
                )}
              />

              <DataTable
                ariaLabel="Gerçekleşen Konferans Oturumları"
                headers={["Oda", "Başlangıç", "Bitiş", "Katılımcı Adedi", "Katılımcı Numaralar / Dahililer", "Toplantı Süresi", "Toplam Bacak Süresi"]}
                rows={(data?.sessions || []).filter((r) =>
                  matchSearch(r, ["room_number", "room_name", "participant_numbers"])
                )}
                renderRow={(r) => (
                  <tr key={r.session_id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-semibold text-slate-800 dark:text-white">
                      {r.room_name} <span className="text-[11px] text-slate-400">({r.room_number})</span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{r.start_time}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{r.end_time}</td>
                    <td className={`px-4 py-3 text-center font-extrabold ${text}`}>{r.participants_count}</td>
                    <td className="px-4 py-3 font-mono text-[11px] max-w-xs truncate" title={r.participant_numbers}>
                      {r.participant_numbers}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{formatDuration(r.duration_seconds)}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{formatDuration(r.total_leg_seconds)}</td>
                  </tr>
                )}
              />
            </div>
          )}

          {/* ============================================================== */}
          {/* 15. RECORDING ACCESS & KVKK CONSENT AUDIT REPORT               */}
          {/* ============================================================== */}
          {reportType === "recording-access" && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <KpiCard
                  label="Toplam Ses Erişimi"
                  value={summary.total_events || 0}
                  sub={`${summary.unique_calls || 0} farklı çağrı kaydı`}
                  icon={Headphones}
                  theme={{ lightBg, lightText }}
                />
                <KpiCard
                  label="Dinleme İşlemi"
                  value={summary.play_count || 0}
                  sub="Onaylı ses kaydı dinleme"
                  icon={Play}
                  theme={{ lightBg, lightText }}
                />
                <KpiCard
                  label="İndirme İşlemi"
                  value={summary.download_count || 0}
                  sub="WAV ses dosyası indirme"
                  icon={Download}
                  theme={{ lightBg, lightText }}
                />
                <KpiCard
                  label="Erişim Yapan Kullanıcı"
                  value={summary.unique_users || 0}
                  sub={`${summary.consent_confirmed_count || 0} KVKK onaylı kayıt`}
                  icon={Users}
                  theme={{ lightBg, lightText }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <SubTabButton active={activeSubView === "primary"} onClick={() => setActiveSubView("primary")} bg={bg}>
                    Erişim Kayıtları ({(data?.items || []).length})
                  </SubTabButton>
                  <SubTabButton active={activeSubView === "by_user"} onClick={() => setActiveSubView("by_user")} bg={bg}>
                    Kullanıcı Bazlı Özet ({(data?.by_user || []).length})
                  </SubTabButton>
                </div>

                <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1">
                  {[
                    { id: "all", label: "Tümü" },
                    { id: "play", label: "Dinleme" },
                    { id: "download", label: "İndirme" }
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRecordingActionFilter(opt.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                        recordingActionFilter === opt.id
                          ? `${bg} text-white shadow-sm`
                          : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {activeSubView === "primary" && (
                <DataTable
                  ariaLabel="Ses Kaydı Erişim ve Dinleme Kayıtları"
                  headers={[
                    "Tarih / Saat",
                    "Kullanıcı",
                    "İşlem",
                    "Arayan / Müşteri",
                    "Görüşen",
                    "Çağrı ID",
                    "Kaynak Ekran",
                    "KVKK Onayı",
                    "Gerekçe",
                    "IP Adresi"
                  ]}
                  rows={(data?.items || []).filter((r) =>
                    matchSearch(r, [
                      "user_id",
                      "action_label",
                      "caller_number",
                      "conversant",
                      "call_id",
                      "source_report",
                      "reason",
                      "ip_address",
                      "segment"
                    ])
                  )}
                  renderRow={(r) => (
                    <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 whitespace-nowrap font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {r.timestamp_tr}
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-800 dark:text-white whitespace-nowrap">
                        {r.user_id}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            r.action === "RECORDING_DOWNLOAD"
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                              : "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                          }`}
                        >
                          {r.action === "RECORDING_DOWNLOAD" ? <Download size={11} /> : <Play size={11} />}
                          {r.action_label}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {r.caller_number}
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {r.conversant}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        <div className="truncate max-w-[150px]" title={r.call_id}>
                          {r.call_id}
                        </div>
                        {r.segment && r.segment !== "Tüm Kayıt" && (
                          <div className="text-[10px] text-slate-400 truncate max-w-[150px]" title={r.segment}>
                            {r.segment}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${lightBg} ${lightText}`}>
                          {r.source_report}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {r.consent_confirmed ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            <CheckCircle2 size={11} /> Onaylandı
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3 max-w-[200px] truncate text-slate-600 dark:text-slate-300" title={r.reason}>
                        {r.reason}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {r.ip_address}
                      </td>
                    </tr>
                  )}
                />
              )}

              {activeSubView === "by_user" && (
                <DataTable
                  ariaLabel="Kullanıcı Bazlı Ses Kaydı Erişim Özeti"
                  headers={[
                    "Kullanıcı",
                    "Dinleme Adedi",
                    "İndirme Adedi",
                    "Toplam Erişim",
                    "Farklı Çağrı",
                    "Son Erişim Zamanı",
                    "Son IP Adresi"
                  ]}
                  rows={(data?.by_user || []).filter((u) => matchSearch(u, ["user_id", "last_ip"]))}
                  renderRow={(u) => (
                    <tr key={u.user_id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-bold text-slate-800 dark:text-white">{u.user_id}</td>
                      <td className="px-4 py-3 text-center font-bold text-sky-600 dark:text-sky-400">{u.play_count}</td>
                      <td className="px-4 py-3 text-center font-bold text-amber-600 dark:text-amber-400">{u.download_count}</td>
                      <td className={`px-4 py-3 text-center font-extrabold ${text}`}>{u.total_count}</td>
                      <td className="px-4 py-3 text-center font-semibold text-slate-700 dark:text-slate-300">
                        {u.unique_calls_count}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {u.last_access_at}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {u.last_ip}
                      </td>
                    </tr>
                  )}
                />
              )}
            </div>
          )}
        </>
      )}

      {/* Floating Bottom Audio Player Popup */}
      {activePlayingVm && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200 dark:border-slate-700 shadow-2xl rounded-3xl px-5 py-3 flex items-center gap-4 animate-in slide-in-from-bottom-5">
          <div className="flex items-center gap-3">
            <div className={`w-9 h-9 rounded-full ${lightBg} flex items-center justify-center ${lightText} shrink-0`}>
              <Phone size={16} />
            </div>
            <div>
              <p className="text-xs font-extrabold text-slate-900 dark:text-white leading-tight">
                {activePlayingVm.caller_number} — Sesli Posta
              </p>
              <p className="text-[10px] font-mono text-slate-400">
                Dahili: {activePlayingVm.extension || "-"} • {activePlayingVm.timestamp || ""}
              </p>
            </div>
          </div>

          <WaveformAudioPlayer
            key={activePlayingVm.id}
            src={activePlayingVm.resolvedAudioSrc}
            durationSeconds={activePlayingVm.duration_seconds || 0}
            autoPlay
          />

          <button
            type="button"
            onClick={() => setActivePlayingVm(null)}
            className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            title="Kapat"
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}

function KpiCard({ label, value, sub, icon: Icon, alert = false, theme }) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">{label}</p>
        <p
          className={`text-lg font-extrabold mt-1 tracking-tight ${
            alert ? "text-rose-600 dark:text-rose-400" : "text-slate-900 dark:text-white"
          }`}
        >
          <AnimatedMetricText value={value} />
        </p>
        {sub && <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">{sub}</p>}
      </div>
      {Icon && (
        <div
          className={`p-2.5 rounded-xl shrink-0 ${
            alert ? "bg-rose-50 dark:bg-rose-950/40 text-rose-500" : `${theme.lightBg} ${theme.lightText}`
          }`}
        >
          <Icon size={18} />
        </div>
      )}
    </div>
  );
}

function SubTabButton({ active, onClick, bg, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
        active
          ? `${bg} text-white shadow-sm`
          : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
      }`}
    >
      {children}
    </button>
  );
}

function MosBadge({ mos }) {
  const m = Number(mos || 0);
  const cls =
    m >= 4.0
      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
      : m >= 3.6
      ? "bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
      : m >= 3.1
      ? "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
      : "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300";
  return <span className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${cls}`}>{m.toFixed(2)}</span>;
}

function DataTable({ headers, rows, renderRow, ariaLabel, embedded = false }) {
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const totalItems = Array.isArray(rows) ? rows.length : 0;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);

  useEffect(() => {
    setCurrentPage(1);
  }, [totalItems, ariaLabel]);

  const paginatedRows = useMemo(() => {
    if (!Array.isArray(rows)) return [];
    const startIdx = (safePage - 1) * pageSize;
    return rows.slice(startIdx, startIdx + pageSize);
  }, [rows, safePage, pageSize]);

  return (
    <div className={embedded ? "overflow-hidden" : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden"}>
      <div
        role="region"
        aria-label={ariaLabel}
        tabIndex={0}
        className="overflow-x-auto max-h-[540px] overflow-y-auto focus:outline-none"
      >
        <table className="w-full text-left border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
            <tr>
              {headers.map((h) => (
                <th
                  key={h}
                  scope="col"
                  className="px-4 py-3 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider whitespace-nowrap"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-slate-700 dark:text-slate-300">
            {paginatedRows.length > 0 ? (
              paginatedRows.map((r, i) => renderRow(r, (safePage - 1) * pageSize + i))
            ) : (
              <tr>
                <td colSpan={headers.length} className="px-4 py-10 text-center text-slate-400 dark:text-slate-500">
                  Seçilen tarih aralığı ve kriterlere uygun kayıt bulunamadı.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <TablePagination
        currentPage={safePage}
        totalItems={totalItems}
        pageSize={pageSize}
        onPageChange={setCurrentPage}
        onPageSizeChange={setPageSize}
        pageSizeOptions={[10, 25, 50, 100]}
        itemLabel="kayıt"
      />
    </div>
  );
}
