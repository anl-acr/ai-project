import React, { useState, useEffect, useRef, useMemo } from "react";
import LicenseQuotaModal from "../common/LicenseQuotaModal";
import { useLicenseQuotaGuard } from "../../utils/useLicenseQuotaGuard";
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  X,
  PhoneIncoming,
  PhoneOutgoing,
  Users,
  CheckCircle,
  ChevronRight,
  ChevronLeft,
  ArrowUp,
  ArrowDown,
  Inbox,
  Download,
  Upload,
  Clock,
  Volume2,
  Coffee,
  Calendar,
  Play,
  AlertTriangle,
  PhoneMissed
} from "lucide-react";
import * as XLSX from "../../utils/excelHelper";
import ExcelImportModal from "../common/ExcelImportModal";
import ConfirmDeleteModal from "../dashboard/ConfirmDeleteModal";
import TablePagination from "../ui/TablePagination";
import { useTheme } from "../../utils/theme";
import { getBackendHost } from "../../utils/apiHost";

const WEEK_DAYS_SHORT = [
  { code: "Mon", label: "Pzt", fullLabel: "Pazartesi", isWeekend: false },
  { code: "Tue", label: "Sal", fullLabel: "Salı", isWeekend: false },
  { code: "Wed", label: "Çar", fullLabel: "Çarşamba", isWeekend: false },
  { code: "Thu", label: "Per", fullLabel: "Perşembe", isWeekend: false },
  { code: "Fri", label: "Cum", fullLabel: "Cuma", isWeekend: false },
  { code: "Sat", label: "Cmt", fullLabel: "Cumartesi", isWeekend: true },
  { code: "Sun", label: "Paz", fullLabel: "Pazar", isWeekend: true }
];

const buildCustomDaySchedules = (csRaw = {}) => {
  const legacyDays = Array.isArray(csRaw?.days) && csRaw.days.length > 0
    ? csRaw.days
    : ["Mon", "Tue", "Wed", "Thu", "Fri"];
  const fallbackStart = csRaw?.start_time || "09:00";
  const fallbackEnd = csRaw?.end_time || "18:00";
  const rawMap = csRaw?.day_schedules && typeof csRaw.day_schedules === "object" ? csRaw.day_schedules : null;
  const out = {};
  WEEK_DAYS_SHORT.forEach((d) => {
    if (rawMap && rawMap[d.code] && typeof rawMap[d.code] === "object") {
      out[d.code] = {
        enabled: Boolean(rawMap[d.code].enabled),
        start: rawMap[d.code].start || fallbackStart,
        end: rawMap[d.code].end || (d.code === "Sat" && !rawMap[d.code].enabled ? "13:00" : fallbackEnd)
      };
    } else {
      const isEn = legacyDays.includes(d.code);
      out[d.code] = {
        enabled: isEn,
        start: fallbackStart,
        end: d.code === "Sat" && !isEn ? "13:00" : fallbackEnd
      };
    }
  });
  return out;
};

const formatCustomScheduleSummary = (cs = {}) => {
  const ds = buildCustomDaySchedules(cs);
  const enabledDays = WEEK_DAYS_SHORT.filter((d) => ds[d.code]?.enabled);
  if (enabledDays.length === 0) {
    return { short: "Özel (Kapalı)", tooltip: "Tüm günler kapalı" };
  }
  const uniqueWindows = [...new Set(enabledDays.map((d) => `${ds[d.code].start}-${ds[d.code].end}`))];
  const tooltip = enabledDays.map((d) => `${d.label}: ${ds[d.code].start}-${ds[d.code].end}`).join(" | ");
  if (uniqueWindows.length === 1) {
    return { short: `Özel (${uniqueWindows[0]})`, tooltip };
  }
  return { short: `Özel (Gün Bazlı • ${enabledDays.length} gün)`, tooltip };
};

const DEFAULT_EXTENSION_MATCH = {
  strategy: "suffix", // "suffix" | "mapping"
  did_prefix: "",
  digit_count: 4,
  offset: 0,
  scope: "all", // "all" | "selected"
  allowed_extensions: [],
  allowed_group_ids: [],
  explicit_mappings: [],
  fallback_destination_type: "",
  fallback_destination_id: ""
};

const createDefaultTimeRoute = (defaultTts) => ({
  action: "announcement_hangup", // "announcement_hangup" | "announcement_then_route" | "route" | "hangup"
  announcement_type: "recorded", // "recorded" | "tts"
  announcement_id: "",
  tts_text: defaultTts,
  destination_type: "",
  destination_id: ""
});

const DEFAULT_TIME_CONDITION = {
  enabled: false,
  source: "system_work_hours", // "system_work_hours" | "custom"
  check_system_holidays: true,
  custom_schedule: {
    days: ["Mon", "Tue", "Wed", "Thu", "Fri"],
    start_time: "09:00",
    end_time: "18:00",
    day_schedules: buildCustomDaySchedules({ days: ["Mon", "Tue", "Wed", "Thu", "Fri"], start_time: "09:00", end_time: "18:00" }),
    lunch_enabled: false,
    lunch_start: "12:30",
    lunch_end: "13:30"
  },
  lunch_behavior: "same_as_after_hours", // "same_as_after_hours" | "separate"
  lunch_route: createDefaultTimeRoute("Şu an öğle arasındayız. Öğle arası sonrasında tekrar arayabilirsiniz."),
  after_hours_route: createDefaultTimeRoute("Şu an mesai saatleri dışındayız. Lütfen mesai saatlerimiz içinde tekrar arayınız."),
  holiday_behavior: "same_as_after_hours", // "same_as_after_hours" | "separate"
  holiday_route: createDefaultTimeRoute("Resmi tatil nedeniyle şu an hizmet veremiyoruz. İlk iş gününde tekrar arayabilirsiniz.")
};

const DEFAULT_MISSED_CALL_POLICY = {
  after_hours_enabled: false,
  after_hours_queue_id: "",
  after_hours_mode: "all", // "all" | "dtmf_confirm"
  after_hours_dtmf_digit: "1",
  after_hours_dtmf_timeout_sec: 5,
  after_hours_dtmf_prompt_tts: "Mesai saatimizde sizi geri aramamızı isterseniz lütfen 1'e basın.",
  after_hours_dtmf_confirm_tts: "Geri arama talebiniz alındı. Mesai saatimizde sizi arayacağız. İyi günler dileriz.",
  ivr_abandon_enabled: false,
  ivr_abandon_queue_id: "",
  ivr_abandon_min_seconds: 5
};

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
  lightBg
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
        <div className="flex-1 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 flex flex-col overflow-hidden h-[230px]">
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
                    className={`cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 ${checkedAvailable.includes(item.id) ? lightBg : ""}`}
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
          <button
            type="button"
            onClick={moveRight}
            disabled={checkedAvailable.length === 0}
            className={`p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 ${checkedAvailable.length > 0 ? "hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-white" : "text-slate-300 dark:text-slate-600 cursor-not-allowed"} transition-colors`}
          >
            <ChevronRight size={18} className="hidden md:block" />
            <ArrowDown size={18} className="block md:hidden" />
          </button>
          <button
            type="button"
            onClick={moveLeft}
            disabled={checkedSelected.length === 0}
            className={`p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 ${checkedSelected.length > 0 ? "hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-white" : "text-slate-300 dark:text-slate-600 cursor-not-allowed"} transition-colors`}
          >
            <ChevronLeft size={18} className="hidden md:block" />
            <ArrowUp size={18} className="block md:hidden" />
          </button>
        </div>

        {/* Selected List */}
        <div className="flex-1 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900/50 flex flex-col overflow-hidden h-[230px]">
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
                    className={`cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 ${checkedSelected.includes(item.id) ? lightBg : ""}`}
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
          <button
            type="button"
            onClick={moveUp}
            disabled={checkedSelected.length !== 1}
            className={`p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 ${checkedSelected.length === 1 ? "hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-white" : "text-slate-300 dark:text-slate-600 cursor-not-allowed"} transition-colors`}
          >
            <ArrowUp size={16} />
          </button>
          <button
            type="button"
            onClick={moveDown}
            disabled={checkedSelected.length !== 1}
            className={`p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 ${checkedSelected.length === 1 ? "hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-white" : "text-slate-300 dark:text-slate-600 cursor-not-allowed"} transition-colors`}
          >
            <ArrowDown size={16} />
          </button>
        </div>
      </div>
    </div>
  );
};

const DestinationSelectorFields = ({
  destType,
  destId,
  onChangeType,
  onChangeId,
  users,
  subscriberGroups,
  ringGroups,
  queues,
  emergencyAlerts,
  callFlows,
  aiAgents,
  trunks,
  hasQueuesLicense,
  includeTrunk = false,
  includeHangup = false,
  includeAiAgent = false,
  getGroupMemberUserIds,
  ring
}) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div>
        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
          Hedef Türü
        </label>
        <select
          value={destType || ""}
          onChange={(e) => {
            onChangeType(e.target.value);
            onChangeId("");
          }}
          className={`w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all`}
        >
          <option value="">Seçiniz</option>
          {includeHangup && <option value="hangup">Çağrıyı Sonlandır</option>}
          <option value="user">Kullanıcı / Abone Grubu</option>
          <option value="ring_group">Çalma Grubu</option>
          {hasQueuesLicense && <option value="queue">Kuyruk</option>}
          <option value="call_flow">Arama Akış Yönetimi</option>
          {includeAiAgent && <option value="ai_agent">Yapay Zeka Asistanı</option>}
          <option value="emergency_alert">Acil Durum Bildirim Merkezi</option>
          {includeTrunk && <option value="trunk">Dış Hat / Diğer Santral (SIP Trunk - Şeffaf İletim)</option>}
        </select>
      </div>

      <div>
        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
          Hedef Seçimi
        </label>
        {(!destType || destType === "hangup") && (
          <select
            value=""
            disabled
            className="w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/70 dark:bg-slate-800/50 text-slate-400 dark:text-slate-500 cursor-not-allowed transition-all"
          >
            <option value="">{destType === "hangup" ? "Çağrı kapatılır" : "Seçiniz"}</option>
          </select>
        )}
        {destType === "trunk" && (
          <div className="space-y-1.5">
            <select
              value={destId || ""}
              onChange={(e) => onChangeId(e.target.value)}
              className={`w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all`}
            >
              <option value="">Hedef SIP Trunk (Diğer Santral) Seçiniz...</option>
              {trunks.map(t => (
                <option key={t.id} value={t.id}>
                  {t.trunk_name || t.host} ({t.host}:{t.port || 5060}){t.sip_headers?.transit_pbx_mode ? " — Transit Santral" : ""}
                </option>
              ))}
            </select>
            <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
              Çağrı cevaplanmadan (Answer yapılmadan), orijinal DID ve arayan numara korunarak doğrudan seçili SIP Trunk&apos;a iletilir.
            </p>
          </div>
        )}
        {destType === "user" && (
          <select
            value={destId || ""}
            onChange={(e) => onChangeId(e.target.value)}
            className={`w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all`}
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
        {destType === "ring_group" && (
          <select
            value={destId || ""}
            onChange={(e) => onChangeId(e.target.value)}
            className={`w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all`}
          >
            <option value="">Çalma Grubu Seçiniz...</option>
            {ringGroups.map(rg => (
              <option key={rg.id || rg.extension} value={String(rg.extension || rg.id)}>
                {rg.name} ({rg.extension})
              </option>
            ))}
          </select>
        )}
        {destType === "emergency_alert" && (
          <select
            value={destId || ""}
            onChange={(e) => onChangeId(e.target.value)}
            className={`w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all`}
          >
            <option value="">Acil Durum Bildirim Numarası Seçiniz...</option>
            {emergencyAlerts.map(ea => (
              <option key={ea.id || ea.extension} value={String(ea.extension || ea.id)}>
                [{ea.extension}] {ea.name} ({(ea.targets || []).length} hedef)
              </option>
            ))}
          </select>
        )}
        {destType === "queue" && (
          <select
            value={destId || ""}
            onChange={(e) => onChangeId(e.target.value)}
            className={`w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all`}
          >
            <option value="">Kuyruk Seçiniz...</option>
            {queues.map(q => (
              <option key={q.id} value={q.id}>{q.name}</option>
            ))}
          </select>
        )}
        {destType === "call_flow" && (
          <select
            value={destId || ""}
            onChange={(e) => onChangeId(e.target.value)}
            className={`w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all`}
          >
            <option value="">Akış Seçiniz...</option>
            {callFlows.map(cf => (
              <option key={cf.id} value={cf.id}>{cf.name}</option>
            ))}
          </select>
        )}
        {destType === "ai_agent" && (
          <select
            value={destId || ""}
            onChange={(e) => onChangeId(e.target.value)}
            className={`w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white transition-all`}
          >
            <option value="">Yapay Zeka Asistanı Seçiniz...</option>
            {aiAgents.map(a => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
};

const TimeRouteEditor = ({
  title,
  route,
  onChangeRoute,
  announcements,
  users,
  subscriberGroups,
  ringGroups,
  queues,
  emergencyAlerts,
  callFlows,
  aiAgents,
  trunks,
  hasQueuesLicense,
  getGroupMemberUserIds,
  ring,
  bg,
  text,
  lightBg,
  borderLight
}) => {
  const act = route?.action || "announcement_hangup";
  const annType = route?.announcement_type || "recorded";
  const needsAnnouncement = act === "announcement_hangup" || act === "announcement_then_route";
  const needsRoute = act === "announcement_then_route" || act === "route";

  const patch = (fields) => onChangeRoute({ ...route, ...fields });

  return (
    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/60 space-y-3">
      {title && <h5 className="text-xs font-bold text-slate-800 dark:text-slate-200">{title}</h5>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5">
            Uygulanacak Aksiyon
          </label>
          <select
            value={act}
            onChange={(e) => patch({ action: e.target.value })}
            className={`w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white`}
          >
            <option value="announcement_hangup">Anons Çal ve Çağrıyı Sonlandır</option>
            <option value="announcement_then_route">Anons Çal ve Alternatif Hedefe Yönlendir</option>
            <option value="route">Doğrudan Alternatif Hedefe Yönlendir</option>
            <option value="hangup">Anons Olmadan Çağrıyı Sonlandır</option>
          </select>
        </div>

        {needsAnnouncement && (
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5">
              Anons Tipi
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => patch({ announcement_type: "recorded" })}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  annType === "recorded"
                    ? `${lightBg} ${text} ${borderLight}`
                    : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                }`}
              >
                <Volume2 size={13} /> Kayıtlı Anons
              </button>
              <button
                type="button"
                onClick={() => patch({ announcement_type: "tts" })}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  annType === "tts"
                    ? `${lightBg} ${text} ${borderLight}`
                    : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                }`}
              >
                <Volume2 size={13} /> Metinden Sese (TTS)
              </button>
            </div>
          </div>
        )}
      </div>

      {needsAnnouncement && annType === "recorded" && (
        <div>
          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5">
            Kayıtlı Anons Seçimi
          </label>
          <select
            value={route?.announcement_id || ""}
            onChange={(e) => patch({ announcement_id: e.target.value })}
            className={`w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white`}
          >
            <option value="">Kayıtlı Anons Seçiniz (Seçilmezse TTS yedek metni okunur)...</option>
            {announcements.map(a => (
              <option key={a.id} value={a.id}>
                {a.name}{a.category ? ` (${a.category})` : ""}
              </option>
            ))}
          </select>
        </div>
      )}

      {needsAnnouncement && annType === "tts" && (
        <div>
          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5">
            Okutulacak Anons Metni (TTS)
          </label>
          <textarea
            rows={2}
            value={route?.tts_text || ""}
            onChange={(e) => patch({ tts_text: e.target.value })}
            placeholder="Örn: Şu an mesai saatleri dışındayız. Mesai saatlerimiz içinde tekrar arayabilirsiniz."
            className={`w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white`}
          />
        </div>
      )}

      {needsRoute && (
        <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800">
          <DestinationSelectorFields
            destType={route?.destination_type || ""}
            destId={route?.destination_id || ""}
            onChangeType={(val) => patch({ destination_type: val, destination_id: "" })}
            onChangeId={(val) => patch({ destination_id: val })}
            users={users}
            subscriberGroups={subscriberGroups}
            ringGroups={ringGroups}
            queues={queues}
            emergencyAlerts={emergencyAlerts}
            callFlows={callFlows}
            aiAgents={aiAgents}
            trunks={trunks}
            hasQueuesLicense={hasQueuesLicense}
            includeAiAgent={true}
            getGroupMemberUserIds={getGroupMemberUserIds}
            ring={ring}
          />
        </div>
      )}
    </div>
  );
};

export default function InboundRulesPanel({ backendHost, hasQueuesLicense = true }) {
  const { bg, hover, text, border, ring, lightBg, lightText, borderLight } = useTheme();
  const { guardQuota, quotaModalProps } = useLicenseQuotaGuard(backendHost, "inbound_rules");

  const apiHost = getBackendHost(backendHost);

  const [rules, setRules] = useState([]);
  const [trunks, setTrunks] = useState([]);
  const [users, setUsers] = useState([]);
  const [subscriberGroups, setSubscriberGroups] = useState([]);
  const [queues, setQueues] = useState([]);
  const [ringGroups, setRingGroups] = useState([]);
  const [emergencyAlerts, setEmergencyAlerts] = useState([]);
  const [callFlows, setCallFlows] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [aiAgents, setAiAgents] = useState([]);
  const [workHoursSummary, setWorkHoursSummary] = useState(null);

  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [listPage, setListPage] = useState(1);
  const [listPageSize, setListPageSize] = useState(25);
  const [successMsg, setSuccessMsg] = useState("");
  const fileInputRef = useRef(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [selectedRule, setSelectedRule] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState({ show: false, id: null });

  // Simulator state inside modal
  const [simOpen, setSimOpen] = useState(false);
  const [simDid, setSimDid] = useState("");
  const [simDateTime, setSimDateTime] = useState("");
  const [simLoading, setSimLoading] = useState(false);
  const [simResult, setSimResult] = useState(null);

  const buildEmptyForm = () => ({
    name: "",
    trunk_ids: [],
    allowed_users: [],
    destination_type: "",
    destination_id: "",
    did_match_mode: "all",
    did_patterns: [],
    extension_match: { ...DEFAULT_EXTENSION_MATCH, allowed_extensions: [], allowed_group_ids: [], explicit_mappings: [] },
    sync_outbound_caller_id: false,
    time_condition: {
      ...DEFAULT_TIME_CONDITION,
      custom_schedule: {
        ...DEFAULT_TIME_CONDITION.custom_schedule,
        days: [...DEFAULT_TIME_CONDITION.custom_schedule.days],
        day_schedules: buildCustomDaySchedules(DEFAULT_TIME_CONDITION.custom_schedule)
      },
      lunch_route: { ...DEFAULT_TIME_CONDITION.lunch_route },
      after_hours_route: { ...DEFAULT_TIME_CONDITION.after_hours_route },
      holiday_route: { ...DEFAULT_TIME_CONDITION.holiday_route }
    },
    missed_call_policy: { ...DEFAULT_MISSED_CALL_POLICY }
  });

  const [formData, setFormData] = useState(buildEmptyForm);

  useEffect(() => {
    fetchData();
  }, [backendHost]);

  const fetchData = async () => {
    try {
      const protocol = window.location.protocol === "https:" ? "https:" : "http:";
      const [
        resRules,
        resTrunks,
        resUsers,
        resQueues,
        resRingGroups,
        resEmergAlerts,
        resCallFlows,
        resGroups,
        resAnnouncements,
        resAiAgents,
        resWorkHours
      ] = await Promise.all([
        fetch(`${protocol}//${apiHost}/api/settings/inbound_rules`),
        fetch(`${protocol}//${apiHost}/api/settings/trunks`),
        fetch(`${protocol}//${apiHost}/api/settings/users`),
        fetch(`${protocol}//${apiHost}/api/settings/queues`),
        fetch(`${protocol}//${apiHost}/api/settings/ring-groups`).catch(() => null),
        fetch(`${protocol}//${apiHost}/api/emergency-alerts/profiles`).catch(() => null),
        fetch(`${protocol}//${apiHost}/api/settings/call-flow/workflows`),
        fetch(`${protocol}//${apiHost}/api/settings/subscriber_groups`),
        fetch(`${protocol}//${apiHost}/api/settings/announcements`).catch(() => null),
        fetch(`${protocol}//${apiHost}/api/settings/ai-agents`).catch(() => null),
        fetch(`${protocol}//${apiHost}/api/settings/work-hours`).catch(() => null)
      ]);

      if (resRules.ok) setRules(await resRules.json());
      if (resTrunks.ok) setTrunks(await resTrunks.json());
      if (resUsers.ok) {
        const rawU = await resUsers.json();
        const uArr = Array.isArray(rawU) ? rawU : (rawU?.users || []);
        setUsers(
          uArr.filter((u) => {
            const ext = String(u?.extension || "").trim();
            const uid = String(u?.id || "").trim().toLowerCase();
            const uname = String(u?.username || "").trim().toLowerCase();
            return /^\d+$/.test(ext) && ext !== "9999" && uid !== "admin" && uid !== "9999" && uname !== "admin";
          })
        );
      }
      if (resQueues.ok) setQueues(await resQueues.json());
      if (resRingGroups && resRingGroups.ok) setRingGroups(await resRingGroups.json());
      if (resEmergAlerts && resEmergAlerts.ok) {
        const eaArr = await resEmergAlerts.json();
        if (Array.isArray(eaArr)) setEmergencyAlerts(eaArr);
      }
      if (resCallFlows.ok) setCallFlows(await resCallFlows.json());
      if (resGroups.ok) setSubscriberGroups(await resGroups.json());
      if (resAnnouncements && resAnnouncements.ok) {
        const rawAnn = await resAnnouncements.json();
        const annArr = Array.isArray(rawAnn) ? rawAnn : (rawAnn?.announcements || []);
        setAnnouncements(annArr.filter(a => String(a?.type || "").toLowerCase() !== "moh"));
      }
      if (resAiAgents && resAiAgents.ok) {
        const rawAg = await resAiAgents.json();
        setAiAgents(Array.isArray(rawAg) ? rawAg : (rawAg?.agents || []));
      }
      if (resWorkHours && resWorkHours.ok) {
        setWorkHoursSummary(await resWorkHours.json());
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

  const handleOpenModal = (rule = null) => {
    setSimOpen(false);
    setSimResult(null);
    setSimDid("");
    setSimDateTime("");

    if (rule) {
      setSelectedRule(rule);
      const rawDestType = String(rule.destination_type || "").trim();
      let initialDestId = rule.destination_id || "";
      if (rawDestType === "user" && !initialDestId && Array.isArray(rule.allowed_users) && rule.allowed_users.length > 0) {
        initialDestId = rule.allowed_users[0];
      }
      const extRaw = rule.extension_match || {};
      const tcRaw = rule.time_condition || {};
      const csRaw = tcRaw.custom_schedule || {};
      setFormData({
        id: rule.id,
        name: rule.name || "",
        trunk_ids: rule.trunk_ids || [],
        allowed_users: [],
        destination_type: initialDestId ? rawDestType : "",
        destination_id: initialDestId,
        did_match_mode: rule.did_match_mode || "all",
        did_patterns: rule.did_patterns || [],
        extension_match: {
          ...DEFAULT_EXTENSION_MATCH,
          ...extRaw,
          allowed_extensions: Array.isArray(extRaw.allowed_extensions) ? extRaw.allowed_extensions : [],
          allowed_group_ids: Array.isArray(extRaw.allowed_group_ids) ? extRaw.allowed_group_ids : [],
          explicit_mappings: Array.isArray(extRaw.explicit_mappings) ? extRaw.explicit_mappings : []
        },
        sync_outbound_caller_id: Boolean(rule.sync_outbound_caller_id),
        ring_profile: String(rule.ring_profile || ""),
        time_condition: {
          ...DEFAULT_TIME_CONDITION,
          ...tcRaw,
          custom_schedule: (() => {
            const ds = buildCustomDaySchedules(csRaw);
            const enabledDays = WEEK_DAYS_SHORT.filter((d) => ds[d.code]?.enabled).map((d) => d.code);
            const firstEn = enabledDays.length > 0 ? ds[enabledDays[0]] : null;
            return {
              ...DEFAULT_TIME_CONDITION.custom_schedule,
              ...csRaw,
              days: enabledDays,
              start_time: firstEn?.start || csRaw.start_time || "09:00",
              end_time: firstEn?.end || csRaw.end_time || "18:00",
              day_schedules: ds
            };
          })(),
          lunch_route: { ...DEFAULT_TIME_CONDITION.lunch_route, ...(tcRaw.lunch_route || {}) },
          after_hours_route: { ...DEFAULT_TIME_CONDITION.after_hours_route, ...(tcRaw.after_hours_route || {}) },
          holiday_route: { ...DEFAULT_TIME_CONDITION.holiday_route, ...(tcRaw.holiday_route || {}) }
        },
        missed_call_policy: {
          ...DEFAULT_MISSED_CALL_POLICY,
          ...(rule.missed_call_policy || {})
        }
      });
    } else {
      setSelectedRule(null);
      setFormData(buildEmptyForm());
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

  const patchExtensionMatch = (fields) => {
    setFormData(prev => ({
      ...prev,
      extension_match: { ...prev.extension_match, ...fields }
    }));
  };

  const patchTimeCondition = (fields) => {
    setFormData(prev => ({
      ...prev,
      time_condition: { ...prev.time_condition, ...fields }
    }));
  };

  const patchMissedCallPolicy = (fields) => {
    setFormData(prev => ({
      ...prev,
      missed_call_policy: { ...(prev.missed_call_policy || DEFAULT_MISSED_CALL_POLICY), ...fields }
    }));
  };

  const patchCustomSchedule = (fields) => {
    setFormData(prev => ({
      ...prev,
      time_condition: {
        ...prev.time_condition,
        custom_schedule: { ...prev.time_condition.custom_schedule, ...fields }
      }
    }));
  };

  const applyCustomDaySchedules = (nextDaySchedules) => {
    const enabledDays = WEEK_DAYS_SHORT.filter((d) => nextDaySchedules[d.code]?.enabled).map((d) => d.code);
    const firstEn = enabledDays.length > 0 ? nextDaySchedules[enabledDays[0]] : null;
    patchCustomSchedule({
      day_schedules: nextDaySchedules,
      days: enabledDays,
      ...(firstEn ? { start_time: firstEn.start, end_time: firstEn.end } : {})
    });
  };

  const updateCustomDaySchedule = (dayCode, patch) => {
    const cur = buildCustomDaySchedules(formData.time_condition.custom_schedule);
    const next = {
      ...cur,
      [dayCode]: {
        ...cur[dayCode],
        ...patch
      }
    };
    applyCustomDaySchedules(next);
  };

  // Compute live preview of DID <-> Extension pairs & outbound CallerID sync count
  const outboundSyncPreview = useMemo(() => {
    const mode = formData.did_match_mode;
    const isConcrete = (s) => {
      const str = String(s || "").trim();
      return Boolean(str) && !/[*xX]/.test(str) && str.replace(/\D/g, "").length >= 4;
    };

    if (mode === "specific") {
      const isSingleUser =
        formData.destination_type === "user" &&
        Boolean(formData.destination_id) &&
        !String(formData.destination_id).startsWith("group_");
      if (!isSingleUser) return { eligible: false, items: [], reason: "" };
      const concreteDid = (formData.did_patterns || []).find(isConcrete) || "";
      const usr = users.find(u => String(u.id) === String(formData.destination_id) || String(u.extension) === String(formData.destination_id));
      if (!concreteDid || !usr) {
        return { eligible: true, items: [], reason: "Çıkış numarasının eşitlenmesi için geçerli bir DID numarası girin." };
      }
      return {
        eligible: true,
        items: [{ extension: usr.extension, full_name: usr.full_name, did: concreteDid }],
        reason: ""
      };
    }

    if (mode === "extension") {
      const em = formData.extension_match || {};
      if (em.strategy === "mapping") {
        const items = [];
        (em.explicit_mappings || []).forEach(m => {
          if (!isConcrete(m.did) || !m.extension) return;
          const usr = users.find(u => String(u.extension) === String(m.extension) || String(u.id) === String(m.extension));
          if (usr) {
            items.push({ extension: usr.extension, full_name: usr.full_name, did: m.did.trim() });
          }
        });
        return {
          eligible: true,
          items,
          reason: items.length === 0 ? "Eşleştirme tablosuna en az bir geçerli DID ve dahili ekleyin." : ""
        };
      }

      // Suffix strategy
      const prefix = String(em.did_prefix || "").trim();
      const digitCount = Math.max(2, Math.min(8, parseInt(em.digit_count, 10) || 4));
      const offset = parseInt(em.offset, 10) || 0;

      // Resolve scope
      let allowedSet = null;
      if (em.scope === "selected") {
        allowedSet = new Set((em.allowed_extensions || []).map(String));
        (em.allowed_group_ids || []).forEach(gid => {
          const grp = subscriberGroups.find(g => String(g.id) === String(gid));
          if (grp) {
            getGroupMemberUserIds(grp, users).forEach(uid => {
              const u = users.find(x => String(x.id) === String(uid));
              if (u?.extension) allowedSet.add(String(u.extension));
            });
          }
        });
      }

      if (!prefix || !prefix.replace(/\D/g, "")) {
        return {
          eligible: true,
          items: [],
          reason: "Otomatik Sonek modunda çıkış numarasını eşitlemek için DID Ön Eki girin (örn: 90212555)."
        };
      }

      const items = [];
      users.forEach(u => {
        const extStr = String(u.extension || "").trim();
        if (!/^\d+$/.test(extStr)) return;
        if (allowedSet && !allowedSet.has(extStr)) return;
        let suffixStr = "";
        if (offset !== 0) {
          const rawNum = parseInt(extStr, 10) - offset;
          if (rawNum < 0) return;
          suffixStr = String(rawNum).padStart(digitCount, "0");
        } else {
          if (extStr.length > digitCount) return;
          suffixStr = extStr.padStart(digitCount, "0");
        }
        items.push({ extension: extStr, full_name: u.full_name, did: `${prefix}${suffixStr}` });
      });

      return {
        eligible: true,
        items,
        reason: items.length === 0 ? "Seçili kapsam ve hane sayısına uyan aktif dahili bulunamadı." : ""
      };
    }

    return { eligible: false, items: [], reason: "" };
  }, [formData, users, subscriberGroups]);

  // Suffix preview (even when prefix is empty, show how last N digits map)
  const suffixSamplePreview = useMemo(() => {
    if (formData.did_match_mode !== "extension" || formData.extension_match?.strategy !== "suffix") return [];
    const em = formData.extension_match;
    const prefix = String(em.did_prefix || "").trim() || "90212555";
    const digitCount = Math.max(2, Math.min(8, parseInt(em.digit_count, 10) || 4));
    const offset = parseInt(em.offset, 10) || 0;

    let allowedSet = null;
    if (em.scope === "selected") {
      allowedSet = new Set((em.allowed_extensions || []).map(String));
      (em.allowed_group_ids || []).forEach(gid => {
        const grp = subscriberGroups.find(g => String(g.id) === String(gid));
        if (grp) {
          getGroupMemberUserIds(grp, users).forEach(uid => {
            const u = users.find(x => String(x.id) === String(uid));
            if (u?.extension) allowedSet.add(String(u.extension));
          });
        }
      });
    }

    const out = [];
    for (const u of users) {
      const extStr = String(u.extension || "").trim();
      if (!/^\d+$/.test(extStr)) continue;
      if (allowedSet && !allowedSet.has(extStr)) continue;
      let suffixStr = "";
      if (offset !== 0) {
        const rawNum = parseInt(extStr, 10) - offset;
        if (rawNum < 0) continue;
        suffixStr = String(rawNum).padStart(digitCount, "0");
      } else {
        if (extStr.length > digitCount) continue;
        suffixStr = extStr.padStart(digitCount, "0");
      }
      out.push({ did: `${prefix}${suffixStr}`, ext: extStr, name: u.full_name });
      if (out.length >= 5) break;
    }
    return out;
  }, [formData.did_match_mode, formData.extension_match, users, subscriberGroups]);

  const handleRunSimulation = async () => {
    if (!simDid.trim()) return;
    setSimLoading(true);
    setSimResult(null);
    try {
      const protocol = window.location.protocol === "https:" ? "https:" : "http:";
      const res = await fetch(`${protocol}//${apiHost}/api/settings/inbound_rules/simulate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rule: formData,
          did: simDid.trim(),
          test_datetime: simDateTime || ""
        })
      });
      if (res.ok) {
        setSimResult(await res.json());
      }
    } catch (err) {
      console.error("Kural simülasyon hatası:", err);
    } finally {
      setSimLoading(false);
    }
  };

  const handleSave = async () => {
    const isExtMode = formData.did_match_mode === "extension";
    const normalizedDestId = isExtMode ? "" : String(formData.destination_id || "").trim();
    const normalizedDestType = isExtMode ? "" : (normalizedDestId ? String(formData.destination_type || "").trim() : "");
    const payload = {
      id: selectedRule ? selectedRule.id : null,
      ...formData,
      destination_type: normalizedDestType,
      destination_id: normalizedDestId,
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
        setRules(data.inbound_rules || []);
        const syncedCnt = Number(data.synced_users_count || 0);
        setSuccessMsg(
          syncedCnt > 0
            ? `Kural başarıyla kaydedildi ve ${syncedCnt} kullanıcının dış arama çıkış numarası (DID) güncellendi.`
            : "Kural başarıyla kaydedildi."
        );
        setTimeout(() => setSuccessMsg(""), 4500);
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
        setRules(data.inbound_rules || []);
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
      let destTypeLabel = "";
      if (rule.did_match_mode === "extension") {
        const em = rule.extension_match || {};
        destTypeLabel = "Dahili Eşleştirme";
        destName =
          em.strategy === "mapping"
            ? `1:1 Liste (${(em.explicit_mappings || []).length} kayıt)`
            : `Son ${em.digit_count || 4} Hane${em.did_prefix ? ` (${em.did_prefix}...)` : ""}`;
      } else if (!rule.destination_type || (!rule.destination_id && !(rule.destination_type === "user" && Array.isArray(rule.allowed_users) && rule.allowed_users.length > 0))) {
        destTypeLabel = "";
        destName = "";
      } else if (rule.destination_type === "user") {
        destTypeLabel = "Kullanıcı / Abone Grubu";
        if (String(rule.destination_id || "").startsWith("group_")) {
          const gid = String(rule.destination_id).replace("group_", "");
          const grp = subscriberGroups.find(g => String(g.id) === gid);
          destName = grp ? `[Abone Grubu: ${grp.name}]` : String(rule.destination_id || "");
        } else {
          const u = users.find(x => String(x.id) === String(rule.destination_id));
          destName = u ? u.full_name : String(rule.destination_id || "");
        }
      } else if (rule.destination_type === "ring_group") {
        destTypeLabel = "Çalma Grubu";
        const rg = ringGroups.find(x => String(x.id) === String(rule.destination_id) || String(x.extension) === String(rule.destination_id));
        destName = rg ? rg.name : String(rule.destination_id || "");
      } else if (rule.destination_type === "emergency_alert") {
        destTypeLabel = "Acil Durum Bildirim Merkezi";
        const ea = emergencyAlerts.find(x => String(x.id) === String(rule.destination_id) || String(x.extension) === String(rule.destination_id));
        destName = ea ? ea.name : String(rule.destination_id || "");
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

      const tc = rule.time_condition || {};
      const tcLabel = tc.enabled
        ? tc.source === "custom"
          ? formatCustomScheduleSummary(tc.custom_schedule).tooltip
          : "Merkezi Mesai"
        : "Kapalı";

      return {
        "Kural Adı": rule.name || "",
        "Dış Hatlar": trunkNames,
        "Hedef Türü": destTypeLabel,
        "Hedef": destName,
        "DID Eşleşme Modu": rule.did_match_mode || "all",
        "DID Desenleri": Array.isArray(rule.did_patterns) ? rule.did_patterns.join(", ") : "",
        "Çıkış DID Eşitle": rule.sync_outbound_caller_id ? "Evet" : "Hayır",
        "Zaman Koşulu": tcLabel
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
    reader.onload = async () => {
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
          const destRaw = String(row["Hedef"] || "").trim();
          let destination_type = "";
          if (!typeRaw || !destRaw || typeRaw === "seçiniz" || typeRaw === "seciniz" || typeRaw.includes("seçilmedi") || typeRaw.includes("secilmedi") || typeRaw.includes("dahili eşleştirme")) {
            destination_type = "";
          } else if (typeRaw.includes("kuyruk") || typeRaw === "queue") destination_type = "queue";
          else if (typeRaw.includes("çalma") || typeRaw.includes("calma") || typeRaw === "ring_group") destination_type = "ring_group";
          else if (typeRaw.includes("acil") || typeRaw === "emergency_alert") destination_type = "emergency_alert";
          else if (typeRaw.includes("akış") || typeRaw.includes("akis") || typeRaw === "call_flow") destination_type = "call_flow";
          else if (typeRaw.includes("trunk") || typeRaw.includes("santral") || typeRaw.includes("hat")) destination_type = "trunk";
          else destination_type = "user";

          let destination_id = destination_type ? destRaw : "";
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
          const syncVal = String(row["Çıkış DID Eşitle"] || "").trim().toLowerCase();
          const sync_outbound_caller_id = ["evet", "yes", "true", "1"].includes(syncVal);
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
              did_patterns,
              sync_outbound_caller_id
            })
          });
        }

        setSuccessMsg("Kurallar Excel'den başarıyla içe aktarıldı.");
        setTimeout(() => setSuccessMsg(""), 3500);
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

  const filteredRules = rules.filter(r =>
    r.name && r.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const whCfg = workHoursSummary?.work_hours || {};
  const whLive = workHoursSummary?.live_status || {};

  return (
    <div className="space-y-6 w-full">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2">
            <PhoneIncoming size={20} className={text} />
            Gelen Arama Kuralları
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Dış hatlardan gelen çağrıların DID, dahili eşleştirme ve mesai/öğle arası zaman koşullarına göre yönlendirilme kuralları.
          </p>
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
            templateKey="inbound_rules"
            isImporting={loading}
            onImportFile={(file) => handleImportExcel({ target: { files: [file] } })}
          />

          <button
            type="button"
            onClick={handleExportExcel}
            className="p-2 text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-xl transition-all h-8 w-8 flex items-center justify-center shrink-0 border border-transparent hover:border-blue-200 dark:hover:border-blue-800/50"
            title="Excel'e Dışa Aktar (Export)"
          >
            <Download size={16} />
          </button>

          <button
            type="button"
            onClick={() => guardQuota(() => handleOpenModal(), { currentCount: rules.length })}
            className={`rounded-xl h-8 w-8 flex items-center justify-center shrink-0 ${bg} ${hover} text-white transition-all shadow-sm`}
            title="Yeni Kural Ekle"
          >
            <Plus size={16} />
          </button>
        </div>
      </div>

      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-medium flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
          <CheckCircle size={14} /> {successMsg}
        </div>
      )}

      {/* Rules List */}
      {loading ? (
        <div className="flex justify-center p-8">
          <div className={`animate-spin rounded-full h-8 w-8 border-b-2 ${border}`}></div>
        </div>
      ) : filteredRules.length === 0 ? (
        <div className="text-center p-12 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <div className={`w-16 h-16 rounded-full ${lightBg} ${text} flex items-center justify-center mx-auto mb-4`}>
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
                  <th className="py-3 px-4 text-xs font-bold text-slate-500 dark:text-slate-400">Eşleştirme &amp; Hedef</th>
                  <th className="py-3 px-4 text-xs font-bold text-slate-500 dark:text-slate-400">Zaman Koşulu</th>
                  <th className="py-3 px-4 text-right text-xs font-bold text-slate-500 dark:text-slate-400">İşlemler</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {(() => {
                  const safeInPage = Math.min(listPage, Math.max(1, Math.ceil(filteredRules.length / listPageSize)));
                  const pagedRules = filteredRules.slice((safeInPage - 1) * listPageSize, safeInPage * listPageSize);
                  return pagedRules.map(rule => {
                    const trunkIds = rule.trunk_ids || [];
                    const assignedTrunks = trunkIds.map(id => trunks.find(t => t.id === id)).filter(Boolean);

                    const isExtMode = rule.did_match_mode === "extension";
                    const em = rule.extension_match || {};
                    const tc = rule.time_condition || {};
                    const hasLegacyUserDest = rule.destination_type === "user" && Array.isArray(rule.allowed_users) && rule.allowed_users.length > 0;
                    const hasAssignedDest = isExtMode || Boolean(rule.destination_type && (rule.destination_id || hasLegacyUserDest));

                    let destName = "Hedef Seçilmedi";
                    if (isExtMode) {
                      if (em.strategy === "mapping") {
                        const cnt = (em.explicit_mappings || []).length;
                        destName = `1:1 Dahili Eşleştirme (${cnt} kayıt)`;
                      } else {
                        const pfx = em.did_prefix ? `${em.did_prefix} + ` : "";
                        destName = `Dahili Sonek (${pfx}Son ${em.digit_count || 4} Hane)`;
                      }
                    } else if (!hasAssignedDest) {
                      destName = "Hedef Seçilmedi";
                    } else if (rule.destination_type === "user") {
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
                    } else if (rule.destination_type === "emergency_alert") {
                      const ea = emergencyAlerts.find(x => String(x.id) === String(rule.destination_id) || String(x.extension) === String(rule.destination_id));
                      destName = ea ? `Acil Durum Bildirimi: ${ea.name} (${ea.extension})` : `Acil Durum Bildirimi (${rule.destination_id})`;
                    } else if (rule.destination_type === "call_flow") {
                      const cf = callFlows.find(x => x.id === rule.destination_id);
                      destName = cf ? `Akış: ${cf.name}` : "Akış (Silinmiş)";
                    } else if (rule.destination_type === "trunk") {
                      const trk = trunks.find(x => String(x.id) === String(rule.destination_id) || x.trunk_name === rule.destination_id);
                      destName = trk ? `SIP Trunk (Şeffaf): ${trk.trunk_name || trk.host}` : "SIP Trunk (Silinmiş)";
                    } else {
                      destName = "Bilinmeyen Hedef";
                    }

                    return (
                      <tr key={rule.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex flex-col gap-1">
                            <span className="text-sm font-bold text-slate-800 dark:text-slate-200">{rule.name}</span>
                            {rule.sync_outbound_caller_id && (
                              <span className="inline-flex items-center gap-1 w-fit px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-500/20">
                                <PhoneOutgoing size={10} /> Çıkış DID Eşitli
                              </span>
                            )}
                            {(rule.missed_call_policy?.after_hours_enabled || rule.missed_call_policy?.ivr_abandon_enabled) && (
                              <div className="flex flex-wrap items-center gap-1 mt-0.5">
                                {rule.missed_call_policy?.after_hours_enabled && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-violet-50 dark:bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-200/70 dark:border-violet-500/20">
                                    <PhoneMissed size={10} /> Mesai Dışı Kayıp{rule.missed_call_policy?.after_hours_mode === "dtmf_confirm" ? ` (${rule.missed_call_policy?.after_hours_dtmf_digit || "1"}'e Bas)` : ""}
                                  </span>
                                )}
                                {rule.missed_call_policy?.ivr_abandon_enabled && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-500/20">
                                    <PhoneMissed size={10} /> IVR Terk ≥{rule.missed_call_policy?.ivr_abandon_min_seconds ?? 5}sn
                                  </span>
                                )}
                              </div>
                            )}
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
                          <div className="flex flex-col gap-0.5">
                            <span className={hasAssignedDest ? "text-xs font-semibold text-slate-700 dark:text-slate-200" : "text-xs italic text-slate-400 dark:text-slate-500"}>
                              {destName}
                            </span>
                            {rule.did_match_mode === "specific" && Array.isArray(rule.did_patterns) && rule.did_patterns.length > 0 && (
                              <span className="text-[10px] font-mono text-slate-400">
                                DID: {rule.did_patterns.slice(0, 2).join(", ")}{rule.did_patterns.length > 2 ? ` +${rule.did_patterns.length - 2}` : ""}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          {tc.enabled ? (() => {
                            const csSummary = tc.source === "custom" ? formatCustomScheduleSummary(tc.custom_schedule) : null;
                            return (
                              <span
                                title={csSummary ? csSummary.tooltip : "Merkezi Sistem Mesai Saatleri"}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200/70 dark:border-amber-500/20"
                              >
                                <Clock size={11} />
                                {tc.source === "custom" ? csSummary.short : "Merkezi Mesai"}
                                {(tc.lunch_behavior === "separate" || tc.custom_schedule?.lunch_enabled) && " + Öğle"}
                              </span>
                            );
                          })() : (
                            <span className="text-[11px] text-slate-400">7/24 Açık</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenModal(rule)}
                              className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors"
                              title="Düzenle"
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              type="button"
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
                  });
                })()}
              </tbody>
            </table>
          </div>
          <TablePagination
            currentPage={Math.min(listPage, Math.max(1, Math.ceil(filteredRules.length / listPageSize)))}
            totalItems={filteredRules.length}
            pageSize={listPageSize}
            onPageChange={setListPage}
            onPageSizeChange={(sz) => {
              setListPageSize(sz);
              setListPage(1);
            }}
            pageSizeOptions={[10, 25, 50, 100]}
            itemLabel="kural"
          />
        </div>
      )}

      {/* Edit/Add Modal */}
      {showModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-5xl overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-800 dark:text-white flex items-center gap-2">
                <PhoneIncoming size={18} className={text} />
                {selectedRule ? "Kuralı Düzenle" : "Yeni Kural Ekle"}
              </h3>
              <button
                type="button"
                onClick={handleCloseModal}
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-8 bg-slate-50/30 dark:bg-slate-950/20">

              {/* 1. Genel Section */}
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

              {/* 2. Dış Hat Section */}
              <div className="space-y-4">
                <DualListBox
                  title="Dış Hat"
                  availableItems={trunks}
                  selectedIds={formData.trunk_ids}
                  onChangeSelectedIds={(newIds) => setFormData(prev => ({ ...prev, trunk_ids: newIds }))}
                  columns={["İsim", "Trunk Tipi"]}
                  bg={bg}
                  hover={hover}
                  text={text}
                  border={border}
                  lightBg={lightBg}
                  renderRow={(item) => (
                    <>
                      <td className="p-2 text-slate-800 dark:text-slate-200 font-medium">{item.trunk_name || item.host}</td>
                      <td className="p-2 text-slate-500">{item.trunk_type === "register" ? "Register Trunk" : "Peer Trunk"}</td>
                    </>
                  )}
                />
              </div>

              {/* 3. DID Modeli & Dahili Eşleştirme Section */}
              <div className="space-y-4">
                <h4 className="text-sm font-bold text-slate-800 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-2">
                  DID Modeli &amp; Eşleştirme
                </h4>
                <div className="bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 p-3 rounded-xl text-[11px] font-medium leading-relaxed">
                  Buraya girilen numara biçimi, Trunk sağlayıcısının gönderdiği DID biçimiyle tutarlı olmalıdır. Blok DID hatlarında tek tek kural açmak yerine <strong>Dahili Numaraya Göre Eşleştir</strong> modunu kullanabilirsiniz.
                </div>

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
                    <option value="all">Tüm DID&apos;leri Al</option>
                    <option value="specific">DID Gir</option>
                    <option value="extension">Dahili Numaraya Göre Eşleştir (DID → Dahili)</option>
                  </select>
                </div>

                {/* Specific DID Patterns */}
                {formData.did_match_mode === "specific" && (
                  <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-sm">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50/80 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700">
                        <tr>
                          <th className="p-3 font-semibold text-slate-600 dark:text-slate-300">DID Numarası / Model</th>
                          <th className="p-3 font-semibold text-slate-600 dark:text-slate-300 text-center w-24">İşlemler</th>
                        </tr>
                      </thead>
                      <tbody>
                        {formData.did_patterns.length === 0 ? (
                          <tr>
                            <td colSpan="2" className="p-8 text-center text-slate-400 dark:text-slate-500 bg-white dark:bg-slate-900">
                              <div className="flex flex-col items-center justify-center opacity-60">
                                <Inbox size={28} className="mb-2 text-slate-300 dark:text-slate-600" />
                                <span className="font-medium text-xs">Veri Yok</span>
                              </div>
                            </td>
                          </tr>
                        ) : (
                          formData.did_patterns.map((pattern, idx) => (
                            <tr key={idx} className="border-b border-slate-100 dark:border-slate-800 last:border-0 bg-white dark:bg-slate-900">
                              <td className="p-3">
                                <input
                                  type="text"
                                  value={pattern}
                                  onChange={(e) => {
                                    const newPatterns = [...formData.did_patterns];
                                    newPatterns[idx] = e.target.value;
                                    setFormData(prev => ({ ...prev, did_patterns: newPatterns }));
                                  }}
                                  placeholder="Örn: 908503607390"
                                  className={`w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white`}
                                />
                              </td>
                              <td className="p-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const newPatterns = formData.did_patterns.filter((_, i) => i !== idx);
                                    setFormData(prev => ({ ...prev, did_patterns: newPatterns }));
                                  }}
                                  className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg transition-colors"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                    <div className="p-3 bg-slate-50/80 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 flex justify-center">
                      <button
                        type="button"
                        onClick={() => setFormData(prev => ({ ...prev, did_patterns: [...prev.did_patterns, ""] }))}
                        className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-primary transition-colors py-1.5 px-3 rounded-lg hover:bg-white dark:hover:bg-slate-700 shadow-sm"
                      >
                        <Plus size={14} /> DID Ekle
                      </button>
                    </div>
                  </div>
                )}

                {/* Extension Match Config */}
                {formData.did_match_mode === "extension" && (
                  <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
                    {/* Strategy Segmented Toggle */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => patchExtensionMatch({ strategy: "suffix" })}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          formData.extension_match.strategy === "suffix"
                            ? `${lightBg} ${borderLight} ${text}`
                            : "bg-slate-50/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        <div className="text-xs font-bold">Otomatik Sonek / DID Bloğu</div>
                        <div className="text-[11px] opacity-80 mt-0.5">
                          DID&apos;nin son N hanesini aktif dahili numarayla otomatik eşleştirir (örn: 90212555<strong>1004</strong> → <strong>1004</strong>).
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => patchExtensionMatch({ strategy: "mapping" })}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          formData.extension_match.strategy === "mapping"
                            ? `${lightBg} ${borderLight} ${text}`
                            : "bg-slate-50/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        <div className="text-xs font-bold">Özel 1:1 DID ↔ Dahili Listesi</div>
                        <div className="text-[11px] opacity-80 mt-0.5">
                          Son hanesi örtüşmeyen DID numaralarını tek kural içinde dahiliye birebir bağlar.
                        </div>
                      </button>
                    </div>

                    {/* Suffix Strategy Controls */}
                    {formData.extension_match.strategy === "suffix" && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                              DID Ön Eki (Opsiyonel)
                            </label>
                            <input
                              type="text"
                              value={formData.extension_match.did_prefix}
                              onChange={(e) => patchExtensionMatch({ did_prefix: e.target.value })}
                              placeholder="Örn: 90212555"
                              className={`w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white`}
                            />
                            <p className="text-[10px] text-slate-400 mt-1">Boş bırakılırsa tüm gelen DID&apos;lerde son haneler kontrol edilir.</p>
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                              Eşleşecek Son Hane Sayısı
                            </label>
                            <select
                              value={formData.extension_match.digit_count}
                              onChange={(e) => patchExtensionMatch({ digit_count: parseInt(e.target.value, 10) || 4 })}
                              className={`w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white`}
                            >
                              <option value={3}>Son 3 Hane (örn: 100)</option>
                              <option value={4}>Son 4 Hane (örn: 1000)</option>
                              <option value={5}>Son 5 Hane (örn: 10000)</option>
                              <option value={6}>Son 6 Hane</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                              Dahili Ofseti (Varsayılan: 0)
                            </label>
                            <input
                              type="number"
                              value={formData.extension_match.offset}
                              onChange={(e) => patchExtensionMatch({ offset: parseInt(e.target.value, 10) || 0 })}
                              placeholder="0"
                              className={`w-full text-xs px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white`}
                            />
                            <p className="text-[10px] text-slate-400 mt-1">Örn: +1000 girilirse DID sonu 0004 → 1004 olur.</p>
                          </div>
                        </div>

                        {/* Scope Filter */}
                        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                              <Users size={14} className={text} /> Dahili Kapsamı
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => patchExtensionMatch({ scope: "all" })}
                                className={`px-3 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                                  formData.extension_match.scope === "all"
                                    ? `${bg} text-white ${border}`
                                    : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                                }`}
                              >
                                Tüm Aktif Dahililer ({users.length})
                              </button>
                              <button
                                type="button"
                                onClick={() => patchExtensionMatch({ scope: "selected" })}
                                className={`px-3 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                                  formData.extension_match.scope === "selected"
                                    ? `${bg} text-white ${border}`
                                    : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                                }`}
                              >
                                Seçili Dahili / Abone Grubu
                              </button>
                            </div>
                          </div>

                          {formData.extension_match.scope === "selected" && (
                            <div className="space-y-3 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                              {subscriberGroups.length > 0 && (
                                <div>
                                  <div className="text-[11px] font-bold text-slate-500 mb-1.5">Abone Grupları</div>
                                  <div className="flex flex-wrap gap-1.5">
                                    {subscriberGroups.map(g => {
                                      const gid = String(g.id);
                                      const active = (formData.extension_match.allowed_group_ids || []).includes(gid);
                                      return (
                                        <button
                                          key={gid}
                                          type="button"
                                          onClick={() => {
                                            const prev = formData.extension_match.allowed_group_ids || [];
                                            patchExtensionMatch({
                                              allowed_group_ids: active ? prev.filter(x => x !== gid) : [...prev, gid]
                                            });
                                          }}
                                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                                            active
                                              ? `${lightBg} ${text} ${borderLight}`
                                              : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                                          }`}
                                        >
                                          {g.name} ({getGroupMemberUserIds(g, users).length})
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                              <div>
                                <div className="text-[11px] font-bold text-slate-500 mb-1.5">Kullanıcılar (Dahililer)</div>
                                <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                                  {users.map(u => {
                                    const ext = String(u.extension);
                                    const active = (formData.extension_match.allowed_extensions || []).includes(ext);
                                    return (
                                      <button
                                        key={u.id}
                                        type="button"
                                        onClick={() => {
                                          const prev = formData.extension_match.allowed_extensions || [];
                                          patchExtensionMatch({
                                            allowed_extensions: active ? prev.filter(x => x !== ext) : [...prev, ext]
                                          });
                                        }}
                                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                                          active
                                            ? `${lightBg} ${text} ${borderLight}`
                                            : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                                        }`}
                                      >
                                        {ext} — {u.full_name}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Live Suffix Mapping Preview */}
                        {suffixSamplePreview.length > 0 && (
                          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                              Örnek Eşleşme Önizlemesi {!formData.extension_match.did_prefix && "(Örnek Önek: 90212555)"}
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {suffixSamplePreview.map(item => (
                                <span key={item.ext} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-700 dark:text-slate-200">
                                  <span>{item.did}</span>
                                  <span className="text-slate-400">→</span>
                                  <span className={`font-sans font-bold ${text}`}>{item.ext} ({item.name})</span>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Fallback Destination */}
                        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                          <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                            Eşleşmeyen / Bulunamayan Dahili Yedeği (Fallback — Opsiyonel)
                          </div>
                          <p className="text-[11px] text-slate-500">
                            DID ön eki uyuşup son haneler aktif bir dahiliyle eşleşmezse çağrının yönleneceği yedek hedef.
                          </p>
                          <DestinationSelectorFields
                            destType={formData.extension_match.fallback_destination_type}
                            destId={formData.extension_match.fallback_destination_id}
                            onChangeType={(val) => patchExtensionMatch({ fallback_destination_type: val, fallback_destination_id: "" })}
                            onChangeId={(val) => patchExtensionMatch({ fallback_destination_id: val })}
                            users={users}
                            subscriberGroups={subscriberGroups}
                            ringGroups={ringGroups}
                            queues={queues}
                            emergencyAlerts={emergencyAlerts}
                            callFlows={callFlows}
                            aiAgents={aiAgents}
                            trunks={trunks}
                            hasQueuesLicense={hasQueuesLicense}
                            includeHangup={true}
                            includeAiAgent={true}
                            getGroupMemberUserIds={getGroupMemberUserIds}
                            ring={ring}
                          />
                        </div>
                      </div>
                    )}

                    {/* 1:1 Explicit Mapping Table */}
                    {formData.extension_match.strategy === "mapping" && (
                      <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-sm">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50/80 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700">
                            <tr>
                              <th className="p-3 font-semibold text-slate-600 dark:text-slate-300">Gelen DID Numarası</th>
                              <th className="p-3 font-semibold text-slate-600 dark:text-slate-300">Hedef Kullanıcı (Dahili)</th>
                              <th className="p-3 font-semibold text-slate-600 dark:text-slate-300 text-center w-20">Sil</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(formData.extension_match.explicit_mappings || []).length === 0 ? (
                              <tr>
                                <td colSpan="3" className="p-8 text-center text-slate-400 bg-white dark:bg-slate-900">
                                  Henüz DID ↔ Dahili eşleştirmesi eklenmedi.
                                </td>
                              </tr>
                            ) : (
                              (formData.extension_match.explicit_mappings || []).map((mp, idx) => (
                                <tr key={idx} className="border-b border-slate-100 dark:border-slate-800 last:border-0 bg-white dark:bg-slate-900">
                                  <td className="p-2.5">
                                    <input
                                      type="text"
                                      value={mp.did || ""}
                                      onChange={(e) => {
                                        const arr = [...formData.extension_match.explicit_mappings];
                                        arr[idx] = { ...arr[idx], did: e.target.value };
                                        patchExtensionMatch({ explicit_mappings: arr });
                                      }}
                                      placeholder="Örn: 908503607391"
                                      className={`w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white`}
                                    />
                                  </td>
                                  <td className="p-2.5">
                                    <select
                                      value={mp.extension || ""}
                                      onChange={(e) => {
                                        const arr = [...formData.extension_match.explicit_mappings];
                                        arr[idx] = { ...arr[idx], extension: e.target.value };
                                        patchExtensionMatch({ explicit_mappings: arr });
                                      }}
                                      className={`w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white`}
                                    >
                                      <option value="">Kullanıcı / Dahili Seçiniz...</option>
                                      {users.map(u => (
                                        <option key={u.id} value={u.extension}>
                                          {u.extension} — {u.full_name}
                                        </option>
                                      ))}
                                    </select>
                                  </td>
                                  <td className="p-2.5 text-center">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const arr = formData.extension_match.explicit_mappings.filter((_, i) => i !== idx);
                                        patchExtensionMatch({ explicit_mappings: arr });
                                      }}
                                      className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg transition-colors"
                                    >
                                      <Trash2 size={15} />
                                    </button>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                        <div className="p-3 bg-slate-50/80 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 flex justify-center">
                          <button
                            type="button"
                            onClick={() =>
                              patchExtensionMatch({
                                explicit_mappings: [...(formData.extension_match.explicit_mappings || []), { did: "", extension: "" }]
                              })
                            }
                            className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-primary transition-colors py-1.5 px-3 rounded-lg hover:bg-white dark:hover:bg-slate-700 shadow-sm"
                          >
                            <Plus size={14} /> Eşleştirme Ekle
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 4. Varsayılan Hedef Section (Hidden in extension mode since extension IS the target) */}
              {formData.did_match_mode !== "extension" && (
                <div className="space-y-4">
                  <h4 className="text-sm font-bold text-slate-800 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-2">
                    Varsayılan Hedef
                  </h4>
                  <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                    <DestinationSelectorFields
                      destType={formData.destination_type}
                      destId={formData.destination_id}
                      onChangeType={(val) => setFormData(prev => ({ ...prev, destination_type: val, destination_id: "" }))}
                      onChangeId={(val) => setFormData(prev => ({ ...prev, destination_id: val }))}
                      users={users}
                      subscriberGroups={subscriberGroups}
                      ringGroups={ringGroups}
                      queues={queues}
                      emergencyAlerts={emergencyAlerts}
                      callFlows={callFlows}
                      aiAgents={aiAgents}
                      trunks={trunks}
                      hasQueuesLicense={hasQueuesLicense}
                      includeTrunk={true}
                      getGroupMemberUserIds={getGroupMemberUserIds}
                      ring={ring}
                    />
                  </div>
                </div>
              )}

              {/* 4.5 Outbound CallerID (DID) Auto-Sync Toggle */}
              {outboundSyncPreview.eligible && (
                <div className={`p-4 rounded-2xl border transition-all ${
                  formData.sync_outbound_caller_id
                    ? `${borderLight} ${lightBg}`
                    : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                }`}>
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        formData.sync_outbound_caller_id ? `${bg} text-white` : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                      }`}>
                        <PhoneOutgoing size={17} />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-800 dark:text-white">
                          Kullanıcının Çıkış Numarasını (DID) Otomatik Eşitle
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                          Açık olduğunda, bu kural kaydedilirken eşleşen kullanıcıların içindeki <strong>Dış Aramada Görünecek Numara</strong> alanına aynı DID numarası otomatik yazılır.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, sync_outbound_caller_id: !prev.sync_outbound_caller_id }))}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 cursor-pointer ${
                        formData.sync_outbound_caller_id ? bg : "bg-slate-300 dark:bg-slate-700"
                      }`}
                      title="Çıkış Numarasını Eşitle"
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-sm ${
                          formData.sync_outbound_caller_id ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>

                  {formData.sync_outbound_caller_id && (
                    <div className="mt-3 pt-3 border-t border-slate-200/70 dark:border-slate-700/60">
                      {outboundSyncPreview.items.length > 0 ? (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                            Kaydedildiğinde {outboundSyncPreview.items.length} kullanıcının dış arama çıkış numarası güncellenecek:
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {outboundSyncPreview.items.slice(0, 6).map(it => (
                              <span key={it.extension} className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-700 dark:text-slate-200">
                                {it.full_name} ({it.extension}) → <span className="font-mono">{it.did}</span>
                              </span>
                            ))}
                            {outboundSyncPreview.items.length > 6 && (
                              <span className="px-2 py-0.5 rounded-lg bg-white/70 dark:bg-slate-900/70 text-[10px] font-bold text-slate-500">
                                +{outboundSyncPreview.items.length - 6} kullanıcı daha
                              </span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                          <AlertTriangle size={13} />
                          <span>{outboundSyncPreview.reason}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* 4.5 Zil Sesi Profili (Distinctive Ringtone / Alert-Info) */}
              <div className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-slate-800 dark:text-white">
                    Zil Sesi Profili (Distinctive Ring / Alert-Info)
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Bu gelen arama kuralıyla eşleşen çağrılar için telefonların çalacağı özel zil profilini seçin (Örn. VIP Müşteri Hattı).
                  </p>
                </div>
                <select
                  name="ring_profile"
                  value={formData.ring_profile || ""}
                  onChange={handleChange}
                  className={`sm:w-56 px-3 py-2 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white focus:outline-none focus:ring-2 ${ring} shrink-0`}
                >
                  <option value="">Otomatik (Dış Hat / VIP)</option>
                  <option value="external">Dış Hat / Standart</option>
                  <option value="vip">VIP / Öncelikli Çağrı</option>
                  <option value="urgent">Acil / Kapı İnterkomu</option>
                  <option value="queue">Kuyruk / Çağrı Merkezi</option>
                  <option value="internal">İç Hat / Kısa Çalma</option>
                </select>
              </div>

              {/* 5. Zaman Koşulu Section */}
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                  <h4 className="text-sm font-bold text-slate-800 dark:text-white flex items-center gap-2">
                    <Clock size={16} className={text} />
                    Zaman Koşulu (Mesai Dışı / Öğle Arası / Tatil)
                  </h4>
                  <button
                    type="button"
                    onClick={() => patchTimeCondition({ enabled: !formData.time_condition.enabled })}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                      formData.time_condition.enabled ? bg : "bg-slate-300 dark:bg-slate-700"
                    }`}
                    title="Zaman Koşulunu Aç/Kapat"
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-sm ${
                        formData.time_condition.enabled ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                {!formData.time_condition.enabled ? (
                  <p className="text-xs text-slate-500">
                    Zaman koşulu kapalı. Çağrılar 7/24 doğrudan kural hedefine yönlenir. Mesai dışında veya öğle arasında dahili çalmadan anons okutmak için zaman koşulunu aktif edin.
                  </p>
                ) : (
                  <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
                    {/* Schedule Source */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => patchTimeCondition({ source: "system_work_hours" })}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          formData.time_condition.source === "system_work_hours"
                            ? `${lightBg} ${borderLight} ${text}`
                            : "bg-slate-50/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        <div className="text-xs font-bold flex items-center gap-1.5">
                          <Calendar size={13} /> Merkezi Sistem Mesai Saatleri
                        </div>
                        <div className="text-[11px] opacity-80 mt-0.5">
                          Ayarlar &gt; Mesai Saatleri (haftalık plan, öğle arası ve resmi tatiller) otomatik uygulanır.
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => patchTimeCondition({ source: "custom" })}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          formData.time_condition.source === "custom"
                            ? `${lightBg} ${borderLight} ${text}`
                            : "bg-slate-50/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        <div className="text-xs font-bold flex items-center gap-1.5">
                          <Clock size={13} /> Kurala Özel Saat &amp; Öğle Arası
                        </div>
                        <div className="text-[11px] opacity-80 mt-0.5">
                          Yalnızca bu kurala/dahiliye özel çalışma günleri, saat aralığı ve öğle arası tanımlayın.
                        </div>
                      </button>
                    </div>

                    {/* System Work Hours Live Summary */}
                    {formData.time_condition.source === "system_work_hours" && (
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="space-y-0.5">
                          <div className="font-bold text-slate-700 dark:text-slate-200">
                            Anlık Merkezi Durum:{" "}
                            <span className={whLive.is_open ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}>
                              {whLive.reason || "Merkezi Mesai Aktif"}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Öğle Arası: {whCfg.lunch_break_enabled ? `${whCfg.lunch_start || "12:30"} - ${whCfg.lunch_end || "13:30"}` : "Kapalı"} •
                            Resmi Tatil Sayısı: {(whCfg.holidays || []).filter(h => h.active !== false).length}
                          </div>
                        </div>
                        <span className="text-[10px] font-semibold px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-500">
                          VIP dahil tüm aramalar anonsa yönlenir
                        </span>
                      </div>
                    )}

                    {/* Custom Schedule Controls — Gün Bazlı Haftalık Plan */}
                    {formData.time_condition.source === "custom" && (() => {
                      const daySched = buildCustomDaySchedules(formData.time_condition.custom_schedule);
                      return (
                        <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                                Haftalık Çalışma Saatleri (Gün Bazlı)
                              </label>
                              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                                Her gün için ayrı başlangıç ve bitiş saati tanımlayabilir, çalışılmayan günleri kapatabilirsiniz.
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  const next = {};
                                  WEEK_DAYS_SHORT.forEach((d) => {
                                    next[d.code] = { enabled: !d.isWeekend, start: "09:00", end: d.code === "Sat" ? "13:00" : "18:00" };
                                  });
                                  applyCustomDaySchedules(next);
                                }}
                                className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400 transition-colors cursor-pointer"
                              >
                                Hafta İçi 09:00-18:00
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const next = {};
                                  WEEK_DAYS_SHORT.forEach((d) => {
                                    if (d.code === "Sat") next[d.code] = { enabled: true, start: "09:00", end: "13:00" };
                                    else if (d.code === "Sun") next[d.code] = { enabled: false, start: "09:00", end: "18:00" };
                                    else next[d.code] = { enabled: true, start: "09:00", end: "18:00" };
                                  });
                                  applyCustomDaySchedules(next);
                                }}
                                className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400 transition-colors cursor-pointer"
                              >
                                Cmt Yarım Gün
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const mon = daySched.Mon || { start: "09:00", end: "18:00" };
                                  const next = { ...daySched };
                                  ["Mon", "Tue", "Wed", "Thu", "Fri"].forEach((code) => {
                                    next[code] = { ...next[code], enabled: true, start: mon.start, end: mon.end };
                                  });
                                  applyCustomDaySchedules(next);
                                }}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold ${lightBg} ${text} border ${border} hover:opacity-90 transition-opacity cursor-pointer`}
                                title="Pazartesi saatlerini Salı-Cuma günlerine kopyala"
                              >
                                Pzt&apos;yi Hafta İçine Uygula
                              </button>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            {WEEK_DAYS_SHORT.map((d) => {
                              const cfg = daySched[d.code] || { enabled: false, start: "09:00", end: "18:00" };
                              const isOpen = Boolean(cfg.enabled);
                              return (
                                <div
                                  key={d.code}
                                  className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-3 py-2 rounded-xl border transition-all ${
                                    isOpen
                                      ? "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700/80"
                                      : "bg-slate-100/60 dark:bg-slate-900/30 border-slate-200/60 dark:border-slate-800/70 opacity-75"
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-[140px]">
                                    <button
                                      type="button"
                                      onClick={() => updateCustomDaySchedule(d.code, { enabled: !isOpen })}
                                      className={`w-11 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer shrink-0 ${
                                        isOpen
                                          ? `${bg} text-white ${border}`
                                          : "bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                                      }`}
                                    >
                                      {d.label}
                                    </button>
                                    <span className={`text-xs font-bold ${isOpen ? "text-slate-800 dark:text-white" : "text-slate-400 dark:text-slate-500"}`}>
                                      {d.fullLabel}
                                    </span>
                                  </div>

                                  {isOpen ? (
                                    <div className="flex items-center gap-2 flex-1 justify-end">
                                      <input
                                        type="time"
                                        aria-label={`${d.fullLabel} başlangıç saati`}
                                        value={cfg.start || "09:00"}
                                        onChange={(e) => updateCustomDaySchedule(d.code, { start: e.target.value })}
                                        className={`w-32 text-xs font-mono font-semibold px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white`}
                                      />
                                      <span className="text-xs font-bold text-slate-400">—</span>
                                      <input
                                        type="time"
                                        aria-label={`${d.fullLabel} bitiş saati`}
                                        value={cfg.end || "18:00"}
                                        onChange={(e) => updateCustomDaySchedule(d.code, { end: e.target.value })}
                                        className={`w-32 text-xs font-mono font-semibold px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white`}
                                      />
                                    </div>
                                  ) : (
                                    <div className="flex-1 text-right">
                                      <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[10px] font-bold bg-slate-200/70 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                                        Kapalı (Mesai Dışı)
                                      </span>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          <div className="flex flex-wrap items-center gap-6 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(formData.time_condition.custom_schedule.lunch_enabled)}
                                onChange={(e) => patchCustomSchedule({ lunch_enabled: e.target.checked })}
                                className="w-4 h-4 rounded border-slate-300"
                              />
                              <Coffee size={13} className={text} />
                              Öğle Arası Uygula
                            </label>

                            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(formData.time_condition.check_system_holidays)}
                                onChange={(e) => patchTimeCondition({ check_system_holidays: e.target.checked })}
                                className="w-4 h-4 rounded border-slate-300"
                              />
                              <Calendar size={13} className={text} />
                              Sistem Resmi Tatillerini Kontrol Et
                            </label>
                          </div>

                          {formData.time_condition.custom_schedule.lunch_enabled && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div>
                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                  Öğle Arası Başlangıç
                                </label>
                                <input
                                  type="time"
                                  value={formData.time_condition.custom_schedule.lunch_start}
                                  onChange={(e) => patchCustomSchedule({ lunch_start: e.target.value })}
                                  className={`w-full text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white`}
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                  Öğle Arası Bitiş
                                </label>
                                <input
                                  type="time"
                                  value={formData.time_condition.custom_schedule.lunch_end}
                                  onChange={(e) => patchCustomSchedule({ lunch_end: e.target.value })}
                                  className={`w-full text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white`}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* After-Hours Route */}
                    <TimeRouteEditor
                      title="Mesai Dışı Davranışı"
                      route={formData.time_condition.after_hours_route}
                      onChangeRoute={(r) => patchTimeCondition({ after_hours_route: r })}
                      announcements={announcements}
                      users={users}
                      subscriberGroups={subscriberGroups}
                      ringGroups={ringGroups}
                      queues={queues}
                      emergencyAlerts={emergencyAlerts}
                      callFlows={callFlows}
                      aiAgents={aiAgents}
                      trunks={trunks}
                      hasQueuesLicense={hasQueuesLicense}
                      getGroupMemberUserIds={getGroupMemberUserIds}
                      ring={ring}
                      bg={bg}
                      text={text}
                      lightBg={lightBg}
                      borderLight={borderLight}
                    />

                    {/* Lunch Behavior */}
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                          <Coffee size={14} className={text} /> Öğle Arası Davranışı
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => patchTimeCondition({ lunch_behavior: "same_as_after_hours" })}
                            className={`px-3 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                              formData.time_condition.lunch_behavior === "same_as_after_hours"
                                ? `${bg} text-white ${border}`
                                : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                            }`}
                          >
                            Mesai Dışı ile Aynı
                          </button>
                          <button
                            type="button"
                            onClick={() => patchTimeCondition({ lunch_behavior: "separate" })}
                            className={`px-3 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                              formData.time_condition.lunch_behavior === "separate"
                                ? `${bg} text-white ${border}`
                                : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                            }`}
                          >
                            Ayrı Öğle Arası Anonsu / Hedefi
                          </button>
                        </div>
                      </div>

                      {formData.time_condition.lunch_behavior === "separate" && (
                        <TimeRouteEditor
                          route={formData.time_condition.lunch_route}
                          onChangeRoute={(r) => patchTimeCondition({ lunch_route: r })}
                          announcements={announcements}
                          users={users}
                          subscriberGroups={subscriberGroups}
                          ringGroups={ringGroups}
                          queues={queues}
                          emergencyAlerts={emergencyAlerts}
                          callFlows={callFlows}
                          aiAgents={aiAgents}
                          trunks={trunks}
                          hasQueuesLicense={hasQueuesLicense}
                          getGroupMemberUserIds={getGroupMemberUserIds}
                          ring={ring}
                          bg={bg}
                          text={text}
                          lightBg={lightBg}
                          borderLight={borderLight}
                        />
                      )}
                    </div>

                    {/* Holiday Behavior */}
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                          <Calendar size={14} className={text} /> Resmi Tatil Davranışı
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => patchTimeCondition({ holiday_behavior: "same_as_after_hours" })}
                            className={`px-3 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                              formData.time_condition.holiday_behavior === "same_as_after_hours"
                                ? `${bg} text-white ${border}`
                                : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                            }`}
                          >
                            Mesai Dışı ile Aynı
                          </button>
                          <button
                            type="button"
                            onClick={() => patchTimeCondition({ holiday_behavior: "separate" })}
                            className={`px-3 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                              formData.time_condition.holiday_behavior === "separate"
                                ? `${bg} text-white ${border}`
                                : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                            }`}
                          >
                            Ayrı Tatil Anonsu / Hedefi
                          </button>
                        </div>
                      </div>

                      {formData.time_condition.holiday_behavior === "separate" && (
                        <TimeRouteEditor
                          route={formData.time_condition.holiday_route}
                          onChangeRoute={(r) => patchTimeCondition({ holiday_route: r })}
                          announcements={announcements}
                          users={users}
                          subscriberGroups={subscriberGroups}
                          ringGroups={ringGroups}
                          queues={queues}
                          emergencyAlerts={emergencyAlerts}
                          callFlows={callFlows}
                          aiAgents={aiAgents}
                          trunks={trunks}
                          hasQueuesLicense={hasQueuesLicense}
                          getGroupMemberUserIds={getGroupMemberUserIds}
                          ring={ring}
                          bg={bg}
                          text={text}
                          lightBg={lightBg}
                          borderLight={borderLight}
                        />
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Kayıp Çağrı & Geri Dönüş Havuzu Politikası (Mesai Dışı + Anons/IVR Terk) */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 overflow-hidden">
                <div className="p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex items-center gap-2.5">
                  <div className={`w-8 h-8 rounded-xl ${lightBg} ${text} flex items-center justify-center shrink-0`}>
                    <PhoneMissed size={16} />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-800 dark:text-white">
                      Kayıp Çağrı &amp; Geri Dönüş Havuzu (Web Telefon)
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Mesai dışında veya anons/IVR sırasında kapatan müşterileri temsilcilerin Kayıp Çağrı sekmesine otomatik aktarın.
                    </p>
                  </div>
                </div>

                <div className="p-4 space-y-4">
                  {/* 1. Mesai Dışı / Tatil Kayıp Çağrı Aktarımı */}
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h5 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                          Mesai Dışı / Tatil Arayanlarını Kayıp Çağrı Listesine Ekle
                        </h5>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Zaman koşulunda anons dinleyip kapanan çağrılar sabah temsilcilerin ekranında <span className="font-bold">MESAİ DIŞI</span> rozetiyle görünür.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => patchMissedCallPolicy({ after_hours_enabled: !formData.missed_call_policy?.after_hours_enabled })}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer shrink-0 ${
                          formData.missed_call_policy?.after_hours_enabled ? bg : "bg-slate-300 dark:bg-slate-700"
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                            formData.missed_call_policy?.after_hours_enabled ? "translate-x-6" : "translate-x-1"
                          }`}
                        />
                      </button>
                    </div>

                    {formData.missed_call_policy?.after_hours_enabled && (
                      <div className="space-y-3 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                              Hedef Kuyruk Havuzu
                            </label>
                            <select
                              value={formData.missed_call_policy?.after_hours_queue_id || ""}
                              onChange={(e) => patchMissedCallPolicy({ after_hours_queue_id: e.target.value })}
                              className={`w-full text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white`}
                            >
                              <option value="">Tüm Kuyruklar (Genel Havuz)</option>
                              {queues.map((q) => (
                                <option key={q.id || q.extension} value={q.extension || q.id}>
                                  {q.name} ({q.extension})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                              Listeye Ekleme Modu
                            </label>
                            <div className="grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={() => patchMissedCallPolicy({ after_hours_mode: "all" })}
                                className={`px-2.5 py-2 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                                  (formData.missed_call_policy?.after_hours_mode || "all") === "all"
                                    ? `${lightBg} ${text} ${borderLight}`
                                    : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                                }`}
                              >
                                Otomatik (Herkes)
                              </button>
                              <button
                                type="button"
                                onClick={() => patchMissedCallPolicy({ after_hours_mode: "dtmf_confirm" })}
                                className={`px-2.5 py-2 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                                  formData.missed_call_policy?.after_hours_mode === "dtmf_confirm"
                                    ? `${lightBg} ${text} ${borderLight}`
                                    : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                                }`}
                              >
                                Tuşlama Onaylı (1&apos;e Bas)
                              </button>
                            </div>
                          </div>
                        </div>

                        {formData.missed_call_policy?.after_hours_mode === "dtmf_confirm" && (
                          <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3">
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                  Onay Tuşu (DTMF)
                                </label>
                                <select
                                  value={formData.missed_call_policy?.after_hours_dtmf_digit || "1"}
                                  onChange={(e) => patchMissedCallPolicy({ after_hours_dtmf_digit: e.target.value })}
                                  className={`w-full text-xs px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white`}
                                >
                                  {["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "*", "#"].map((d) => (
                                    <option key={d} value={d}>{d} Tuşu</option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                  Tuşlama Bekleme Süresi (sn)
                                </label>
                                <input
                                  type="number"
                                  min={2}
                                  max={15}
                                  value={formData.missed_call_policy?.after_hours_dtmf_timeout_sec ?? 5}
                                  onChange={(e) => patchMissedCallPolicy({ after_hours_dtmf_timeout_sec: Math.max(2, Math.min(15, parseInt(e.target.value, 10) || 5)) })}
                                  className={`w-full text-xs px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white`}
                                />
                              </div>
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                Yönlendirme Anonsu (Mesai Dışı Anonsu Sonrası — Boş Bırakılırsa Sadece Ana Anons Çalar)
                              </label>
                              <input
                                type="text"
                                value={formData.missed_call_policy?.after_hours_dtmf_prompt_tts ?? ""}
                                onChange={(e) => patchMissedCallPolicy({ after_hours_dtmf_prompt_tts: e.target.value })}
                                placeholder="Mesai saatimizde sizi geri aramamızı isterseniz lütfen 1'e basın."
                                className={`w-full text-xs px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white`}
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                Onay Teşekkür Anonsu (Tuşa Basıldığında Okunur)
                              </label>
                              <input
                                type="text"
                                value={formData.missed_call_policy?.after_hours_dtmf_confirm_tts ?? ""}
                                onChange={(e) => patchMissedCallPolicy({ after_hours_dtmf_confirm_tts: e.target.value })}
                                placeholder="Geri arama talebiniz alındı. Mesai saatimizde sizi arayacağız."
                                className={`w-full text-xs px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white`}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* 2. Mesai İçi Anons / IVR Terk Kayıp Çağrı Aktarımı */}
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h5 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                          Anons / IVR Sırasında Kapatanları Kayıp Çağrı Listesine Ekle
                        </h5>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Mesai içinde karşılama anonsu veya IVR menüsü dinlerken tuşlama yapmadan kapatan müşterileri geri kazanın.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => patchMissedCallPolicy({ ivr_abandon_enabled: !formData.missed_call_policy?.ivr_abandon_enabled })}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer shrink-0 ${
                          formData.missed_call_policy?.ivr_abandon_enabled ? bg : "bg-slate-300 dark:bg-slate-700"
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                            formData.missed_call_policy?.ivr_abandon_enabled ? "translate-x-6" : "translate-x-1"
                          }`}
                        />
                      </button>
                    </div>

                    {formData.missed_call_policy?.ivr_abandon_enabled && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                            Hedef Kuyruk Havuzu
                          </label>
                          <select
                            value={formData.missed_call_policy?.ivr_abandon_queue_id || ""}
                            onChange={(e) => patchMissedCallPolicy({ ivr_abandon_queue_id: e.target.value })}
                            className={`w-full text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white`}
                          >
                            <option value="">Tüm Kuyruklar (Genel Havuz)</option>
                            {queues.map((q) => (
                              <option key={q.id || q.extension} value={q.extension || q.id}>
                                {q.name} ({q.extension})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                            Minimum Dinleme Süresi — Kısa Terk Eşiği (sn)
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min={0}
                              max={120}
                              value={formData.missed_call_policy?.ivr_abandon_min_seconds ?? 5}
                              onChange={(e) => patchMissedCallPolicy({ ivr_abandon_min_seconds: Math.max(0, Math.min(120, parseInt(e.target.value, 10) || 0)) })}
                              className={`w-24 text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 ${ring} text-slate-800 dark:text-white font-bold`}
                            />
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                              Bu süreden kısa sürede kapatan yanlış/kısa aramalar filtrelenir (0 = tümünü al).
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

            </div>

            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={handleCloseModal}
                className="px-6 py-2.5 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-all cursor-pointer"
              >
                İptal
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={!formData.name || formData.trunk_ids.length === 0}
                className={`px-6 py-2.5 rounded-xl text-xs font-bold text-white transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed ${bg} ${hover} cursor-pointer`}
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
      <LicenseQuotaModal {...quotaModalProps} />
    </div>
  );
}
