import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Users,
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  Clock,
  RefreshCw,
  ShieldCheck,
  Search,
  X,
  Volume2,
  Palette,
  RotateCcw,
  LayoutGrid,
  List,
  Building2,
  GripVertical,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronRight
} from "lucide-react";
import { useTheme } from "../../../utils/theme";
import { loadCallPanelPrefs } from "../AgentPanel";
import { maskPhoneLast4 } from "../../../utils/contactUtils";
import {
  DEFAULT_STATUS_COLORS,
  DEFAULT_AGENT_CARD_FIELDS,
  AGENT_VIEW_MODES,
  AGENT_GROUP_BY_OPTIONS,
  COLOR_SWATCHES,
  hexToRgba,
  normalizeWallboardLayout,
  resolveEffectiveListColumns
} from "../../dashboard/WallboardPanel";

function buildCardFieldsFromColumns(cols, prevFields = DEFAULT_AGENT_CARD_FIELDS) {
  const next = { ...DEFAULT_AGENT_CARD_FIELDS, ...(prevFields || {}) };
  let hasBreakCols = false;
  let anyBreakEnabled = false;
  (cols || []).forEach((c) => {
    const on = c.enabled !== false;
    if (c.id === "department") next.department = on;
    else if (c.id === "subscriber_group") next.subscriber_group = on;
    else if (c.id === "status") next.status_badge = on;
    else if (c.id === "activity") {
      next.activity_detail = on;
      next.live_duration = on;
    } else if (c.id === "login_shift") next.login_shift = on;
    else if (c.id === "calls") next.call_stats = on;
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
}

function mapDensityToCallPanelViewPrefs(density) {
  if (density === "list") return { viewMode: "list" };
  if (density === "compact") return { viewMode: "box", boxSize: "small" };
  return { viewMode: "box", boxSize: "large" };
}

/**
 * CallPanelAgentsAppearanceSettings:
 * Rendered inside Profile Settings -> "Çağrı Paneli" tab & User Settings -> "Çağrı Paneli" tab.
 * Unified "Temsilci Ekranı Görünüm Düzeni" with full Wallboard parity:
 * - 4 View Modes (Satır / Büyük Kart / Standart / Kompakt)
 * - Status Filter, Grouping (Kapalı / Departman / Abone Grubu / Durum / Mola Durumu), Default Sort
 * - Unified Fields & Reorderable Columns (including per-break columns/badges)
 * - Status & Per-Break Colors
 */
export function CallPanelAgentsAppearanceSettings({
  backendHost = "localhost:8000",
  currentUserId = "admin",
  currentUser = null,
  deferPersist = false,
  draftLayout = null,
  onDraftLayoutChange = null,
  onSyncViewPrefs = null
}) {
  const { bg, text, lightBg, borderLight } = useTheme();
  const effectiveUid = String(
    currentUser?.id ||
      currentUserId ||
      (typeof window !== "undefined" ? sessionStorage.getItem("current_user_id") || localStorage.getItem("current_user_id") : null) ||
      "admin"
  );

  const initialNorm = (() => {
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

  const [agentCardDensity, setAgentCardDensity] = useState(() => initialNorm?.agentCardDensity || "standard");
  const [agentSortBy, setAgentSortBy] = useState(() => initialNorm?.agentSortBy || "status");
  const [agentGroupBy, setAgentGroupBy] = useState(() => initialNorm?.agentGroupBy || "none");
  const [agentStatusFilter, setAgentStatusFilter] = useState(() => initialNorm?.agentStatusFilter || "ALL");
  const [agentCardFields, setAgentCardFields] = useState(() => initialNorm?.agentCardFields || { ...DEFAULT_AGENT_CARD_FIELDS });
  const [agentListColumns, setAgentListColumns] = useState(() => initialNorm?.agentListColumns || null);
  const [statusColors, setStatusColors] = useState(() => initialNorm?.statusColors || { ...DEFAULT_STATUS_COLORS, breakColors: {} });
  const [systemBreaks, setSystemBreaks] = useState([]);
  const [draggedColIdx, setDraggedColIdx] = useState(null);

  const API_BASE = typeof window !== "undefined" ? `${window.location.protocol}//${backendHost}` : "";

  const applyNorm = (norm) => {
    if (!norm) return;
    setAgentCardDensity(norm.agentCardDensity || "standard");
    setAgentSortBy(norm.agentSortBy || "status");
    setAgentGroupBy(norm.agentGroupBy || "none");
    setAgentStatusFilter(norm.agentStatusFilter || "ALL");
    setAgentCardFields(norm.agentCardFields || { ...DEFAULT_AGENT_CARD_FIELDS });
    setAgentListColumns(norm.agentListColumns || null);
    setStatusColors(norm.statusColors || { ...DEFAULT_STATUS_COLORS, breakColors: {} });
  };

  useEffect(() => {
    try {
      if (draftLayout && typeof draftLayout === "object" && Object.keys(draftLayout).length > 0) {
        applyNorm(normalizeWallboardLayout(draftLayout));
      } else {
        const localRaw = typeof window !== "undefined" ? localStorage.getItem(`wallboard_layout_${effectiveUid}`) : null;
        if (localRaw) {
          applyNorm(normalizeWallboardLayout(JSON.parse(localRaw)));
        } else if (currentUser?.wallboard_layout && Object.keys(currentUser.wallboard_layout).length > 0) {
          applyNorm(normalizeWallboardLayout(currentUser.wallboard_layout));
        }
      }
    } catch (e) {}

    fetch(`${API_BASE}/api/settings/breaks`)
      .then((res) => (res.ok ? res.json() : []))
      .then((bData) => {
        const list = Array.isArray(bData) ? bData : bData?.breaks || [];
        setSystemBreaks(list);
      })
      .catch(() => {});

    if (!deferPersist) {
      fetch(`${API_BASE}/api/wallboard/layout?user_id=${encodeURIComponent(effectiveUid)}`, {
        headers: { "X-User-ID": effectiveUid }
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((resData) => {
          if (resData?.layout) {
            const norm = normalizeWallboardLayout(resData.layout);
            applyNorm(norm);
            if (typeof window !== "undefined") {
              localStorage.setItem(`wallboard_layout_${effectiveUid}`, JSON.stringify(norm));
            }
          }
        })
        .catch(() => {});
    }
  }, [effectiveUid, API_BASE, deferPersist]);

  const syncAppearance = (patch = {}) => {
    let existing = {};
    if (draftLayout && typeof draftLayout === "object") {
      existing = { ...draftLayout };
    } else if (currentUser?.wallboard_layout && typeof currentUser.wallboard_layout === "object") {
      existing = { ...currentUser.wallboard_layout };
    } else {
      try {
        const localRaw = typeof window !== "undefined" ? localStorage.getItem(`wallboard_layout_${effectiveUid}`) : null;
        if (localRaw) existing = { ...existing, ...(JSON.parse(localRaw) || {}) };
      } catch (e) {}
    }

    const payload = {
      ...existing,
      agentCardDensity: patch.agentCardDensity ?? agentCardDensity,
      agentSortBy: patch.agentSortBy ?? agentSortBy,
      agentGroupBy: patch.agentGroupBy ?? agentGroupBy,
      agentStatusFilter: patch.agentStatusFilter ?? agentStatusFilter,
      agentCardFields: patch.agentCardFields ?? agentCardFields,
      agentListColumns: "agentListColumns" in patch ? patch.agentListColumns : agentListColumns,
      statusColors: patch.statusColors ?? statusColors
    };

    if (patch.agentCardDensity && typeof onSyncViewPrefs === "function") {
      onSyncViewPrefs(mapDensityToCallPanelViewPrefs(patch.agentCardDensity));
    }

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

  const effectiveCols = resolveEffectiveListColumns(agentListColumns, systemBreaks);

  const persistUnifiedColumns = (nextCols) => {
    const compactCols = nextCols.map((c) => ({ id: c.id, enabled: c.enabled !== false }));
    const syncedFields = buildCardFieldsFromColumns(nextCols, agentCardFields);
    setAgentListColumns(compactCols);
    setAgentCardFields(syncedFields);
    syncAppearance({ agentListColumns: compactCols, agentCardFields: syncedFields });
  };

  const toggleUnifiedColumn = (colId) => {
    const next = effectiveCols.map((c) => (c.id === colId ? { ...c, enabled: !c.enabled } : c));
    persistUnifiedColumns(next);
  };

  const moveUnifiedColumn = (index, direction) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= effectiveCols.length) return;
    const updated = [...effectiveCols];
    const [moved] = updated.splice(index, 1);
    updated.splice(targetIdx, 0, moved);
    persistUnifiedColumns(updated);
  };

  const handleColumnDrop = (targetIdx) => {
    if (draggedColIdx === null || draggedColIdx === targetIdx) {
      setDraggedColIdx(null);
      return;
    }
    const updated = [...effectiveCols];
    const [moved] = updated.splice(draggedColIdx, 1);
    updated.splice(targetIdx, 0, moved);
    setDraggedColIdx(null);
    persistUnifiedColumns(updated);
  };

  const activeDensityLabel = AGENT_VIEW_MODES.find((m) => m.id === agentCardDensity)?.label || "Standart";

  return (
    <div className="p-4 bg-slate-50/70 dark:bg-slate-950/40 border border-slate-200/80 dark:border-slate-800 rounded-2xl space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Palette size={15} className={text} />
          <div>
            <h5 className="text-xs font-extrabold text-slate-800 dark:text-white uppercase tracking-wider">
              Temsilci Ekranı Görünüm Düzeni
            </h5>
            <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
              Temsilciler sekmesinin görünüm modunu, gruplama/sıralama tercihlerini, sütun/alan görünürlüğünü ve durum renklerini Canlı İzleme Paneli ile uyumlu şekilde özelleştirin.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${lightBg} ${text} border ${borderLight}`}>
            {activeDensityLabel}
          </span>
          <button
            type="button"
            onClick={() => {
              const resetColors = { ...DEFAULT_STATUS_COLORS, breakColors: {} };
              const defaultCols = resolveEffectiveListColumns(null, systemBreaks);
              const defaultFields = buildCardFieldsFromColumns(defaultCols, DEFAULT_AGENT_CARD_FIELDS);
              setAgentCardDensity("standard");
              setAgentSortBy("status");
              setAgentGroupBy("none");
              setAgentStatusFilter("ALL");
              setAgentListColumns(null);
              setAgentCardFields(defaultFields);
              setStatusColors(resetColors);
              syncAppearance({
                agentCardDensity: "standard",
                agentSortBy: "status",
                agentGroupBy: "none",
                agentStatusFilter: "ALL",
                agentListColumns: null,
                agentCardFields: defaultFields,
                statusColors: resetColors
              });
            }}
            className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer shrink-0"
          >
            <RotateCcw size={11} />
            <span>Varsayılana Sıfırla</span>
          </button>
        </div>
      </div>

      {/* Balanced 2-Column Top Grid: View & Grouping | Filter & Sort */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-stretch">
        {/* Left: View Mode & Grouping */}
        <div className="p-3.5 rounded-2xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 space-y-3">
          <div className="space-y-1.5">
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide">
              Kart Boyutu / Görünüm Modu
            </label>
            <div className="grid grid-cols-2 gap-2">
              {AGENT_VIEW_MODES.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  title={d.desc}
                  onClick={() => {
                    setAgentCardDensity(d.id);
                    syncAppearance({ agentCardDensity: d.id });
                  }}
                  className={`py-2 px-2.5 rounded-xl text-[10px] font-extrabold border flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    agentCardDensity === d.id
                      ? `${bg} text-white border-transparent shadow-sm`
                      : "bg-slate-50/70 dark:bg-slate-950/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300"
                  }`}
                >
                  {d.id === "list" ? <List size={12} className="shrink-0" /> : <LayoutGrid size={12} className="shrink-0" />}
                  <span className="whitespace-nowrap">{d.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5 pt-2 border-t border-slate-200/60 dark:border-slate-800/80">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide">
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
                      syncAppearance({ agentGroupBy: gOpt.id });
                    }}
                    className={`py-1.5 px-2 rounded-xl text-[10px] font-extrabold border cursor-pointer transition-all ${
                      isSelected
                        ? gOpt.id === "none"
                          ? "bg-slate-700 text-white border-transparent shadow-sm"
                          : `${bg} text-white border-transparent shadow-sm`
                        : "bg-slate-50/70 dark:bg-slate-950/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300"
                    }`}
                  >
                    {gOpt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Status Filter & Default Sort */}
        <div className="p-3.5 rounded-2xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 space-y-3">
          <div className="space-y-1.5">
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide">
              Varsayılan Temsilci Durum Filtresi
            </label>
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
                    syncAppearance({ agentStatusFilter: st.id });
                  }}
                  className={`py-2 px-2 rounded-xl text-[10px] font-extrabold border cursor-pointer transition-all ${
                    agentStatusFilter === st.id
                      ? `${bg} text-white border-transparent shadow-sm`
                      : "bg-slate-50/70 dark:bg-slate-950/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5 pt-2 border-t border-slate-200/60 dark:border-slate-800/80">
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide">
              Varsayılan Temsilci Sıralaması
            </label>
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
                    syncAppearance({ agentSortBy: s.id });
                  }}
                  className={`py-1.5 px-2 rounded-xl text-[10px] font-extrabold border cursor-pointer transition-all ${
                    agentSortBy === s.id
                      ? `${lightBg} ${text} ${borderLight}`
                      : "bg-slate-50/70 dark:bg-slate-950/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Unified Fields & Reorderable Columns (Applies to BOTH List & Card Views) */}
      <div className="p-3.5 rounded-2xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h6 className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 uppercase">
              Gösterilecek Bilgiler &amp; Sütun Sıralaması (Satır &amp; Kutucuk)
            </h6>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
              Hem satır (liste) hem de kutucuk görünümlerinde gösterilecek alanları ve mola türlerini tek yerden açıp kapatın; sürükleyerek veya oklarla sıralayın.
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => {
                const allEnabled = effectiveCols.map((c) => ({ ...c, enabled: true }));
                persistUnifiedColumns(allEnabled);
              }}
              className="px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Tümünü Aç
            </button>
            <button
              type="button"
              onClick={() => {
                const minimalIds = new Set(["agent", "status", "activity", "actions"]);
                const minimalCols = effectiveCols.map((c) => ({
                  ...c,
                  enabled: minimalIds.has(c.id)
                }));
                persistUnifiedColumns(minimalCols);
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
                syncAppearance({ agentListColumns: null, agentCardFields: defaultFields });
              }}
              className="px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw size={10} />
              <span>Varsayılan Sıra</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {effectiveCols.map((col, idx) => {
            const bcMap = statusColors?.breakColors || {};
            const breakHex = col.isBreak
              ? ((col.breakId && bcMap[col.breakId]) ||
                (col.breakName && bcMap[col.breakName]) ||
                col.breakColor ||
                statusColors?.break ||
                DEFAULT_STATUS_COLORS.break)
              : "";

            return (
              <div
                key={col.id}
                draggable
                onDragStart={() => setDraggedColIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleColumnDrop(idx)}
                className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing transition-all ${
                  col.enabled
                    ? "bg-slate-50/70 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 shadow-xs"
                    : "bg-slate-100/40 dark:bg-slate-950/30 border-slate-200/50 dark:border-slate-800/50 opacity-60"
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
                    onClick={() => moveUnifiedColumn(idx, -1)}
                    className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 disabled:opacity-30 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                    title="Öne / Sola Taşı"
                  >
                    <ArrowLeft size={11} />
                  </button>
                  <button
                    type="button"
                    disabled={idx === effectiveCols.length - 1}
                    onClick={() => moveUnifiedColumn(idx, 1)}
                    className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 disabled:opacity-30 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                    title="Arkaya / Sağa Taşı"
                  >
                    <ArrowRight size={11} />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleUnifiedColumn(col.id)}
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

      {/* Durum Kutucuğu Renkleri */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
        {[
          {
            key: "available",
            title: "Login / Müsait",
            subtitle: "Çağrı Bekleyen",
            badge: "MÜSAİT",
            defaultHex: DEFAULT_STATUS_COLORS.available
          },
          {
            key: "busy",
            title: "Meşgul / Çağrıda",
            subtitle: "Aktif Görüşmede",
            badge: "MEŞGUL",
            defaultHex: DEFAULT_STATUS_COLORS.busy
          },
          {
            key: "break",
            title: "Molada (Genel)",
            subtitle: "Varsayılan Mola",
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
              className="p-3 rounded-2xl border space-y-2.5 transition-all"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    style={{ backgroundColor: currentHex }}
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                  />
                  <div className="truncate">
                    <p className="text-[11px] font-extrabold text-slate-800 dark:text-white truncate">{item.title}</p>
                    <p className="text-[9px] font-bold text-slate-500 dark:text-slate-400 truncate">{item.subtitle}</p>
                  </div>
                </div>
                <span
                  style={{
                    backgroundColor: hexToRgba(currentHex, 0.18),
                    borderColor: hexToRgba(currentHex, 0.5),
                    color: currentHex
                  }}
                  className="px-1.5 py-0.5 rounded-lg border text-[8px] font-extrabold uppercase shrink-0"
                >
                  {item.badge}
                </span>
              </div>

              <div className="flex items-center justify-between gap-1.5 pt-1.5 border-t border-slate-200/50 dark:border-slate-800/50">
                <div className="flex flex-wrap items-center gap-1">
                  {COLOR_SWATCHES.slice(0, 7).map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      title={sw.label}
                      onClick={() => {
                        const next = { ...statusColors, [item.key]: sw.hex };
                        setStatusColors(next);
                        syncAppearance({ statusColors: next });
                      }}
                      style={{ backgroundColor: sw.hex }}
                      className={`w-3.5 h-3.5 rounded-full border transition-transform ${
                        currentHex.toLowerCase() === sw.hex.toLowerCase()
                          ? "scale-125 ring-2 ring-slate-800 dark:ring-white border-white"
                          : "border-black/10 hover:scale-110"
                      }`}
                    />
                  ))}
                </div>

                <label
                  title={`Renk Paletinden Özel Renk Seç (${currentHex})`}
                  className="relative inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-primary/60 cursor-pointer shrink-0 shadow-sm transition-all"
                >
                  <Palette size={11} className={text} />
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                    style={{ backgroundColor: currentHex }}
                  />
                  <span className="text-[8px] font-extrabold text-slate-700 dark:text-slate-200">
                    Palet
                  </span>
                  <input
                    type="color"
                    value={currentHex}
                    onChange={(e) => {
                      const next = { ...statusColors, [item.key]: e.target.value };
                      setStatusColors(next);
                      syncAppearance({ statusColors: next });
                    }}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </label>
              </div>
            </div>
          );
        })}
      </div>

      {/* Mola Türlerine Özel Renkler */}
      {systemBreaks.length > 0 && (
        <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800 space-y-2">
          <span className="text-[10px] font-extrabold text-slate-600 dark:text-slate-300 uppercase tracking-wider block">
            Mola Türlerine Özel Renkler
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                syncAppearance({ statusColors: next });
              };

              return (
                <div
                  key={b.id || b.name}
                  style={{
                    backgroundColor: hexToRgba(effectiveHex, 0.08),
                    borderColor: hexToRgba(effectiveHex, 0.45)
                  }}
                  className="p-2.5 rounded-xl border flex items-center justify-between gap-2"
                >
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
                    {COLOR_SWATCHES.slice(0, 6).map((sw) => (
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
                    <label
                      title={`${b.name} için renk paletinden özel renk seç (${effectiveHex})`}
                      className="relative inline-flex items-center gap-1 px-2 py-0.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-primary/60 cursor-pointer shrink-0 shadow-sm transition-all"
                    >
                      <Palette size={11} className={text} />
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                        style={{ backgroundColor: effectiveHex }}
                      />
                      <span className="text-[8px] font-extrabold text-slate-700 dark:text-slate-200">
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
        </div>
      )}
    </div>
  );
}

function mapWallboardStatusFilterToPeer(filterVal) {
  if (filterVal === "Müsait") return "available";
  if (filterVal === "Görüşmede") return "busy";
  if (filterVal === "Molada") return "break";
  return "all";
}

export default function AgentQueuePeersTab({ backendHost, currentUser, callPanelPerms, panelPrefs }) {
  const { bg, hover, text, border, lightBg, borderLight } = useTheme();
  const canSeeStatus = callPanelPerms ? callPanelPerms.agentsCanSeeStatus !== false : true;
  const canSeeDuration = callPanelPerms ? callPanelPerms.agentsCanSeeDuration !== false : true;
  const canSeeCallCounts = callPanelPerms ? callPanelPerms.agentsCanSeeCallCounts !== false : true;
  const canSeeLoginLogout = callPanelPerms ? callPanelPerms.agentsCanSeeLoginLogout !== false : true;

  const [data, setData] = useState({ queues: [], agents: [] });
  const [systemBreaks, setSystemBreaks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedQueueId, setSelectedQueueId] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const [nowMs, setNowMs] = useState(() => Date.now());
  const myUserId = currentUser?.id ? String(currentUser.id) : "";
  const myExtension = currentUser?.extension ? String(currentUser.extension) : "";
  const effectiveUid = String(
    myUserId ||
      (typeof window !== "undefined" ? sessionStorage.getItem("current_user_id") || localStorage.getItem("current_user_id") : null) ||
      "admin"
  );

  const initialWbNorm = useMemo(() => {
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
  }, [effectiveUid, currentUser?.wallboard_layout]);

  const [localPrefs, setLocalPrefs] = useState(() => panelPrefs || loadCallPanelPrefs(currentUser));
  const [statusColors, setStatusColors] = useState(() => initialWbNorm?.statusColors || { ...DEFAULT_STATUS_COLORS, breakColors: {} });
  const [agentCardDensity, setAgentCardDensity] = useState(() => initialWbNorm?.agentCardDensity || "");
  const [agentSortBy, setAgentSortBy] = useState(() => initialWbNorm?.agentSortBy || "status");
  const [agentGroupBy, setAgentGroupBy] = useState(() => initialWbNorm?.agentGroupBy || "none");
  const [statusFilter, setStatusFilter] = useState(() => mapWallboardStatusFilterToPeer(initialWbNorm?.agentStatusFilter));
  const [agentCardFields, setAgentCardFields] = useState(() => initialWbNorm?.agentCardFields || { ...DEFAULT_AGENT_CARD_FIELDS });
  const [agentListColumns, setAgentListColumns] = useState(() => initialWbNorm?.agentListColumns || null);

  const host = backendHost || (typeof window !== "undefined" ? window.location.host : "localhost:8000");
  const API_BASE = `${typeof window !== "undefined" ? window.location.protocol : "http:"}//${host}`;

  useEffect(() => {
    if (panelPrefs) {
      setLocalPrefs(panelPrefs);
    } else {
      setLocalPrefs(loadCallPanelPrefs(currentUser));
    }
  }, [panelPrefs, currentUser]);

  const applyPeerNorm = (norm) => {
    if (!norm) return;
    setStatusColors(norm.statusColors || { ...DEFAULT_STATUS_COLORS, breakColors: {} });
    setAgentCardDensity(norm.agentCardDensity || "standard");
    setAgentSortBy(norm.agentSortBy || "status");
    setAgentGroupBy(norm.agentGroupBy || "none");
    setStatusFilter(mapWallboardStatusFilterToPeer(norm.agentStatusFilter));
    setAgentCardFields(norm.agentCardFields || { ...DEFAULT_AGENT_CARD_FIELDS });
    setAgentListColumns(norm.agentListColumns || null);
  };

  useEffect(() => {
    try {
      const localRaw = typeof window !== "undefined" ? localStorage.getItem(`wallboard_layout_${effectiveUid}`) : null;
      if (localRaw) {
        applyPeerNorm(normalizeWallboardLayout(JSON.parse(localRaw)));
      } else if (currentUser?.wallboard_layout && Object.keys(currentUser.wallboard_layout).length > 0) {
        applyPeerNorm(normalizeWallboardLayout(currentUser.wallboard_layout));
      }
    } catch (e) {}

    fetch(`${API_BASE}/api/settings/breaks`)
      .then((res) => (res.ok ? res.json() : []))
      .then((bData) => {
        const list = Array.isArray(bData) ? bData : bData?.breaks || [];
        setSystemBreaks(list);
      })
      .catch(() => {});

    fetch(`${API_BASE}/api/wallboard/layout?user_id=${encodeURIComponent(effectiveUid)}`, {
      headers: { "X-User-ID": effectiveUid }
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((resData) => {
        if (resData?.layout) {
          const norm = normalizeWallboardLayout(resData.layout);
          applyPeerNorm(norm);
          if (typeof window !== "undefined") {
            localStorage.setItem(`wallboard_layout_${effectiveUid}`, JSON.stringify(norm));
          }
        }
      })
      .catch(() => {});

    const handleLayoutUpdated = (e) => {
      if (e?.detail) {
        applyPeerNorm(normalizeWallboardLayout(e.detail));
      }
    };
    window.addEventListener("wallboard-layout-updated", handleLayoutUpdated);
    return () => window.removeEventListener("wallboard-layout-updated", handleLayoutUpdated);
  }, [effectiveUid, API_BASE]);

  // Resolve effective density: prefer unified Wallboard layout density, fall back to legacy callPanelPrefs
  const resolvedDensity = (() => {
    if (["list", "detailed", "standard", "compact"].includes(agentCardDensity)) {
      return agentCardDensity;
    }
    if (localPrefs?.viewMode === "box") {
      return localPrefs?.boxSize === "small" ? "compact" : "standard";
    }
    return "list";
  })();

  const isListMode = resolvedDensity === "list";
  const isCompactMode = resolvedDensity === "compact";
  const isDetailedMode = resolvedDensity === "detailed";

  const lastFetchedAtRef = useRef(Date.now());
  const maskPhoneNumbers = Boolean(callPanelPerms?.maskPhoneNumbers);

  const fetchQueuePeers = async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const params = new URLSearchParams();
      if (myUserId) params.set("user_id", myUserId);
      if (myExtension) params.set("extension", myExtension);
      const res = await fetch(`${API_BASE}/api/agent/queue-peers?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        const resolvedQueues = Array.isArray(json.all_queues)
          ? json.all_queues
          : Array.isArray(json.queues)
            ? json.queues
            : Array.isArray(json.my_queues)
              ? json.my_queues
              : [];
        const nextData = {
          queues: resolvedQueues,
          agents: Array.isArray(json.agents) ? json.agents : []
        };
        lastFetchedAtRef.current = Date.now();
        setData((prev) => (JSON.stringify(prev) === JSON.stringify(nextData) ? prev : nextData));
      }
    } catch (err) {
      console.error("[AgentQueuePeersTab] Error fetching queue peers:", err);
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    fetchQueuePeers(true);
    const pollInterval = setInterval(() => fetchQueuePeers(false), 3000);
    return () => clearInterval(pollInterval);
  }, [myUserId, myExtension, host]);

  useEffect(() => {
    const tickInterval = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tickInterval);
  }, []);

  const getLiveDurationSeconds = (agent) => {
    if (agent.status_since_utc) {
      const parsed = Date.parse(agent.status_since_utc);
      if (!Number.isNaN(parsed)) {
        return Math.max(0, Math.floor((nowMs - parsed) / 1000));
      }
    }
    return Number(agent.status_duration_seconds || 0);
  };

  const getLiveBreakItemSeconds = (bItem) => {
    if (!bItem) return 0;
    if (bItem.active && bItem.active_since_utc) {
      const ms = nowMs - new Date(bItem.active_since_utc).getTime();
      const liveAdd = !Number.isNaN(ms) && ms >= 0 ? Math.floor(ms / 1000) : 0;
      return (Number(bItem.completed_seconds) || 0) + liveAdd;
    }
    return Math.max(0, Number(bItem.seconds) || 0);
  };

  const resolveLoginTimeLabel = (agent) => {
    if (!agent) return "-";
    if (agent.loginTime && String(agent.loginTime).trim()) {
      return String(agent.loginTime).trim();
    }
    if (agent.login_time && !["-", "Aktif"].includes(String(agent.login_time).trim())) {
      return String(agent.login_time).trim();
    }
    const isoCandidate =
      agent.login_since_utc ||
      agent.shiftActiveSinceUtc ||
      (agent.is_logged_in !== false ? agent.status_since_utc : null);
    if (isoCandidate) {
      const d = new Date(isoCandidate);
      if (!Number.isNaN(d.getTime())) {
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

  const getLiveShiftSeconds = (agent) => {
    if (!agent) return 0;
    const baseCompleted = Number(agent.shiftCompletedSeconds) || 0;
    if (agent.shiftActiveSinceUtc) {
      const ms = nowMs - new Date(agent.shiftActiveSinceUtc).getTime();
      const liveAdd = !Number.isNaN(ms) && ms >= 0 ? Math.floor(ms / 1000) : 0;
      return baseCompleted + liveAdd;
    }
    if (agent.login_since_utc) {
      const ms = nowMs - new Date(agent.login_since_utc).getTime();
      if (!Number.isNaN(ms) && ms >= 0) return Math.floor(ms / 1000);
    }
    const staticShift = Math.max(0, Number(agent.shiftSeconds) || 0);
    if (staticShift > 0) return staticShift;
    if (agent.is_logged_in !== false && agent.status_since_utc) {
      const ms = nowMs - new Date(agent.status_since_utc).getTime();
      if (!Number.isNaN(ms) && ms >= 0) return Math.floor(ms / 1000);
    }
    return Math.max(0, Number(agent.status_duration_seconds) || 0);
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

  const formatShiftSeconds = (sec) => {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  };

  const handleCallAgent = (ext) => {
    if (!ext) return;
    window.dispatchEvent(new CustomEvent("TRIGGER_CALL", { detail: String(ext) }));
  };

  const isAutoBreakName = (bReason, explicitFlag = false) => {
    if (explicitFlag) return true;
    const low = String(bReason || "").toLowerCase();
    return low.startsWith("otomatik mola") || low.includes("çağrı kaçırma") || low.includes("bağlantı koptu");
  };

  const resolveAgentDept = (agent) => String(agent?.department || "").trim();
  const resolveAgentSubGroups = (agent) =>
    Array.isArray(agent?.subscriberGroups)
      ? agent.subscriberGroups.map((s) => String(s || "").trim()).filter(Boolean)
      : [];

  // Strictly show only logged-in agents (matching Canlı İzleme Paneli)
  const loggedInAgents = data.agents.filter(
    (agent) => agent.status !== "offline" && agent.is_logged_in !== false
  );

  const statusPriority = {
    busy: 1,
    acw: 2,
    available: 3,
    break: 4
  };

  const filteredAgents = loggedInAgents
    .filter((agent) => {
      if (selectedQueueId !== "all") {
        const inQueue = Array.isArray(agent.queues) && agent.queues.some((q) => String(q.id) === String(selectedQueueId));
        if (!inQueue) return false;
      }
      if (statusFilter !== "all" && agent.status !== statusFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const nameMatch = (agent.name || "").toLowerCase().includes(q);
        const extMatch = String(agent.extension || "").toLowerCase().includes(q);
        const deptMatch = resolveAgentDept(agent).toLowerCase().includes(q);
        const groupMatch = resolveAgentSubGroups(agent).join(" ").toLowerCase().includes(q);
        const queueMatch = Array.isArray(agent.queues) && agent.queues.some((qu) => (qu.name || "").toLowerCase().includes(q));
        return nameMatch || extMatch || deptMatch || groupMatch || queueMatch;
      }
      return true;
    })
    .sort((a, b) => {
      if (agentSortBy === "calls_desc") {
        return (Number(b.total_calls) || 0) - (Number(a.total_calls) || 0);
      }
      if (agentSortBy === "name") {
        return String(a.name || "").localeCompare(String(b.name || ""), "tr");
      }
      if (agentSortBy === "extension") {
        return String(a.extension || "").localeCompare(String(b.extension || ""), undefined, { numeric: true });
      }
      if (agentSortBy === "department") {
        const dA = resolveAgentDept(a);
        const dB = resolveAgentDept(b);
        if (Boolean(dA) !== Boolean(dB)) return dA ? -1 : 1;
        const cmp = dA.localeCompare(dB, "tr");
        if (cmp !== 0) return cmp;
        return String(a.name || "").localeCompare(String(b.name || ""), "tr");
      }
      if (agentSortBy === "subscriber_group") {
        const gA = resolveAgentSubGroups(a).join(", ");
        const gB = resolveAgentSubGroups(b).join(", ");
        if (Boolean(gA) !== Boolean(gB)) return gA ? -1 : 1;
        const cmp = gA.localeCompare(gB, "tr");
        if (cmp !== 0) return cmp;
        return String(a.name || "").localeCompare(String(b.name || ""), "tr");
      }
      const pA = statusPriority[a.status] || 99;
      const pB = statusPriority[b.status] || 99;
      if (pA !== pB) return pA - pB;
      return String(a.name || "").localeCompare(String(b.name || ""), "tr");
    });

  const queueScopedAgents =
    selectedQueueId === "all"
      ? loggedInAgents
      : loggedInAgents.filter(
          (agent) =>
            Array.isArray(agent.queues) &&
            agent.queues.some((q) => String(q.id) === String(selectedQueueId))
        );

  const counts = {
    all: queueScopedAgents.length,
    available: queueScopedAgents.filter((a) => a.status === "available").length,
    busy: queueScopedAgents.filter((a) => a.status === "busy").length,
    break: queueScopedAgents.filter((a) => a.status === "break").length
  };

  const availHex = statusColors?.available || DEFAULT_STATUS_COLORS.available;
  const busyHex = statusColors?.busy || DEFAULT_STATUS_COLORS.busy;
  const breakHex = statusColors?.break || DEFAULT_STATUS_COLORS.break;

  const getStatusMeta = (agent) => {
    const colors = statusColors || DEFAULT_STATUS_COLORS;

    if (agent.status === "busy") {
      const hex = colors.busy || DEFAULT_STATUS_COLORS.busy;
      const maskedCallWith = agent.active_call_with
        ? maskPhoneLast4(agent.active_call_with, maskPhoneNumbers)
        : "";
      return {
        hex,
        badgeLabel: "Görüşmede",
        activityTitle: "Aktif Görüşme",
        activityValue: maskedCallWith || "Aktif Çağrı"
      };
    }

    if (agent.status === "acw") {
      const acwSub = String(agent?.current_break?.label || "").trim();
      return {
        hex: "#6366f1",
        badgeLabel: acwSub ? `ACW • ${acwSub}` : "ACW / İşlemde",
        activityTitle: "ACW Süreci",
        activityValue: "Çağrı Sonrası İşlem (ACW)"
      };
    }

    if (agent.status === "break") {
      const bReason = agent.break_reason || agent.break_name || "Mola";
      const isAuto = isAutoBreakName(bReason, Boolean(agent.is_auto_break));

      if (isAuto) {
        return {
          hex: colors.autoBreak || DEFAULT_STATUS_COLORS.autoBreak,
          badgeLabel: "Otomatik Mola",
          activityTitle: "Otomatik Mola",
          activityValue: bReason || "Otomatik Mola"
        };
      }

      const bcMap = colors.breakColors || {};
      const bIdKey = agent.break_id != null ? String(agent.break_id) : "";
      const bNameKey = bReason ? String(bReason).trim() : "";
      const resolvedBreakHex =
        (bIdKey && bcMap[bIdKey]) ||
        (bNameKey && bcMap[bNameKey]) ||
        agent.break_color ||
        colors.break ||
        DEFAULT_STATUS_COLORS.break;

      return {
        hex: resolvedBreakHex,
        badgeLabel: "Molada",
        activityTitle: "Mola Türü",
        activityValue: bReason
      };
    }

    return {
      hex: colors.available || DEFAULT_STATUS_COLORS.available,
      badgeLabel: "Müsait",
      activityTitle: "Durum",
      activityValue: "Çağrı bekliyor"
    };
  };

  const showField = (key) => {
    if (key === "status_badge" && !canSeeStatus) return false;
    if ((key === "live_duration" || key === "activity_detail" || key === "break_usage") && !canSeeDuration) return false;
    if ((key === "call_stats" || key === "total_calls") && !canSeeCallCounts) return false;
    if (key === "login_shift" && !canSeeLoginLogout) return false;
    return agentCardFields?.[key] !== false;
  };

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

  const renderLoginShiftBadge = (agent, mode = "standard") => {
    if (!showField("login_shift")) return null;
    const loginTimeLabel = resolveLoginTimeLabel(agent);
    const liveShiftSec = getLiveShiftSeconds(agent);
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

  const renderCallStatsBadges = (agent, mode = "standard") => {
    if (!showField("call_stats")) return null;
    const inCnt = Number(agent.inbound_calls) || 0;
    const outCnt = Number(agent.outbound_calls) || 0;
    const missCnt = Number(agent.missed_calls) || 0;
    const isWide = mode === "detailed";
    const isTiny = mode === "compact";

    return (
      <div className={`flex flex-wrap items-center ${isTiny ? "gap-1" : "gap-1.5"}`}>
        <span
          title={`Gelen Çağrı: ${inCnt}`}
          className={`inline-flex items-center gap-1 rounded-md bg-emerald-500/10 dark:bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-extrabold font-mono ${
            isTiny ? "px-1 py-0.5 text-[8px]" : "px-1.5 py-0.5 text-[9px]"
          }`}
        >
          <PhoneIncoming size={isTiny ? 9 : 10} className="shrink-0" />
          <span>{isWide ? `Gelen: ${inCnt}` : `G:${inCnt}`}</span>
        </span>
        <span
          title={`Giden Çağrı: ${outCnt}`}
          className={`inline-flex items-center gap-1 rounded-md bg-sky-500/10 dark:bg-sky-500/15 border border-sky-500/30 text-sky-700 dark:text-sky-300 font-extrabold font-mono ${
            isTiny ? "px-1 py-0.5 text-[8px]" : "px-1.5 py-0.5 text-[9px]"
          }`}
        >
          <PhoneOutgoing size={isTiny ? 9 : 10} className="shrink-0" />
          <span>{isWide ? `Giden: ${outCnt}` : `Ç:${outCnt}`}</span>
        </span>
        <span
          title={`Yanıtsız Çağrı: ${missCnt}`}
          className={`inline-flex items-center gap-1 rounded-md bg-rose-500/10 dark:bg-rose-500/15 border border-rose-500/30 text-rose-700 dark:text-rose-300 font-extrabold font-mono ${
            isTiny ? "px-1 py-0.5 text-[8px]" : "px-1.5 py-0.5 text-[9px]"
          }`}
        >
          <PhoneMissed size={isTiny ? 9 : 10} className="shrink-0" />
          <span>{isWide ? `Yanıtsız: ${missCnt}` : `Y:${missCnt}`}</span>
        </span>
      </div>
    );
  };

  const renderBreakUsageBadges = (agent, mode = "standard") => {
    if (!showField("break_usage")) return null;
    const breakdownList = Array.isArray(agent.breakBreakdown) ? agent.breakBreakdown : [];
    const isTiny = mode === "compact";
    const isWide = mode === "detailed";
    const bcMap = statusColors?.breakColors || {};

    const items = [];
    const seenNamesLower = new Set();

    (Array.isArray(systemBreaks) ? systemBreaks : []).forEach((b) => {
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

    breakdownList.forEach((bItem) => {
      const bName = String(bItem?.name || "").trim();
      if (!bName) return;
      const normLower = bName.toLowerCase();
      if (seenNamesLower.has(normLower)) return;
      if (agentCardFields?.[`break:${bName}`] === false) return;
      seenNamesLower.add(normLower);

      const sec = getLiveBreakItemSeconds(bItem);
      const isAuto = isAutoBreakName(bName);
      const bHex = isAuto
        ? (statusColors?.autoBreak || DEFAULT_STATUS_COLORS.autoBreak)
        : (bcMap[bName] || statusColors?.break || DEFAULT_STATUS_COLORS.break);
      items.push({ name: bName, sec, isActive: Boolean(bItem.active), count: bItem.count || 1, hex: bHex });
    });

    if (items.length === 0) return null;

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
              <span className={`font-mono shrink-0 ${bItem.isActive || bItem.sec > 0 ? "font-extrabold" : "font-semibold"}`}>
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

  // Grouping Engine (matching WallboardPanel 1:1)
  const isGroupingActive = Boolean(agentGroupBy && agentGroupBy !== "none");
  const toggleGroupCollapsed = (gKey) => {
    setCollapsedGroups((prev) => ({ ...prev, [gKey]: !prev[gKey] }));
  };

  const buildPeerGroups = (list) => {
    const groupsMap = new Map();
    const ensureGroup = (key, label, meta = {}) => {
      if (!groupsMap.has(key)) {
        groupsMap.set(key, {
          key,
          label,
          iconType: meta.iconType || "dot",
          accentHex: meta.accentHex || "#6366f1",
          sortOrder: meta.sortOrder ?? 1,
          agents: [],
          counts: { total: 0, available: 0, busy: 0, onBreak: 0 }
        });
      }
      return groupsMap.get(key);
    };

    const pushAgent = (grp, ag) => {
      grp.agents.push(ag);
      grp.counts.total += 1;
      if (ag.status === "available") grp.counts.available += 1;
      else if (ag.status === "busy") grp.counts.busy += 1;
      else if (ag.status === "break") grp.counts.onBreak += 1;
    };

    list.forEach((ag) => {
      if (agentGroupBy === "department") {
        const dName = resolveAgentDept(ag);
        const grp = dName
          ? ensureGroup(`dept:${dName}`, dName, { iconType: "department", accentHex: "#6366f1", sortOrder: 1 })
          : ensureGroup("dept:__none__", "Departmansız", { iconType: "department", accentHex: "#94a3b8", sortOrder: 2 });
        pushAgent(grp, ag);
        return;
      }

      if (agentGroupBy === "subscriber_group") {
        const sgList = resolveAgentSubGroups(ag);
        if (sgList.length === 0) {
          const grp = ensureGroup("sgrp:__none__", "Abone Grubu Yok", {
            iconType: "subscriber_group",
            accentHex: "#94a3b8",
            sortOrder: 2
          });
          pushAgent(grp, ag);
        } else {
          sgList.forEach((sgName) => {
            const grp = ensureGroup(`sgrp:${sgName}`, sgName, {
              iconType: "subscriber_group",
              accentHex: "#0891b2",
              sortOrder: 1
            });
            pushAgent(grp, ag);
          });
        }
        return;
      }

      if (agentGroupBy === "status") {
        const meta = getStatusMeta(ag);
        const orderMap = { busy: 1, acw: 2, available: 3, break: 4 };
        const grp = ensureGroup(`status:${ag.status}`, meta.badgeLabel, {
          iconType: "dot",
          accentHex: meta.hex,
          sortOrder: orderMap[ag.status] || 99
        });
        pushAgent(grp, ag);
        return;
      }

      if (agentGroupBy === "break_status") {
        if (ag.status === "break") {
          const meta = getStatusMeta(ag);
          const bLabel = ag.break_name || ag.break_reason || meta.badgeLabel;
          const grp = ensureGroup(`break:${bLabel}`, bLabel, {
            iconType: "break",
            accentHex: meta.hex,
            sortOrder: 1
          });
          pushAgent(grp, ag);
        } else {
          const grp = ensureGroup("break:__active__", "Aktif / Mola Dışı", {
            iconType: "dot",
            accentHex: availHex,
            sortOrder: 2
          });
          pushAgent(grp, ag);
        }
      }
    });

    return Array.from(groupsMap.values()).sort((a, b) => {
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
      return String(a.label || "").localeCompare(String(b.label || ""), "tr");
    });
  };

  const peerGroups = isGroupingActive ? buildPeerGroups(filteredAgents) : [];

  const renderGroupHeader = (group, isList = false) => {
    const isCollapsed = Boolean(collapsedGroups[group.key]);
    return (
      <button
        key={`peer-grp-hdr-${group.key}`}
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
            {group.counts.total} Temsilci
          </span>
        </div>

        {canSeeStatus && (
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
                {group.counts.busy} Görüşmede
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
                {group.counts.available} Müsait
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
                {group.counts.onBreak} Molada
              </span>
            )}
          </div>
        )}
      </button>
    );
  };

  const gridColsClass =
    isCompactMode
      ? "grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3"
      : isDetailedMode
        ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
        : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4";

  return (
    <div className="w-full h-full bg-slate-50 dark:bg-slate-900/50 p-6 overflow-y-auto">
      <div className="max-w-7xl mx-auto space-y-5">
        {/* Wallboard-style KPI Counter Cards Grid */}
        <div className={`grid gap-4 ${canSeeStatus ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-1 max-w-xs"}`}>
          {/* Card 1: Aktif (Login) Temsilci */}
          <button
            type="button"
            onClick={() => setStatusFilter("all")}
            className={`p-4 bg-white dark:bg-slate-900 border rounded-2xl shadow-sm space-y-2 relative overflow-hidden text-left transition-all cursor-pointer ${
              statusFilter === "all"
                ? `${border} ring-2 ring-primary/20`
                : "border-slate-200 dark:border-slate-800"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-widest truncate">
                AKTİF TEMSİLCİ
              </span>
              <div className={`p-2 rounded-xl shrink-0 ${lightBg} ${text}`}>
                <Users size={14} />
              </div>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-black text-slate-850 dark:text-white tracking-tight font-mono">
                {counts.all}
              </span>
              <span className="text-[9px] font-bold text-slate-400 uppercase">Login</span>
            </div>
            <span className={`absolute bottom-0 inset-x-0 h-1 ${bg}`} />
          </button>

          {canSeeStatus && (
            <>
              {/* Card 2: Müsait */}
              <button
                type="button"
                onClick={() => setStatusFilter("available")}
                style={
                  statusFilter === "available"
                    ? { borderColor: availHex, boxShadow: `0 0 0 2px ${hexToRgba(availHex, 0.2)}` }
                    : undefined
                }
                className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm space-y-2 relative overflow-hidden text-left transition-all cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-widest truncate">
                    MÜSAİT
                  </span>
                  <div
                    style={{
                      backgroundColor: hexToRgba(availHex, 0.14),
                      color: availHex
                    }}
                    className="p-2 rounded-xl shrink-0"
                  >
                    <ShieldCheck size={14} />
                  </div>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-black text-slate-850 dark:text-white tracking-tight font-mono">
                    {counts.available}
                  </span>
                  <span className="text-[9px] font-bold text-slate-400 uppercase">Temsilci</span>
                </div>
                <span style={{ backgroundColor: availHex }} className="absolute bottom-0 inset-x-0 h-1" />
              </button>

              {/* Card 3: Meşgul */}
              <button
                type="button"
                onClick={() => setStatusFilter("busy")}
                style={
                  statusFilter === "busy"
                    ? { borderColor: busyHex, boxShadow: `0 0 0 2px ${hexToRgba(busyHex, 0.2)}` }
                    : undefined
                }
                className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm space-y-2 relative overflow-hidden text-left transition-all cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-widest truncate">
                    MEŞGUL
                  </span>
                  <div
                    style={{
                      backgroundColor: hexToRgba(busyHex, 0.14),
                      color: busyHex
                    }}
                    className="p-2 rounded-xl shrink-0"
                  >
                    <PhoneCall size={14} />
                  </div>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-black text-slate-850 dark:text-white tracking-tight font-mono">
                    {counts.busy}
                  </span>
                  <span className="text-[9px] font-bold text-slate-400 uppercase">Görüşmede</span>
                </div>
                <span style={{ backgroundColor: busyHex }} className="absolute bottom-0 inset-x-0 h-1" />
              </button>

              {/* Card 4: Molada */}
              <button
                type="button"
                onClick={() => setStatusFilter("break")}
                style={
                  statusFilter === "break"
                    ? { borderColor: breakHex, boxShadow: `0 0 0 2px ${hexToRgba(breakHex, 0.2)}` }
                    : undefined
                }
                className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm space-y-2 relative overflow-hidden text-left transition-all cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-widest truncate">
                    MOLADA
                  </span>
                  <div
                    style={{
                      backgroundColor: hexToRgba(breakHex, 0.14),
                      color: breakHex
                    }}
                    className="p-2 rounded-xl shrink-0"
                  >
                    <Clock size={14} />
                  </div>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-black text-slate-850 dark:text-white tracking-tight font-mono">
                    {counts.break}
                  </span>
                  <span className="text-[9px] font-bold text-slate-400 uppercase">Temsilci</span>
                </div>
                <span style={{ backgroundColor: breakHex }} className="absolute bottom-0 inset-x-0 h-1" />
              </button>
            </>
          )}
        </div>

        {/* Queue Filter Pills */}
        {data.queues.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider mr-1">Kuyruklar:</span>
            <button
              onClick={() => setSelectedQueueId("all")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                selectedQueueId === "all"
                  ? `${bg} text-white shadow-sm`
                  : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
              }`}
            >
              Tüm Kuyruklarım ({data.queues.length})
            </button>
            {data.queues.map((q) => (
              <button
                key={q.id}
                onClick={() => setSelectedQueueId(String(q.id))}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  String(selectedQueueId) === String(q.id)
                    ? `${bg} text-white shadow-sm`
                    : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                }`}
              >
                {q.name}
              </button>
            ))}
          </div>
        )}

        {/* Unified Agents Container (Full Wallboard Parity: List / Detailed / Standard / Compact + Grouping) */}
        <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm space-y-4 min-h-[380px]">
          {/* Widget Header with Right-Aligned Magnifying Glass Search Icon */}
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/60 pb-3.5">
            <div className="flex items-center gap-2 flex-wrap">
              <Volume2 size={15} className={`${text} shrink-0`} />
              <h4 className="font-extrabold text-xs text-slate-850 dark:text-white uppercase tracking-wider">
                Temsilci Çağrı Meşguliyet Durumları
              </h4>
              <span className="px-2 py-0.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/50 dark:border-slate-800 text-[9px] font-extrabold text-slate-500 uppercase">
                {statusFilter === "all" && !searchQuery.trim()
                  ? `${loggedInAgents.length} Aktif Temsilci`
                  : `${filteredAgents.length}/${loggedInAgents.length} Aktif Temsilci`}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {(isSearchOpen || searchQuery) && (
                <div className="relative flex items-center animate-in fade-in duration-150">
                  <input
                    type="text"
                    autoFocus
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="İsim, dahili, departman..."
                    className="pl-2.5 pr-6 py-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-[10px] font-bold text-slate-700 dark:text-slate-200 focus:outline-none w-44"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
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
                  if (isSearchOpen && searchQuery) {
                    setSearchQuery("");
                  }
                  setIsSearchOpen(!isSearchOpen);
                }}
                title="Temsilci Ara"
                className={`h-7 w-7 rounded-xl border flex items-center justify-center transition-all cursor-pointer ${
                  isSearchOpen || searchQuery
                    ? `${bg} text-white border-transparent shadow-sm`
                    : "bg-slate-50 dark:bg-slate-950 text-slate-500 hover:text-slate-800 dark:hover:text-white border-slate-200/70 dark:border-slate-800"
                }`}
              >
                <Search size={13} />
              </button>
            </div>
          </div>

          {loading && filteredAgents.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              <RefreshCw size={22} className="animate-spin mx-auto mb-2 text-primary" />
              Temsilci bilgileri yükleniyor...
            </div>
          ) : filteredAgents.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400 italic">
              {loggedInAgents.length === 0
                ? "Şu anda çağrı merkezi oturumu açmış (Login) aktif temsilci bulunmuyor."
                : "Seçilen filtreye uygun aktif temsilci bulunamadı."}
            </div>
          ) : isListMode ? (
            /* SATIR (LİSTE) GÖRÜNÜMÜ — Özelleştirilebilir & Sıralanabilir Sütunlar (Her Mola Ayrı Sütun + Gruplama) */
            (() => {
              const allCols = resolveEffectiveListColumns(agentListColumns, systemBreaks);
              const permFilteredCols = allCols.filter((c) => {
                if (!c.enabled) return false;
                if (c.id === "status" && !canSeeStatus) return false;
                if (c.id === "activity" && !canSeeDuration) return false;
                if (c.id === "login_shift" && !canSeeLoginLogout) return false;
                if ((c.id === "calls" || c.id === "total_calls") && !canSeeCallCounts) return false;
                if (c.isBreak && !canSeeDuration) return false;
                return true;
              });
              const visibleCols = permFilteredCols.length > 0 ? permFilteredCols : allCols.slice(0, 1);
              const listGridTemplate = visibleCols.map((c) => c.track || "minmax(90px, 1fr)").join(" ");
              const tracksMinSum = visibleCols.reduce((acc, c) => acc + (Number(c.minPx) || 90), 0);
              const gapsPx = Math.max(0, visibleCols.length - 1) * 8;
              const listMinWidthPx = tracksMinSum + gapsPx + 32;
              const bcMap = statusColors?.breakColors || {};

              const resolveBreakColHex = (col) => {
                if (isAutoBreakName(col.breakName || col.label)) {
                  return statusColors?.autoBreak || DEFAULT_STATUS_COLORS.autoBreak;
                }
                return (
                  (col.breakId && bcMap[col.breakId]) ||
                  (col.breakName && bcMap[col.breakName]) ||
                  col.breakColor ||
                  statusColors?.break ||
                  DEFAULT_STATUS_COLORS.break
                );
              };

              const listSections = isGroupingActive
                ? peerGroups
                : [{ key: "__flat__", isFlat: true, agents: filteredAgents }];

              return (
                <div className="overflow-x-auto pb-2">
                  <div className="space-y-2 w-full" style={{ minWidth: `${listMinWidthPx}px` }}>
                    {/* Column Headers */}
                    <div
                      style={{ gridTemplateColumns: listGridTemplate }}
                      className="grid items-center gap-2 px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/60 dark:border-slate-800/70 text-[10px] font-extrabold text-slate-400 uppercase tracking-wide"
                    >
                      {visibleCols.map((col) => {
                        const isRight = col.id === "actions";
                        const isCenter = col.id === "total_calls" || col.isBreak;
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

                    {/* Human Agent Rows (Flat or Grouped) */}
                    {listSections.map((sec) => (
                      <React.Fragment key={sec.key}>
                        {!sec.isFlat && renderGroupHeader(sec, true)}
                        {(sec.isFlat || !collapsedGroups[sec.key]) &&
                          sec.agents.map((agent) => {
                            const liveSec = getLiveDurationSeconds(agent);
                            const meta = getStatusMeta(agent);
                            const activeHex = meta.hex;
                            const deptName = resolveAgentDept(agent);
                            const subGroupsList = resolveAgentSubGroups(agent);
                            const breakBreakdownList = Array.isArray(agent.breakBreakdown) ? agent.breakBreakdown : [];
                            const isSelf =
                              Boolean(agent.is_me || agent.is_self) ||
                              (myExtension && String(agent.extension) === myExtension) ||
                              (myUserId && String(agent.id) === myUserId);
                            const inCnt = Number(agent.inbound_calls) || 0;
                            const outCnt = Number(agent.outbound_calls) || 0;
                            const missCnt = Number(agent.missed_calls) || 0;
                            const rowKey = sec.isFlat
                              ? `${agent.id}-${agent.extension}`
                              : `${sec.key}-${agent.id}-${agent.extension}`;

                            return (
                              <div
                                key={rowKey}
                                style={
                                  canSeeStatus
                                    ? {
                                        gridTemplateColumns: listGridTemplate,
                                        backgroundColor: hexToRgba(activeHex, 0.08),
                                        borderColor: hexToRgba(activeHex, 0.45),
                                        borderLeftColor: activeHex
                                      }
                                    : { gridTemplateColumns: listGridTemplate }
                                }
                                className={`grid items-center gap-2 px-3 py-2.5 rounded-2xl border border-l-4 relative transition-all ${
                                  !canSeeStatus ? "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40" : ""
                                }`}
                              >
                                {visibleCols.map((col) => {
                                  /* 1. TEMSİLCİ */
                                  if (col.id === "agent") {
                                    return (
                                      <div key={col.id} className="flex items-center gap-3 min-w-0">
                                        <div className="relative shrink-0">
                                          <img
                                            src={agent.avatar || "https://api.dicebear.com/7.x/avataaars/svg"}
                                            alt={agent.name}
                                            className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/50 object-cover"
                                          />
                                          {canSeeStatus && (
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
                                          )}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                          <div className="flex items-center gap-1.5 min-w-0">
                                            <p className="text-xs font-extrabold text-slate-800 dark:text-white truncate">
                                              {agent.name}
                                            </p>
                                            {isSelf && (
                                              <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold shrink-0 ${lightBg} ${text}`}>
                                                Siz
                                              </span>
                                            )}
                                          </div>
                                          <p className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                                            Dahili: {agent.extension}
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
                                          {meta.badgeLabel}
                                        </span>
                                      </div>
                                    );
                                  }

                                  /* 5. AKTİVİTE */
                                  if (col.id === "activity") {
                                    return (
                                      <div key={col.id} className="min-w-0 space-y-0.5">
                                        <p className="font-mono text-xs font-black leading-tight text-slate-800 dark:text-white">
                                          {formatSeconds(liveSec)}
                                        </p>
                                        <p className="text-[10px] font-bold truncate flex items-center gap-1 text-slate-600 dark:text-slate-300">
                                          {agent.status === "break" && (
                                            <span
                                              style={{ backgroundColor: activeHex }}
                                              className="w-1.5 h-1.5 rounded-full shrink-0"
                                            />
                                          )}
                                          <span className="truncate">{meta.activityValue}</span>
                                        </p>
                                      </div>
                                    );
                                  }

                                  /* 5b. LOGİN / MESAİ */
                                  if (col.id === "login_shift") {
                                    const loginTimeLabel = resolveLoginTimeLabel(agent);
                                    const liveShiftSec = getLiveShiftSeconds(agent);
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

                                  /* 6. ÇAĞRILAR (G/Ç/Y) */
                                  if (col.id === "calls") {
                                    return (
                                      <div key={col.id} className="flex flex-wrap items-center gap-1">
                                        <span
                                          title={`Gelen Çağrı: ${inCnt}`}
                                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-500/10 dark:bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[9px] font-extrabold font-mono"
                                        >
                                          <PhoneIncoming size={10} className="shrink-0" />
                                          <span>G:{inCnt}</span>
                                        </span>
                                        <span
                                          title={`Giden Çağrı: ${outCnt}`}
                                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-sky-500/10 dark:bg-sky-500/15 border border-sky-500/30 text-sky-700 dark:text-sky-300 text-[9px] font-extrabold font-mono"
                                        >
                                          <PhoneOutgoing size={10} className="shrink-0" />
                                          <span>Ç:{outCnt}</span>
                                        </span>
                                        <span
                                          title={`Yanıtsız Çağrı: ${missCnt}`}
                                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-500/10 dark:bg-rose-500/15 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-[9px] font-extrabold font-mono"
                                        >
                                          <PhoneMissed size={10} className="shrink-0" />
                                          <span>Y:{missCnt}</span>
                                        </span>
                                      </div>
                                    );
                                  }

                                  /* 7. TOPLAM */
                                  if (col.id === "total_calls") {
                                    return (
                                      <div key={col.id} className="flex justify-center">
                                        <span className="px-2 py-0.5 rounded-lg bg-white/95 dark:bg-slate-900/95 border border-slate-200/70 dark:border-slate-800 text-[10px] font-extrabold font-mono text-slate-700 dark:text-slate-200">
                                          {agent.total_calls || 0}
                                        </span>
                                      </div>
                                    );
                                  }

                                  /* 8. HER MOLA TÜRÜ AYRI SÜTUN */
                                  if (col.isBreak) {
                                    const targetNameLower = String(col.breakName || col.label || "").trim().toLowerCase();
                                    const matchedBreak = breakBreakdownList.find(
                                      (bItem) => String(bItem?.name || "").trim().toLowerCase() === targetNameLower
                                    );
                                    const breakSec = matchedBreak ? getLiveBreakItemSeconds(matchedBreak) : 0;
                                    const isThisBreakActive = Boolean(matchedBreak?.active);
                                    const bHex = resolveBreakColHex(col);

                                    return (
                                      <div key={col.id} className="flex justify-center">
                                        {breakSec > 0 || isThisBreakActive ? (
                                          <span
                                            title={`${col.label}: ${formatSeconds(breakSec)} (${matchedBreak?.count || 1} kez)${isThisBreakActive ? " • Şu an molada" : ""}`}
                                            style={{
                                              backgroundColor: hexToRgba(bHex, isThisBreakActive ? 0.22 : 0.12),
                                              borderColor: hexToRgba(bHex, isThisBreakActive ? 0.65 : 0.35),
                                              color: isThisBreakActive ? bHex : undefined
                                            }}
                                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border font-mono text-[10px] font-extrabold ${
                                              isThisBreakActive ? "animate-pulse" : "text-slate-700 dark:text-slate-200"
                                            }`}
                                          >
                                            <span
                                              style={{ backgroundColor: bHex }}
                                              className="w-1.5 h-1.5 rounded-full shrink-0"
                                            />
                                            <span>{formatSeconds(breakSec)}</span>
                                          </span>
                                        ) : (
                                          <span className="font-mono text-[10px] font-bold text-slate-400/80 dark:text-slate-600">
                                            00:00
                                          </span>
                                        )}
                                      </div>
                                    );
                                  }

                                  /* 9. İŞLEM (Dahili Ara) */
                                  if (col.id === "actions") {
                                    return (
                                      <div key={col.id} className="flex items-center justify-end shrink-0">
                                        {!isSelf && agent.extension ? (
                                          <button
                                            type="button"
                                            onClick={() => handleCallAgent(agent.extension)}
                                            title={`${agent.name} (${agent.extension}) Dahilisini Ara`}
                                            className={`h-7 w-7 rounded-lg border border-transparent flex items-center justify-center text-white shadow-sm transition-all cursor-pointer ${bg} ${hover}`}
                                          >
                                            <PhoneCall size={12} />
                                          </button>
                                        ) : (
                                          <span className="text-[10px] text-slate-400 font-bold">—</span>
                                        )}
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
            /* KUTUCUK GÖRÜNÜMLERİ: BÜYÜK (detailed) / STANDART (standard) / KOMPAKT (compact) + GRUPLAMA */
            (() => {
              const renderPeerCard = (agent, groupKey = "") => {
                const liveSec = getLiveDurationSeconds(agent);
                const meta = getStatusMeta(agent);
                const activeHex = meta.hex;
                const deptName = resolveAgentDept(agent);
                const subGroupsList = resolveAgentSubGroups(agent);
                const isSelf =
                  Boolean(agent.is_me || agent.is_self) ||
                  (myExtension && String(agent.extension) === myExtension) ||
                  (myUserId && String(agent.id) === myUserId);
                const cardKey = groupKey
                  ? `${groupKey}-${agent.id}-${agent.extension}`
                  : `${agent.id}-${agent.extension}`;

                /* KOMPAKT (MİNİ) KART */
                if (isCompactMode) {
                  const orgBadges = renderOrgBadges(deptName, subGroupsList, true);
                  const loginShiftBadge = renderLoginShiftBadge(agent, "compact");
                  const callBadges = renderCallStatsBadges(agent, "compact");
                  const breakBadges = renderBreakUsageBadges(agent, "compact");

                  return (
                    <div
                      key={cardKey}
                      style={
                        canSeeStatus
                          ? {
                              backgroundColor: hexToRgba(activeHex, 0.10),
                              borderColor: hexToRgba(activeHex, 0.55)
                            }
                          : undefined
                      }
                      className={`p-2.5 border ${!canSeeStatus ? "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40" : ""} rounded-xl flex flex-col justify-between gap-2 relative transition-all`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <div className="relative shrink-0">
                            <img
                              src={agent.avatar || "https://api.dicebear.com/7.x/avataaars/svg"}
                              alt={agent.name}
                              className="w-7 h-7 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/40 object-cover"
                            />
                            {canSeeStatus && (
                              <span
                                style={{ backgroundColor: activeHex }}
                                className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white dark:border-slate-900"
                              />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1">
                              <p className="text-[11px] font-extrabold text-slate-800 dark:text-white truncate leading-tight">
                                {agent.name}
                              </p>
                              {isSelf && (
                                <span className={`text-[8px] px-1 rounded font-bold shrink-0 ${lightBg} ${text}`}>
                                  Siz
                                </span>
                              )}
                            </div>
                            <p className="text-[9px] font-mono font-bold text-slate-500 dark:text-slate-400 truncate">
                              Dahili: {agent.extension}
                            </p>
                          </div>
                        </div>

                        {!isSelf && agent.extension && (
                          <button
                            type="button"
                            onClick={() => handleCallAgent(agent.extension)}
                            title={`${agent.name} (${agent.extension}) Dahilisini Ara`}
                            className={`h-6 w-6 rounded-lg border border-transparent flex items-center justify-center text-white shadow-sm transition-all cursor-pointer shrink-0 ${bg} ${hover}`}
                          >
                            <PhoneCall size={11} />
                          </button>
                        )}
                      </div>

                      {orgBadges}

                      {showField("activity_detail") && (
                        <p className="text-[9px] font-bold truncate flex items-center gap-1 text-slate-600 dark:text-slate-300">
                          {agent.status === "break" && (
                            <span
                              style={{ backgroundColor: activeHex }}
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                            />
                          )}
                          <span className="truncate">{meta.activityValue}</span>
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
                              {agent.status === "break" ? (agent.break_name || meta.badgeLabel) : meta.badgeLabel}
                            </span>
                          ) : <span />}

                          <div className="flex items-center gap-1.5 shrink-0">
                            {showField("total_calls") && (
                              <span className="text-[8px] font-mono font-extrabold text-slate-500 dark:text-slate-400">
                                {agent.total_calls || 0}ç
                              </span>
                            )}
                            {showField("live_duration") && (
                              <span className="font-mono text-[10px] font-black shrink-0 text-slate-700 dark:text-slate-200">
                                {formatSeconds(liveSec)}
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
                  const loginShiftBadge = renderLoginShiftBadge(agent, "detailed");
                  const callBadges = renderCallStatsBadges(agent, "detailed");
                  const breakBadges = renderBreakUsageBadges(agent, "detailed");

                  return (
                    <div
                      key={cardKey}
                      style={
                        canSeeStatus
                          ? {
                              backgroundColor: hexToRgba(activeHex, 0.10),
                              borderColor: hexToRgba(activeHex, 0.60),
                              boxShadow: `0 6px 18px -6px ${hexToRgba(activeHex, 0.24)}`
                            }
                          : undefined
                      }
                      className={`p-4 sm:p-5 border ${!canSeeStatus ? "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40" : ""} rounded-2xl flex flex-col justify-between gap-3 relative transition-all`}
                    >
                      {canSeeStatus && (
                        <div className="absolute inset-x-0 top-0 h-1.5 rounded-t-2xl overflow-hidden pointer-events-none">
                          <div style={{ backgroundColor: activeHex }} className="w-full h-full" />
                        </div>
                      )}

                      <div className="flex items-start justify-between gap-3 pt-1">
                        <div className="flex items-center gap-3.5 min-w-0 flex-1">
                          <div className="relative shrink-0">
                            <img
                              src={agent.avatar || "https://api.dicebear.com/7.x/avataaars/svg"}
                              alt={agent.name}
                              className="w-12 h-12 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/50 object-cover shadow-sm"
                            />
                            {canSeeStatus && (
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
                            )}
                          </div>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center gap-1.5">
                              <p className="text-sm font-extrabold text-slate-800 dark:text-white truncate">
                                {agent.name}
                              </p>
                              {isSelf && (
                                <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold shrink-0 ${lightBg} ${text}`}>
                                  Siz
                                </span>
                              )}
                            </div>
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
                                  {meta.badgeLabel}
                                </span>
                              )}
                              <span className="px-2 py-0.5 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-800 text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300">
                                Dahili: {agent.extension}
                              </span>
                            </div>
                            {orgBadges}
                          </div>
                        </div>

                        {!isSelf && agent.extension && (
                          <button
                            type="button"
                            onClick={() => handleCallAgent(agent.extension)}
                            title={`${agent.name} (${agent.extension}) Dahilisini Ara`}
                            className={`h-8 w-8 rounded-xl border border-transparent flex items-center justify-center text-white shadow-sm transition-all cursor-pointer shrink-0 ${bg} ${hover}`}
                          >
                            <PhoneCall size={14} />
                          </button>
                        )}
                      </div>

                      {(showField("activity_detail") || showField("live_duration")) && (
                        <div
                          style={{ borderColor: hexToRgba(activeHex, 0.25) }}
                          className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/75 border flex items-center justify-between gap-3"
                        >
                          {showField("activity_detail") ? (
                            <div className="min-w-0 flex-1">
                              <p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">
                                {meta.activityTitle}
                              </p>
                              <p className="text-xs font-extrabold truncate mt-0.5 flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                                {agent.status === "break" && (
                                  <span
                                    style={{ backgroundColor: activeHex }}
                                    className="w-2 h-2 rounded-full shrink-0"
                                  />
                                )}
                                <span className="truncate">{meta.activityValue}</span>
                              </p>
                            </div>
                          ) : <div className="flex-1" />}
                          {showField("live_duration") && (
                            <div className="text-right shrink-0">
                              <p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">
                                Süre
                              </p>
                              <p className="font-mono text-sm font-black mt-0.5 text-slate-800 dark:text-white">
                                {formatSeconds(liveSec)}
                              </p>
                            </div>
                          )}
                        </div>
                      )}

                      {loginShiftBadge}

                      {(callBadges || showField("total_calls")) && (
                        <div
                          style={{ borderColor: hexToRgba(activeHex, 0.25) }}
                          className="pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold text-slate-600 dark:text-slate-300"
                        >
                          <div>{callBadges}</div>
                          {showField("total_calls") && (
                            <span className="px-2.5 py-0.5 rounded-lg bg-white/95 dark:bg-slate-900/95 border border-slate-200/70 dark:border-slate-800 font-extrabold text-slate-800 dark:text-white font-mono shrink-0">
                              Bugün: {agent.total_calls || 0} Çağrı
                            </span>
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
                const loginShiftBadge = renderLoginShiftBadge(agent, "standard");
                const callBadges = renderCallStatsBadges(agent, "standard");
                const breakBadges = renderBreakUsageBadges(agent, "standard");

                return (
                  <div
                    key={cardKey}
                    style={
                      canSeeStatus
                        ? {
                            backgroundColor: hexToRgba(activeHex, 0.10),
                            borderColor: hexToRgba(activeHex, 0.60),
                            boxShadow: `0 4px 14px -4px ${hexToRgba(activeHex, 0.18)}`
                          }
                        : undefined
                    }
                    className={`p-3.5 border ${!canSeeStatus ? "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40" : ""} rounded-2xl flex flex-col justify-between gap-2.5 relative transition-all`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <div className="relative shrink-0">
                          <img
                            src={agent.avatar || "https://api.dicebear.com/7.x/avataaars/svg"}
                            alt={agent.name}
                            className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/40 object-cover"
                          />
                          {canSeeStatus && (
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
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p className="text-xs font-extrabold text-slate-800 dark:text-white truncate">
                              {agent.name}
                            </p>
                            {isSelf && (
                              <span className={`text-[9px] px-1.5 py-0.2 rounded font-bold shrink-0 ${lightBg} ${text}`}>
                                Siz
                              </span>
                            )}
                            <span className="px-1.5 py-0.5 rounded-md bg-white/85 dark:bg-slate-900/85 border border-slate-200/70 dark:border-slate-800 text-[9px] font-mono font-bold text-slate-500 dark:text-slate-400 shrink-0">
                              {agent.extension}
                            </span>
                          </div>
                          {(showField("activity_detail") || showField("live_duration")) && (
                            <p className="text-[10px] font-bold text-slate-600 dark:text-slate-300 truncate mt-0.5 flex items-center gap-1">
                              {agent.status === "break" && (
                                <span
                                  style={{ backgroundColor: activeHex }}
                                  className="w-1.5 h-1.5 rounded-full shrink-0"
                                />
                              )}
                              {showField("activity_detail") && (
                                <span className="truncate">{meta.activityValue}</span>
                              )}
                              {showField("live_duration") && (
                                <span className="font-mono font-black shrink-0 text-slate-700 dark:text-slate-200">
                                  ({formatSeconds(liveSec)})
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
                            {meta.badgeLabel}
                          </span>
                        )}
                        {!isSelf && agent.extension && (
                          <button
                            type="button"
                            onClick={() => handleCallAgent(agent.extension)}
                            title={`${agent.name} (${agent.extension}) Dahilisini Ara`}
                            className={`h-7 w-7 rounded-lg border border-transparent flex items-center justify-center text-white shadow-sm transition-all cursor-pointer ${bg} ${hover}`}
                          >
                            <PhoneCall size={12} />
                          </button>
                        )}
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
                          <span className="px-2 py-0.5 rounded-md bg-white/90 dark:bg-slate-900/90 border border-slate-200/70 dark:border-slate-800 text-[9px] font-extrabold font-mono text-slate-700 dark:text-slate-200 shrink-0">
                            Top: {agent.total_calls || 0}
                          </span>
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

              if (!isGroupingActive) {
                return (
                  <div className={`grid ${gridColsClass}`}>
                    {filteredAgents.map((agent) => renderPeerCard(agent, ""))}
                  </div>
                );
              }

              return (
                <div className="space-y-4">
                  {peerGroups.map((grp) => (
                    <div key={grp.key} className="space-y-2.5">
                      {renderGroupHeader(grp, false)}
                      {!collapsedGroups[grp.key] && (
                        <div className={`grid ${gridColsClass}`}>
                          {grp.agents.map((agent) => renderPeerCard(agent, grp.key))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              );
            })()
          )}
        </div>
      </div>
    </div>
  );
}
