import React, { useState, useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { LayoutDashboard, PhoneCall, List, PhoneMissed, Users, History, Voicemail, MessageSquare, Headphones, Smartphone, PhoneIncoming, Phone, X } from "lucide-react";
import dynamic from "next/dynamic";
import {
  normalizeUiMotionMode,
  runStageViewTransition,
  useStageRevealObserver,
  PanelShimmerSkeleton
} from "../../utils/uiMotion";

const AgentTabFallback = () => (
  <div className="p-6 w-full h-full overflow-hidden">
    <PanelShimmerSkeleton variant="cards" />
  </div>
);

const AgentDashboardTab = dynamic(() => import("./tabs/AgentDashboardTab"), { ssr: false, loading: AgentTabFallback });
const AgentWebphoneTab = dynamic(() => import("./tabs/AgentWebphoneTab"), { ssr: false });
const AgentSpeedDialTab = dynamic(() => import("./tabs/AgentSpeedDialTab"), { ssr: false, loading: AgentTabFallback });
const AgentMissedCallsTab = dynamic(() => import("./tabs/AgentMissedCallsTab"), { ssr: false, loading: AgentTabFallback });
const AgentDirectoryTab = dynamic(() => import("./tabs/AgentDirectoryTab"), { ssr: false, loading: AgentTabFallback });
const AgentHistoryTab = dynamic(() => import("./tabs/AgentHistoryTab"), { ssr: false, loading: AgentTabFallback });
const AgentVoicemailTab = dynamic(() => import("./tabs/AgentVoicemailTab"), { ssr: false, loading: AgentTabFallback });
const AgentChatTab = dynamic(() => import("./tabs/AgentChatTab"), { ssr: false, loading: AgentTabFallback });
const AgentQueuePeersTab = dynamic(() => import("./tabs/AgentQueuePeersTab"), { ssr: false, loading: AgentTabFallback });
const AgentDeskphoneTab = dynamic(() => import("./tabs/AgentDeskphoneTab"), { ssr: false, loading: AgentTabFallback });
import AgentSessionCard from "../phone/AgentSessionCard";
import AgentSupervisorBar from "./AgentSupervisorBar";
import { useTheme, normalizeUiTemplate } from "../../utils/theme";
import { webphoneManager } from "../../utils/webphoneManager";
import { tenantFetch } from "../../utils/apiHost";
import {
  getLastVisitedAgentSubTab,
  saveLastVisitedAgentSubTab
} from "../../utils/landingPagePrefs";

export const ALL_TABS = [
  { id: "dashboard", perm: "call_panel:tab_dashboard", name: "Pano", desc: "Günlük çağrı ve mola özet panosu", icon: LayoutDashboard },
  { id: "webphone", perm: "call_panel:tab_webphone", name: "Web Telefon", desc: "Tarayıcı içi WebRTC telefon ve hat kontrolü", icon: PhoneCall },
  { id: "agents", perm: "call_panel:tab_agents", name: "Temsilciler", desc: "Kuyruktaki diğer temsilcilerin canlı durumu", icon: Headphones },
  { id: "speeddial", perm: "call_panel:tab_speeddial", name: "Hızlı Arama", desc: "Tek tıkla hızlı arama kısayolları", icon: List },
  { id: "missed", perm: "call_panel:tab_missed", name: "Kayıp Çağrı", desc: "Cevapsız kalan çağrıların listesi", icon: PhoneMissed },
  { id: "directory", perm: "call_panel:tab_directory", name: "Rehber", desc: "Dahili aboneler ve müşteri rehberi", icon: Users },
  { id: "history", perm: "call_panel:tab_history", name: "Çağrı Geçmişi", desc: "Geçmiş aramalar ve ses kayıtları", icon: History },
  { id: "voicemail", perm: "call_panel:tab_voicemail", name: "Sesli Posta", desc: "Bırakılan sesli mesaj kayıtları", icon: Voicemail },
  { id: "chat", perm: "call_panel:tab_chat", name: "Sohbet", desc: "Temsilciler arası iç yazışma alanı", icon: MessageSquare },
  { id: "deskphone", perm: "call_panel:tab_deskphone", name: "Masa Telefonum", desc: "Masa telefonu BLF, hızlı arama ve softkey tuş yönetimi", icon: Smartphone },
];

export const TOPBAR_SYSTEM_WIDGET_TOKENS = [
  "widget:search",
  "widget:notifications",
  "widget:theme",
  "widget:profile",
];

export const DEFAULT_TOPBAR_ZONES = {
  left: [],
  center: ["widget:search"],
  right: ["widget:notifications", "widget:theme", "widget:profile"],
};

export const DEFAULT_TOPBAR_PREFS = {
  searchMode: "normal", // "hidden" | "icon" | "normal" | "wide"
  pinnedItems: [], // user-selected feature IDs
  pinStyle: "icon_label", // "icon" | "icon_label"
  maxVisiblePins: 5, // 2..8
  avatarOnly: false,
  showName: true,
  showExtension: false,
  showProfile: true,
  showRole: true,
  layoutZones: {
    left: [],
    center: ["widget:search"],
    right: ["widget:notifications", "widget:theme", "widget:profile"],
  },
};

export function normalizeTopbarPrefs(raw) {
  if (!raw || typeof raw !== "object") {
    return {
      ...DEFAULT_TOPBAR_PREFS,
      pinnedItems: [],
      layoutZones: {
        left: [...DEFAULT_TOPBAR_ZONES.left],
        center: [...DEFAULT_TOPBAR_ZONES.center],
        right: [...DEFAULT_TOPBAR_ZONES.right],
      },
    };
  }
  const validSearchModes = ["hidden", "icon", "normal", "wide"];
  const searchMode = validSearchModes.includes(raw.searchMode) ? raw.searchMode : "normal";
  const pinnedItems = Array.isArray(raw.pinnedItems)
    ? Array.from(new Set(raw.pinnedItems.filter((x) => typeof x === "string" && x.trim().length > 0)))
    : [];
  const pinnedSet = new Set(pinnedItems);
  const pinStyle = raw.pinStyle === "icon" ? "icon" : "icon_label";
  const parsedMax = Number(raw.maxVisiblePins);
  const maxVisiblePins = Number.isFinite(parsedMax) ? Math.min(8, Math.max(2, Math.round(parsedMax))) : 5;
  const avatarOnly = Boolean(raw.avatarOnly);
  const showName = raw.showName === undefined ? true : Boolean(raw.showName);
  const showExtension = raw.showExtension === undefined ? false : Boolean(raw.showExtension);
  const showProfile = raw.showProfile === undefined ? true : Boolean(raw.showProfile);
  const showRole = raw.showRole === undefined ? true : Boolean(raw.showRole);

  const rawZones = raw.layoutZones && typeof raw.layoutZones === "object" ? raw.layoutZones : null;
  const zones = {
    left: [],
    center: [],
    right: [],
  };
  const seenTokens = new Set();

  const acceptToken = (tok) => {
    if (typeof tok !== "string") return false;
    const clean = tok.trim();
    if (!clean || seenTokens.has(clean)) return false;
    if (TOPBAR_SYSTEM_WIDGET_TOKENS.includes(clean)) {
      seenTokens.add(clean);
      return true;
    }
    if (clean.startsWith("pin:")) {
      const fid = clean.slice(4);
      if (fid && pinnedSet.has(fid)) {
        seenTokens.add(clean);
        return true;
      }
    }
    return false;
  };

  if (rawZones) {
    ["left", "center", "right"].forEach((zKey) => {
      const list = Array.isArray(rawZones[zKey]) ? rawZones[zKey] : [];
      list.forEach((tok) => {
        if (acceptToken(tok)) {
          zones[zKey].push(tok.trim());
        }
      });
    });
  } else {
    pinnedItems.forEach((fid) => {
      const pTok = `pin:${fid}`;
      seenTokens.add(pTok);
      zones.left.push(pTok);
    });
    zones.center.push("widget:search");
    seenTokens.add("widget:search");
    ["widget:notifications", "widget:theme", "widget:profile"].forEach((wTok) => {
      zones.right.push(wTok);
      seenTokens.add(wTok);
    });
  }

  // Ensure every system widget token exists exactly once
  if (!seenTokens.has("widget:search")) {
    zones.center.push("widget:search");
    seenTokens.add("widget:search");
  }
  ["widget:notifications", "widget:theme", "widget:profile"].forEach((wTok) => {
    if (!seenTokens.has(wTok)) {
      if (wTok !== "widget:profile") {
        const profIdx = zones.right.indexOf("widget:profile");
        if (profIdx !== -1) {
          zones.right.splice(profIdx, 0, wTok);
        } else {
          zones.right.push(wTok);
        }
      } else {
        zones.right.push(wTok);
      }
      seenTokens.add(wTok);
    }
  });

  // Ensure newly added pinnedItems are placed right after the last existing pin token (or in left zone)
  pinnedItems.forEach((fid) => {
    const pTok = `pin:${fid}`;
    if (!seenTokens.has(pTok)) {
      let inserted = false;
      for (const zKey of ["right", "center", "left"]) {
        for (let i = zones[zKey].length - 1; i >= 0; i -= 1) {
          if (zones[zKey][i].startsWith("pin:")) {
            zones[zKey].splice(i + 1, 0, pTok);
            inserted = true;
            break;
          }
        }
        if (inserted) break;
      }
      if (!inserted) {
        zones.left.push(pTok);
      }
      seenTokens.add(pTok);
    }
  });

  // Bi-directional sync: if caller updated pinnedItems order without passing new layoutZones,
  // map pinnedItems order onto the existing pin slots across zones; otherwise derive pinnedItems from zones.
  const zonePinOrder = [...zones.left, ...zones.center, ...zones.right]
    .filter((t) => t.startsWith("pin:"))
    .map((t) => t.slice(4));

  let syncedPinnedItems = zonePinOrder;
  const samePinCount = zonePinOrder.length === pinnedItems.length;
  const orderDiffers = samePinCount && zonePinOrder.some((id, i) => id !== pinnedItems[i]);

  if (orderDiffers && raw._syncPinsFromZones !== true) {
    let cursor = 0;
    ["left", "center", "right"].forEach((zKey) => {
      zones[zKey] = zones[zKey].map((tok) => {
        if (tok.startsWith("pin:") && cursor < pinnedItems.length) {
          return `pin:${pinnedItems[cursor++]}`;
        }
        return tok;
      });
    });
    syncedPinnedItems = [...pinnedItems];
  }

  return {
    searchMode,
    pinnedItems: syncedPinnedItems,
    pinStyle,
    maxVisiblePins,
    avatarOnly,
    showName,
    showExtension,
    showProfile,
    showRole,
    layoutZones: zones,
  };
}

export const DEFAULT_AUTO_THEME_CONFIG = {
  mode: "manual", // "manual" | "system" | "schedule"
  darkStart: "19:00",
  darkEnd: "07:00",
};

export function normalizeAutoThemeConfig(raw) {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_AUTO_THEME_CONFIG };
  }
  const validModes = ["manual", "system", "schedule"];
  const mode = validModes.includes(raw.mode) ? raw.mode : "manual";
  const timeRe = /^([01]\d|2[0-3]):([0-5]\d)$/;
  const darkStart = typeof raw.darkStart === "string" && timeRe.test(raw.darkStart) ? raw.darkStart : "19:00";
  const darkEnd = typeof raw.darkEnd === "string" && timeRe.test(raw.darkEnd) ? raw.darkEnd : "07:00";
  return { mode, darkStart, darkEnd };
}

export const DEFAULT_CALL_PANEL_PREFS = {
  viewMode: "list", // "list" | "box"
  boxSize: "large", // "large" | "small"
  navPosition: "left", // "left" | "top"
  tabOrder: ALL_TABS.map((t) => t.id),
  topbar: { ...DEFAULT_TOPBAR_PREFS },
  defaultLandingTab: "auto", // "auto" | "last_visited" | <screenId>
  defaultAgentSubTab: "auto", // "auto" | "last_visited" | <subTabId>
  lastVisitedTab: "",
  lastVisitedAgentSubTab: "",
  autoThemeConfig: { ...DEFAULT_AUTO_THEME_CONFIG },
  keyboardShortcuts: {},
  dashboardWidgets: null,
  autoOpenCustomer360OnCall: false,
  uiMotionMode: "fluid", // "fluid" | "minimal" | "off"
  uiTemplate: "classic", // "classic" | "aurora" | "bento" | "linear" | "oled"
  profileAvatar: "",
};

export function normalizeCallPanelPrefs(raw) {
  const defaultOrder = ALL_TABS.map((t) => t.id);
  if (!raw || typeof raw !== "object") {
    return {
      ...DEFAULT_CALL_PANEL_PREFS,
      tabOrder: [...defaultOrder],
      topbar: normalizeTopbarPrefs(null),
      autoThemeConfig: normalizeAutoThemeConfig(null),
      keyboardShortcuts: {},
      dashboardWidgets: null,
      autoOpenCustomer360OnCall: false,
      uiMotionMode: "fluid",
      uiTemplate: "classic",
      profileAvatar: "",
    };
  }
  const viewMode = raw.viewMode === "box" ? "box" : "list";
  const boxSize = raw.boxSize === "small" ? "small" : "large";
  const navPosition = raw.navPosition === "top" ? "top" : "left";
  let tabOrder = Array.isArray(raw.tabOrder) ? raw.tabOrder.filter((id) => defaultOrder.includes(id)) : [];
  for (const id of defaultOrder) {
    if (!tabOrder.includes(id)) {
      tabOrder.push(id);
    }
  }
  const topbar = normalizeTopbarPrefs(raw.topbar);
  const defaultLandingTab =
    typeof raw.defaultLandingTab === "string" && raw.defaultLandingTab.trim()
      ? raw.defaultLandingTab.trim()
      : "auto";
  const defaultAgentSubTab =
    typeof raw.defaultAgentSubTab === "string" && raw.defaultAgentSubTab.trim()
      ? raw.defaultAgentSubTab.trim()
      : "auto";
  const lastVisitedTab =
    typeof raw.lastVisitedTab === "string" ? raw.lastVisitedTab.trim() : "";
  const lastVisitedAgentSubTab =
    typeof raw.lastVisitedAgentSubTab === "string" ? raw.lastVisitedAgentSubTab.trim() : "";
  const autoThemeConfig = normalizeAutoThemeConfig(raw.autoThemeConfig);
  const keyboardShortcuts =
    raw.keyboardShortcuts && typeof raw.keyboardShortcuts === "object" && !Array.isArray(raw.keyboardShortcuts)
      ? { ...raw.keyboardShortcuts }
      : {};
  const dashboardWidgets =
    raw.dashboardWidgets && typeof raw.dashboardWidgets === "object" && !Array.isArray(raw.dashboardWidgets)
      ? {
          order: Array.isArray(raw.dashboardWidgets.order) ? [...raw.dashboardWidgets.order] : [],
          hidden: Array.isArray(raw.dashboardWidgets.hidden) ? [...raw.dashboardWidgets.hidden] : [],
        }
      : null;
  const autoOpenCustomer360OnCall = Boolean(raw.autoOpenCustomer360OnCall);
  const uiMotionMode = normalizeUiMotionMode(raw.uiMotionMode);
  const uiTemplate = normalizeUiTemplate(raw.uiTemplate);
  const profileAvatar = typeof raw.profileAvatar === "string" ? raw.profileAvatar.trim() : "";

  return {
    viewMode,
    boxSize,
    navPosition,
    tabOrder,
    topbar,
    defaultLandingTab,
    defaultAgentSubTab,
    lastVisitedTab,
    lastVisitedAgentSubTab,
    autoThemeConfig,
    keyboardShortcuts,
    dashboardWidgets,
    autoOpenCustomer360OnCall,
    uiMotionMode,
    uiTemplate,
    profileAvatar,
  };
}

function hasSavedCallPanelPrefs(obj) {
  return Boolean(
    obj &&
      typeof obj === "object" &&
      (obj.viewMode ||
        obj.boxSize ||
        obj.navPosition ||
        obj.defaultLandingTab ||
        obj.defaultAgentSubTab ||
        obj.lastVisitedTab ||
        obj.lastVisitedAgentSubTab ||
        obj.autoThemeConfig ||
        obj.keyboardShortcuts ||
        obj.dashboardWidgets ||
        obj.uiMotionMode ||
        obj.uiTemplate ||
        obj.profileAvatar ||
        obj.autoOpenCustomer360OnCall !== undefined ||
        (Array.isArray(obj.tabOrder) && obj.tabOrder.length > 0) ||
        (obj.topbar && typeof obj.topbar === "object"))
  );
}

export function loadCallPanelPrefs(currentUser) {
  if (typeof window === "undefined") {
    return hasSavedCallPanelPrefs(currentUser?.call_panel_prefs)
      ? normalizeCallPanelPrefs(currentUser.call_panel_prefs)
      : { ...DEFAULT_CALL_PANEL_PREFS };
  }
  try {
    const uid =
      currentUser?.id ||
      currentUser?.extension ||
      sessionStorage.getItem("current_user_id") ||
      localStorage.getItem("current_user_id") ||
      "default";

    if (hasSavedCallPanelPrefs(currentUser?.call_panel_prefs)) {
      const serverNormalized = normalizeCallPanelPrefs(currentUser.call_panel_prefs);
      if (uid && uid !== "default") {
        localStorage.setItem(`agent_call_panel_prefs_${uid}`, JSON.stringify(serverNormalized));
      }
      return serverNormalized;
    }

    if (uid && uid !== "default") {
      const userScoped = localStorage.getItem(`agent_call_panel_prefs_${uid}`);
      if (userScoped) {
        return normalizeCallPanelPrefs(JSON.parse(userScoped));
      }
      if (currentUser?.extension && String(currentUser.extension) !== String(uid)) {
        const extScoped = localStorage.getItem(`agent_call_panel_prefs_${currentUser.extension}`);
        if (extScoped) {
          return normalizeCallPanelPrefs(JSON.parse(extScoped));
        }
      }
      return normalizeCallPanelPrefs(null);
    }

    const globalSaved = localStorage.getItem("agent_call_panel_prefs");
    if (globalSaved) {
      return normalizeCallPanelPrefs(JSON.parse(globalSaved));
    }
  } catch (e) {}
  return normalizeCallPanelPrefs(null);
}

export function saveCallPanelPrefs(currentUser, nextPrefs) {
  const normalized = normalizeCallPanelPrefs(nextPrefs);
  if (typeof window !== "undefined") {
    try {
      const uid =
        currentUser?.id ||
        currentUser?.extension ||
        sessionStorage.getItem("current_user_id") ||
        localStorage.getItem("current_user_id") ||
        "default";
      localStorage.setItem(`agent_call_panel_prefs_${uid}`, JSON.stringify(normalized));
      if (currentUser?.extension && String(currentUser.extension) !== String(uid)) {
        localStorage.setItem(`agent_call_panel_prefs_${currentUser.extension}`, JSON.stringify(normalized));
      }
      localStorage.setItem("agent_call_panel_prefs", JSON.stringify(normalized));
      window.dispatchEvent(new CustomEvent("AGENT_PANEL_PREFS_UPDATED", { detail: normalized }));
    } catch (e) {}
  }
  return normalized;
}

function resolveInitialAgentTab(prefs, perms, currentUser = null) {
  const orderMap = new Map();
  (prefs?.tabOrder || []).forEach((id, idx) => orderMap.set(id, idx));
  const orderedAll = [...ALL_TABS].sort((a, b) => {
    const idxA = orderMap.has(a.id) ? orderMap.get(a.id) : 999;
    const idxB = orderMap.has(b.id) ? orderMap.get(b.id) : 999;
    return idxA - idxB;
  });
  const hasConfiguredTabPerms = Array.isArray(perms) && perms.some((p) => p.startsWith("call_panel:tab_"));
  const allowedList = hasConfiguredTabPerms
    ? orderedAll.filter((t) => perms.includes(t.perm))
    : orderedAll;
  const safeAllowed = allowedList.length > 0 ? allowedList : [orderedAll[0] || ALL_TABS[0]];
  const isAllowedId = (id) => safeAllowed.some((t) => t.id === id);

  if (typeof window !== "undefined" && window.__AIDA_PENDING_NOTIF_NAV__?.subTab) {
    const pendingSub = String(window.__AIDA_PENDING_NOTIF_NAV__.subTab).trim();
    if (pendingSub && isAllowedId(pendingSub)) {
      return pendingSub;
    }
  }

  const subPref = String(prefs?.defaultAgentSubTab || "auto").trim();
  if (subPref === "last_visited") {
    const lastSub = getLastVisitedAgentSubTab(currentUser, prefs);
    if (lastSub && isAllowedId(lastSub)) return lastSub;
  } else if (subPref && subPref !== "auto" && isAllowedId(subPref)) {
    return subPref;
  }

  return safeAllowed[0].id;
}

export default function AgentPanel({ backendHost, currentUser, activeCallId, isVisible = true, initialPermissions = null, licenseStatus = null }) {
  const { bg, hover, text, border, ring, lightBg, lightText, borderLight } = useTheme();
  const [panelPrefs, setPanelPrefs] = useState(() => loadCallPanelPrefs(currentUser));
  const [rolePermissions, setRolePermissions] = useState(() =>
    Array.isArray(initialPermissions) && initialPermissions.length > 0 ? initialPermissions : null
  );
  const [activeTab, setActiveTab] = useState(() =>
    resolveInitialAgentTab(
      loadCallPanelPrefs(currentUser),
      Array.isArray(initialPermissions) && initialPermissions.length > 0 ? initialPermissions : null,
      currentUser
    )
  );
  const [pendingDial, setPendingDial] = useState(null);
  const [openInternalPeerReq, setOpenInternalPeerReq] = useState(() => {
    if (typeof window !== "undefined" && window.__AIDA_PENDING_NOTIF_NAV__?.peerSenderId) {
      return {
        peerSenderId: String(window.__AIDA_PENDING_NOTIF_NAV__.peerSenderId),
        ts: Date.now()
      };
    }
    return null;
  });
  const appliedLoginSubTabUserRef = React.useRef(null);
  const hasExplicitNotifSwitchRef = React.useRef(
    typeof window !== "undefined" && Boolean(window.__AIDA_PENDING_NOTIF_NAV__?.subTab)
  );
  const agentStageRef = useRef(null);

  useStageRevealObserver(agentStageRef, `${activeTab}-${isVisible}`);

  const switchAgentSubTab = (nextId) => {
    if (!nextId || nextId === activeTab) return;
    runStageViewTransition(
      agentStageRef.current,
      () => setActiveTab(nextId),
      panelPrefs?.uiMotionMode || "fluid"
    );
  };

  const host = backendHost || (typeof window !== "undefined" ? window.location.host : "localhost:8000");

  useEffect(() => {
    const loaded = loadCallPanelPrefs(currentUser);
    setPanelPrefs(loaded);
    const userKey = currentUser?.id || currentUser?.extension || currentUser?.username || null;
    if (userKey && appliedLoginSubTabUserRef.current !== String(userKey)) {
      appliedLoginSubTabUserRef.current = String(userKey);
      if (!hasExplicitNotifSwitchRef.current && !(typeof window !== "undefined" && window.__AIDA_PENDING_NOTIF_NAV__?.subTab)) {
        const nextSub = resolveInitialAgentTab(
          loaded,
          Array.isArray(initialPermissions) && initialPermissions.length > 0 ? initialPermissions : rolePermissions,
          currentUser
        );
        setActiveTab(nextSub);
      }
    }
  }, [currentUser?.id, currentUser?.extension, currentUser?.call_panel_prefs]);

  useEffect(() => {
    if (typeof window !== "undefined" && activeTab) {
      window.__CURRENT_AGENT_SUBTAB__ = activeTab;
      window.dispatchEvent(new CustomEvent("AGENT_SUBTAB_CHANGED", { detail: activeTab }));
    }
    if (isVisible && currentUser && activeTab) {
      saveLastVisitedAgentSubTab(currentUser, activeTab);
    }
  }, [activeTab, isVisible, currentUser?.id, currentUser?.extension]);

  useEffect(() => {
    if (Array.isArray(initialPermissions) && initialPermissions.length > 0) {
      setRolePermissions(initialPermissions);
    }
  }, [initialPermissions]);

  useEffect(() => {
    const handlePrefsUpdate = (e) => {
      if (e?.detail) {
        setPanelPrefs(normalizeCallPanelPrefs(e.detail));
      } else {
        setPanelPrefs(loadCallPanelPrefs(currentUser));
      }
    };
    window.addEventListener("AGENT_PANEL_PREFS_UPDATED", handlePrefsUpdate);
    return () => window.removeEventListener("AGENT_PANEL_PREFS_UPDATED", handlePrefsUpdate);
  }, [currentUser]);

  useEffect(() => {
    const handleSwitchSubTab = (e) => {
      if (e?.detail?.subTab) {
        hasExplicitNotifSwitchRef.current = true;
        setActiveTab(e.detail.subTab);
      }
      if (e?.detail?.peerSenderId) {
        setOpenInternalPeerReq({
          peerSenderId: String(e.detail.peerSenderId),
          ts: Date.now()
        });
      }
    };
    const handleOpenFullWebphone = () => {
      hasExplicitNotifSwitchRef.current = true;
      setActiveTab("webphone");
    };
    window.addEventListener("SWITCH_AGENT_PANEL_SUBTAB", handleSwitchSubTab);
    window.addEventListener("OPEN_FULL_WEBPHONE", handleOpenFullWebphone);
    window.addEventListener("OPEN_EMBEDDED_CRM_IFRAME", handleOpenFullWebphone);
    return () => {
      window.removeEventListener("SWITCH_AGENT_PANEL_SUBTAB", handleSwitchSubTab);
      window.removeEventListener("OPEN_FULL_WEBPHONE", handleOpenFullWebphone);
      window.removeEventListener("OPEN_EMBEDDED_CRM_IFRAME", handleOpenFullWebphone);
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    const fetchRolePerms = async () => {
      try {
        const protocol = typeof window !== "undefined" ? window.location.protocol : "http:";
        const uid =
          (typeof window !== "undefined" && (sessionStorage.getItem("current_user_id") || localStorage.getItem("current_user_id"))) ||
          currentUser?.id ||
          "admin";
        const res = await tenantFetch(`${protocol}//${host}/api/settings/roles?_t=${Date.now()}`, {
          cache: "no-store",
          headers: { "X-User-ID": String(uid) }
        });
        if (!res.ok) return;
        const data = await res.json();
        const rolesList = Array.isArray(data) ? data : (data?.roles || []);
        const userRoleCode = String(currentUser?.role || "agent").toLowerCase().trim();
        const matchedRole = rolesList.find(
          r =>
            String(r.role_code || "").toLowerCase().trim() === userRoleCode ||
            String(r.name || "").toLowerCase().trim() === userRoleCode ||
            String(r.id || "").toLowerCase().trim() === userRoleCode
        );
        if (mounted && matchedRole) {
          setRolePermissions(Array.isArray(matchedRole.permissions) ? matchedRole.permissions : []);
        }
      } catch (e) {
        console.error("[AgentPanel] Role permissions fetch error:", e);
      }
    };
    fetchRolePerms();
    return () => {
      mounted = false;
    };
  }, [host, currentUser?.role, isVisible]);

  const callPanelPerms = useMemo(() => {
    const perms = Array.isArray(rolePermissions) ? rolePermissions : null;
    const hasConfiguredTabs = perms ? perms.some(p => p.startsWith("call_panel:tab_")) : false;
    const hasConfiguredWebphone = perms
      ? perms.some(p =>
          [
            "call_panel:listen_records",
            "call_panel:view_transcripts",
            "call_panel:webphone_save_contact",
            "call_panel:webphone_transfer",
            "call_panel:webphone_conference",
            "call_panel:webphone_reject",
            "call_panel:webphone_mask_number",
            "call_panel:call_flip",
            "call_panel:noise_suppression",
            "call_panel:voice_dictation",
            "call_panel:live_translation",
            "call_panel:voice_interpreter",
            "call_panel:pause_recording",
            "call_panel:cti_screen_pop",
            "call_panel:ai_note_assistant"
          ].includes(p)
        )
      : false;
    const hasConfiguredAgents = perms ? perms.some(p => p.startsWith("call_panel:agents_")) : false;

    const checkTab = (permCode) => {
      if (!perms || !hasConfiguredTabs) return true;
      return perms.includes(permCode);
    };

    const checkWebphoneFeature = (permCode) => {
      if (!perms) return true;
      if (!hasConfiguredWebphone) {
        if (permCode === "call_panel:listen_records") {
          return currentUser?.role === "admin" || perms.includes("call_panel:listen_records");
        }
        if (permCode === "call_panel:view_transcripts") {
          return (
            currentUser?.role === "admin" ||
            perms.includes("call_panel:view_transcripts") ||
            perms.includes("transcripts:access") ||
            perms.includes("reports_transcripts:access")
          );
        }
        return true;
      }
      if (permCode === "call_panel:view_transcripts" && !perms.includes("call_panel:view_transcripts")) {
        return currentUser?.role === "admin" || perms.includes("transcripts:access");
      }
      return perms.includes(permCode);
    };

    const checkAgentsFeature = (permCode) => {
      if (!perms || !hasConfiguredAgents) return true;
      return perms.includes(permCode);
    };

    const isNorniaRoot = typeof window !== "undefined" && sessionStorage.getItem("is_nornia_root") === "true";
    const licSubs = licenseStatus?.allowed_sub_features;
    const licAllowedFeats = licenseStatus?.allowed_features;
    const hasQueueModLicensed =
      isNorniaRoot ||
      !Array.isArray(licAllowedFeats) ||
      licAllowedFeats.length === 0 ||
      licAllowedFeats.includes("*") ||
      licAllowedFeats.includes("acd_queues");
    const hasAiModLicensed =
      isNorniaRoot ||
      !Array.isArray(licAllowedFeats) ||
      licAllowedFeats.length === 0 ||
      licAllowedFeats.includes("*") ||
      ["ai_agents", "dashboard", "ai_providers", "qa", "live_translator", "ai_whisper", "reports_transcripts"].some((k) =>
        licAllowedFeats.includes(k)
      );
    const hasOmnichannelLicensed =
      isNorniaRoot ||
      !Array.isArray(licAllowedFeats) ||
      licAllowedFeats.length === 0 ||
      licAllowedFeats.includes("*") ||
      licAllowedFeats.includes("omnichannel");
    const isSubLicensed = (subId) => {
      if (isNorniaRoot || !subId) return true;
      if (!Array.isArray(licSubs) || licSubs.includes("*")) return true;
      return licSubs.includes(subId);
    };

    const isRoleAdmin = String(currentUser?.role || "").toLowerCase() === "admin";
    const hasExplicitTranslatorSubs = Boolean(
      perms && (perms.includes("call_panel:live_translation") || perms.includes("call_panel:voice_interpreter"))
    );
    const hasLegacyTranslatorOnly = Boolean(
      perms &&
        !hasExplicitTranslatorSubs &&
        (perms.includes("live_translator:access") || perms.includes("live_translator"))
    );
    const canLiveTranslate =
      hasAiModLicensed &&
      isSubLicensed("live_translation") &&
      (isRoleAdmin || Boolean(perms && perms.includes("call_panel:live_translation")) || hasLegacyTranslatorOnly);
    const canVoiceInterpret =
      hasAiModLicensed &&
      isSubLicensed("voice_interpreter") &&
      (isRoleAdmin || Boolean(perms && perms.includes("call_panel:voice_interpreter")) || hasLegacyTranslatorOnly);
    const canCtiScreenPop =
      isSubLicensed("cti_screen_pop") &&
      (isRoleAdmin ||
        !perms ||
        perms.includes("call_panel:cti_screen_pop") ||
        perms.includes("cti_integration:read") ||
        perms.includes("cti_integration:write"));
    const canPauseRecording =
      isSubLicensed("pause_recording") &&
      (isRoleAdmin || Boolean(perms && perms.includes("call_panel:pause_recording")));
    const canAiNoteAssistant =
      hasAiModLicensed &&
      isSubLicensed("ai_note_assistant") &&
      (isRoleAdmin || checkWebphoneFeature("call_panel:ai_note_assistant"));
    const canNoiseSuppression = hasAiModLicensed && (isRoleAdmin || checkWebphoneFeature("call_panel:noise_suppression"));
    const canVoiceDictation = hasAiModLicensed && (isRoleAdmin || checkWebphoneFeature("call_panel:voice_dictation"));
    const canVoiceBiometricsRead =
      hasAiModLicensed &&
      (isRoleAdmin || !perms || perms.includes("voice_biometrics:read") || perms.includes("voice_biometrics:write"));
    const canVoiceBiometricsWrite =
      hasAiModLicensed &&
      (isRoleAdmin || !perms || perms.includes("voice_biometrics:write"));

    const checkTabWithLicense = (permCode) => {
      if (!hasQueueModLicensed && (permCode === "call_panel:tab_agents" || permCode === "call_panel:tab_missed")) return false;
      if (permCode === "call_panel:tab_voicemail" && !isSubLicensed("voicemail")) return false;
      if (permCode === "call_panel:tab_chat" && !isSubLicensed("internal_chat")) return false;
      if (permCode === "call_panel:tab_deskphone" && !isSubLicensed("deskphone_blf")) return false;
      return checkTab(permCode);
    };

    return {
      rawPermissions: perms || [],
      hasQueueModLicensed,
      hasAiModLicensed,
      hasOmnichannelLicensed,
      canListenRecords: checkWebphoneFeature("call_panel:listen_records"),
      canViewTranscripts: hasAiModLicensed && checkWebphoneFeature("call_panel:view_transcripts"),
      canSaveContact: checkWebphoneFeature("call_panel:webphone_save_contact"),
      canTransfer: checkWebphoneFeature("call_panel:webphone_transfer"),
      canConference: checkWebphoneFeature("call_panel:webphone_conference"),
      canRejectCall: checkWebphoneFeature("call_panel:webphone_reject"),
      canCallFlip: isRoleAdmin || checkWebphoneFeature("call_panel:call_flip"),
      canNoiseSuppression,
      canVoiceDictation,
      canVoiceBiometricsRead,
      canVoiceBiometricsWrite,
      canCtiScreenPop,
      canAiNoteAssistant,
      canLiveTranslate,
      canVoiceInterpret,
      canPauseRecording,
      maskPhoneNumbers: isSubLicensed("mask_number") && Boolean(perms && perms.includes("call_panel:webphone_mask_number")),
      agentsCanSeeStatus: checkAgentsFeature("call_panel:agents_status"),
      agentsCanSeeDuration: checkAgentsFeature("call_panel:agents_duration"),
      agentsCanSeeCallCounts: checkAgentsFeature("call_panel:agents_call_counts"),
      agentsCanSeeLoginLogout: checkAgentsFeature("call_panel:agents_login_logout"),
      checkTab: checkTabWithLicense
    };
  }, [rolePermissions, currentUser?.role, licenseStatus]);

  useEffect(() => {
    webphoneManager.setCtiPermissionAllowed(callPanelPerms.canCtiScreenPop !== false);
  }, [callPanelPerms.canCtiScreenPop]);

  const tabs = useMemo(() => {
    const orderMap = new Map();
    (panelPrefs?.tabOrder || []).forEach((id, idx) => orderMap.set(id, idx));
    const orderedAll = [...ALL_TABS].sort((a, b) => {
      const idxA = orderMap.has(a.id) ? orderMap.get(a.id) : 999;
      const idxB = orderMap.has(b.id) ? orderMap.get(b.id) : 999;
      return idxA - idxB;
    });
    const allowed = orderedAll.filter(t => callPanelPerms.checkTab(t.perm));
    return allowed.length > 0 ? allowed : [orderedAll[0] || ALL_TABS[0]];
  }, [callPanelPerms, panelPrefs?.tabOrder]);

  useEffect(() => {
    if (tabs.length > 0 && !tabs.some(t => t.id === activeTab)) {
      setActiveTab(tabs[0].id);
    }
  }, [tabs, activeTab]);

  useEffect(() => {
    const handleTriggerCall = (e) => {
      if (e.detail) {
        setPendingDial(String(e.detail));
        if (tabs.some(t => t.id === "webphone")) {
          setActiveTab("webphone");
        }
      }
    };
    const handleIncomingCall = () => {
      if (isVisible && tabs.some(t => t.id === "webphone")) {
        setActiveTab("webphone");
      }
    };
    const handleTabReturn = () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      const st = webphoneManager.getState();
      if (isVisible && st.callStatus === "Ringing" && tabs.some(t => t.id === "webphone")) {
        setActiveTab("webphone");
      }
    };
    const handleFocusGroupPickup = () => {
      if (isVisible && tabs.some(t => t.id === "webphone")) {
        setActiveTab("webphone");
      }
    };
    window.addEventListener('TRIGGER_CALL', handleTriggerCall);
    window.addEventListener('INCOMING_WEBPHONE_CALL', handleIncomingCall);
    window.addEventListener('RUNA_FOCUS_GROUP_PICKUP', handleFocusGroupPickup);
    window.addEventListener('focus', handleTabReturn);
    document.addEventListener('visibilitychange', handleTabReturn);

    // Pick up any cold-start tel:/callto: Click-to-Call number queued by Runa Desktop
    try {
      if (typeof window !== "undefined" && window.aidaDesktop && typeof window.aidaDesktop.consumePendingDial === "function") {
        const queuedDial = window.aidaDesktop.consumePendingDial();
        if (queuedDial) {
          setPendingDial(String(queuedDial));
          if (tabs.some(t => t.id === "webphone")) {
            setActiveTab("webphone");
          }
        }
      }
    } catch (e) {}

    return () => {
      window.removeEventListener('TRIGGER_CALL', handleTriggerCall);
      window.removeEventListener('INCOMING_WEBPHONE_CALL', handleIncomingCall);
      window.removeEventListener('RUNA_FOCUS_GROUP_PICKUP', handleFocusGroupPickup);
      window.removeEventListener('focus', handleTabReturn);
      document.removeEventListener('visibilitychange', handleTabReturn);
    };
  }, [isVisible, tabs]);

  const isWebphoneScreenActive = Boolean(isVisible && activeTab === "webphone");
  const [groupRingingCalls, setGroupRingingCalls] = useState(() =>
    (webphoneManager.getState()?.groupRingingCalls || []).filter((rc) => rc && rc.visual_alert !== false)
  );
  const [missedQueueCount, setMissedQueueCount] = useState(0);
  const [unseenDirectMissedCount, setUnseenDirectMissedCount] = useState(0);
  const [unseenChatCount, setUnseenChatCount] = useState(0);
  const [unreadVoicemailCount, setUnreadVoicemailCount] = useState(0);
  const myExt = String(currentUser?.extension || "").trim();
  const myUid = String(currentUser?.id || "").trim();
  const myBadgeKey = myExt || myUid || "anon";
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;

  useEffect(() => {
    const unsub = webphoneManager.subscribe((st) => {
      const vis = (Array.isArray(st?.groupRingingCalls) ? st.groupRingingCalls : []).filter(
        (rc) => rc && rc.visual_alert !== false
      );
      setGroupRingingCalls(vis);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    webphoneManager.setWebphoneScreenActive(isWebphoneScreenActive);
  }, [isWebphoneScreenActive]);

  useEffect(() => {
    if (activeTab === "history" && typeof window !== "undefined") {
      localStorage.setItem(`seen_direct_missed_ts_${myBadgeKey}`, String(Date.now()));
      setUnseenDirectMissedCount(0);
    }
    if (activeTab === "chat" && isVisible && typeof window !== "undefined") {
      localStorage.setItem(`seen_chat_ts_${myBadgeKey}`, String(Date.now()));
    }
  }, [activeTab, myBadgeKey, isVisible]);

  useEffect(() => {
    if (!isVisible) return;
    let mounted = true;
    const pollBadges = async () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      const curTab = activeTabRef.current;
      try {
        const protocol = typeof window !== "undefined" ? window.location.protocol : "http:";
        const now = new Date();
        const todayYmd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
        const canPollOmni = Boolean(callPanelPerms.hasOmnichannelLicensed);
        const [mqRes, callsRes, intChatRes, omniChatRes, vmRes] = await Promise.all([
          fetch(`${protocol}//${host}/api/agent/missed_queue_calls?extension=${encodeURIComponent(myExt)}&user_id=${encodeURIComponent(myUid)}&t=${Date.now()}`),
          myExt
            ? fetch(`${protocol}//${host}/api/calls?extension=${encodeURIComponent(myExt)}&start_date=${todayYmd}&limit=100&t=${Date.now()}`)
            : Promise.resolve(null),
          myExt || myUid
            ? fetch(`${protocol}//${host}/api/agent/chat?extension=${encodeURIComponent(myExt)}&user_id=${encodeURIComponent(myUid)}&deliver=1&t=${Date.now()}`)
            : Promise.resolve(null),
          canPollOmni ? fetch(`${protocol}//${host}/api/omnichannel/chats?t=${Date.now()}`) : Promise.resolve(null),
          (() => {
            const vmRoleLow = String(currentUser?.role || "").trim().toLowerCase();
            const isVmAdmin = ["admin", "superadmin", "supervisor", "manager", "root", "yonetici", "yönetici"].includes(vmRoleLow);
            const savedVmScope = typeof window !== "undefined" ? localStorage.getItem("nornia_vm_scope_mode") : null;
            const vmQueryExt = isVmAdmin && savedVmScope !== "mine" ? "ALL" : myExt;
            return vmQueryExt
              ? fetch(`${protocol}//${host}/api/agent/voicemail?extension=${encodeURIComponent(vmQueryExt)}&only_unread=true&t=${Date.now()}`)
              : Promise.resolve(null);
          })()
        ]);
        if (mounted && vmRes && vmRes.ok) {
          const vmData = await vmRes.json();
          if (typeof vmData?.unread_count === "number") {
            setUnreadVoicemailCount(vmData.unread_count);
          } else if (Array.isArray(vmData)) {
            setUnreadVoicemailCount(vmData.length);
          } else if (Array.isArray(vmData?.items)) {
            setUnreadVoicemailCount(vmData.items.length);
          }
        }
        if (mounted && mqRes && mqRes.ok) {
          const mqData = await mqRes.json();
          setMissedQueueCount(Array.isArray(mqData) ? mqData.length : 0);
        }
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);

        if (mounted && callsRes && callsRes.ok && myExt) {
          const cData = await callsRes.json();
          if (Array.isArray(cData)) {
            const seenTs = Number(
              (typeof window !== "undefined" && localStorage.getItem(`seen_direct_missed_ts_${myBadgeKey}`)) || 0
            );
            const minTs = Math.max(seenTs, todayStart.getTime());

            const directMissed = cData.filter((c) => {
              const hs = String(c.hangup_source || "");
              const isQueue = Boolean(c.is_queue_call || hs.startsWith("queue:"));
              if (isQueue) return false;
              const isOutbound = c.caller_number === myExt;
              if (isOutbound) return false;
              const st = String(c.status || "").toLowerCase();
              const isUnanswered =
                st === "no_answer" || st === "missed" || st === "busy" || st === "cancelled" || st === "failed";
              if (!isUnanswered) return false;
              if (!c.start_time) return false;
              const dt = new Date(c.start_time + (String(c.start_time).endsWith("Z") ? "" : "Z")).getTime();
              return !isNaN(dt) && dt > minTs;
            });
            setUnseenDirectMissedCount(curTab === "history" && isVisible ? 0 : directMissed.length);
          }
        }

        if (mounted) {
          if (curTab === "chat" && isVisible && typeof window !== "undefined") {
            localStorage.setItem(`seen_chat_ts_${myBadgeKey}`, String(Date.now()));
          }
          const seenChatTs = Number(
            (typeof window !== "undefined" && localStorage.getItem(`seen_chat_ts_${myBadgeKey}`)) || 0
          );
          const minChatTs = Math.max(seenChatTs, todayStart.getTime());
          const myKeys = new Set([myExt, myUid].filter(Boolean));
          let totalUnseenChats = 0;

          if (intChatRes && intChatRes.ok) {
            const intData = await intChatRes.json();
            if (Array.isArray(intData)) {
              const unseenInternal = intData.filter((m) => {
                const s = String(m.sender_id || "");
                const r = String(m.receiver_id || "");
                if (myKeys.has(s) || !myKeys.has(r)) return false;
                return !m.read_at;
              });
              totalUnseenChats += unseenInternal.length;
            }
          }

          if (canPollOmni && !(curTab === "chat" && isVisible) && omniChatRes && omniChatRes.ok) {
            const omniData = await omniChatRes.json();
            if (Array.isArray(omniData)) {
              const currentUserFullName = String(currentUser?.full_name || "").toLowerCase().trim();
              const currentUsername = String(currentUser?.username || "").toLowerCase().trim();
              const isAdmin = currentUser?.role === "admin" || currentUsername === "admin";
              const unseenCustomer = omniData.filter((s) => {
                if (s.assigned_agent !== "human") return false;
                const assignedUser = String(s.assigned_user || "").toLowerCase().trim();
                const isAssignedToMe =
                  !assignedUser ||
                  assignedUser === currentUserFullName ||
                  assignedUser === currentUsername ||
                  isAdmin;
                if (!isAssignedToMe) return false;
                if (!s.last_message_time) return false;
                let iso = String(s.last_message_time);
                if (!iso.endsWith("Z") && !iso.includes("+") && !iso.includes("-", 10)) iso += "Z";
                const dt = new Date(iso).getTime();
                return !isNaN(dt) && dt > minChatTs;
              });
              totalUnseenChats += unseenCustomer.length;
            }
          }

          setUnseenChatCount(totalUnseenChats);
        }
      } catch (e) {}
    };

    const handleMqUpdate = (e) => {
      if (typeof e?.detail === "number") {
        setMissedQueueCount(e.detail);
      }
    };
    const handleInternalReadSync = () => {
      pollBadges();
    };
    const handleVoicemailUpdate = (e) => {
      if (typeof e?.detail === "number") {
        setUnreadVoicemailCount(e.detail);
      } else {
        pollBadges();
      }
    };
    window.addEventListener("MISSED_QUEUE_CALLS_UPDATED", handleMqUpdate);
    window.addEventListener("INTERNAL_CHAT_READ_SYNC", handleInternalReadSync);
    window.addEventListener("VOICEMAIL_UNREAD_UPDATED", handleVoicemailUpdate);
    pollBadges();
    const timer = setInterval(pollBadges, 12000);
    return () => {
      mounted = false;
      window.removeEventListener("MISSED_QUEUE_CALLS_UPDATED", handleMqUpdate);
      window.removeEventListener("INTERNAL_CHAT_READ_SYNC", handleInternalReadSync);
      window.removeEventListener("VOICEMAIL_UNREAD_UPDATED", handleVoicemailUpdate);
      clearInterval(timer);
    };
  }, [host, myExt, myUid, myBadgeKey, isVisible, callPanelPerms.hasOmnichannelLicensed, currentUser?.full_name, currentUser?.username, currentUser?.role]);

  const prevAgentSubTabRef = React.useRef(null);
  useEffect(() => {
    if (!isVisible || !activeTab) return;
    if (prevAgentSubTabRef.current === null) {
      prevAgentSubTabRef.current = activeTab;
      return;
    }
    if (prevAgentSubTabRef.current === activeTab) return;
    prevAgentSubTabRef.current = activeTab;

    const SUB_TAB_LABELS = {
      webphone: "Çağrı Paneli > Web Telefon",
      dashboard: "Çağrı Paneli > Özet & Mola",
      agents: "Çağrı Paneli > Kuyruk Ekibi",
      speeddial: "Çağrı Paneli > Hızlı Arama",
      missed: "Çağrı Paneli > Cevapsız Çağrılar",
      history: "Çağrı Paneli > Çağrı Geçmişi",
      voicemail: "Çağrı Paneli > Sesli Mesajlar",
      directory: "Çağrı Paneli > Rehber",
      chat: "Çağrı Paneli > Sohbet",
      deskphone: "Çağrı Paneli > Masaüstü Telefon"
    };
    const label = SUB_TAB_LABELS[activeTab] || `Çağrı Paneli > ${activeTab}`;
    const uid = currentUser?.id || currentUser?.extension || myUid || myExt;
    if (!uid || typeof window === "undefined") return;
    const protocol = window.location.protocol === "https:" ? "https:" : "http:";
    fetch(`${protocol}//${host}/api/audit/activity`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-User-ID": String(uid)
      },
      body: JSON.stringify({
        user_id: String(uid),
        action: "PAGE_VIEW",
        module: "Call Panel",
        screen_name: label,
        summary: `Kullanıcı '${label}' sekmesine geçiş yaptı.`
      })
    }).catch(() => {});
  }, [activeTab, isVisible, host, currentUser, myUid, myExt]);

  const isTopNav = panelPrefs?.navPosition === "top";
  const [topNavSlot, setTopNavSlot] = useState(null);

  useEffect(() => {
    if (typeof document === "undefined" || !isTopNav || !isVisible) {
      setTopNavSlot(null);
      return;
    }
    const findSlot = () => {
      const el = document.getElementById("agent-top-nav-slot");
      if (el) {
        setTopNavSlot((prev) => (prev === el ? prev : el));
        return true;
      }
      return false;
    };
    if (!findSlot()) {
      const timer = setInterval(() => {
        if (findSlot()) clearInterval(timer);
      }, 50);
      return () => clearInterval(timer);
    }
  }, [isTopNav, isVisible, activeTab, currentUser]);

  const activeTopSlot =
    isTopNav && isVisible && typeof document !== "undefined"
      ? document.getElementById("agent-top-nav-slot") || topNavSlot
      : null;

  const renderHorizontalNavContent = () => (
    <div className="flex items-center justify-between gap-2 w-full min-w-0">
      <div className="flex items-center gap-0.5 overflow-x-auto py-1 no-scrollbar min-w-0">
        {tabs.map((tab) => {
          const isSelected = activeTab === tab.id;
          const showMissedBadge = tab.id === "missed" && missedQueueCount > 0;
          const showHistoryDot = tab.id === "history" && unseenDirectMissedCount > 0;
          const showChatBadge = tab.id === "chat" && unseenChatCount > 0;
          const showVoicemailBadge = tab.id === "voicemail" && unreadVoicemailCount > 0;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => switchAgentSubTab(tab.id)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                isSelected
                  ? `${bg} text-white shadow-sm`
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80"
              }`}
            >
              <tab.icon size={14} className="shrink-0" />
              <span>{tab.name}</span>
              {showMissedBadge && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[9px] font-extrabold shrink-0 ${
                    isSelected ? "bg-white text-rose-600" : "bg-rose-500 text-white animate-pulse"
                  }`}
                >
                  {missedQueueCount}
                </span>
              )}
              {showHistoryDot && (
                <span className="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-rose-500 text-white shrink-0 animate-pulse">
                  {unseenDirectMissedCount}
                </span>
              )}
              {showChatBadge && (
                <span className="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-rose-500 text-white shrink-0 animate-pulse">
                  {unseenChatCount}
                </span>
              )}
              {showVoicemailBadge && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[9px] font-extrabold shrink-0 ${
                    isSelected ? "bg-white text-rose-600" : "bg-rose-500 text-white animate-pulse"
                  }`}
                  title={`${unreadVoicemailCount} okunmamış sesli posta`}
                >
                  {unreadVoicemailCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {callPanelPerms.hasQueueModLicensed && (
        <AgentSessionCard
          backendHost={backendHost}
          currentUser={currentUser}
          activeCallId={activeCallId}
          headerBar={true}
          isVisible={isVisible}
        />
      )}
    </div>
  );

  return (
    <div className={`flex ${isTopNav ? "flex-col" : ""} h-full w-full gap-4 animate-in fade-in zoom-in-95 duration-300 overflow-hidden`}>
      {/* Top Navigation Portal directly into the main Header Bar (when navPosition === "top") */}
      {isTopNav && isVisible && activeTopSlot && createPortal(renderHorizontalNavContent(), activeTopSlot)}

      {/* Left Vertical Sidebar & Tabs + Agent Session Card (when navPosition === "left") */}
      {!isTopNav && (
        <div
          className={`w-64 shrink-0 bg-white dark:bg-slate-900 border ${borderLight} rounded-2xl shadow-sm p-3 h-full overflow-y-auto hidden md:flex md:flex-col transition-all duration-200`}
        >
          <div className="flex flex-col space-y-1.5">
            {tabs.map((tab) => {
              const isSelected = activeTab === tab.id;
              const showMissedBadge = tab.id === "missed" && missedQueueCount > 0;
              const showHistoryDot = tab.id === "history" && unseenDirectMissedCount > 0;
              const showChatBadge = tab.id === "chat" && unseenChatCount > 0;
              const showVoicemailBadge = tab.id === "voicemail" && unreadVoicemailCount > 0;
              return (
                <button
                  key={tab.id}
                  onClick={() => switchAgentSubTab(tab.id)}
                  className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl font-medium transition-all text-left w-full ${
                    isSelected
                      ? `${bg} text-white shadow-md`
                      : `text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800`
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <tab.icon size={18} className="shrink-0" />
                    <span className="text-sm truncate">{tab.name}</span>
                  </span>
                  {showMissedBadge && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                        isSelected
                          ? "bg-white text-rose-600"
                          : "bg-rose-500 text-white animate-pulse"
                      }`}
                      title={`${missedQueueCount} adet geri dönülmemiş kuyruk kayıp çağrısı`}
                    >
                      {missedQueueCount}
                    </span>
                  )}
                  {showHistoryDot && (
                    <span
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-500 text-white shrink-0 animate-pulse"
                      title={`${unseenDirectMissedCount} yeni doğrudan cevapsız çağrı`}
                    >
                      {unseenDirectMissedCount}
                    </span>
                  )}
                  {showChatBadge && (
                    <span
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-500 text-white shrink-0 animate-pulse"
                      title={`${unseenChatCount} yeni sohbet mesajı`}
                    >
                      {unseenChatCount}
                    </span>
                  )}
                  {showVoicemailBadge && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                        isSelected
                          ? "bg-white text-rose-600"
                          : "bg-rose-500 text-white animate-pulse"
                      }`}
                      title={`${unreadVoicemailCount} okunmamış sesli posta`}
                    >
                      {unreadVoicemailCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Agent Session & Break Status Card placed below Sohbet (only shown if ACD queues licensed & user is in a queue) */}
          {callPanelPerms.hasQueueModLicensed && (
            <AgentSessionCard
              backendHost={backendHost}
              currentUser={currentUser}
              activeCallId={activeCallId}
              compact={true}
              isVisible={isVisible}
            />
          )}
        </div>
      )}

      {/* Mobile Tabs (Horizontal) - Just in case on small screens */}
      {!isTopNav && (
        <div className={`md:hidden shrink-0 bg-white dark:bg-slate-900 border ${borderLight} rounded-2xl shadow-sm p-3 w-full overflow-x-auto`}>
          <div className="flex space-x-2 min-w-max">
            {tabs.map(tab => {
              const isSelected = activeTab === tab.id;
              const showMissedBadge = tab.id === "missed" && missedQueueCount > 0;
              const showHistoryDot = tab.id === "history" && unseenDirectMissedCount > 0;
              const showChatBadge = tab.id === "chat" && unseenChatCount > 0;
              const showVoicemailBadge = tab.id === "voicemail" && unreadVoicemailCount > 0;
              return (
                <button
                  key={tab.id}
                  onClick={() => switchAgentSubTab(tab.id)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl font-medium transition-all ${
                    isSelected
                      ? `${bg} text-white shadow-md`
                      : `text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800`
                  }`}
                >
                  <tab.icon size={16} />
                  <span className="text-xs">{tab.name}</span>
                  {showMissedBadge && (
                    <span className="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-rose-500 text-white">
                      {missedQueueCount}
                    </span>
                  )}
                  {showHistoryDot && (
                    <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                  )}
                  {showChatBadge && (
                    <span className="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-rose-500 text-white animate-pulse">
                      {unseenChatCount}
                    </span>
                  )}
                  {showVoicemailBadge && (
                    <span className="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-rose-500 text-white animate-pulse">
                      {unreadVoicemailCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab Content Area */}
      <div
        ref={agentStageRef}
        data-aida-agent-stage="1"
        className={`flex-1 h-full min-w-0 flex flex-col overflow-hidden relative rounded-3xl bg-white dark:bg-slate-900 shadow-sm border ${borderLight}`}
      >
        <div
          data-aida-webphone-wrapper="1"
          className={activeTab === "webphone" ? "flex-1 min-h-0 w-full h-full aida-panel-enter" : "hidden"}
        >
          <AgentWebphoneTab
            backendHost={host}
            currentUser={currentUser}
            activeCallId={activeCallId}
            pendingDial={pendingDial}
            setPendingDial={setPendingDial}
            isWebphoneScreenActive={isWebphoneScreenActive}
            callPanelPerms={callPanelPerms}
          />
        </div>
        {activeTab !== "webphone" && (
          <div key={activeTab} className="flex-1 min-h-0 w-full h-full aida-panel-enter">
            {activeTab === "dashboard" && <AgentDashboardTab backendHost={host} currentUser={currentUser} callPanelPerms={callPanelPerms} panelPrefs={panelPrefs} showBreaks={callPanelPerms.hasQueueModLicensed} />}
            {activeTab === "agents" && <AgentQueuePeersTab backendHost={host} currentUser={currentUser} callPanelPerms={callPanelPerms} panelPrefs={panelPrefs} />}
            {activeTab === "speeddial" && <AgentSpeedDialTab backendHost={host} currentUser={currentUser} callPanelPerms={callPanelPerms} panelPrefs={panelPrefs} />}
            {activeTab === "missed" && <AgentMissedCallsTab backendHost={host} currentUser={currentUser} callPanelPerms={callPanelPerms} panelPrefs={panelPrefs} />}
            {activeTab === "directory" && <AgentDirectoryTab backendHost={host} currentUser={currentUser} callPanelPerms={callPanelPerms} panelPrefs={panelPrefs} />}
            {activeTab === "history" && <AgentHistoryTab backendHost={host} currentUser={currentUser} callPanelPerms={callPanelPerms} panelPrefs={panelPrefs} />}
            {activeTab === "voicemail" && (
              <AgentVoicemailTab
                backendHost={host}
                currentUser={currentUser}
                callPanelPerms={callPanelPerms}
                panelPrefs={panelPrefs}
                onUnreadCountChange={setUnreadVoicemailCount}
              />
            )}
            {activeTab === "chat" && (
              <AgentChatTab
                backendHost={host}
                currentUser={currentUser}
                callPanelPerms={callPanelPerms}
                panelPrefs={panelPrefs}
                isVisible={Boolean(isVisible && activeTab === "chat")}
                allowCustomerChat={callPanelPerms.hasOmnichannelLicensed}
                openPeerRequest={openInternalPeerReq}
                onPeerOpened={() => {
                  setOpenInternalPeerReq(null);
                  if (typeof window !== "undefined") {
                    window.__AIDA_PENDING_CHAT_PEER__ = null;
                    window.__AIDA_PENDING_NOTIF_NAV__ = null;
                  }
                }}
              />
            )}
            {activeTab === "deskphone" && <AgentDeskphoneTab backendHost={host} currentUser={currentUser} />}
          </div>
        )}
        {/* Supervisor Broadcast / Screen Consent Bar rendered visually on top via order-first while keeping WebPhone wrapper as firstElementChild */}
        <section className="order-first shrink-0 empty:hidden">
          <AgentSupervisorBar backendHost={host} currentUser={currentUser} />
        </section>
        {/* Global Runa Desktop / Mobile / Agent Panel Group Pickup Alert Banner (visible across all non-webphone tabs) */}
        {activeTab !== "webphone" && groupRingingCalls.length > 0 && (
          <section className="absolute top-3 left-3 right-3 z-40 space-y-2 pointer-events-none">
            {groupRingingCalls.slice(0, 2).map((rc) => {
              const callerTxt = rc.caller_name
                ? `${rc.caller_name} (${rc.caller_number || ""})`
                : rc.caller_number || "Bilinmeyen Numara";
              return (
                <div
                  key={`${rc.ringing_extension}_${rc.caller_number || rc.call_id || ""}`}
                  className="pointer-events-auto p-3 sm:p-3.5 rounded-2xl border-2 border-amber-400 dark:border-amber-500/80 bg-amber-50/95 dark:bg-slate-900/95 backdrop-blur-md shadow-xl flex flex-wrap items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 duration-200"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-9 w-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                      <PhoneIncoming size={16} className="animate-bounce" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-500 text-white">
                          Grubunda Çağrı Var
                        </span>
                        {rc.group_name && (
                          <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300 truncate">
                            • {rc.group_name}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-slate-700 dark:text-slate-200">
                        <span>
                          <strong>Dahili:</strong> {rc.ringing_extension}
                          {rc.ringing_name ? ` (${rc.ringing_name})` : ""}
                        </span>
                        <span className="font-mono font-bold text-amber-700 dark:text-amber-300 truncate">
                          {callerTxt}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 ml-auto">
                    <button
                      type="button"
                      onClick={() => {
                        if (tabs.some(t => t.id === "webphone")) {
                          setActiveTab("webphone");
                        }
                        webphoneManager.pickupGroupCall(rc);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                    >
                      <Phone size={13} />
                      <span>Çağrıyı Çek ({rc.ringing_extension})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => webphoneManager.dismissGroupRingingCall(rc)}
                      title="Bildirimi Gizle"
                      className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </section>
        )}
      </div>
    </div>
  );
}
