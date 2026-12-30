import React, { useState, useEffect, useLayoutEffect, useRef } from "react";
import { getApiBaseUrl, tenantFetch } from "../../utils/apiHost";
import LicenseQuotaModal from "../common/LicenseQuotaModal";
import { useLicenseQuotaGuard } from "../../utils/useLicenseQuotaGuard";
import {
  UnifiedListCard,
  UnifiedListHeader,
  UnifiedListBody,
  UnifiedListRow
} from "../common/UnifiedListCard";
import TablePagination from "../ui/TablePagination";
import { 
  GitBranch, 
  Save, 
  Plus, 
  Trash2, 
  Volume2, 
  Shuffle, 
  Database, 
  ArrowRight, 
  CheckCircle,
  HelpCircle,
  Settings,
  Bot,
  Layers,
  X,
  FileText,
  Activity,
  Play,
  Edit,
  Edit2,
  Search,
  ArrowLeft,
  Server,
  Hash,
  Clock,
  AlertTriangle,
  PhoneOff,
  LogIn,
  LogOut,
  Lock,
  PhoneIncoming,
  Users,
  ChevronsRight,
  ChevronsLeft,
  Calendar,
  Coffee,
  Copy,
  Clipboard,
  Undo2,
  MousePointer
} from "lucide-react";
import ConfirmDeleteModal from "../dashboard/ConfirmDeleteModal";
import { useTheme } from "../../utils/theme";

export default function CallFlowEditor({ backendHost = "localhost:8000", onEditStateChange, onOpenWorkHours, hasQueuesLicense = true, hasAiLicense = true, hasOmnichannelLicense = true }) {
  const { bg, hover, text, border, ring, lightBg, lightText, borderLight, colorCode } = useTheme();
  const { guardQuota, quotaModalProps } = useLicenseQuotaGuard(backendHost, "call_flows");
  const [viewMode, setViewMode] = useState("list"); // list, edit
  const [workflows, setWorkflows] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [listPage, setListPage] = useState(1);
  const [listPageSize, setListPageSize] = useState(25);
  
  // Current editing workflow states
  const [currentWfId, setCurrentWfId] = useState(null);
  const [workflowName, setWorkflowName] = useState("");
  const [workflowStatus, setWorkflowStatus] = useState("draft");
  const [nodes, setNodes] = useState([]);
  const [connections, setConnections] = useState([]);
  const [trunkId, setTrunkId] = useState(1);
  const [trunks, setTrunks] = useState([]);
  const [aiAgents, setAiAgents] = useState([]);
  const [systemUsers, setSystemUsers] = useState([]);
  const [queues, setQueues] = useState([]);
  const [ringGroups, setRingGroups] = useState([]);
  const [inboundRules, setInboundRules] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [systemWorkHours, setSystemWorkHours] = useState(null);
  const [systemWorkHoursLoading, setSystemWorkHoursLoading] = useState(false);
  
  const [newHolidayDate, setNewHolidayDate] = useState("");
  const [newHolidayLabel, setNewHolidayLabel] = useState("");
  const [newAgentIntent, setNewAgentIntent] = useState("");
  const [newAgentTargetType, setNewAgentTargetType] = useState("dahili");
  const [newAgentTargetValue, setNewAgentTargetValue] = useState("");
  const [isNodeModalOpen, setIsNodeModalOpen] = useState(false);
  const [menuExtSearch, setMenuExtSearch] = useState("");
  const nodeDialogRef = useRef(null);
  
  const [loading, setLoading] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [workflowError, setWorkflowError] = useState("");

  useEffect(() => {
    if (workflowError) {
      const timer = setTimeout(() => {
        setWorkflowError("");
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [workflowError]);

  
  // Custom Delete Modal states
  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  // Live CallFlow Simulator states
  const [isSimulatorOpen, setIsSimulatorOpen] = useState(false);
  const [simCallerNumber, setSimCallerNumber] = useState("05321234567");
  const [simDidNumber, setSimDidNumber] = useState("08503607390");
  const [simDtmfInput, setSimDtmfInput] = useState("12345");
  const [simRunning, setSimRunning] = useState(false);
  const [simResult, setSimResult] = useState(null);
  const [simVisitedNodeIds, setSimVisitedNodeIds] = useState([]);

  const handleRunSimulation = async () => {
    setSimRunning(true);
    setSimResult(null);
    try {
      const res = await tenantFetch(`${API_BASE}/api/settings/call-flow/simulate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nodes,
          connections,
          caller_number: simCallerNumber,
          did_number: simDidNumber,
          dtmf_input: simDtmfInput
        })
      });
      const data = await res.json();
      setSimResult(data);
      if (Array.isArray(data.visited_node_ids)) {
        setSimVisitedNodeIds(data.visited_node_ids);
      }
    } catch (err) {
      setSimResult({ status: "error", message: String(err) });
    } finally {
      setSimRunning(false);
    }
  };

  // Interaction states for Canvas Editor
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [selectedNodeIds, setSelectedNodeIds] = useState([]); // Multi-selected node IDs (marquee / Shift+click)
  const [selectedConnectionId, setSelectedConnectionId] = useState(null);
  const [draggingNodeId, setDraggingNodeId] = useState(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [multiDragAnchor, setMultiDragAnchor] = useState(null); // { startX, startY, initialPositions: { [id]: {x,y} } }
  const [selectionBox, setSelectionBox] = useState(null); // { x1, y1, x2, y2, additive, baseIds }
  const [connectingFrom, setConnectingFrom] = useState(null); // { nodeId, portId }
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [clipboardInfo, setClipboardInfo] = useState(() => {
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem("nornia_callflow_clipboard_v1");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed?.nodes) && parsed.nodes.length > 0) return parsed;
        }
      } catch (_) {}
    }
    return null;
  });
  const [undoStack, setUndoStack] = useState([]);
  const [canvasToast, setCanvasToast] = useState("");
  const canvasToastTimerRef = useRef(null);
  const didMarqueeDragRef = useRef(false);
  const dragHistorySavedRef = useRef(false);
  const pasteCountRef = useRef(0);

  const showCanvasToast = (msg) => {
    setCanvasToast(msg);
    if (canvasToastTimerRef.current) clearTimeout(canvasToastTimerRef.current);
    canvasToastTimerRef.current = setTimeout(() => setCanvasToast(""), 2600);
  };

  const pushUndoSnapshot = (curNodes, curConns) => {
    try {
      const snap = {
        nodes: JSON.parse(JSON.stringify(curNodes || [])),
        connections: JSON.parse(JSON.stringify(curConns || [])),
      };
      setUndoStack((prev) => [...prev.slice(-19), snap]);
    } catch (_) {}
  };

  const readStoredClipboard = () => {
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem("nornia_callflow_clipboard_v1");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed?.nodes) && parsed.nodes.length > 0) return parsed;
        }
      } catch (_) {}
    }
    return clipboardInfo;
  };
  
  const canvasRef = useRef(null);
  const nodesContainerRef = useRef(null);
  const [portOffsets, setPortOffsets] = useState({});
  const API_BASE = getApiBaseUrl(backendHost);

  const nodesLayoutKey = viewMode === "edit"
    ? nodes
        .map((n) =>
          `${n.id}|${n.type}|${n.title || ""}|${n.value || ""}|${(n.options || []).join(",")}|${Boolean(n.extra_fields?.play_announcement)}`
        )
        .join(";")
    : "";

  useLayoutEffect(() => {
    if (viewMode !== "edit" || !nodesContainerRef.current) return undefined;
    const measurePorts = () => {
      const container = nodesContainerRef.current;
      if (!container) return;
      const nextOffsets = {};
      const nodeEls = container.querySelectorAll("[data-callflow-node-id]");
      nodeEls.forEach((nodeEl) => {
        const nid = nodeEl.getAttribute("data-callflow-node-id");
        if (!nid) return;
        const nRect = nodeEl.getBoundingClientRect();
        if (!nRect.width && !nRect.height) return;
        const portEls = nodeEl.querySelectorAll("[data-port-id]");
        portEls.forEach((portEl) => {
          const pid = portEl.getAttribute("data-port-id");
          if (!pid) return;
          const pRect = portEl.getBoundingClientRect();
          nextOffsets[`${nid}::${pid}`] = {
            dx: pRect.left - nRect.left + pRect.width / 2,
            dy: pRect.top - nRect.top + pRect.height / 2,
          };
        });
      });
      setPortOffsets((prev) => {
        const prevKeys = Object.keys(prev);
        const nextKeys = Object.keys(nextOffsets);
        if (
          prevKeys.length === nextKeys.length &&
          nextKeys.every(
            (k) =>
              prev[k] &&
              Math.abs(prev[k].dx - nextOffsets[k].dx) < 0.25 &&
              Math.abs(prev[k].dy - nextOffsets[k].dy) < 0.25
          )
        ) {
          return prev;
        }
        return nextOffsets;
      });
    };
    measurePorts();
    const rafId = window.requestAnimationFrame(measurePorts);
    return () => window.cancelAnimationFrame(rafId);
  }, [viewMode, nodesLayoutKey, currentWfId]);


  // Fetch workflows list
  const fetchWorkflows = () => {
    setLoading(true);
    fetch(`${API_BASE}/api/settings/call-flow/workflows`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setWorkflows(data);
      })
      .catch((err) => console.error("[CallFlow] Workflows load error:", err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchWorkflows();
    
    // Fetch trunks
    fetch(`${API_BASE}/api/settings/trunks`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setTrunks(data);
      })
      .catch((err) => console.error("[CallFlow] Trunks load error:", err));

    // Fetch AI Agents
    fetch(`${API_BASE}/api/settings/ai-agents`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setAiAgents(data);
      })
      .catch((err) => console.error("[CallFlow] AI Agents load error:", err));

    // Fetch System Users (Callable numeric extensions only; tenant-isolated)
    tenantFetch(`${API_BASE}/api/settings/users`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setSystemUsers(data.filter((u) => {
            const ext = String(u?.extension || "").trim();
            const uid = String(u?.id || "").trim().toLowerCase();
            const uname = String(u?.username || "").trim().toLowerCase();
            return /^\d+$/.test(ext) && ext !== "9999" && uid !== "admin" && uid !== "9999" && uname !== "admin";
          }));
        }
      })
      .catch((err) => console.error("[CallFlow] System users load error:", err));

    // Fetch Queues (tenant-isolated)
    tenantFetch(`${API_BASE}/api/settings/queues`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setQueues(data);
      })
      .catch((err) => console.error("[CallFlow] Queues load error:", err));

    // Fetch Ring Groups (Çalma Grupları)
    tenantFetch(`${API_BASE}/api/settings/ring-groups`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setRingGroups(data);
      })
      .catch((err) => console.error("[CallFlow] RingGroups load error:", err));

    // Fetch Inbound Rules (to display which rules route into each Call Flow)
    tenantFetch(`${API_BASE}/api/settings/inbound_rules`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setInboundRules(data);
        else if (Array.isArray(data?.rules)) setInboundRules(data.rules);
      })
      .catch((err) => console.error("[CallFlow] Inbound rules load error:", err));

    // Fetch Announcements
    tenantFetch(`${API_BASE}/api/settings/announcements`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setAnnouncements(data);
      })
      .catch((err) => console.error("[CallFlow] Announcements load error:", err));

    // Fetch Central System Work Hours & Holidays
    fetchSystemWorkHours();
  }, []);

  const fetchSystemWorkHours = async () => {
    setSystemWorkHoursLoading(true);
    try {
      const res = await tenantFetch(`${API_BASE}/api/settings/work-hours`);
      if (res.ok) {
        const data = await res.json();
        if (data && typeof data === "object") {
          setSystemWorkHours(data);
        }
      }
    } catch (err) {
      console.error("[CallFlow] System work hours load error:", err);
    } finally {
      setSystemWorkHoursLoading(false);
    }
  };

  // Refresh central work hours when opening a timerule or menu node modal
  useEffect(() => {
    if (!isNodeModalOpen || !selectedNodeId) return;
    const activeN = nodes.find((n) => n.id === selectedNodeId);
    if (activeN && (activeN.type === "timerule" || activeN.type === "menu")) {
      fetchSystemWorkHours();
    }
  }, [isNodeModalOpen, selectedNodeId]);

  // Sync isNodeModalOpen with selectedNodeId
  useEffect(() => {
    const selectedNode = nodes.find((n) => n.id === selectedNodeId);
    if (selectedNode) {
      setIsNodeModalOpen(true);
    } else {
      setIsNodeModalOpen(false);
    }
  }, [selectedNodeId, nodes]);

  // Manage native <dialog> modal lifecycle with showModal()
  useEffect(() => {
    const dlg = nodeDialogRef.current;
    if (!dlg) return;
    if (isNodeModalOpen) {
      if (!dlg.open) {
        try {
          dlg.showModal();
        } catch (e) {
          dlg.setAttribute("open", "");
        }
      }
    } else if (dlg.open) {
      dlg.close();
    }
  }, [isNodeModalOpen, selectedNodeId]);

  const closeNodeModal = () => {
    if (nodeDialogRef.current?.open) {
      nodeDialogRef.current.close();
    }
    setIsNodeModalOpen(false);
    setSelectedNodeId(null);
  };

  // Normalize legacy DID / trunk_start nodes into a single locked 'start' ("Akış Başlangıcı") entry node
  const normalizeWorkflowGraph = (rawNodes, rawConns) => {
    const srcNodes = Array.isArray(rawNodes) ? rawNodes : [];
    const srcConns = Array.isArray(rawConns) ? rawConns : [];
    let primaryStart = null;
    const duplicateStartIds = new Set();
    const normNodes = [];

    for (const n of srcNodes) {
      if (!n || typeof n !== "object") continue;
      const nType = String(n.type || "").toLowerCase();
      if (["start", "did", "trunk_start", "inbound"].includes(nType)) {
        const oldTitle = String(n.title || "").trim();
        const cleanTitle =
          !oldTitle || oldTitle.toLowerCase().includes("did") || ["start", "trunk_start"].includes(oldTitle.toLowerCase())
            ? "Akış Başlangıcı"
            : oldTitle;
        const cleanExtra = n.extra_fields && typeof n.extra_fields === "object" ? { ...n.extra_fields } : {};
        delete cleanExtra.did_numbers;
        delete cleanExtra.is_wildcard;
        const converted = {
          ...n,
          type: "start",
          title: cleanTitle,
          value: "Çağrı Girişi",
          extra_fields: Object.keys(cleanExtra).length > 0 ? cleanExtra : null
        };
        if (!primaryStart) {
          primaryStart = converted;
          normNodes.push(converted);
        } else if (n.id) {
          duplicateStartIds.add(n.id);
        }
      } else {
        normNodes.push(n);
      }
    }

    const normConns = [];
    for (const c of srcConns) {
      if (!c || typeof c !== "object") continue;
      const copyC = { ...c };
      if (primaryStart && duplicateStartIds.has(copyC.fromNode)) {
        copyC.fromNode = primaryStart.id;
        copyC.fromPort = "output";
      }
      if (duplicateStartIds.has(copyC.toNode) || (primaryStart && copyC.toNode === primaryStart.id)) {
        continue;
      }
      normConns.push(copyC);
    }

    if (!primaryStart) {
      let startId = "node-start";
      const usedIds = new Set(normNodes.map((n) => n.id));
      let idx = 1;
      while (usedIds.has(startId)) {
        startId = `node-start-${idx++}`;
      }
      primaryStart = {
        id: startId,
        type: "start",
        x: 80,
        y: 150,
        title: "Akış Başlangıcı",
        value: "Çağrı Girişi",
        options: null,
        extra_fields: null
      };
      const incomingSet = new Set(normConns.map((c) => c.toNode).filter(Boolean));
      const rootTarget =
        normNodes.find((n) => !incomingSet.has(n.id) && n.type !== "stargate_out") || normNodes[0] || null;
      normNodes.unshift(primaryStart);
      if (rootTarget?.id) {
        normConns.unshift({
          id: `conn-${startId}-auto`,
          fromNode: startId,
          fromPort: "output",
          toNode: rootTarget.id,
          toPort: "input"
        });
      }
    }

    return { nodes: normNodes, connections: normConns };
  };

  // Resolve all Inbound Rules and Queue Fallbacks pointing to a given workflow ID
  const getWorkflowEntryReferences = (wfId) => {
    if (!wfId) return [];
    const targetId = String(wfId);
    const refs = [];

    for (const r of inboundRules) {
      if (!r || r.active === false || r.enabled === false) continue;
      if (["call_flow", "ivr"].includes(String(r.destination_type || "").toLowerCase()) && String(r.destination_id) === targetId) {
        const didSummary =
          r.did_match_mode === "all"
            ? "Tüm Numaralar"
            : Array.isArray(r.did_patterns) && r.did_patterns.length > 0
              ? r.did_patterns.join(", ")
              : r.did_number || "Özel DID";
        refs.push({
          kind: "inbound",
          name: r.name || "Gelen Arama Kuralı",
          detail: didSummary
        });
      }
    }

    for (const q of queues) {
      if (!q) continue;
      const busyDirect = q.all_busy_routing_enabled && q.all_busy_destination_type === "call_flow" && String(q.all_busy_destination_target) === targetId;
      const busyPostAnn =
        q.all_busy_routing_enabled &&
        q.all_busy_destination_type === "announcement" &&
        q.all_busy_post_announcement_action === "call_flow" &&
        String(q.all_busy_post_announcement_target) === targetId;
      const waitDirect = q.max_wait_time_enabled && q.max_wait_destination_type === "call_flow" && String(q.max_wait_destination_target) === targetId;
      const waitPostAnn =
        q.max_wait_time_enabled &&
        q.max_wait_destination_type === "announcement" &&
        q.max_wait_post_announcement_action === "call_flow" &&
        String(q.max_wait_post_announcement_target) === targetId;

      if (busyDirect || busyPostAnn || waitDirect || waitPostAnn) {
        refs.push({
          kind: "queue",
          name: q.name || `Kuyruk ${q.extension || ""}`,
          detail: `Kuyruk Taşması (${q.extension || q.id})`
        });
      }
    }

    return refs;
  };
 
  const getHolidayList = (node) => {
    return node.extra_fields?.holidays || [];
  };
 
  const handleAddHoliday = (nodeId) => {
    if (!newHolidayDate.trim()) return;
    const node = nodes.find((n) => n.id === nodeId);
    if (!node) return;
 
    const list = getHolidayList(node);
    const datePart = newHolidayDate.trim();
    const labelPart = newHolidayLabel.trim();
    const cleaned = labelPart ? `${datePart} (${labelPart})` : datePart;
    
    if (list.includes(cleaned)) return;
 
    const newList = [...list, cleaned];
    saveHolidayList(nodeId, newList);
    setNewHolidayDate("");
    setNewHolidayLabel("");
  };
 
  const handleDeleteHoliday = (nodeId, index) => {
    const node = nodes.find((n) => n.id === nodeId);
    if (!node) return;
 
    const list = getHolidayList(node);
    const newList = list.filter((_, idx) => idx !== index);
    saveHolidayList(nodeId, newList);
  };
 
  const saveHolidayList = (nodeId, list) => {
    setNodes((prev) =>
      prev.map((n) => {
        if (n.id === nodeId) {
          return {
            ...n,
            extra_fields: {
              ...n.extra_fields,
              holidays: list
            }
          };
        }
        return n;
      })
    );
  };

  const handleAddAgentOption = (nodeId) => {
    if (!newAgentIntent.trim()) return;
    const node = nodes.find((n) => n.id === nodeId);
    if (!node) return;

    const currentOptions = node.options || [];
    const opt = newAgentIntent.trim();
    if (currentOptions.includes(opt)) return;

    const newOptions = [...currentOptions, opt];
    setNodes((prev) =>
      prev.map((n) => {
        if (n.id === nodeId) {
          return { ...n, options: newOptions };
        }
        return n;
      })
    );
    setNewAgentIntent("");
  };

  const handleDeleteAgentOption = (nodeId, opt) => {
    const node = nodes.find((n) => n.id === nodeId);
    if (!node) return;

    const newOptions = (node.options || []).filter((o) => o !== opt);
    setNodes((prev) =>
      prev.map((n) => {
        if (n.id === nodeId) {
          return { ...n, options: newOptions };
        }
        return n;
      })
    );
    setConnections((prev) => prev.filter((c) => !(c.fromNode === nodeId && c.fromPort === opt)));
  };

  // Snapping helpers
  const snapToGrid = (val) => Math.round(val / 10) * 10;

  // Expand MENU options into rendered ports (Mesai İçi stays on main digit port `key`; optional `:inactive` / `:holiday` only when canvas_port selected)
  const getMenuRenderedPorts = (node) => {
    const opts = Array.isArray(node?.options) ? node.options : [];
    const dtr = (node?.extra_fields && typeof node.extra_fields.digit_time_rules === "object" && node.extra_fields.digit_time_rules) || {};
    const list = [];
    for (const opt of opts) {
      const key = String(opt);
      const isSpecial = key === "timeout" || key === "error";
      const trCfg = !isSpecial ? dtr[key] : null;
      if (trCfg && trCfg.enabled) {
        const timeTag = trCfg.use_system_work_hours !== false
          ? "Mesai"
          : `${trCfg.start_time || "09:00"}-${trCfg.end_time || "18:00"}`;
        list.push({
          id: key,
          digit: key,
          variant: "active",
          label: `${key} (${timeTag})`,
          tooltip: `Tuş ${key} — Mesai İçi (${timeTag}) varsayılan çıkışı`,
        });
        if (trCfg.after_hours_action === "canvas_port") {
          list.push({
            id: `${key}:inactive`,
            digit: key,
            variant: "inactive",
            label: `${key} • Dışı`,
            tooltip: `Tuş ${key} — Mesai Dışı çıkışı`,
          });
        }
        if (trCfg.holiday_action === "canvas_port") {
          list.push({
            id: `${key}:holiday`,
            digit: key,
            variant: "holiday",
            label: `${key} • Tatil`,
            tooltip: `Tuş ${key} — Resmi Tatil çıkışı`,
          });
        }
      } else {
        list.push({
          id: key,
          digit: key,
          variant: isSpecial ? "special" : "default",
          label: key === "timeout" ? "Z.Aşımı" : (key === "error" ? "Hata" : key),
          tooltip: `Tuş ${key} çıkışı`,
        });
      }
    }
    return list;
  };

  // Node Dimensions Map (Width/Height) for Port offset calculations
  const getNodeDimensions = (node) => {
    switch (node.type) {
      case "play": {
        const hasValue = !!node.value;
        return { w: 170, h: hasValue ? 92 : 70 };
      }
      case "menu": {
        const hasBadge = !!node.value;
        const baseHeight = 56 + (hasBadge ? 24 : 0);
        const menuPorts = getMenuRenderedPorts(node);
        const hasAnyTimePort = menuPorts.some((p) => p.variant === "active" || p.variant === "inactive" || p.variant === "holiday");
        return { w: hasAnyTimePort ? 185 : 155, h: baseHeight + (menuPorts.length || 4) * 34 };
      }
      case "user_input": return { w: 185, h: 138 };
      case "http_request": return { w: 195, h: 138 };
      case "setvalue": return { w: 170, h: 70 };
      case "transfer": {
        const hasBadge = !!node.extra_fields?.play_announcement;
        return { w: 185, h: hasBadge ? 92 : 74 };
      }
      case "tts": return { w: 210, h: 120 };
      case "whatsapp_notify": return { w: 185, h: 92 };
      case "sr": return { w: 180, h: 215 };
      case "compare": return { w: 185, h: 132 };
      case "loop": return { w: 180, h: 132 };
      case "start": return { w: 185, h: 80 };
      case "timerule": return { w: 180, h: 176 };
      case "ai_agent": {
        const len = node.options?.length || 0;
        return { w: 170, h: len > 0 ? 84 + len * 34 : 74 };
      }
      case "hangup": return { w: 140, h: 70 };
      case "stargate_in": return { w: 150, h: 70 };
      case "stargate_out": return { w: 150, h: 70 };
      default: return { w: 170, h: 70 };
    }
  };

  // Get exact screen coordinates of a port for connection rendering
  const getPortCoords = (nodeId, portId) => {
    const node = nodes.find((n) => n.id === nodeId);
    if (!node) return { x: 0, y: 0 };

    const measured = portOffsets[`${nodeId}::${portId}`];
    if (measured) {
      return { x: node.x + measured.dx, y: node.y + measured.dy };
    }
    
    const dims = getNodeDimensions(node);

    // If port is left input port
    if (portId === "input") {
      return { x: node.x, y: node.y + dims.h / 2 };
    }

    // Option ports for USER_INPUT node (output = Tuşlandı, error = Hata / Limit)
    if (node.type === "user_input") {
      const opts = ["output", "error"];
      const idx = opts.indexOf(portId);
      if (idx !== -1) {
        return { x: node.x + dims.w, y: node.y + 72 + idx * 34 };
      }
    }

    // Option ports for HTTP_REQUEST node (success = Başarılı, error = Hata / Yok)
    if (node.type === "http_request") {
      const opts = ["success", "error"];
      const idx = opts.indexOf(portId);
      if (idx !== -1) {
        return { x: node.x + dims.w, y: node.y + 72 + idx * 34 };
      }
    }

    // Option ports for LOOP node (loop = Tekrarla, completed = Limit Doldu)
    if (node.type === "loop") {
      const opts = ["loop", "completed"];
      const idx = opts.indexOf(portId);
      if (idx !== -1) {
        return { x: node.x + dims.w, y: node.y + 68 + idx * 34 };
      }
    }

    // If port is single right output port
    if (portId === "output") {
      return { x: node.x + dims.w, y: node.y + dims.h / 2 };
    }

    // Option ports for MENU node (including per-digit time schedule sub-ports)
    if (node.type === "menu") {
      const menuPorts = getMenuRenderedPorts(node);
      const idx = menuPorts.findIndex((p) => p.id === portId);
      if (idx !== -1) {
        const hasBadge = !!node.value;
        const startY = 57 + (hasBadge ? 24 : 0);
        return { x: node.x + dims.w, y: node.y + startY + idx * 34 };
      }
    }

    // Option ports for SR node
    if (node.type === "sr") {
      const opts = ["90", "75", "50", "none"];
      const idx = opts.indexOf(portId);
      if (idx !== -1) {
        return { x: node.x + dims.w, y: node.y + 86 + idx * 30 + 15 };
      }
    }

    // Option ports for COMPARE node
    if (node.type === "compare") {
      const opts = ["true", "false"];
      const idx = opts.indexOf(portId);
      if (idx !== -1) {
        return { x: node.x + dims.w, y: node.y + 68 + idx * 34 };
      }
    }

    // Option ports for TIMERULE node
    if (node.type === "timerule") {
      const opts = ["active", "inactive", "holiday"];
      const idx = opts.indexOf(portId);
      if (idx !== -1) {
        return { x: node.x + dims.w, y: node.y + 83 + idx * 34 };
      }
    }

    // Option ports for AI Agent node
    if (node.type === "ai_agent") {
      const idx = node.options?.indexOf(portId) ?? -1;
      if (idx !== -1) {
        const startY = 93;
        return { x: node.x + dims.w, y: node.y + startY + idx * 34 };
      }
    }

    return { x: node.x + dims.w, y: node.y + 20 };
  };

  const getCanvasCoords = (e) => {
    if (!canvasRef.current) return { x: 0, y: 0 };
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: e.clientX - rect.left + canvasRef.current.scrollLeft,
      y: e.clientY - rect.top + canvasRef.current.scrollTop,
    };
  };

  const getActiveCopyableIds = () => {
    const rawIds = selectedNodeIds.length > 0
      ? selectedNodeIds
      : (selectedNodeId ? [selectedNodeId] : []);
    return rawIds.filter((id) => {
      const n = nodes.find((item) => item.id === id);
      return Boolean(n && n.type !== "start");
    });
  };

  const handleCopySelection = () => {
    const targetIds = getActiveCopyableIds();
    if (targetIds.length === 0) {
      showCanvasToast("Kopyalanacak düğüm seçilmedi (Akış Başlangıcı kopyalanamaz).");
      return;
    }
    const idSet = new Set(targetIds);
    const clonedNodes = JSON.parse(
      JSON.stringify(nodes.filter((n) => idSet.has(n.id)))
    );
    const clonedConns = JSON.parse(
      JSON.stringify(connections.filter((c) => idSet.has(c.fromNode) && idSet.has(c.toNode)))
    );
    const payload = {
      version: 1,
      sourceWfId: currentWfId || "",
      copiedAt: Date.now(),
      nodes: clonedNodes,
      connections: clonedConns,
    };
    setClipboardInfo(payload);
    pasteCountRef.current = 0;
    try {
      localStorage.setItem("nornia_callflow_clipboard_v1", JSON.stringify(payload));
    } catch (_) {}
    showCanvasToast(
      clonedConns.length > 0
        ? `${clonedNodes.length} düğüm ve ${clonedConns.length} bağlantı kopyalandı`
        : `${clonedNodes.length} düğüm kopyalandı`
    );
  };

  const handlePasteFromClipboard = (overridePayload = null) => {
    const payload = overridePayload || readStoredClipboard();
    if (!payload || !Array.isArray(payload.nodes) || payload.nodes.length === 0) {
      showCanvasToast("Panoda yapıştırılacak akış yapısı yok.");
      return;
    }
    pushUndoSnapshot(nodes, connections);

    const srcNodes = JSON.parse(JSON.stringify(payload.nodes)).filter((n) => n.type !== "start");
    if (srcNodes.length === 0) return;

    const minX = Math.min(...srcNodes.map((n) => Number(n.x) || 0));
    const minY = Math.min(...srcNodes.map((n) => Number(n.y) || 0));

    pasteCountRef.current = (pasteCountRef.current || 0) + 1;
    let dx = 40 * pasteCountRef.current;
    let dy = 40 * pasteCountRef.current;

    // If pasting into a different workflow and original coordinates are outside visible viewport, anchor into current viewport
    if (
      canvasRef.current &&
      payload.sourceWfId &&
      currentWfId &&
      String(payload.sourceWfId) !== String(currentWfId)
    ) {
      const vpLeft = canvasRef.current.scrollLeft;
      const vpTop = canvasRef.current.scrollTop;
      const vpRight = vpLeft + canvasRef.current.clientWidth;
      const vpBottom = vpTop + canvasRef.current.clientHeight;
      if (minX < vpLeft || minX > vpRight - 140 || minY < vpTop || minY > vpBottom - 100) {
        dx = snapToGrid(vpLeft + 80 + ((pasteCountRef.current - 1) * 30)) - minX;
        dy = snapToGrid(vpTop + 80 + ((pasteCountRef.current - 1) * 30)) - minY;
      }
    }

    const stamp = Date.now();
    const idMap = {};
    const newNodes = srcNodes.map((n, idx) => {
      const rand = Math.random().toString(36).slice(2, 6);
      const newId = `node-${n.type || "item"}-${stamp}-${idx}-${rand}`;
      idMap[n.id] = newId;
      return {
        ...n,
        id: newId,
        x: Math.max(20, Math.min(1820, snapToGrid((Number(n.x) || 0) + dx))),
        y: Math.max(20, Math.min(1860, snapToGrid((Number(n.y) || 0) + dy))),
      };
    });

    const srcConns = Array.isArray(payload.connections) ? payload.connections : [];
    const newConns = [];
    srcConns.forEach((c, idx) => {
      const mappedFrom = idMap[c.fromNode];
      const mappedTo = idMap[c.toNode];
      if (mappedFrom && mappedTo) {
        const rand = Math.random().toString(36).slice(2, 6);
        newConns.push({
          ...c,
          id: `conn-${stamp}-${idx}-${rand}`,
          fromNode: mappedFrom,
          toNode: mappedTo,
        });
      }
    });

    setNodes((prev) => [...prev, ...newNodes]);
    setConnections((prev) => [...prev, ...newConns]);
    setSelectedNodeId(null);
    setSelectedConnectionId(null);
    setSelectedNodeIds(newNodes.map((n) => n.id));
    setClipboardInfo(payload);

    showCanvasToast(
      newConns.length > 0
        ? `${newNodes.length} düğüm ve ${newConns.length} bağlantı yapıştırıldı`
        : `${newNodes.length} düğüm yapıştırıldı`
    );
  };

  const handleDuplicateSelection = () => {
    const targetIds = getActiveCopyableIds();
    if (targetIds.length === 0) {
      showCanvasToast("Çoğaltılacak düğüm seçilmedi.");
      return;
    }
    const idSet = new Set(targetIds);
    const payload = {
      version: 1,
      sourceWfId: currentWfId || "",
      copiedAt: Date.now(),
      nodes: JSON.parse(JSON.stringify(nodes.filter((n) => idSet.has(n.id)))),
      connections: JSON.parse(
        JSON.stringify(connections.filter((c) => idSet.has(c.fromNode) && idSet.has(c.toNode)))
      ),
    };
    pasteCountRef.current = 0;
    try {
      localStorage.setItem("nornia_callflow_clipboard_v1", JSON.stringify(payload));
    } catch (_) {}
    handlePasteFromClipboard(payload);
  };

  const handleDeleteSelectedNodes = () => {
    const targetIds = getActiveCopyableIds();
    if (targetIds.length > 0) {
      pushUndoSnapshot(nodes, connections);
      const idSet = new Set(targetIds);
      setNodes((prev) => prev.filter((n) => !idSet.has(n.id)));
      setConnections((prev) => prev.filter((c) => !idSet.has(c.fromNode) && !idSet.has(c.toNode)));
      setSelectedNodeId(null);
      setSelectedNodeIds([]);
      showCanvasToast(`${targetIds.length} düğüm silindi (Geri Al: ⌘Z / Ctrl+Z)`);
      return;
    }
    if (selectedNodeId) {
      const targetNode = nodes.find((n) => n.id === selectedNodeId);
      if (targetNode?.type === "start") {
        setWorkflowError("Akış Başlangıcı sabit giriş noktasıdır ve silinemez.");
        return;
      }
    }
    if (selectedConnectionId) {
      pushUndoSnapshot(nodes, connections);
      setConnections((prev) => prev.filter((c) => c.id !== selectedConnectionId));
      setSelectedConnectionId(null);
    }
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prevSnap = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setNodes(prevSnap.nodes || []);
    setConnections(prevSnap.connections || []);
    setSelectedNodeId(null);
    setSelectedNodeIds([]);
    setSelectedConnectionId(null);
    showCanvasToast("Son işlem geri alındı");
  };

  // Drag and Drop Node Handler (Supports Single + Multi-Node Group Drag & Shift/Cmd Toggle)
  const handleNodeMouseDown = (e, node) => {
    if (e.button !== 0) return;
    if (e.target.closest(".port")) return; // Don't drag if clicking port
    e.stopPropagation();
    setSelectedConnectionId(null);

    if (e.shiftKey || e.metaKey || e.ctrlKey) {
      // Let the node card's onClick handle a single clean Shift/Cmd toggle without starting a drag
      return;
    }

    const { x: mouseX, y: mouseY } = getCanvasCoords(e);
    dragHistorySavedRef.current = false;

    // Multi-node group drag if this node is already part of a multi-selection
    if (selectedNodeIds.length > 1 && selectedNodeIds.includes(node.id)) {
      const initialPositions = {};
      nodes.forEach((n) => {
        if (selectedNodeIds.includes(n.id)) {
          initialPositions[n.id] = { x: n.x, y: n.y };
        }
      });
      setMultiDragAnchor({ startX: mouseX, startY: mouseY, initialPositions });
      setDraggingNodeId(null);
      return;
    }

    setMultiDragAnchor(null);
    setDraggingNodeId(node.id);
    setDragOffset({
      x: mouseX - node.x,
      y: mouseY - node.y
    });
  };

  const handleCanvasMouseDown = (e) => {
    if (e.button !== 0) return;
    if (e.target.closest("[data-callflow-node-id]") || e.target.closest(".port") || e.target.tagName === "path") {
      return;
    }
    const { x, y } = getCanvasCoords(e);
    didMarqueeDragRef.current = false;
    const additive = Boolean(e.shiftKey || e.metaKey || e.ctrlKey);
    const baseIds = additive
      ? (selectedNodeIds.length > 0 ? [...selectedNodeIds] : (selectedNodeId ? [selectedNodeId] : []))
      : [];
    setSelectionBox({ x1: x, y1: y, x2: x, y2: y, additive, baseIds });
    setSelectedConnectionId(null);
    setConnectingFrom(null);
  };

  const handleCanvasMouseMove = (e) => {
    if (!canvasRef.current) return;
    const { x: mouseX, y: mouseY } = getCanvasCoords(e);
    setMousePos({ x: mouseX, y: mouseY });

    // 1. Marquee / Lasso rectangular selection
    if (selectionBox) {
      const movedDist = Math.hypot(mouseX - selectionBox.x1, mouseY - selectionBox.y1);
      if (movedDist > 4) {
        didMarqueeDragRef.current = true;
        const minX = Math.min(selectionBox.x1, mouseX);
        const maxX = Math.max(selectionBox.x1, mouseX);
        const minY = Math.min(selectionBox.y1, mouseY);
        const maxY = Math.max(selectionBox.y1, mouseY);

        const hitIds = [];
        nodes.forEach((n) => {
          if (n.type === "start") return; // Keep start node protected
          const dims = getNodeDimensions(n);
          const nLeft = n.x;
          const nRight = n.x + dims.w;
          const nTop = n.y;
          const nBottom = n.y + dims.h;
          const intersects = !(nRight < minX || nLeft > maxX || nBottom < minY || nTop > maxY);
          if (intersects) hitIds.push(n.id);
        });

        const nextSelected = selectionBox.additive
          ? Array.from(new Set([...(selectionBox.baseIds || []), ...hitIds]))
          : hitIds;
        setSelectedNodeIds(nextSelected);
        setSelectedNodeId(null);
      }
      setSelectionBox((prev) => (prev ? { ...prev, x2: mouseX, y2: mouseY } : null));
      return;
    }

    // 2. Multi-node group drag
    if (multiDragAnchor) {
      const deltaX = mouseX - multiDragAnchor.startX;
      const deltaY = mouseY - multiDragAnchor.startY;
      if (!dragHistorySavedRef.current && (Math.abs(deltaX) > 3 || Math.abs(deltaY) > 3)) {
        dragHistorySavedRef.current = true;
        pushUndoSnapshot(nodes, connections);
      }
      setNodes((prev) =>
        prev.map((n) => {
          const orig = multiDragAnchor.initialPositions[n.id];
          if (!orig) return n;
          return {
            ...n,
            x: Math.max(0, Math.min(1840, snapToGrid(orig.x + deltaX))),
            y: Math.max(0, Math.min(1880, snapToGrid(orig.y + deltaY))),
          };
        })
      );
      return;
    }

    // 3. Single node drag
    if (draggingNodeId) {
      if (!dragHistorySavedRef.current) {
        dragHistorySavedRef.current = true;
        pushUndoSnapshot(nodes, connections);
      }
      setNodes((prev) =>
        prev.map((n) =>
          n.id === draggingNodeId
            ? {
                ...n,
                x: Math.max(0, Math.min(1840, snapToGrid(mouseX - dragOffset.x))),
                y: Math.max(0, Math.min(1880, snapToGrid(mouseY - dragOffset.y))),
              }
            : n
        )
      );
    }
  };

  const handleCanvasMouseUp = () => {
    setDraggingNodeId(null);
    setMultiDragAnchor(null);
    setSelectionBox(null);
    dragHistorySavedRef.current = false;
  };

  // Connection Handler
  const handlePortClick = (e, nodeId, portId, isInput) => {
    e.stopPropagation();
    
    if (isInput) {
      // Connect
      if (connectingFrom && connectingFrom.nodeId !== nodeId) {
        const isConnected = connections.some(
          (c) => c.fromNode === connectingFrom.nodeId && c.fromPort === connectingFrom.portId
        );
        if (!isConnected) {
          const newConn = {
            id: `conn-${Date.now()}`,
            fromNode: connectingFrom.nodeId,
            fromPort: connectingFrom.portId,
            toNode: nodeId,
            toPort: portId
          };
          setConnections((prev) => [...prev, newConn]);
        }
        setConnectingFrom(null);
      }
    } else {
      // Set output source
      setConnectingFrom({ nodeId, portId });
    }
  };

  const handlePortMouseDown = (e, nodeId, portId) => {
    e.stopPropagation();
    setConnectingFrom({ nodeId, portId });
  };

  const handlePortMouseUp = (e, nodeId, portId) => {
    e.stopPropagation();
    if (connectingFrom && connectingFrom.nodeId !== nodeId) {
      const isConnected = connections.some(
        (c) => c.fromNode === connectingFrom.nodeId && c.fromPort === connectingFrom.portId
      );
      if (!isConnected) {
        const newConn = {
          id: `conn-${Date.now()}`,
          fromNode: connectingFrom.nodeId,
          fromPort: connectingFrom.portId,
          toNode: nodeId,
          toPort: portId
        };
        setConnections((prev) => [...prev, newConn]);
      }
    }
    setConnectingFrom(null);
  };

  // Keyboard Shortcuts: Copy (Ctrl/Cmd+C), Paste (Ctrl/Cmd+V), Duplicate (Ctrl/Cmd+D), Select All (Ctrl/Cmd+A), Undo (Ctrl/Cmd+Z), Delete, Escape
  useEffect(() => {
    if (viewMode !== "edit") return undefined;
    const handleKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      if (
        ["INPUT", "TEXTAREA", "SELECT"].includes(tag) ||
        document.activeElement?.isContentEditable ||
        isNodeModalOpen ||
        isSimulatorOpen ||
        isDeleteModalOpen
      ) {
        return;
      }

      const mod = e.metaKey || e.ctrlKey;
      const keyLow = String(e.key || "").toLowerCase();

      if (mod && keyLow === "c") {
        if (selectedNodeIds.length > 0 || selectedNodeId) {
          e.preventDefault();
          handleCopySelection();
        }
        return;
      }
      if (mod && keyLow === "v") {
        const stored = readStoredClipboard();
        if (stored && Array.isArray(stored.nodes) && stored.nodes.length > 0) {
          e.preventDefault();
          handlePasteFromClipboard(stored);
        }
        return;
      }
      if (mod && keyLow === "d") {
        if (selectedNodeIds.length > 0 || selectedNodeId) {
          e.preventDefault();
          handleDuplicateSelection();
        }
        return;
      }
      if (mod && keyLow === "a") {
        e.preventDefault();
        const allSelectable = nodes.filter((n) => n.type !== "start").map((n) => n.id);
        setSelectedNodeIds(allSelectable);
        setSelectedNodeId(null);
        setSelectedConnectionId(null);
        if (allSelectable.length > 0) {
          showCanvasToast(`Tüm düğümler seçildi (${allSelectable.length} düğüm)`);
        }
        return;
      }
      if (mod && keyLow === "z" && !e.shiftKey) {
        if (undoStack.length > 0) {
          e.preventDefault();
          handleUndo();
        }
        return;
      }
      if (e.key === "Escape") {
        setSelectedNodeIds([]);
        setSelectedNodeId(null);
        setSelectedConnectionId(null);
        setConnectingFrom(null);
        setSelectionBox(null);
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedNodeIds.length > 0 || selectedNodeId || selectedConnectionId) {
          e.preventDefault();
          handleDeleteSelectedNodes();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    viewMode,
    selectedNodeId,
    selectedNodeIds,
    selectedConnectionId,
    nodes,
    connections,
    clipboardInfo,
    undoStack,
    isNodeModalOpen,
    isSimulatorOpen,
    isDeleteModalOpen,
    currentWfId,
  ]);

  // Create new node templates
  const addNode = (type) => {
    const defaultData = {
      play: { title: "Anons", value: "Anons1" },
      menu: { 
        title: "Menü", 
        options: ["1", "2", "timeout", "error"],
        extra_fields: { max_retries: 3, timeout_seconds: 8, retry_prompt: "Hatalı tuşlama yaptınız, lütfen tekrar deneyin." }
      },
      user_input: {
        title: "Tuşlama Al",
        value: "Lütfen sipariş veya abone numaranızı tuşlayıp kareye basın.",
        options: ["output", "error"],
        extra_fields: {
          announcement_type: "tts",
          min_digits: 1,
          max_digits: 11,
          submit_key: "#",
          timeout_seconds: 6,
          max_retries: 3,
          retry_prompt: "Geçersiz veya eksik tuşlama yaptınız, lütfen tekrar tuşlayın.",
          variable_name: "tuslanan_numara"
        }
      },
      http_request: {
        title: "Web Servis (API)",
        value: "http://127.0.0.1:8000/api/v1/demo/order-lookup",
        options: ["success", "error"],
        extra_fields: {
          method: "POST",
          auth_header: "",
          body_template: '{\n  "siparis_no": "{{tuslanan_numara}}",\n  "arayan": "{{arayan_numara}}",\n  "hat": "{{aranan_hat}}"\n}',
          response_key: "target_number",
          response_tts_key: "message",
          timeout_seconds: 8
        }
      },
      compare: {
        title: "Karşılaştırma",
        value: "0",
        options: ["true", "false"],
        extra_fields: {
          source: "tuslanan_numara",
          operator: "equals"
        }
      },
      loop: {
        title: "Döngü (Sayaç)",
        value: "3",
        options: ["loop", "completed"],
        extra_fields: {
          max_loops: 3
        }
      },
      tts: {
        title: "Dinamik TTS",
        value: "{{api_mesaj}}"
      },
      whatsapp_notify: {
        title: "WhatsApp Gönder",
        value: "Merhaba, {{tuslanan_numara}} numaralı işleminiz alınmıştır.",
        extra_fields: {
          recipient: "{{arayan_numara}}"
        }
      },
      transfer: { title: "Transfer", value: "1000" },
      timerule: { 
        title: "Senaryo", 
        value: "09:00", 
        options: ["active", "inactive"], 
        extra_fields: { start_time: "09:00", end_time: "18:00", days: ["Mon", "Tue", "Wed", "Thu", "Fri"] } 
      },
      ai_agent: { title: "AI Agent", value: "agent-sales" },
      hangup: { title: "Kapat", value: "Aramayı Sonlandır" },
      stargate_in: { title: "YG Girişi", value: "Geçit A" },
      stargate_out: { title: "YG Çıkışı", value: "Geçit A" }
    };

    const template = defaultData[type];
    if (!template) return;
    const newNode = {
      id: `node-${Date.now()}`,
      type,
      x: snapToGrid(260 + Math.random() * 50),
      y: snapToGrid(150 + Math.random() * 50),
      title: template.title,
      value: template.value || "",
      options: template.options || null,
      extra_fields: template.extra_fields || null
    };

    setNodes((prev) => [...prev, newNode]);
    setSelectedNodeId(newNode.id);
  };

  // Launch edit view mode
  const handleEditWorkflow = (wf) => {
    setWorkflowError("");
    setCurrentWfId(wf.id);
    setWorkflowName(wf.name);
    setWorkflowStatus(wf.status);
    const normalized = normalizeWorkflowGraph(wf.nodes, wf.connections);
    setNodes(normalized.nodes);
    setConnections(normalized.connections);
    setTrunkId(wf.trunk_id || 1);
    setSelectedNodeId(null);
    setSelectedNodeIds([]);
    setSelectedConnectionId(null);
    setUndoStack([]);
    pasteCountRef.current = 0;
    
    setViewMode("edit");
    if (onEditStateChange) onEditStateChange(true);
  };

  // Launch new workflow template creation
  const handleCreateNewWorkflow = () => {
    setWorkflowError("");
    const newId = `wf-${Date.now()}`;
    setCurrentWfId(newId);
    setWorkflowName("Yeni Arama Akışı");
    setWorkflowStatus("draft");
    setNodes([
      { id: "node-start", type: "start", x: 80, y: 150, title: "Akış Başlangıcı", value: "Çağrı Girişi", options: null, extra_fields: null }
    ]);
    setConnections([]);
    setTrunkId(1);
    setSelectedNodeId(null);
    setSelectedNodeIds([]);
    setSelectedConnectionId(null);
    setUndoStack([]);
    pasteCountRef.current = 0;
    
    setViewMode("edit");
    if (onEditStateChange) onEditStateChange(true);
  };

  // Save current editing workflow to database
  const handleSaveWorkflow = async () => {
    setWorkflowError("");
    const wfName = workflowName.trim();

    if (!wfName) {
      setWorkflowError("Lütfen bir Arama Akışı adı giriniz.");
      return;
    }

    // Client-side duplicate check for Workflow Name
    const dupWf = (workflows || []).find(
      w => String(w.name || "").trim().toLowerCase() === wfName.toLowerCase() && (!currentWfId || String(w.id) !== String(currentWfId))
    );
    if (dupWf) {
      setWorkflowError(`'${wfName}' isimli Arama Akışı zaten mevcut. Lütfen farklı bir isim giriniz.`);
      return;
    }

    const startNode = nodes.find((n) => n.type === "start");
    if (workflowStatus === "active") {
      const hasStartConnection = Boolean(startNode && connections.some((c) => c.fromNode === startNode.id));
      if (!hasStartConnection) {
        setWorkflowError("Akışı 'AKTİF' duruma alabilmek için 'Akış Başlangıcı' kutusunun çıkış portunu en az bir adıma bağlamalısınız.");
        return;
      }
    }

    setLoading(true);
    try {
      const payload = {
        id: currentWfId,
        name: wfName,
        trunk_id: trunkId,
        status: workflowStatus,
        nodes,
        connections
      };

      const res = await fetch(`${API_BASE}/api/settings/call-flow/workflows`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        setSaveSuccess(true);
        setTimeout(() => {
          setSaveSuccess(false);
          // Return to list view
          setViewMode("list");
          if (onEditStateChange) onEditStateChange(false);
          fetchWorkflows();
        }, 1200);
      } else {
        const errData = await res.json().catch(() => ({}));
        setWorkflowError(errData.detail || "Arama akışı kaydedilirken bir hata oluştu.");
      }
    } catch (err) {
      console.error("[CallFlow] Save workflow error:", err);
      setWorkflowError("Bağlantı hatası oluştu. Lütfen tekrar deneyiniz.");
    } finally {
      setLoading(false);
    }
  };

  const handleCancelEdit = () => {
    setWorkflowError("");
    setViewMode("list");
    if (onEditStateChange) onEditStateChange(false);
    fetchWorkflows();
  };

  // Custom Delete Modal triggers
  const openDeleteModal = (e, id) => {
    e.stopPropagation();
    setDeleteTargetId(id);
    setIsDeleteModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetId) return;
    try {
      const res = await fetch(`${API_BASE}/api/settings/call-flow/workflows/${deleteTargetId}`, {
        method: "DELETE"
      });
      if (res.ok) {
        fetchWorkflows();
      }
    } catch (err) {
      console.error("[CallFlow] Delete error:", err);
    } finally {
      setIsDeleteModalOpen(false);
      setDeleteTargetId(null);
    }
  };

  const handleUpdateNodeField = (field, value) => {
    setNodes((prev) =>
      prev.map((n) => (n.id === selectedNodeId ? { ...n, [field]: value } : n))
    );
  };

  const handleUpdateNodeExtraField = (field, value) => {
    setNodes((prev) =>
      prev.map((n) =>
        n.id === selectedNodeId
          ? { ...n, extra_fields: { ...n.extra_fields, [field]: value } }
          : n
      )
    );
  };

  const filteredWorkflows = workflows.filter((wf) => {
    const query = searchQuery.toLowerCase();
    return (
      wf.name.toLowerCase().includes(query) ||
      String(wf.id).includes(query)
    );
  });

  // Render List view mode
  if (viewMode === "list") {
    return (
      <div className="flex flex-col gap-6 text-slate-800 dark:text-slate-100 w-full">
        {/* Header toolbar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800/80 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-indigo-50 dark:bg-primary/20 text-primary dark:text-indigo-400 border border-indigo-100 dark:border-indigo-900/40 rounded-2xl">
              <GitBranch size={24} />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">Giriş Arama Akışı Yönetimi</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                Gelen aramalarınızı karşılayan sesli anons, DTMF menü ve yapay zeka entegreli IVR iş akış şablonlarını yönetin.
              </p>
            </div>
          </div>
          
          {/* Search Bar + "+" Icon Wrapper */}
          <div className="flex items-center gap-2.5">
            <div className="relative">
              <input
                type="text"
                placeholder="Akış ara..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={`w-48 text-xs pl-8 pr-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 ${ring} dark:focus:ring-rose-400/25 transition-all`}
              />
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-555" />
            </div>

            <button
              onClick={() => guardQuota(() => handleCreateNewWorkflow(), { currentCount: workflows.length })}
              className={`p-2 ${bg} ${hover} text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center h-8 w-8 shrink-0`}
              title="Yeni Akış Ekle"
            >
              <Plus size={16} />
            </button>
          </div>
        </div>

        {/* Workflows List */}
        {loading && workflows.length === 0 ? (
          <div className="text-center py-20 text-slate-400 dark:text-slate-500 font-bold text-xs animate-pulse">
            Arama akış şablonları yükleniyor...
          </div>
        ) : workflows.length === 0 ? (
          <div className="text-center py-20 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-850 rounded-3xl text-slate-500 dark:text-slate-450 font-semibold text-xs flex flex-col items-center justify-center gap-3 shadow-sm w-full">
            <GitBranch size={36} className="text-slate-300 dark:text-slate-700 animate-pulse" />
            <p>Kayıtlı herhangi bir arama akış şeması bulunamadı.</p>
            <button
              onClick={handleCreateNewWorkflow}
              className="mt-2 px-3.5 py-1.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/20 text-primary dark:text-rose-400 border border-rose-100 rounded-xl text-[10px] font-bold transition"
            >
              İlk Akış Şemasını Oluştur
            </button>
          </div>
        ) : filteredWorkflows.length === 0 ? (
          <div className="p-12 text-center border-2 border-dashed border-slate-100 dark:border-slate-800 rounded-2xl text-slate-500 dark:text-slate-450 text-xs w-full">
            Arama kriterine uygun arama akış şeması bulunmuyor.
          </div>
        ) : (
          <UnifiedListCard>
            {/* Column Header Row */}
            <UnifiedListHeader>
              <div className="flex items-center gap-4 flex-1">
                <div className="w-12 text-center shrink-0">Simge</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1 items-center">
                  <div className="pl-1">Akış Şeması Adı / Durum</div>
                  <div className="pl-1">Düğüm / Bağlantı Sayısı</div>
                  <div className="pl-1">Tetikleyen Giriş Noktaları</div>
                </div>
              </div>
              <div className="w-24 text-right shrink-0">İşlemler</div>
            </UnifiedListHeader>

            <UnifiedListBody>
              {(() => {
                const safeWfPage = Math.min(listPage, Math.max(1, Math.ceil(filteredWorkflows.length / listPageSize)));
                const pagedWorkflows = filteredWorkflows.slice((safeWfPage - 1) * listPageSize, safeWfPage * listPageSize);
                return pagedWorkflows.map((wf) => (
                <UnifiedListRow key={wf.id}>
                  {/* Left Side: Icon & Details */}
                  <div className="flex items-center gap-4 flex-1 min-w-0">
                    <div className={`w-10 h-10 rounded-xl border ${borderLight} ${lightBg} ${text} shrink-0 flex items-center justify-center`}>
                      <GitBranch size={18} />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1 items-center min-w-0">
                      <div className="min-w-0">
                        <h4
                          onClick={() => handleEditWorkflow(wf)}
                          className="font-bold text-xs text-slate-800 dark:text-white flex items-center gap-1.5 flex-wrap cursor-pointer hover:text-primary transition-colors"
                        >
                          <span className="truncate">{wf.name}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${
                            wf.status === "active"
                              ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-900/40"
                              : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200/70 dark:border-slate-700"
                          }`}>
                            {wf.status === "active" ? "Aktif" : "Taslak"}
                          </span>
                        </h4>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 font-medium mt-0.5 truncate">ID: {wf.id}</p>
                      </div>

                      <div className="text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5">
                        <div className="flex items-center gap-1.5 font-semibold">
                          <Layers size={12} className="text-slate-400 shrink-0" />
                          <span>Düğümler: {wf.nodes?.length || 0}</span>
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          Bağlantılar: <span className="font-mono">{wf.connections?.length || 0}</span>
                        </div>
                      </div>

                      <div className="text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5 min-w-0">
                        {(() => {
                          const refs = getWorkflowEntryReferences(wf.id);
                          if (refs.length === 0) {
                            return (
                              <>
                                <div className="flex items-center gap-1.5 font-semibold text-amber-600 dark:text-amber-400">
                                  <PhoneIncoming size={12} className="shrink-0" />
                                  <span className="truncate">Gelen Kural Bekliyor</span>
                                </div>
                                <div className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                                  Gelen Arama Kurallarından bağlayabilirsiniz
                                </div>
                              </>
                            );
                          }
                          return (
                            <>
                              <div className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                                <PhoneIncoming size={12} className="shrink-0" />
                                <span className="truncate">{refs[0].name}</span>
                                {refs.length > 1 && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-[9px] font-extrabold shrink-0">
                                    +{refs.length - 1}
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-400 dark:text-slate-500 truncate" title={refs.map((r) => `${r.name} (${r.detail})`).join(" • ")}>
                                {refs[0].detail}
                              </div>
                            </>
                          );
                        })()}
                      </div>
                    </div>
                  </div>

                  {/* Right Side: Actions */}
                  <div className="flex items-center gap-1.5 justify-end border-t sm:border-t-0 pt-2.5 sm:pt-0 border-slate-100 dark:border-slate-800/60 w-24 shrink-0">
                    <button
                      onClick={() => handleEditWorkflow(wf)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      title="Düzenle"
                    >
                      <Edit2 size={14} />
                    </button>
                    <button
                      onClick={(e) => openDeleteModal(e, wf.id)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                      title="Akış Şemasını Sil"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </UnifiedListRow>
              ));
              })()}
            </UnifiedListBody>
            <TablePagination
              currentPage={Math.min(listPage, Math.max(1, Math.ceil(filteredWorkflows.length / listPageSize)))}
              totalItems={filteredWorkflows.length}
              pageSize={listPageSize}
              onPageChange={setListPage}
              onPageSizeChange={(sz) => {
                setListPageSize(sz);
                setListPage(1);
              }}
              pageSizeOptions={[10, 25, 50, 100]}
              itemLabel="akış"
            />
          </UnifiedListCard>
        )}

        {/* Custom Delete Confirmation Modal */}
        <ConfirmDeleteModal
          isOpen={isDeleteModalOpen}
          onClose={() => {
            setIsDeleteModalOpen(false);
            setDeleteTargetId(null);
          }}
          onConfirm={handleConfirmDelete}
          title="Akış Şemasını Sil"
          message="Bu arama akış şemasını silmek istediğinize emin misiniz? Bu işlem geri alınamaz."
        />
        <LicenseQuotaModal {...quotaModalProps} />
      </div>
    );
  }

  // Render visual node canvas editor
  return (
    <div className="w-screen h-screen flex flex-col bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 overflow-hidden font-sans">
      
      {/* Visual Editor Full Screen Header */}
      <div className="h-16 px-6 border-b border-slate-200 dark:border-slate-850 bg-white dark:bg-slate-950 flex items-center justify-between shrink-0 z-30 shadow-sm relative">
        <div className="flex items-center gap-4">
          <button
            onClick={handleCancelEdit}
            className="p-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-900 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-850 hover:text-slate-800 transition"
            title="Listeye Geri Dön"
          >
            <ArrowLeft size={14} />
          </button>
          
          <div className="h-4 w-[1px] bg-slate-200 dark:bg-slate-800" />

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={workflowName}
              onChange={(e) => setWorkflowName(e.target.value)}
              placeholder="Akış Adı Yazın"
              className="px-3 py-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-850 rounded-lg text-xs font-bold text-slate-850 dark:text-white focus:outline-none focus:border-indigo-500 w-52"
            />
            <select
              value={workflowStatus}
              onChange={(e) => setWorkflowStatus(e.target.value)}
              className="px-2.5 py-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-850 rounded-lg text-[10px] font-bold text-slate-600 dark:text-slate-400 focus:outline-none"
            >
              <option value="draft">TASLAK</option>
              <option value="active">AKTİF</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {simVisitedNodeIds.length > 0 && (
            <button
              type="button"
              onClick={() => setSimVisitedNodeIds([])}
              className="px-2.5 py-1.5 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 rounded-xl text-[10px] font-bold hover:bg-emerald-100/60 transition flex items-center gap-1 cursor-pointer shrink-0"
              title="Kanvastaki simülasyon izini temizle"
            >
              <X size={11} /> İzi Temizle ({simVisitedNodeIds.length} adım)
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsSimulatorOpen(true)}
            className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition duration-200 cursor-pointer shrink-0"
            title="Akışı canlı olarak test et / simüle et"
          >
            <Play size={12} className="fill-current" /> Akışı Test Et (Simülatör)
          </button>

          {selectedConnectionId && (
            <button
              onClick={() => {
                setConnections((prev) => prev.filter((c) => c.id !== selectedConnectionId));
                setSelectedConnectionId(null);
              }}
              className="px-3 py-1.5 bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 border border-rose-100 dark:border-rose-900/50 rounded-xl text-xs font-bold hover:bg-rose-100/50 transition flex items-center gap-1.5 cursor-pointer shrink-0"
              title="Seçili bağlantı çizgisini siler"
            >
              <Trash2 size={13} /> Bağlantıyı Sil
            </button>
          )}

          <button
            onClick={handleSaveWorkflow}
            disabled={loading}
            className={`px-4 py-1.5 ${bg} ${hover} text-white rounded-lg text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition duration-200 uppercase tracking-wider`}
          >
            <Save size={13} /> {loading ? "Kaydediliyor..." : "Kaydet"}
          </button>
        </div>
      </div>

      {saveSuccess && (
        <div className="absolute top-20 left-1/2 transform -translate-x-1/2 p-3 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/40 rounded-xl text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-1.5 font-bold transition-all z-40 animate-in fade-in duration-200">
          <CheckCircle size={14} />
          <span>Arama akış şeması başarıyla kaydedildi ve listeye dönülüyor.</span>
        </div>
      )}

      {workflowError && (
        <div className="absolute top-20 left-1/2 transform -translate-x-1/2 p-3 bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 rounded-xl text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center justify-between gap-3 shadow-lg transition-all z-40 animate-in fade-in duration-200 min-w-[320px]">
          <div className="flex items-center gap-2">
            <AlertTriangle size={14} className="shrink-0 text-rose-500" />
            <span>{workflowError}</span>
          </div>
          <button
            type="button"
            onClick={() => setWorkflowError("")}
            className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            title="Kapat"
          >
            <X size={16} />
          </button>
        </div>
      )}


      {/* Editor Canvas Container split */}
      <div className="flex-1 flex overflow-hidden relative">
        
        {/* Left Side: Graphic Canvas Container */}
        <div className="flex-1 bg-slate-50 dark:bg-slate-950/60 relative overflow-hidden flex flex-col">
          
          {/* Node Templates toolbar */}
          <div className="p-3 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/70 dark:bg-slate-900/60 backdrop-blur-md flex flex-wrap gap-2 items-center justify-between shrink-0 z-20">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold">
                <Play size={10} className="fill-current" />
                <span>Başlangıç: Akış Başlangıcı</span>
              </span>
              <span className="text-[10px] font-extrabold uppercase text-slate-450 tracking-wider hidden sm:inline">Düğüm Ekle:</span>
            </div>
            
            <div className="flex flex-wrap gap-1.5">
              <button 
                onClick={() => addNode("play")}
                className="px-2.5 py-1 bg-primary hover:bg-amber-400 text-white text-[10px] font-extrabold rounded-lg transition cursor-pointer"
                title="Sesli anons veya TTS karşılama ekle"
              >
                + Anons
              </button>
              <button 
                onClick={() => addNode("menu")}
                className="px-2.5 py-1 bg-sky-500 hover:bg-sky-400 text-white text-[10px] font-extrabold rounded-lg transition cursor-pointer"
                title="Tek haneli IVR menü (1, 2, 0 vb. + Hata Sayıcı)"
              >
                + Menü
              </button>
              <button 
                onClick={() => addNode("user_input")}
                className="px-2.5 py-1 bg-violet-600 hover:bg-violet-500 text-white text-[10px] font-extrabold rounded-lg transition cursor-pointer"
                title="Çok haneli numara tuşlatma (Sipariş No, Abone No, T.C. No + Hata Sayıcı)"
              >
                + Tuşlama Al (Digit)
              </button>
              <button 
                onClick={() => addNode("http_request")}
                className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-white text-[10px] font-extrabold rounded-lg transition cursor-pointer"
                title="Müşteri Web Servisine (API / Script) JSON gönder ve dönen telefon numarasını al"
              >
                + Web Servis (API)
              </button>
              <button 
                onClick={() => addNode("compare")}
                className="px-2.5 py-1 bg-cyan-600 hover:bg-cyan-500 text-white text-[10px] font-extrabold rounded-lg transition cursor-pointer"
                title="Tuşlanan numarayı veya API yanıtını karşılaştır (Evet / Hayır çıkışı)"
              >
                + Karşılaştırma
              </button>
              <button 
                onClick={() => addNode("loop")}
                className="px-2.5 py-1 bg-orange-600 hover:bg-orange-500 text-white text-[10px] font-extrabold rounded-lg transition cursor-pointer"
                title="Belirli sayıda tekrarlayan döngü / sayaç kontrolü"
              >
                + Döngü (Sayaç)
              </button>
              <button 
                onClick={() => addNode("transfer")}
                className="px-2.5 py-1 bg-slate-600 hover:bg-slate-500 text-white text-[10px] font-extrabold rounded-lg transition cursor-pointer"
                title="Dahili, Kuyruk, Harici Numara, API'den Dönen Numara veya Başka Arama Akışına (Alt IVR) aktar"
              >
                + Transfer
              </button>
              <button 
                onClick={() => addNode("tts")}
                className="px-2.5 py-1 bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-[10px] font-extrabold rounded-lg transition cursor-pointer"
                title="API'den dönen mesajı veya tuşlanan numarayı arayana sesli oku"
              >
                + Dinamik TTS
              </button>
              {hasOmnichannelLicense && (
              <button 
                onClick={() => addNode("whatsapp_notify")}
                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-extrabold rounded-lg transition cursor-pointer"
                title="Görüşme sırasında arayana anında WhatsApp mesajı gönder"
              >
                + WhatsApp
              </button>
              )}
              <button 
                onClick={() => addNode("timerule")}
                className="px-2.5 py-1 bg-primary hover:bg-primary text-white text-[10px] font-extrabold rounded-lg transition cursor-pointer"
              >
                + Senaryo
              </button>
              {hasAiLicense && (
              <button 
                onClick={() => addNode("ai_agent")}
                className="px-2.5 py-1 bg-primary hover:bg-primary text-white text-[10px] font-extrabold rounded-lg transition cursor-pointer"
              >
                + AI Agent
              </button>
              )}
              <button 
                onClick={() => addNode("hangup")}
                className="px-2.5 py-1 bg-primary hover:bg-primary text-white text-[10px] font-extrabold rounded-lg transition cursor-pointer"
              >
                + Kapat
              </button>
              <button 
                onClick={() => addNode("stargate_in")}
                className="px-2.5 py-1 bg-cyan-600 hover:bg-cyan-500 text-white text-[10px] font-extrabold rounded-lg transition cursor-pointer"
              >
                + YG Girişi
              </button>
              <button 
                onClick={() => addNode("stargate_out")}
                className="px-2.5 py-1 bg-teal-600 hover:bg-teal-500 text-white text-[10px] font-extrabold rounded-lg transition cursor-pointer"
              >
                + YG Çıkışı
              </button>
            </div>
          </div>

          {/* Multi-Selection, Clipboard & Undo Strip */}
          {(() => {
            const activeCopyCount = getActiveCopyableIds().length;
            const activeIdSet = new Set(getActiveCopyableIds());
            const activeConnCount = connections.filter(
              (c) => activeIdSet.has(c.fromNode) && activeIdSet.has(c.toNode)
            ).length;
            const clipNodeCount = clipboardInfo?.nodes?.length || 0;

            return (
              <div className="px-3 py-1.5 border-b border-slate-200/70 dark:border-slate-800/70 bg-slate-50/90 dark:bg-slate-900/80 flex flex-wrap items-center justify-between gap-2 shrink-0 z-20 text-[10px]">
                <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                  <MousePointer size={11} className={text} />
                  {activeCopyCount > 0 ? (
                    <span className={`font-extrabold ${text}`}>
                      {activeCopyCount} düğüm{activeConnCount > 0 ? ` · ${activeConnCount} bağlantı` : ""} seçili
                    </span>
                  ) : (
                    <span>
                      Fare ile boş alandan sürükleyerek çoklu seçim yapabilir (<span className="font-mono font-bold">⌘/Ctrl+C</span> Kopyala, <span className="font-mono font-bold">⌘/Ctrl+V</span> Yapıştır, <span className="font-mono font-bold">⌘/Ctrl+D</span> Çoğalt)
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={handleCopySelection}
                    disabled={activeCopyCount === 0}
                    className={`px-2 py-1 rounded-lg font-extrabold border transition inline-flex items-center gap-1 ${
                      activeCopyCount > 0
                        ? `${lightBg} ${text} ${borderLight} hover:opacity-90 cursor-pointer`
                        : "bg-slate-100 dark:bg-slate-800/60 text-slate-400 dark:text-slate-600 border-slate-200/70 dark:border-slate-800 cursor-not-allowed"
                    }`}
                    title="Seçili düğümleri ve iç bağlantılarını kopyala (Ctrl/Cmd + C)"
                  >
                    <Copy size={11} />
                    <span>Kopyala</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handlePasteFromClipboard()}
                    disabled={clipNodeCount === 0}
                    className={`px-2 py-1 rounded-lg font-extrabold border transition inline-flex items-center gap-1 ${
                      clipNodeCount > 0
                        ? `${bg} ${hover} text-white border-transparent cursor-pointer shadow-sm`
                        : "bg-slate-100 dark:bg-slate-800/60 text-slate-400 dark:text-slate-600 border-slate-200/70 dark:border-slate-800 cursor-not-allowed"
                    }`}
                    title="Panodaki akış yapısını yapıştır (akışlar arası da çalışır · Ctrl/Cmd + V)"
                  >
                    <Clipboard size={11} />
                    <span>Yapıştır{clipNodeCount > 0 ? ` (${clipNodeCount})` : ""}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDuplicateSelection}
                    disabled={activeCopyCount === 0}
                    className={`px-2 py-1 rounded-lg font-extrabold border transition inline-flex items-center gap-1 ${
                      activeCopyCount > 0
                        ? "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                        : "bg-slate-100 dark:bg-slate-800/60 text-slate-400 dark:text-slate-600 border-slate-200/70 dark:border-slate-800 cursor-not-allowed"
                    }`}
                    title="Seçili bloğu hemen yanına çoğalt (Ctrl/Cmd + D)"
                  >
                    <Layers size={11} />
                    <span>Çoğalt</span>
                  </button>

                  {activeCopyCount > 0 && (
                    <button
                      type="button"
                      onClick={handleDeleteSelectedNodes}
                      className="px-2 py-1 rounded-lg font-extrabold border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition inline-flex items-center gap-1 cursor-pointer"
                      title="Seçili tüm düğümleri sil (Delete / Backspace)"
                    >
                      <Trash2 size={11} />
                      <span>Sil ({activeCopyCount})</span>
                    </button>
                  )}

                  {undoStack.length > 0 && (
                    <button
                      type="button"
                      onClick={handleUndo}
                      className="px-2 py-1 rounded-lg font-extrabold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition inline-flex items-center gap-1 cursor-pointer"
                      title="Son işlemi geri al (Ctrl/Cmd + Z)"
                    >
                      <Undo2 size={11} />
                      <span>Geri Al</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Interactive Canvas (Scrollable viewport) */}
          <div 
            ref={canvasRef}
            onMouseDown={handleCanvasMouseDown}
            onMouseMove={handleCanvasMouseMove}
            onMouseUp={handleCanvasMouseUp}
            onMouseLeave={handleCanvasMouseUp}
            className="flex-1 overflow-auto relative select-none bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] dark:bg-[radial-gradient(#334155_1px,transparent_1px)] [background-size:20px_20px] z-10"
            onClick={() => {
              if (didMarqueeDragRef.current) {
                didMarqueeDragRef.current = false;
                return;
              }
              setSelectedNodeId(null);
              setSelectedNodeIds([]);
              setSelectedConnectionId(null);
              setConnectingFrom(null);
            }}
          >
            {/* Marquee Selection Box Overlay */}
            {selectionBox && Math.hypot(selectionBox.x2 - selectionBox.x1, selectionBox.y2 - selectionBox.y1) > 4 && (
              <div
                className="absolute pointer-events-none z-30 border-2 border-primary bg-primary/15 rounded-md shadow-sm"
                style={{
                  left: Math.min(selectionBox.x1, selectionBox.x2),
                  top: Math.min(selectionBox.y1, selectionBox.y2),
                  width: Math.abs(selectionBox.x2 - selectionBox.x1),
                  height: Math.abs(selectionBox.y2 - selectionBox.y1),
                }}
              />
            )}

            {/* Transient Canvas Toast Feedback */}
            {canvasToast && (
              <div className="fixed bottom-6 right-6 z-[120] px-3.5 py-2 rounded-xl bg-slate-900/95 dark:bg-slate-800/95 text-white border border-slate-700 shadow-xl text-xs font-bold flex items-center gap-2 pointer-events-none">
                <CheckCircle size={14} className="text-emerald-400 shrink-0" />
                <span>{canvasToast}</span>
              </div>
            )}

            {/* SVG Overlay for Connections */}
            <svg className="absolute top-0 left-0 pointer-events-none w-[2000px] h-[2000px] z-0">
              {connections.map((c) => {
                const start = getPortCoords(c.fromNode, c.fromPort);
                const end = getPortCoords(c.toNode, c.toPort);
                const isSelected = selectedConnectionId === c.id;
                const isInMultiSelection =
                  selectedNodeIds.length > 1 &&
                  selectedNodeIds.includes(c.fromNode) &&
                  selectedNodeIds.includes(c.toNode);
                const isSimActive = simVisitedNodeIds.includes(c.fromNode) && simVisitedNodeIds.includes(c.toNode);
                
                // SVG Bezier Curve
                const midX = (start.x + end.x) / 2;
                const pathData = `M ${start.x} ${start.y} C ${midX} ${start.y}, ${midX} ${end.y}, ${end.x} ${end.y}`;
                
                return (
                  <g key={c.id}>
                    <path
                      d={pathData}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={12}
                      className="cursor-pointer pointer-events-auto"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedConnectionId(c.id);
                        setSelectedNodeId(null);
                        setSelectedNodeIds([]);
                      }}
                    />
                    <path
                      d={pathData}
                      fill="none"
                      stroke={isSelected ? "#ec4899" : isInMultiSelection ? "#6366f1" : isSimActive ? "#10b981" : "#94a3b8"}
                      strokeWidth={isSelected ? 3.5 : isInMultiSelection ? 3.2 : isSimActive ? 3.2 : 2.2}
                      className="transition-all"
                    />
                  </g>
                );
              })}

              {connectingFrom && (
                <path
                  d={`M ${getPortCoords(connectingFrom.nodeId, connectingFrom.portId).x} ${
                    getPortCoords(connectingFrom.nodeId, connectingFrom.portId).y
                  } C ${(getPortCoords(connectingFrom.nodeId, connectingFrom.portId).x + mousePos.x) / 2} ${
                    getPortCoords(connectingFrom.nodeId, connectingFrom.portId).y
                  }, ${(getPortCoords(connectingFrom.nodeId, connectingFrom.portId).x + mousePos.x) / 2} ${
                    mousePos.y
                  }, ${mousePos.x} ${mousePos.y}`}
                  fill="none"
                  stroke="#6366f1"
                  strokeWidth={2.2}
                  strokeDasharray="4 4"
                />
              )}
            </svg>

            {/* Absolute Positioned Nodes container */}
            <div ref={nodesContainerRef} className="absolute top-0 left-0 w-[2000px] h-[2000px] pointer-events-none z-10">
               {nodes.map((node) => {
                const isSelected = selectedNodeId === node.id;
                const isMultiSelected = selectedNodeIds.includes(node.id);
                const isSimVisited = simVisitedNodeIds.includes(node.id);
                const dims = getNodeDimensions(node);

                // Check stargate pairing
                let isPortalPaired = false;
                if (node.type === "stargate_in" || node.type === "stargate_out") {
                  const portalValue = node.value?.trim();
                  if (portalValue) {
                    const otherType = node.type === "stargate_in" ? "stargate_out" : "stargate_in";
                    isPortalPaired = nodes.some(
                      (n) => n.type === otherType && n.value?.trim() === portalValue && n.id !== node.id
                    );
                  }
                }

                return (
                  <div
                    key={node.id}
                    data-callflow-node-id={node.id}
                    style={{ left: node.x, top: node.y, width: dims.w, minHeight: dims.h }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (e.shiftKey || e.metaKey || e.ctrlKey) {
                        if (node.type === "start") {
                          showCanvasToast("Akış Başlangıcı sabit düğümdür, çoklu seçime eklenmez.");
                          return;
                        }
                        setSelectedNodeIds((prev) => {
                          const base = prev.length > 0
                            ? [...prev]
                            : (selectedNodeId && selectedNodeId !== "node-start" ? [selectedNodeId] : []);
                          return base.includes(node.id)
                            ? base.filter((id) => id !== node.id)
                            : [...base, node.id];
                        });
                        setSelectedNodeId(null);
                      }
                    }}
                    className={`absolute pointer-events-auto bg-white dark:bg-slate-900 border rounded-xl shadow-lg flex flex-col select-none transition-shadow ${
                      isMultiSelected
                        ? "border-primary shadow-[0_0_18px_rgba(99,102,241,0.3)] ring-2 ring-primary/60"
                        : isSelected 
                          ? "border-pink-500 shadow-pink-500/5 ring-1 ring-pink-500" 
                          : isSimVisited
                            ? "border-emerald-500 shadow-[0_0_16px_rgba(16,185,129,0.3)] ring-2 ring-emerald-500/60"
                            : isPortalPaired
                              ? node.type === "stargate_in"
                                ? "border-cyan-400 dark:border-cyan-600 shadow-[0_0_12px_rgba(34,211,238,0.25)] ring-1 ring-cyan-400/30"
                                : "border-teal-400 dark:border-teal-600 shadow-[0_0_12px_rgba(45,212,191,0.25)] ring-1 ring-teal-400/30"
                              : "border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    {isMultiSelected && (
                      <span
                        className={`absolute -top-2 -right-2 w-4 h-4 rounded-full ${bg} text-white text-[9px] font-black flex items-center justify-center shadow ring-2 ring-white dark:ring-slate-900 z-30 pointer-events-none`}
                      >
                        ✓
                      </span>
                    )}
                    
                    {/* Left side input port connector dot */}
                    {!["trunk_start", "start", "did", "stargate_out"].includes(node.type) && (
                      <div
                        data-port-id="input"
                        className="port absolute left-0 top-1/2 transform -translate-x-1/2 -translate-y-1/2 w-3 h-3 bg-red-500 border-2 border-white dark:border-slate-900 rounded-full cursor-pointer z-20 hover:scale-125 transition"
                        onMouseDown={(e) => {
                          e.stopPropagation();
                        }}
                        onMouseUp={(e) => {
                          handlePortMouseUp(e, node.id, "input");
                        }}
                        onClick={(e) => handlePortClick(e, node.id, "input", true)}
                        title="Giriş Portu"
                      />
                    )}

                    {/* Right side output port connector dot */}
                    {["start", "play", "setvalue", "transfer", "tts", "whatsapp_notify", "did", "stargate_out"].includes(node.type) && (
                      <div
                        data-port-id="output"
                        className={`port absolute right-0 top-1/2 transform translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 ${node.type === "start" ? "bg-emerald-500" : "bg-primary"} border-2 border-white dark:border-slate-900 rounded-full cursor-pointer z-20 hover:scale-125 transition`}
                        onMouseDown={(e) => {
                          handlePortMouseDown(e, node.id, "output");
                        }}
                        onMouseUp={(e) => {
                          handlePortMouseUp(e, node.id, "output");
                        }}
                        onClick={(e) => handlePortClick(e, node.id, "output", false)}
                        title="Çıkış Portu (Devam)"
                      />
                    )}
                    
                    <div
                      onMouseDown={(e) => handleNodeMouseDown(e, node)}
                      className={`px-3 py-2 rounded-t-xl cursor-move flex items-center justify-between font-bold text-[10px] text-white shrink-0 ${
                        node.type === "start" ? "bg-emerald-600" :
                        node.type === "play" ? "bg-primary" :
                        node.type === "menu" ? "bg-sky-500" :
                        node.type === "user_input" ? "bg-violet-600" :
                        node.type === "http_request" ? "bg-amber-600" :
                        node.type === "setvalue" ? "bg-primary" :
                        node.type === "transfer" ? "bg-slate-600" :
                        node.type === "tts" ? "bg-fuchsia-600" :
                        node.type === "whatsapp_notify" ? "bg-emerald-600" :
                        node.type === "sr" ? "bg-primary" :
                        node.type === "compare" ? "bg-cyan-600" :
                        node.type === "loop" ? "bg-orange-600" :
                        node.type === "timerule" ? "bg-primary" :
                        node.type === "ai_agent" ? "bg-primary" :
                        node.type === "hangup" ? "bg-primary" :
                        node.type === "stargate_in" ? "bg-cyan-600" :
                        node.type === "stargate_out" ? "bg-teal-600" : "bg-slate-600"
                      }`}
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        {node.type === "start" && <Play size={11} className="fill-current" />}
                        {node.type === "play" && <Volume2 size={11} />}
                        {node.type === "menu" && <Shuffle size={11} />}
                        {node.type === "user_input" && <Hash size={11} />}
                        {node.type === "http_request" && <Server size={11} />}
                        {node.type === "setvalue" && <Database size={11} />}
                        {node.type === "transfer" && <ArrowRight size={11} />}
                        {node.type === "tts" && <Volume2 size={11} />}
                        {node.type === "whatsapp_notify" && <FileText size={11} />}
                        {node.type === "sr" && <Layers size={11} />}
                        {node.type === "compare" && <GitBranch size={11} />}
                        {node.type === "loop" && <Activity size={11} />}
                        {node.type === "timerule" && <Clock size={11} />}
                        {node.type === "ai_agent" && <Bot size={11} />}
                        {node.type === "hangup" && <PhoneOff size={11} />}
                        {node.type === "stargate_in" && <LogOut size={11} className="rotate-90 text-cyan-200" />}
                        {node.type === "stargate_out" && <LogIn size={11} className="rotate-90 text-teal-200" />}
                        <span
                          onClick={(e) => {
                            if (e.shiftKey || e.metaKey || e.ctrlKey) {
                              // Bubble to node card onClick for single clean multi-select toggle
                              return;
                            }
                            e.stopPropagation();
                            setSelectedNodeId(node.id);
                            setSelectedNodeIds(node.type === "start" ? [] : [node.id]);
                            setSelectedConnectionId(null);
                          }}
                          className="truncate hover:underline cursor-pointer"
                          title="Detayları açmak için tıklayın (Çoklu seçim için Shift+Tık)"
                        >
                          {node.title}
                        </span>
                      </div> 
                      
                      {node.type === "start" ? (
                        <span title="Sabit Başlangıç Noktası (Silinemez)" className="text-emerald-100/90 shrink-0">
                          <Lock size={10} />
                        </span>
                      ) : (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setNodes((prev) => prev.filter((n) => n.id !== node.id));
                            setConnections((prev) => prev.filter((c) => c.fromNode !== node.id && c.toNode !== node.id));
                            if (selectedNodeId === node.id) setSelectedNodeId(null);
                          }}
                          className="text-white hover:text-red-200 transition"
                          title="Düğümü Sil"
                        >
                          <X size={10} />
                        </button>
                      )}
                    </div>

                    {/* Node Body Content */}
                    <div className="p-2.5 flex flex-col gap-1.5 relative">

                      {/* Custom Render per type */}
                      {node.type === "play" && (
                        <div className="flex flex-col gap-1 w-full text-left">
                          <div className="text-[10px] font-bold text-slate-600 dark:text-slate-300 border border-slate-105 dark:border-slate-800 rounded bg-slate-50/50 dark:bg-slate-950/40 p-1.5 truncate text-center font-mono">
                            {node.extra_fields?.announcement_type === "tts" ? "TTS: " : ""}
                            {node.value || "Anons seçilmedi"}
                          </div>
                          <div className="text-[8px] font-bold text-amber-600 dark:text-amber-400 bg-amber-50/40 dark:bg-amber-950/20 border border-amber-100/40 rounded px-1.5 py-0.5 text-center truncate italic">
                            {node.extra_fields?.announcement_type === "tts" ? "Metin Okuma" : "Ses Dosyası"}
                          </div>
                        </div>
                      )}

                      {node.type === "setvalue" && (
                        <div className="text-[10px] font-mono text-primary dark:text-blue-400 border border-blue-50 dark:border-slate-800 rounded bg-blue-50/20 dark:bg-slate-950/40 p-1.5 truncate text-center font-bold">
                          {node.value || "Değişken = değer"}
                        </div>
                      )}

                      {node.type === "transfer" && (() => {
                        const currentType = node.extra_fields?.transfer_type || "dahili";
                        const isQueue = currentType === "kuyruk";
                        const isRingGroup = currentType === "ring_group";
                        const isExternal = currentType === "external";
                        const isApiDynamic = currentType === "api_dynamic";
                        const isCallFlow = currentType === "call_flow";

                        const matchedUser = currentType === "dahili" && systemUsers.find((u) => String(u.extension || u.id) === String(node.value));
                        const matchedQueue = isQueue && queues.find((q) => String(q.extension || q.id) === String(node.value));
                        const matchedRingGroup = isRingGroup && ringGroups.find((rg) => String(rg.extension || rg.id) === String(node.value));
                        const matchedTrunk = (isExternal || isApiDynamic) && trunks.find((t) => String(t.id) === String(node.extra_fields?.trunk_id));
                        const matchedWf = isCallFlow && workflows.find((w) => String(w.id) === String(node.value));

                        let label = "Dahili";
                        if (isQueue) label = "Kuyruk";
                        if (isRingGroup) label = "Çalma Grubu";
                        if (isExternal) label = "Harici";
                        if (isApiDynamic) label = "API Numarası";
                        if (isCallFlow) label = "Alt Akış";

                        let displayVal = node.value || "Belirlenmedi";
                        if (matchedUser) {
                          displayVal = `${matchedUser.extension || matchedUser.id} - ${matchedUser.full_name || matchedUser.username || ''}`;
                        } else if (matchedRingGroup) {
                          displayVal = `${matchedRingGroup.extension || matchedRingGroup.id} - ${matchedRingGroup.name || ''}`;
                        } else if (matchedQueue) {
                          displayVal = `${matchedQueue.extension || matchedQueue.id} - ${matchedQueue.name || ''}`;
                        } else if (isExternal) {
                          const tName = matchedTrunk ? (matchedTrunk.name || `Trunk #${matchedTrunk.id}`) : "Dış Hat";
                          const pfx = node.extra_fields?.prefix ? `[${node.extra_fields.prefix}] ` : "";
                          displayVal = `${pfx}${node.value || 'Numara Yok'} (${tName})`;
                        } else if (isApiDynamic) {
                          const tName = matchedTrunk ? (matchedTrunk.name || `Trunk #${matchedTrunk.id}`) : "Dış Hat";
                          const pfx = node.extra_fields?.prefix ? `[${node.extra_fields.prefix}] ` : "";
                          displayVal = `${pfx}{{api_numara}} (${tName})`;
                        } else if (isCallFlow) {
                          displayVal = matchedWf ? matchedWf.name : `Akış #${node.value || '?'}`;
                        }

                        return (
                          <div className="flex flex-col gap-1 w-full text-left">
                            <div className="flex items-center gap-1.5 bg-slate-50/50 dark:bg-slate-950/30 border border-slate-100/60 dark:border-slate-850 rounded p-1.5">
                              <ArrowRight size={10} className="text-primary shrink-0" />
                              <span className="text-[9px] font-extrabold text-slate-600 dark:text-slate-300 truncate" title={`${label}: ${displayVal}`}>
                                {label}: {displayVal}
                              </span>
                            </div>
                            {node.extra_fields?.play_announcement && (
                              <div className="text-[8px] font-bold text-primary dark:text-indigo-400 bg-indigo-50/40 dark:bg-indigo-950/20 border border-indigo-100/40 rounded px-1.5 py-0.5 text-center truncate italic">
                                {node.extra_fields?.announcement_type === "tts" ? "Anons (TTS)" : "Anons (Ses Dosyası)"}
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {node.type === "tts" && (
                        <div className="text-[9px] font-semibold text-fuchsia-700 dark:text-fuchsia-300 border border-fuchsia-100 dark:border-slate-800/60 rounded bg-fuchsia-50/30 dark:bg-slate-950/40 p-2 leading-relaxed overflow-hidden h-[70px] text-justify select-text whitespace-normal break-words italic">
                          {node.value || "{{api_mesaj}}"}
                        </div>
                      )}

                      {node.type === "whatsapp_notify" && (
                        <div className="flex flex-col gap-1 w-full text-left">
                          <div className="text-[8px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/40 rounded px-1.5 py-0.5 truncate">
                            Alıcı: {node.extra_fields?.recipient || "{{arayan_numara}}"}
                          </div>
                          <div className="text-[8px] text-slate-500 dark:text-slate-400 truncate italic px-1">
                            {node.value || "WhatsApp Mesajı"}
                          </div>
                        </div>
                      )}

                      {node.type === "user_input" && (
                        <div className="flex flex-col gap-1 w-full text-[10px] font-bold">
                          <div className="text-[8px] font-bold text-violet-700 dark:text-violet-300 bg-violet-50/50 dark:bg-violet-950/30 border border-violet-200/60 dark:border-violet-800/40 rounded px-1.5 py-0.5 text-center truncate">
                            {node.extra_fields?.min_digits || 1}-{node.extra_fields?.max_digits || 11} Hane ({node.extra_fields?.submit_key || "#"}) | Hata: {node.extra_fields?.max_retries || 3}x
                          </div>
                          {[
                            { id: "output", label: "Tuşlandı (Başarılı)" },
                            { id: "error", label: "Hata / Limit Doldu" }
                          ].map((opt) => (
                            <div key={opt.id} className="h-[30px] flex items-center justify-end pr-2.5 bg-slate-50/65 dark:bg-slate-950/30 border border-slate-100/60 dark:border-slate-850 rounded-lg relative select-none">
                              <span className="text-slate-600 dark:text-slate-400 font-mono text-[8px]">{opt.label}</span>
                              <div
                                data-port-id={opt.id}
                                className={`port absolute -right-[11px] top-1/2 transform translate-x-1/2 -translate-y-1/2 w-3 h-3 ${opt.id === "error" ? "bg-rose-500" : "bg-emerald-500"} border-2 border-white dark:border-slate-900 rounded-full cursor-pointer z-20 hover:scale-125 transition`}
                                onMouseDown={(e) => handlePortMouseDown(e, node.id, opt.id)}
                                onMouseUp={(e) => handlePortMouseUp(e, node.id, opt.id)}
                                onClick={(e) => handlePortClick(e, node.id, opt.id, false)}
                                title={opt.label}
                              />
                            </div>
                          ))}
                        </div>
                      )}

                      {node.type === "http_request" && (
                        <div className="flex flex-col gap-1 w-full text-[10px] font-bold">
                          <div className="text-[8px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50/50 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-800/40 rounded px-1.5 py-0.5 text-center truncate font-mono" title={node.value}>
                            {node.extra_fields?.method || "POST"} • {node.extra_fields?.response_key || "target_number"}
                          </div>
                          {[
                            { id: "success", label: "Başarılı (Numara)" },
                            { id: "error", label: "Bulunamadı / Hata" }
                          ].map((opt) => (
                            <div key={opt.id} className="h-[30px] flex items-center justify-end pr-2.5 bg-slate-50/65 dark:bg-slate-950/30 border border-slate-100/60 dark:border-slate-850 rounded-lg relative select-none">
                              <span className="text-slate-600 dark:text-slate-400 font-mono text-[8px]">{opt.label}</span>
                              <div
                                data-port-id={opt.id}
                                className={`port absolute -right-[11px] top-1/2 transform translate-x-1/2 -translate-y-1/2 w-3 h-3 ${opt.id === "error" ? "bg-rose-500" : "bg-emerald-500"} border-2 border-white dark:border-slate-900 rounded-full cursor-pointer z-20 hover:scale-125 transition`}
                                onMouseDown={(e) => handlePortMouseDown(e, node.id, opt.id)}
                                onMouseUp={(e) => handlePortMouseUp(e, node.id, opt.id)}
                                onClick={(e) => handlePortClick(e, node.id, opt.id, false)}
                                title={opt.label}
                              />
                            </div>
                          ))}
                        </div>
                      )}

                      {node.type === "loop" && (
                        <div className="flex flex-col gap-1 w-full text-[10px] font-bold">
                          <div className="text-[8px] font-bold text-orange-700 dark:text-orange-300 bg-orange-50/50 dark:bg-orange-950/30 border border-orange-200/60 dark:border-orange-800/40 rounded px-1.5 py-0.5 text-center truncate">
                            Maksimum Tekrar: {node.extra_fields?.max_loops || node.value || 3} Kez
                          </div>
                          {[
                            { id: "loop", label: "Tekrarla (Döngü)" },
                            { id: "completed", label: "Limit Doldu (Çıkış)" }
                          ].map((opt) => (
                            <div key={opt.id} className="h-[30px] flex items-center justify-end pr-2.5 bg-slate-50/65 dark:bg-slate-950/30 border border-slate-100/60 dark:border-slate-850 rounded-lg relative select-none">
                              <span className="text-slate-600 dark:text-slate-400 font-mono text-[8px]">{opt.label}</span>
                              <div
                                data-port-id={opt.id}
                                className={`port absolute -right-[11px] top-1/2 transform translate-x-1/2 -translate-y-1/2 w-3 h-3 ${opt.id === "completed" ? "bg-rose-500" : "bg-orange-500"} border-2 border-white dark:border-slate-900 rounded-full cursor-pointer z-20 hover:scale-125 transition`}
                                onMouseDown={(e) => handlePortMouseDown(e, node.id, opt.id)}
                                onMouseUp={(e) => handlePortMouseUp(e, node.id, opt.id)}
                                onClick={(e) => handlePortClick(e, node.id, opt.id, false)}
                                title={opt.label}
                              />
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Multiple Output Ports List Nodes */}
                      {node.type === "menu" && (
                        <div className="flex flex-col gap-1 w-full text-[10px] font-bold">
                          {node.value && (
                            <div className="text-[8px] font-bold text-sky-600 dark:text-sky-400 bg-sky-50/40 dark:bg-sky-950/20 border border-sky-100/40 rounded px-1.5 py-0.5 text-center truncate italic mb-0.5">
                              {node.extra_fields?.announcement_type === "tts" ? "TTS" : "Ses"} • Hata: {node.extra_fields?.max_retries || 3}x
                              {node.extra_fields?.allow_direct_ext && (
                                <> • Dahili: {(node.extra_fields?.allowed_extensions || []).length}</>
                              )}
                            </div>
                          )}
                          {getMenuRenderedPorts(node).map((mp) => (
                            <div
                              key={mp.id}
                              className={`h-[30px] flex items-center justify-end pr-2.5 pl-2 border rounded-lg relative select-none ${
                                mp.variant === "active"
                                  ? `${lightBg} ${borderLight}`
                                  : mp.variant === "inactive"
                                    ? "bg-amber-50/60 dark:bg-amber-950/20 border-amber-200/70 dark:border-amber-900/50"
                                    : mp.variant === "holiday"
                                      ? "bg-rose-50/60 dark:bg-rose-950/20 border-rose-200/70 dark:border-rose-900/50"
                                      : "bg-slate-50/60 dark:bg-slate-950/30 border-slate-100/60 dark:border-slate-850"
                              }`}
                            >
                              <span
                                className={`font-mono text-[9px] truncate flex items-center gap-1 ${
                                  mp.variant === "active"
                                    ? `${text} font-extrabold`
                                    : mp.variant === "inactive"
                                      ? "text-amber-700 dark:text-amber-400 font-bold"
                                      : mp.variant === "holiday"
                                        ? "text-rose-700 dark:text-rose-400 font-bold"
                                        : "text-slate-600 dark:text-slate-400"
                                }`}
                              >
                                {(mp.variant === "active" || mp.variant === "inactive" || mp.variant === "holiday") && <Clock size={9} className="shrink-0" />}
                                {mp.label}
                              </span>
                              <div
                                data-port-id={mp.id}
                                className={`port absolute -right-[11px] top-1/2 transform translate-x-1/2 -translate-y-1/2 w-3 h-3 border-2 border-white dark:border-slate-900 rounded-full cursor-pointer z-20 hover:scale-125 transition ${
                                  mp.variant === "inactive" ? "bg-amber-500" : mp.variant === "holiday" ? "bg-rose-500" : bg
                                }`}
                                onMouseDown={(e) => handlePortMouseDown(e, node.id, mp.id)}
                                onMouseUp={(e) => handlePortMouseUp(e, node.id, mp.id)}
                                onClick={(e) => handlePortClick(e, node.id, mp.id, false)}
                                title={mp.tooltip}
                              />
                            </div>
                          ))}
                        </div>
                      )}

                      {node.type === "compare" && (
                        <div className="flex flex-col gap-1 w-full text-[10px] font-bold">
                          <div className="text-[8px] font-bold text-cyan-700 dark:text-cyan-300 bg-cyan-50/50 dark:bg-cyan-950/30 border border-cyan-200/60 dark:border-cyan-800/40 rounded px-1.5 py-0.5 text-center truncate font-mono">
                            {node.extra_fields?.source || "tuslanan"} {node.extra_fields?.operator === "not_equals" ? "!=" : node.extra_fields?.operator === "starts_with" ? "başlar" : node.extra_fields?.operator === "contains" ? "içerir" : "=="} {node.value || "0"}
                          </div>
                          {[
                            { id: "true", label: "Evet (Doğru)" },
                            { id: "false", label: "Hayır (Yanlış)" }
                          ].map((opt) => (
                            <div key={opt.id} className="h-[30px] flex items-center justify-end pr-2.5 bg-slate-50/65 dark:bg-slate-950/30 border border-slate-100/60 dark:border-slate-850 rounded-lg relative select-none">
                              <span className="text-slate-600 dark:text-slate-400 font-mono text-[8px]">{opt.label}</span>
                              <div
                                data-port-id={opt.id}
                                className={`port absolute -right-[11px] top-1/2 transform translate-x-1/2 -translate-y-1/2 w-3 h-3 ${opt.id === "false" ? "bg-rose-500" : "bg-emerald-500"} border-2 border-white dark:border-slate-900 rounded-full cursor-pointer z-20 hover:scale-125 transition`}
                                onMouseDown={(e) => handlePortMouseDown(e, node.id, opt.id)}
                                onMouseUp={(e) => handlePortMouseUp(e, node.id, opt.id)}
                                onClick={(e) => handlePortClick(e, node.id, opt.id, false)}
                                title={`${opt.label} çıkışı`}
                              />
                            </div>
                          ))}
                        </div>
                      )}

                      {node.type === "sr" && (
                        <div className="flex flex-col gap-1 w-full text-[10px] font-bold">
                          <div className="text-[8px] text-slate-400 border-b border-slate-100 dark:border-slate-800 pb-1.5 space-y-0.5">
                            <div>Context: <span className="font-mono text-primary dark:text-purple-400">{node.value}</span></div>
                            <div>Değişken: <span className="font-mono text-slate-700 dark:text-slate-300">{node.extra_fields?.variable_name}</span></div>
                          </div>
                          
                          {["90", "75", "50", "none"].map((opt) => (
                            <div key={opt} className="h-[30px] flex items-center justify-end pr-2.5 bg-slate-50/50 dark:bg-slate-950/30 border border-slate-100/60 dark:border-slate-850 rounded-lg relative select-none">
                              <span className="text-slate-500 dark:text-slate-400 font-mono text-[9px]">{opt}</span>
                              <div
                                data-port-id={opt}
                                className="port absolute -right-[11px] top-1/2 transform translate-x-1/2 -translate-y-1/2 w-3 h-3 bg-primary border-2 border-white dark:border-slate-900 rounded-full cursor-pointer z-20 hover:scale-125 transition"
                                onMouseDown={(e) => handlePortMouseDown(e, node.id, opt)}
                                onMouseUp={(e) => handlePortMouseUp(e, node.id, opt)}
                                onClick={(e) => handlePortClick(e, node.id, opt, false)}
                                title={`Güven skoru ${opt}% çıkışı`}
                              />
                            </div>
                          ))}
                        </div>
                      )}

                      {node.type === "start" && (() => {
                        const refs = getWorkflowEntryReferences(currentWfId);
                        return (
                          <div className="flex flex-col gap-1 w-full text-center">
                            <div className="text-[9px] font-extrabold text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/50 rounded bg-emerald-50/60 dark:bg-emerald-950/30 px-2 py-1 truncate">
                              Çağrı Giriş Noktası
                            </div>
                            <div className="text-[8px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                              {refs.length > 0 ? `${refs.length} Kural / Kuyruk Bağlı` : "Gelen Kuraldan Tetiklenir"}
                            </div>
                          </div>
                        );
                      })()}

                      {node.type === "timerule" && (() => {
                        const isCentralTr = node.extra_fields?.use_system_work_hours !== false;
                        let cardTimeLabel = `${node.extra_fields?.start_time || "09:00"} - ${node.extra_fields?.end_time || "18:00"}`;
                        if (isCentralTr && systemWorkHours?.work_hours?.weekly_schedule) {
                          const ws = systemWorkHours.work_hours.weekly_schedule;
                          const dayKeysOrder = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
                          const jsDayToKey = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
                          const todayK = jsDayToKey[new Date().getDay()];
                          const pickedDay =
                            (ws[todayK]?.enabled ? ws[todayK] : null) ||
                            dayKeysOrder.map((dk) => ws[dk]).find((dObj) => dObj && dObj.enabled);
                          if (pickedDay) {
                            cardTimeLabel = `${pickedDay.start || "09:00"} - ${pickedDay.end || "18:00"}`;
                          } else {
                            cardTimeLabel = "Merkezi Takvim (Kapalı)";
                          }
                        }
                        return (
                        <div className="flex flex-col gap-1 w-full text-[10px] font-bold">
                          <div className={`text-[9px] font-bold ${text} p-1 text-center truncate italic`}>
                            {cardTimeLabel}
                          </div>
                          {[
                            { id: "active", label: "Mesai Saatleri" },
                            { id: "inactive", label: "Mesai Dışı" },
                            { id: "holiday", label: "Resmi Tatil" }
                          ].map((opt) => (
                            <div key={opt.id} className="h-[30px] flex items-center justify-end pr-2.5 bg-slate-50/60 dark:bg-slate-950/30 border border-slate-100/60 dark:border-slate-850 rounded-lg relative select-none">
                              <span className="text-slate-500 dark:text-slate-400 font-mono text-[8px]">{opt.label}</span>
                              <div
                                data-port-id={opt.id}
                                className="port absolute -right-[11px] top-1/2 transform translate-x-1/2 -translate-y-1/2 w-3 h-3 bg-primary border-2 border-white dark:border-slate-900 rounded-full cursor-pointer z-20 hover:scale-125 transition"
                                onMouseDown={(e) => handlePortMouseDown(e, node.id, opt.id)}
                                onMouseUp={(e) => handlePortMouseUp(e, node.id, opt.id)}
                                onClick={(e) => handlePortClick(e, node.id, opt.id, false)}
                                title={`${opt.label} çıkışı`}
                              />
                            </div>
                          ))}
                        </div>
                        );
                      })()}

                      {node.type === "ai_agent" && (
                        <div className="flex flex-col gap-1 w-full text-[10px] font-bold">
                          <div className="text-[10px] font-mono text-primary dark:text-purple-400 border border-purple-100 dark:border-purple-900/30 rounded bg-purple-50/20 dark:bg-slate-950/40 p-2 truncate text-center flex items-center justify-center gap-1.5 h-8 mb-0.5">
                            <Bot size={12} className="text-primary animate-pulse" />
                            <span className="truncate font-bold">
                              {aiAgents.find((a) => a.id === node.value)?.name || node.value || "Temsilci Seçilmedi"}
                            </span>
                          </div>
                          {node.options?.map((opt) => (
                            <div key={opt} className="h-[30px] flex items-center justify-end pr-2.5 bg-slate-50/60 dark:bg-slate-955/35 border border-slate-100/60 dark:border-slate-850 rounded-lg relative select-none">
                              <span className="text-slate-700 dark:text-slate-400 font-mono text-[9px] truncate mr-1.5">{opt}</span>
                              <div
                                data-port-id={opt}
                                className="port absolute -right-[11px] top-1/2 transform translate-x-1/2 -translate-y-1/2 w-3 h-3 bg-primary border-2 border-white dark:border-slate-900 rounded-full cursor-pointer z-20 hover:scale-125 transition"
                                onMouseDown={(e) => handlePortMouseDown(e, node.id, opt)}
                                onMouseUp={(e) => handlePortMouseUp(e, node.id, opt)}
                                onClick={(e) => handlePortClick(e, node.id, opt, false)}
                                title={`Yönlendirme: ${opt}`}
                              />
                            </div>
                          ))}
                        </div>
                      )}

                      {node.type === "hangup" && (
                        <div className="text-[10px] font-mono text-primary dark:text-rose-400 border border-rose-100 dark:border-rose-900/30 rounded bg-rose-50/20 dark:bg-slate-950/40 p-2 truncate text-center font-bold flex items-center justify-center gap-1.5 h-8">
                          <PhoneOff size={11} className="text-primary animate-pulse" />
                          <span className="truncate">Aramayı Sonlandır</span>
                        </div>
                      )}

                      {node.type === "stargate_in" && (
                        <div className="text-[10px] font-mono text-cyan-600 dark:text-cyan-400 border border-cyan-100 dark:border-cyan-900/30 rounded bg-cyan-50/20 dark:bg-slate-950/40 p-2 truncate text-center font-bold flex items-center justify-center gap-1.5 h-8">
                          <LogOut size={11} className="rotate-90 text-cyan-500" />
                          <span className="truncate">Giriş: {node.value || "Belirlenmedi"}</span>
                        </div>
                      )}

                      {node.type === "stargate_out" && (
                        <div className="text-[10px] font-mono text-teal-600 dark:text-teal-400 border border-teal-100 dark:border-teal-900/30 rounded bg-teal-50/20 dark:bg-slate-950/40 p-2 truncate text-center font-bold flex items-center justify-center gap-1.5 h-8">
                          <LogIn size={11} className="rotate-90 text-teal-500" />
                          <span className="truncate">Çıkış: {node.value || "Belirlenmedi"}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

          </div>
        </div>
      </div>

      {/* Unified Node Settings Native Dialog Modal */}
      {(() => {
        const node = isNodeModalOpen ? nodes.find((n) => n.id === selectedNodeId) : null;
        return (
          <dialog
            ref={nodeDialogRef}
            aria-labelledby="callflow-node-modal-title"
            onClose={closeNodeModal}
            onClick={(e) => {
              if (e.target === nodeDialogRef.current) closeNodeModal();
            }}
            className={`m-auto p-0 bg-transparent border-0 ${node?.type === "menu" ? "max-w-3xl" : "max-w-lg"} w-[calc(100%-2rem)] overscroll-contain backdrop:bg-slate-950/60 backdrop:backdrop-blur-sm backdrop:overflow-hidden backdrop:overscroll-contain focus:outline-none`}
          >
            {node && (
            <div className="bg-white dark:bg-slate-900 border border-slate-105 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-h-[85vh] overflow-y-auto overscroll-contain p-6 flex flex-col gap-4 text-slate-800 dark:text-slate-100">
              
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <div className={`p-2 rounded-xl text-white ${
                    node.type === "start" ? "bg-emerald-600" :
                    node.type === "play" ? "bg-primary" :
                    node.type === "menu" ? "bg-sky-500" :
                    node.type === "user_input" ? "bg-violet-600" :
                    node.type === "http_request" ? "bg-amber-600" :
                    node.type === "setvalue" ? "bg-primary" :
                    node.type === "transfer" ? "bg-slate-600" :
                    node.type === "tts" ? "bg-fuchsia-600" :
                    node.type === "whatsapp_notify" ? "bg-emerald-600" :
                    node.type === "sr" ? "bg-primary" :
                    node.type === "compare" ? "bg-cyan-600" :
                    node.type === "loop" ? "bg-orange-600" :
                    node.type === "timerule" ? "bg-primary" :
                    node.type === "ai_agent" ? "bg-primary" :
                    node.type === "hangup" ? "bg-primary" :
                    node.type === "stargate_in" ? "bg-cyan-600" :
                    node.type === "stargate_out" ? "bg-teal-600" : "bg-slate-600"
                  }`}>
                    {node.type === "start" && <Play size={16} className="fill-current" />}
                    {node.type === "play" && <Volume2 size={16} />}
                    {node.type === "menu" && <Shuffle size={16} />}
                    {node.type === "user_input" && <Hash size={16} />}
                    {node.type === "http_request" && <Server size={16} />}
                    {node.type === "setvalue" && <Database size={16} />}
                    {node.type === "transfer" && <ArrowRight size={16} />}
                    {node.type === "tts" && <Volume2 size={16} />}
                    {node.type === "whatsapp_notify" && <FileText size={16} />}
                    {node.type === "sr" && <Layers size={16} />}
                    {node.type === "compare" && <GitBranch size={16} />}
                    {node.type === "loop" && <Activity size={16} />}
                    {node.type === "timerule" && <Clock size={16} />}
                    {node.type === "ai_agent" && <Bot size={16} />}
                    {node.type === "hangup" && <PhoneOff size={16} />}
                    {node.type === "stargate_in" && <LogOut size={16} className="rotate-90" />}
                    {node.type === "stargate_out" && <LogIn size={16} className="rotate-90" />}
                  </div>
                  <div className="text-left">
                    <h3 id="callflow-node-modal-title" className="text-sm font-bold text-slate-800 dark:text-white">{node.title} Ayarları</h3>
                    <span className="text-[10px] text-slate-400 font-mono">Tip: {node.type.toUpperCase()} | ID: {node.id}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeNodeModal}
                  className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Title Input */}
              <div className="flex flex-col gap-1.5 text-left">
                <label htmlFor="cf-node-title-input" className="text-[10px] text-slate-450 dark:text-slate-500 font-bold uppercase tracking-wider">Düğüm Başlığı</label>
                <input
                  id="cf-node-title-input"
                  type="text"
                  value={node.title}
                  onChange={(e) => handleUpdateNodeField("title", e.target.value)}
                  className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200/65 dark:border-slate-800 rounded-xl text-xs text-slate-850 dark:text-white focus:outline-none font-bold"
                />
              </div>

              {/* Dynamic Forms based on node type */}
              
              {/* Start ("Akış Başlangıcı") Node Information & Linked Entry Points */}
              {node.type === "start" && (() => {
                const refs = getWorkflowEntryReferences(currentWfId);
                return (
                  <div className="flex flex-col gap-3 text-left">
                    <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-800/50 space-y-1.5">
                      <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-800 dark:text-emerald-300">
                        <Play size={13} className="fill-current shrink-0" />
                        <span>Sabit Akış Başlangıç Noktası</span>
                      </div>
                      <p className="text-[11px] text-emerald-700/90 dark:text-emerald-300/80 leading-relaxed">
                        Dış hat (DID) numara eşleştirmeleri merkezi olarak <strong>Gelen Arama Kuralları</strong> ekranından yapılır. Bu akış hedef olarak seçildiğinde çağrı doğrudan bu başlangıç noktasının sağ çıkış portundan akışa girer.
                      </p>
                    </div>

                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <span>Bu Akışı Tetikleyen Giriş Noktaları</span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[9px]">
                          {refs.length} Bağlantı
                        </span>
                      </div>

                      {refs.length === 0 ? (
                        <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 text-center space-y-1">
                          <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                            Henüz bir Gelen Arama Kuralına bağlanmadı
                          </div>
                          <div className="text-[10px] text-slate-400">
                            Akışı kaydettikten sonra <strong>Gelen Arama Kuralları</strong> veya <strong>Kuyruk</strong> ekranından hedef olarak bu akışı seçebilirsiniz.
                          </div>
                        </div>
                      ) : (
                        <div className="border border-slate-200/80 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 max-h-[180px] overflow-y-auto">
                          {refs.map((r, i) => (
                            <div key={i} className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                {r.kind === "inbound" ? (
                                  <PhoneIncoming size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                                ) : (
                                  <Users size={14} className={text + " shrink-0"} />
                                )}
                                <span className="font-bold text-slate-800 dark:text-slate-100 truncate">{r.name}</span>
                              </div>
                              <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono text-[10px] font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                                {r.detail}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Play Node parameter */}
              {node.type === "play" && (() => {
                const normCat = (a) => {
                  const v = String(a?.type || "").trim().toLowerCase();
                  if (v === "moh" || v === "music" || v === "hold_music") return "moh";
                  if (v === "system" || v === "sistem") return "system";
                  return "announcement";
                };
                const customList = announcements
                  .filter((a) => normCat(a) === "announcement")
                  .map((a) => ({ id: a.filename || a.id, name: a.name || a.title || a.filename || "Anons" }));
                const systemList = announcements
                  .filter((a) => normCat(a) === "system")
                  .map((a) => ({ id: a.filename || a.id, name: a.name || a.title || a.filename || "Sistem Anonsu" }));
                const combinedSpeech = [...customList, ...systemList];
                const defaultRecordedId = customList[0]?.id || systemList[0]?.id || "";

                const announcementType = node.extra_fields?.announcement_type || "recorded";

                return (
                  <div className="flex flex-col gap-4 text-left">
                    <div className="flex flex-col gap-3 p-3 bg-slate-50 dark:bg-slate-950/40 border border-slate-105 dark:border-slate-800/80 rounded-2xl">
                      <div className="text-[10px] text-slate-450 dark:text-slate-550 font-bold uppercase tracking-wider">Anons Seçenekleri</div>
                      
                      {/* Announcement Type Selector */}
                      <div className="flex flex-col gap-1">
                        <span className="text-[9px] text-slate-400 font-bold">Anons Türü</span>
                        <div className="flex gap-2">
                          {[
                            { id: "recorded", label: "Kayıtlı Anons Dosyası" },
                            { id: "tts", label: "Ses Sentezleme (TTS)" }
                          ].map((t) => {
                            const active = announcementType === t.id;
                            return (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => {
                                  handleUpdateNodeExtraField("announcement_type", t.id);
                                  const defVal = t.id === "recorded" ? defaultRecordedId : "";
                                  handleUpdateNodeField("value", defVal);
                                }}
                                className={`flex-1 py-1.5 rounded-lg border text-center text-xs font-bold transition cursor-pointer ${
                                  active
                                    ? "bg-indigo-50 dark:bg-indigo-950/20 text-primary border-indigo-200"
                                    : "bg-white dark:bg-slate-900 text-slate-400 border-slate-200 dark:border-slate-800"
                                }`}
                              >
                                {t.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Input based on type */}
                      {announcementType === "tts" ? (
                        <div className="flex flex-col gap-1">
                          <span className="text-[9px] text-slate-450 dark:text-slate-555 font-bold">Seslendirilecek Mesaj Metni (TTS)</span>
                          <textarea
                            value={node.value || ""}
                            onChange={(e) => handleUpdateNodeField("value", e.target.value)}
                            placeholder="Örn: Şirketimize hoş geldiniz..."
                            rows={4}
                            className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-850 dark:text-white focus:outline-none leading-relaxed italic"
                          />
                        </div>
                      ) : (
                        <div className="flex flex-col gap-1">
                          <span className="text-[9px] text-slate-450 dark:text-slate-555 font-bold">Anons Dosyası Seçin (Özel / Sistem Anonsları)</span>
                          <select
                            value={node.value || ""}
                            onChange={(e) => handleUpdateNodeField("value", e.target.value)}
                            className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-850 dark:text-white focus:outline-none"
                          >
                            <option value="">-- Anons Dosyası Seçin --</option>
                            {node.value && !combinedSpeech.some((a) => String(a.id) === String(node.value)) && (
                              <option value={node.value}>{node.value} (Kayıtlı Anons)</option>
                            )}
                            {customList.length > 0 && (
                              <optgroup label="Özel Anonslar">
                                {customList.map((a) => (
                                  <option key={a.id} value={a.id}>{a.name} ({a.id})</option>
                                ))}
                              </optgroup>
                            )}
                            {systemList.length > 0 && (
                              <optgroup label="Sistem Anonsları">
                                {systemList.map((a) => (
                                  <option key={a.id} value={a.id}>{a.name} ({a.id})</option>
                                ))}
                              </optgroup>
                            )}
                          </select>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Menu Node parameter */}
              {node.type === "menu" && (() => {
                const customMenuList = announcements
                  .filter((a) => {
                    const v = String(a?.type || "").trim().toLowerCase();
                    return v !== "moh" && v !== "music" && v !== "hold_music" && v !== "system" && v !== "sistem";
                  })
                  .map((a) => ({ id: a.filename || a.id, name: a.name || a.title || a.filename || "Anons" }));
                const announcementsList = customMenuList.length > 0
                  ? customMenuList
                  : [{ id: "default_announcement.wav", name: "Varsayılan Anons" }];

                const announcementType = node.extra_fields?.announcement_type || "recorded";
                const allKeys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "*", "#", "timeout", "error"];
                const activeKeys = node.options || [];

                return (
                  <div className="flex flex-col gap-4 text-left">
                    
                    {/* Announcement Section */}
                    <div className="flex flex-col gap-3 p-3 bg-slate-50 dark:bg-slate-950/40 border border-slate-105 dark:border-slate-800/80 rounded-2xl">
                      <div className="text-[10px] text-slate-450 dark:text-slate-550 font-bold uppercase tracking-wider">Menü Karşılama Anonsu</div>
                      
                      {/* Announcement Type Selector */}
                      <div className="flex flex-col gap-1">
                        <span className="text-[9px] text-slate-400 font-bold">Anons Türü</span>
                        <div className="flex gap-2">
                          {[
                            { id: "recorded", label: "Kayıtlı Anons Dosyası" },
                            { id: "tts", label: "Ses Sentezleme (TTS)" }
                          ].map((t) => {
                            const active = announcementType === t.id;
                            return (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => {
                                  handleUpdateNodeExtraField("announcement_type", t.id);
                                  // Reset main node value
                                  const defVal = t.id === "recorded" ? announcementsList[0].id : "";
                                  handleUpdateNodeField("value", defVal);
                                }}
                                className={`flex-1 py-1.5 rounded-lg border text-center text-xs font-bold transition cursor-pointer ${
                                  active
                                    ? "bg-indigo-50 dark:bg-indigo-950/20 text-primary border-indigo-200"
                                    : "bg-white dark:bg-slate-900 text-slate-400 border-slate-200 dark:border-slate-800"
                                }`}
                              >
                                {t.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Input based on type */}
                      {announcementType === "tts" ? (
                        <div className="flex flex-col gap-1">
                          <span className="text-[9px] text-slate-450 dark:text-slate-555 font-bold">Seslendirilecek Mesaj Metni (TTS)</span>
                          <textarea
                            value={node.value || ""}
                            onChange={(e) => handleUpdateNodeField("value", e.target.value)}
                            placeholder="Örn: Bilgi işlem için 1'i, satış için 2'yi tuşlayınız..."
                            rows={3}
                            className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-850 dark:text-white focus:outline-none leading-relaxed italic"
                          />
                        </div>
                      ) : (
                        <div className="flex flex-col gap-1">
                          <span className="text-[9px] text-slate-450 dark:text-slate-555 font-bold">Özel Anons Dosyası Seçin</span>
                          <select
                            value={node.value || ""}
                            onChange={(e) => handleUpdateNodeField("value", e.target.value)}
                            className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-850 dark:text-white focus:outline-none"
                          >
                            <option value="">-- Özel Anonslar&apos;dan Seçin --</option>
                            {node.value && !announcementsList.some((a) => String(a.id) === String(node.value)) && (
                              <option value={node.value}>{node.value} (Kayıtlı Anons)</option>
                            )}
                            {announcementsList.map((a) => (
                              <option key={a.id} value={a.id}>{a.name} ({a.id})</option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>

                    {/* Digit Selection Section */}
                    <div className="flex flex-col gap-3 p-3 bg-slate-50 dark:bg-slate-950/40 border border-slate-105 dark:border-slate-800/80 rounded-2xl">
                      <div className="flex flex-col text-left">
                        <span className="text-[10px] text-slate-450 dark:text-slate-550 font-bold uppercase tracking-wider">Menü Seçenekleri (Tuşlar)</span>
                        <span className="text-[9px] text-slate-400">Aktif etmek istediğiniz tuşlama seçeneklerini seçin.</span>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5 mt-1 text-[10px] font-extrabold">
                        {allKeys.map((key) => {
                          const isActive = activeKeys.includes(key);
                          const isSpecial = ["timeout", "error"].includes(key);
                          
                          let labelText = key;
                          if (key === "timeout") labelText = "Z.Aşımı";
                          if (key === "error") labelText = "Hata";

                          return (
                            <button
                              type="button"
                              key={key}
                              onClick={() => {
                                let newOptions = [...activeKeys];
                                if (isActive) {
                                  newOptions = newOptions.filter((o) => o !== key);
                                  // Clean up connections originating from this port (and any time-split sub-ports)
                                  setConnections((prev) =>
                                    prev.filter(
                                      (c) =>
                                        !(
                                          c.fromNode === node.id &&
                                          (c.fromPort === key || c.fromPort === `${key}:active` || c.fromPort === `${key}:inactive` || c.fromPort === `${key}:holiday`)
                                        )
                                    )
                                  );
                                } else {
                                  newOptions.push(key);
                                  // Sort logically
                                  const order = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "*", "#", "timeout", "error"];
                                  newOptions.sort((a, b) => order.indexOf(a) - order.indexOf(b));
                                }
                                handleUpdateNodeField("options", newOptions);
                              }}
                              className={`py-2 rounded-lg border text-center transition cursor-pointer ${
                                isActive
                                  ? isSpecial
                                    ? "bg-rose-50 dark:bg-rose-950/20 text-rose-600 border-rose-200 font-black"
                                    : `${lightBg} ${text} ${borderLight} font-black`
                                  : "bg-white dark:bg-slate-900 text-slate-400 border-slate-200 dark:border-slate-800"
                              }`}
                            >
                              {labelText}
                            </button>
                          );
                        })}
                      </div>

                      {/* Per-Digit Time Schedule Configuration (Tuş Bazlı Zaman Dilimi Koşulu) */}
                      {(() => {
                        const activeDigitKeys = activeKeys.filter((k) => k !== "timeout" && k !== "error");
                        if (activeDigitKeys.length === 0) return null;
                        const digitTimeRules =
                          node.extra_fields && typeof node.extra_fields.digit_time_rules === "object" && node.extra_fields.digit_time_rules
                            ? node.extra_fields.digit_time_rules
                            : {};

                        const updateDigitTimeRule = (key, patch) => {
                          const prevRule = digitTimeRules[key] || {
                            enabled: false,
                            use_system_work_hours: true,
                            check_system_holidays: true,
                            start_time: "09:00",
                            end_time: "18:00",
                            days: ["Mon", "Tue", "Wed", "Thu", "Fri"],
                            after_hours_action: "announcement_hangup",
                            after_hours_announcement_type: "tts",
                            after_hours_target: "",
                            after_hours_tts: "Şu an mesai saatleri dışındayız. Mesai saatlerimiz içinde tekrar arayabilirsiniz.",
                            holiday_action: "same_as_after_hours",
                            holiday_announcement_type: "tts",
                            holiday_target: "",
                            holiday_tts: "Resmi tatil nedeniyle şu an hizmet veremiyoruz.",
                          };
                          const nextRule = { ...prevRule, ...patch };
                          const nextMap = { ...digitTimeRules, [key]: nextRule };
                          handleUpdateNodeExtraField("digit_time_rules", nextMap);
                          // Clean up optional canvas sub-ports if switched away from canvas_port
                          if (patch.after_hours_action && patch.after_hours_action !== "canvas_port") {
                            setConnections((prev) => prev.filter((c) => !(c.fromNode === node.id && c.fromPort === `${key}:inactive`)));
                          }
                          if (patch.holiday_action && patch.holiday_action !== "canvas_port") {
                            setConnections((prev) => prev.filter((c) => !(c.fromNode === node.id && c.fromPort === `${key}:holiday`)));
                          }
                        };

                        const toggleDigitTimeRule = (key) => {
                          const prevRule = digitTimeRules[key];
                          const willEnable = !(prevRule && prevRule.enabled);
                          updateDigitTimeRule(key, { enabled: willEnable });
                          // Keep main digit port `key` intact (normalize any legacy `:active` back to `key`)
                          setConnections((prev) =>
                            prev
                              .filter((c) => !(c.fromNode === node.id && !willEnable && (c.fromPort === `${key}:inactive` || c.fromPort === `${key}:holiday`)))
                              .map((c) =>
                                c.fromNode === node.id && c.fromPort === `${key}:active`
                                  ? { ...c, fromPort: key }
                                  : c
                              )
                          );
                        };

                        const dayOpts = [
                          { id: "Mon", label: "Pzt" },
                          { id: "Tue", label: "Sal" },
                          { id: "Wed", label: "Çar" },
                          { id: "Thu", label: "Per" },
                          { id: "Fri", label: "Cum" },
                          { id: "Sat", label: "Cmt" },
                          { id: "Sun", label: "Paz" },
                        ];

                        const extChoices = (systemUsers || []).map((u) => ({
                          id: String(u.extension || u.id),
                          label: `${u.extension || u.id} - ${u.full_name || u.username || "Abone"}`,
                        }));
                        const queueChoices = (queues || []).map((q) => ({
                          id: String(q.extension || q.id),
                          label: `${q.extension || q.id} - ${q.name || "Kuyruk"}`,
                        }));
                        const rgChoices = (ringGroups || []).map((rg) => ({
                          id: String(rg.extension || rg.id),
                          label: `${rg.extension || rg.id} - ${rg.name || "Çalma Grubu"}`,
                        }));
                        const aiChoices = (aiAgents || []).map((a) => ({
                          id: String(a.id),
                          label: a.name || `AI #${a.id}`,
                        }));
                        const wfChoices = (workflows || [])
                          .filter((w) => String(w.id) !== String(currentWfId))
                          .map((w) => ({ id: String(w.id), label: w.name || w.id }));

                        const renderOffhoursActionEditor = ({
                          key,
                          prefix,
                          title,
                          badgeColorCls,
                          allowSameAsAfterHours,
                          actionVal,
                          annTypeVal,
                          targetVal,
                          ttsVal,
                        }) => {
                          const fAct = `${prefix}_action`;
                          const fAnnType = `${prefix}_announcement_type`;
                          const fTarget = `${prefix}_target`;
                          const fTts = `${prefix}_tts`;
                          const portHintLabel = prefix === "holiday" ? `${key} • Tatil` : `${key} • Dışı`;

                          return (
                            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 flex flex-col gap-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md border ${badgeColorCls}`}>
                                  {title}
                                </span>
                                <select
                                  value={actionVal}
                                  onChange={(e) => {
                                    const nextAct = e.target.value;
                                    const patch = { [fAct]: nextAct };
                                    if (nextAct === "transfer_ext" && extChoices.length > 0) patch[fTarget] = extChoices[0].id;
                                    else if (nextAct === "transfer_queue" && queueChoices.length > 0) patch[fTarget] = queueChoices[0].id;
                                    else if (nextAct === "transfer_ring_group" && rgChoices.length > 0) patch[fTarget] = rgChoices[0].id;
                                    else if (nextAct === "ai_agent" && aiChoices.length > 0) patch[fTarget] = aiChoices[0].id;
                                    else if (nextAct === "call_flow" && wfChoices.length > 0) patch[fTarget] = wfChoices[0].id;
                                    else if (nextAct === "announcement_hangup" && annTypeVal === "recorded" && announcementsList.length > 0) patch[fTarget] = announcementsList[0].id;
                                    updateDigitTimeRule(key, patch);
                                  }}
                                  className="flex-1 min-w-[180px] px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-[11px] font-bold text-slate-800 dark:text-white focus:outline-none"
                                >
                                  {allowSameAsAfterHours && (
                                    <option value="same_as_after_hours">Mesai Dışı İşlemiyle Aynı</option>
                                  )}
                                  <option value="announcement_hangup">Anons Çal &amp; Kapat</option>
                                  <option value="transfer_ext">Dahiliye Aktar</option>
                                  {hasQueuesLicense && <option value="transfer_queue">Kuyruğa Aktar</option>}
                                  <option value="transfer_ring_group">Çalma Grubuna Aktar</option>
                                  {hasAiLicense && <option value="ai_agent">AI Asistana Aktar</option>}
                                  <option value="call_flow">Başka Arama Akışına Gönder</option>
                                  <option value="hangup">Doğrudan Kapat</option>
                                  <option value="canvas_port">Akışta Ayrı Çıkış Portu Aç ({portHintLabel})</option>
                                </select>
                              </div>

                              {actionVal === "announcement_hangup" && (
                                <div className="flex flex-col gap-1.5 pt-1">
                                  <div className="grid grid-cols-2 gap-1.5">
                                    {[
                                      { id: "recorded", lbl: "Kayıtlı Anons Dosyası" },
                                      { id: "tts", lbl: "Ses Sentezleme (TTS)" },
                                    ].map((at) => (
                                      <button
                                        key={at.id}
                                        type="button"
                                        onClick={() => {
                                          const p = { [fAnnType]: at.id };
                                          if (at.id === "recorded" && !targetVal && announcementsList.length > 0) {
                                            p[fTarget] = announcementsList[0].id;
                                          }
                                          updateDigitTimeRule(key, p);
                                        }}
                                        className={`py-1 rounded-lg border text-[10px] font-bold transition cursor-pointer ${
                                          annTypeVal === at.id
                                            ? `${lightBg} ${text} ${borderLight}`
                                            : "bg-slate-50 dark:bg-slate-950 text-slate-500 border-slate-200 dark:border-slate-800"
                                        }`}
                                      >
                                        {at.lbl}
                                      </button>
                                    ))}
                                  </div>
                                  {annTypeVal === "recorded" ? (
                                    <select
                                      value={targetVal}
                                      onChange={(e) => updateDigitTimeRule(key, { [fTarget]: e.target.value })}
                                      className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-[11px] font-bold text-slate-800 dark:text-white focus:outline-none"
                                    >
                                      <option value="">-- Anons Dosyası Seçin --</option>
                                      {announcementsList.map((a) => (
                                        <option key={a.id} value={a.id}>{a.name} ({a.id})</option>
                                      ))}
                                    </select>
                                  ) : (
                                    <input
                                      type="text"
                                      value={ttsVal}
                                      onChange={(e) => updateDigitTimeRule(key, { [fTts]: e.target.value })}
                                      placeholder="Okunacak sesli mesaj metni..."
                                      className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-[11px] text-slate-800 dark:text-white focus:outline-none"
                                    />
                                  )}
                                </div>
                              )}

                              {actionVal === "transfer_ext" && (
                                <select
                                  value={targetVal}
                                  onChange={(e) => updateDigitTimeRule(key, { [fTarget]: e.target.value })}
                                  className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-[11px] font-bold text-slate-800 dark:text-white focus:outline-none"
                                >
                                  <option value="">-- Dahili Seçin --</option>
                                  {extChoices.map((o) => (
                                    <option key={o.id} value={o.id}>{o.label}</option>
                                  ))}
                                </select>
                              )}

                              {actionVal === "transfer_queue" && (
                                <select
                                  value={targetVal}
                                  onChange={(e) => updateDigitTimeRule(key, { [fTarget]: e.target.value })}
                                  className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-[11px] font-bold text-slate-800 dark:text-white focus:outline-none"
                                >
                                  <option value="">-- Kuyruk Seçin --</option>
                                  {queueChoices.map((o) => (
                                    <option key={o.id} value={o.id}>{o.label}</option>
                                  ))}
                                </select>
                              )}

                              {actionVal === "transfer_ring_group" && (
                                <select
                                  value={targetVal}
                                  onChange={(e) => updateDigitTimeRule(key, { [fTarget]: e.target.value })}
                                  className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-[11px] font-bold text-slate-800 dark:text-white focus:outline-none"
                                >
                                  <option value="">-- Çalma Grubu Seçin --</option>
                                  {rgChoices.map((o) => (
                                    <option key={o.id} value={o.id}>{o.label}</option>
                                  ))}
                                </select>
                              )}

                              {actionVal === "ai_agent" && (
                                <select
                                  value={targetVal}
                                  onChange={(e) => updateDigitTimeRule(key, { [fTarget]: e.target.value })}
                                  className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-[11px] font-bold text-slate-800 dark:text-white focus:outline-none"
                                >
                                  <option value="">-- AI Asistan Seçin --</option>
                                  {aiChoices.map((o) => (
                                    <option key={o.id} value={o.id}>{o.label}</option>
                                  ))}
                                </select>
                              )}

                              {actionVal === "call_flow" && (
                                <select
                                  value={targetVal}
                                  onChange={(e) => updateDigitTimeRule(key, { [fTarget]: e.target.value })}
                                  className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-[11px] font-bold text-slate-800 dark:text-white focus:outline-none"
                                >
                                  <option value="">-- Arama Akışı Seçin --</option>
                                  {wfChoices.map((o) => (
                                    <option key={o.id} value={o.id}>{o.label}</option>
                                  ))}
                                </select>
                              )}

                              {actionVal === "canvas_port" && (
                                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                                  Akış tuvalinde <strong>{portHintLabel}</strong> çıkışı açılır; istediğiniz düğüme çizgi çekerek bağlayabilirsiniz.
                                </span>
                              )}
                            </div>
                          );
                        };

                        return (
                          <div className="mt-2 pt-3 border-t border-slate-200/70 dark:border-slate-800/80 flex flex-col gap-2">
                            <div className="flex items-center justify-between">
                              <div className="flex flex-col text-left">
                                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                                  <Clock size={12} className={text} />
                                  Tuş Bazlı Zaman Dilimi Bağlama
                                </span>
                                <span className="text-[9px] text-slate-400">
                                  Mesai içinde tuşun bağlı olduğu hedefe gider; mesai dışı ve resmi tatilde yapılacak işlemi buradan yönetebilirsiniz.
                                </span>
                              </div>
                            </div>

                            <div className="flex flex-col gap-2">
                              {activeDigitKeys.map((key) => {
                                const trCfg = digitTimeRules[key] || {
                                  enabled: false,
                                  use_system_work_hours: true,
                                  check_system_holidays: true,
                                  start_time: "09:00",
                                  end_time: "18:00",
                                  days: ["Mon", "Tue", "Wed", "Thu", "Fri"],
                                  after_hours_action: "announcement_hangup",
                                  after_hours_announcement_type: "tts",
                                  after_hours_target: "",
                                  after_hours_tts: "Şu an mesai saatleri dışındayız. Mesai saatlerimiz içinde tekrar arayabilirsiniz.",
                                  holiday_action: "same_as_after_hours",
                                  holiday_announcement_type: "tts",
                                  holiday_target: "",
                                  holiday_tts: "Resmi tatil nedeniyle şu an hizmet veremiyoruz.",
                                };
                                const isTrOn = Boolean(trCfg.enabled);
                                const useCentral = trCfg.use_system_work_hours !== false;
                                const checkSysHol = trCfg.check_system_holidays !== false;
                                const trDays = Array.isArray(trCfg.days) ? trCfg.days : ["Mon", "Tue", "Wed", "Thu", "Fri"];
                                const ahAction = trCfg.after_hours_action || "announcement_hangup";
                                const ahAnnType = trCfg.after_hours_announcement_type || "tts";
                                const ahTarget = trCfg.after_hours_target || "";
                                const ahTts = trCfg.after_hours_tts ?? "Şu an mesai saatleri dışındayız. Mesai saatlerimiz içinde tekrar arayabilirsiniz.";
                                const holAction = trCfg.holiday_action || "same_as_after_hours";
                                const holAnnType = trCfg.holiday_announcement_type || "tts";
                                const holTarget = trCfg.holiday_target || "";
                                const holTts = trCfg.holiday_tts ?? "Resmi tatil nedeniyle şu an hizmet veremiyoruz.";

                                return (
                                  <div
                                    key={key}
                                    className={`rounded-xl border transition overflow-hidden ${
                                      isTrOn
                                        ? `${borderLight} bg-white dark:bg-slate-900`
                                        : "border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/60"
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-3 px-3 py-2">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <span className={`inline-flex items-center justify-center min-w-[44px] px-2 py-0.5 rounded-lg text-[10px] font-black font-mono border ${lightBg} ${text} ${borderLight}`}>
                                          Tuş {key}
                                        </span>
                                        {isTrOn ? (
                                          <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 truncate flex items-center gap-1">
                                            <Clock size={11} className={text} />
                                            {useCentral
                                              ? "Merkezi Mesai & Tatil Takvimi"
                                              : `Özel: ${trCfg.start_time || "09:00"} – ${trCfg.end_time || "18:00"} (${trDays.length} gün)`}
                                          </span>
                                        ) : (
                                          <span className="text-[10px] text-slate-400">
                                            Her zaman tek hedefe gider
                                          </span>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-2 shrink-0">
                                        <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400">
                                          Zaman Dilimi
                                        </span>
                                        <button
                                          type="button"
                                          role="switch"
                                          aria-checked={isTrOn}
                                          onClick={() => toggleDigitTimeRule(key)}
                                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                                            isTrOn ? bg : "bg-slate-300 dark:bg-slate-700"
                                          }`}
                                          title={isTrOn ? `Tuş ${key} zaman dilimini kapat` : `Tuş ${key} için zaman dilimi aç`}
                                        >
                                          <span
                                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                                              isTrOn ? "translate-x-[18px]" : "translate-x-0.5"
                                            }`}
                                          />
                                        </button>
                                      </div>
                                    </div>

                                    {isTrOn && (
                                      <div className="px-3 pb-3 pt-2 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-950/30 flex flex-col gap-2.5">
                                        {/* Schedule Mode Selector */}
                                        <div className="grid grid-cols-2 gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => updateDigitTimeRule(key, { use_system_work_hours: true })}
                                            className={`py-1.5 px-2.5 rounded-lg border text-[10px] font-bold transition cursor-pointer ${
                                              useCentral
                                                ? `${lightBg} ${text} ${borderLight}`
                                                : "bg-white dark:bg-slate-900 text-slate-500 border-slate-200 dark:border-slate-800"
                                            }`}
                                          >
                                            Merkezi Mesai Takvimi
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => updateDigitTimeRule(key, { use_system_work_hours: false })}
                                            className={`py-1.5 px-2.5 rounded-lg border text-[10px] font-bold transition cursor-pointer ${
                                              !useCentral
                                                ? `${lightBg} ${text} ${borderLight}`
                                                : "bg-white dark:bg-slate-900 text-slate-500 border-slate-200 dark:border-slate-800"
                                            }`}
                                          >
                                            Özel Saat &amp; Günler
                                          </button>
                                        </div>

                                        {useCentral ? (() => {
                                          const cWh = systemWorkHours?.work_hours;
                                          const cSch = cWh?.weekly_schedule || {};
                                          const cHolCnt = Array.isArray(cWh?.holidays) ? cWh.holidays.filter((h) => h && h.active !== false).length : 0;
                                          const cDayList = [
                                            ["monday", "Pzt"], ["tuesday", "Sal"], ["wednesday", "Çar"],
                                            ["thursday", "Per"], ["friday", "Cum"], ["saturday", "Cmt"], ["sunday", "Paz"]
                                          ].filter(([k]) => cSch[k]?.enabled !== false && (cSch[k] || (k !== "saturday" && k !== "sunday")));
                                          const firstDayObj = cDayList.length > 0 ? cSch[cDayList[0][0]] : null;
                                          return (
                                            <div className="flex flex-col gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                                              <div className="flex flex-wrap items-center justify-between gap-2">
                                                <span>Sistem genelindeki haftalık mesai saatleri, öğle molası ve resmi tatiller geçerli olur.</span>
                                                {onOpenWorkHours && (
                                                  <button
                                                    type="button"
                                                    onClick={onOpenWorkHours}
                                                    className={`inline-flex items-center gap-1 font-bold ${text} hover:underline cursor-pointer`}
                                                  >
                                                    Mesai Ayarları <ArrowRight size={10} />
                                                  </button>
                                                )}
                                              </div>
                                              {cWh && (
                                                <div className="flex flex-wrap items-center gap-1.5 text-[9px] font-semibold">
                                                  <span className={`px-2 py-0.5 rounded-md border font-mono ${lightBg} ${text} ${borderLight}`}>
                                                    {cDayList.map(([, l]) => l).join(", ") || "Kapalı"}
                                                    {firstDayObj ? ` (${firstDayObj.start || "09:00"}–${firstDayObj.end || "18:00"})` : ""}
                                                  </span>
                                                  {cWh.lunch_break_enabled && (
                                                    <span className="px-2 py-0.5 rounded-md border bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800 font-mono">
                                                      Öğle: {cWh.lunch_start || "12:30"}–{cWh.lunch_end || "13:30"}
                                                    </span>
                                                  )}
                                                  <span className="px-2 py-0.5 rounded-md border bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 font-mono">
                                                    {cHolCnt} Resmi Tatil
                                                  </span>
                                                </div>
                                              )}
                                            </div>
                                          );
                                        })() : (
                                          <div className="flex flex-col gap-2">
                                            <div className="grid grid-cols-2 sm:grid-cols-9 gap-2 items-end">
                                              <div className="sm:col-span-2 flex flex-col gap-1">
                                                <span className="text-[9px] font-bold text-slate-400 uppercase">Başlangıç</span>
                                                <input
                                                  type="time"
                                                  value={trCfg.start_time || "09:00"}
                                                  onChange={(e) => updateDigitTimeRule(key, { start_time: e.target.value })}
                                                  className="px-2 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-[11px] font-mono font-bold text-slate-800 dark:text-white focus:outline-none"
                                                />
                                              </div>
                                              <div className="sm:col-span-2 flex flex-col gap-1">
                                                <span className="text-[9px] font-bold text-slate-400 uppercase">Bitiş</span>
                                                <input
                                                  type="time"
                                                  value={trCfg.end_time || "18:00"}
                                                  onChange={(e) => updateDigitTimeRule(key, { end_time: e.target.value })}
                                                  className="px-2 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-[11px] font-mono font-bold text-slate-800 dark:text-white focus:outline-none"
                                                />
                                              </div>
                                              <div className="col-span-2 sm:col-span-5 flex flex-col gap-1">
                                                <span className="text-[9px] font-bold text-slate-400 uppercase">Aktif Günler</span>
                                                <div className="grid grid-cols-7 gap-1">
                                                  {dayOpts.map((dObj) => {
                                                    const activeD = trDays.includes(dObj.id);
                                                    return (
                                                      <button
                                                        key={dObj.id}
                                                        type="button"
                                                        onClick={() => {
                                                          const nextD = activeD
                                                            ? trDays.filter((x) => x !== dObj.id)
                                                            : [...trDays, dObj.id];
                                                          updateDigitTimeRule(key, { days: nextD });
                                                        }}
                                                        className={`py-1 rounded-md border text-[9px] font-extrabold text-center transition cursor-pointer ${
                                                          activeD
                                                            ? `${lightBg} ${text} ${borderLight}`
                                                            : "bg-white dark:bg-slate-900 text-slate-400 border-slate-200 dark:border-slate-800"
                                                        }`}
                                                      >
                                                        {dObj.label}
                                                      </button>
                                                    );
                                                  })}
                                                </div>
                                              </div>
                                            </div>

                                            <label className="inline-flex items-center gap-2 text-[10px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer pt-0.5">
                                              <input
                                                type="checkbox"
                                                checked={checkSysHol}
                                                onChange={(e) => updateDigitTimeRule(key, { check_system_holidays: e.target.checked })}
                                                className="h-3.5 w-3.5 rounded accent-primary cursor-pointer"
                                              />
                                              <span>Sistem Resmi Tatil Takvimini de Kontrol Et</span>
                                            </label>
                                          </div>
                                        )}

                                        {/* Mesai İçi Default Info */}
                                        <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 px-1">
                                          <span className={`w-2 h-2 rounded-full shrink-0 ${bg}`} />
                                          <span>
                                            <strong>Mesai İçinde:</strong> Akışta <strong>Tuş {key}</strong> çıkışına bağlı hedefe gider.
                                          </span>
                                        </div>

                                        {/* Mesai Dışı & Resmi Tatil Action Configurators */}
                                        <div className="flex flex-col gap-2">
                                          {renderOffhoursActionEditor({
                                            key,
                                            prefix: "after_hours",
                                            title: "Mesai Dışı İşlemi",
                                            badgeColorCls: "bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800",
                                            allowSameAsAfterHours: false,
                                            actionVal: ahAction,
                                            annTypeVal: ahAnnType,
                                            targetVal: ahTarget,
                                            ttsVal: ahTts,
                                          })}

                                          {(useCentral || checkSysHol) &&
                                            renderOffhoursActionEditor({
                                              key,
                                              prefix: "holiday",
                                              title: "Resmi Tatil İşlemi",
                                              badgeColorCls: "bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800",
                                              allowSameAsAfterHours: true,
                                              actionVal: holAction,
                                              annTypeVal: holAnnType,
                                              targetVal: holTarget,
                                              ttsVal: holTts,
                                            })}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* Direct Extension Dialing Inside Menu (Menü İçinden Dahili Tuşlama) */}
                    {(() => {
                      const allowDirectExt = Boolean(node.extra_fields?.allow_direct_ext);
                      const allExtItems = (systemUsers || [])
                        .map((u) => ({
                          ext: String(u.extension || "").trim(),
                          name: String(u.full_name || u.username || "Abone").trim(),
                        }))
                        .filter((item) => /^\d+$/.test(item.ext))
                        .sort((a, b) => Number(a.ext) - Number(b.ext));

                      const allExtMap = new Map(allExtItems.map((i) => [i.ext, i]));
                      const selectedExtSet = new Set(
                        (Array.isArray(node.extra_fields?.allowed_extensions) ? node.extra_fields.allowed_extensions : [])
                          .map((x) => String(x || "").trim())
                          .filter(Boolean)
                      );

                      const qNorm = menuExtSearch.trim().toLowerCase();
                      const availableExts = allExtItems.filter((item) => {
                        if (selectedExtSet.has(item.ext)) return false;
                        if (!qNorm) return true;
                        return item.ext.toLowerCase().includes(qNorm) || item.name.toLowerCase().includes(qNorm);
                      });
                      const allAvailableCount = allExtItems.filter((item) => !selectedExtSet.has(item.ext)).length;

                      const selectedExts = Array.from(selectedExtSet)
                        .map((extVal) => allExtMap.get(extVal) || { ext: extVal, name: `Dahili ${extVal}` })
                        .sort((a, b) => Number(a.ext) - Number(b.ext));

                      const commitSelectedExts = (nextArr) => {
                        const uniqSorted = Array.from(new Set(nextArr.map((x) => String(x).trim()).filter(Boolean)))
                          .sort((a, b) => Number(a) - Number(b));
                        handleUpdateNodeExtraField("allowed_extensions", uniqSorted);
                      };

                      const handleAddOne = (extVal) => {
                        commitSelectedExts([...selectedExtSet, extVal]);
                      };

                      const handleRemoveOne = (extVal) => {
                        commitSelectedExts(Array.from(selectedExtSet).filter((x) => x !== extVal));
                      };

                      const handleAddAll = () => {
                        commitSelectedExts([...selectedExtSet, ...allExtItems.map((i) => i.ext)]);
                      };

                      const handleRemoveAll = () => {
                        commitSelectedExts([]);
                      };

                      return (
                        <div className="flex flex-col gap-3 p-3 bg-slate-50 dark:bg-slate-950/40 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl">
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex flex-col text-left">
                              <span className="text-[10px] text-slate-600 dark:text-slate-300 font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                                <Users size={12} className={text} />
                                Menü İçinde Dahili Numara Tuşlama
                              </span>
                              <span className="text-[9px] text-slate-400">
                                Arayan kişi menüde izin verilen dahili numarayı doğrudan tuşlayarak bağlanabilir.
                              </span>
                            </div>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={allowDirectExt}
                              onClick={() => handleUpdateNodeExtraField("allow_direct_ext", !allowDirectExt)}
                              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                                allowDirectExt ? bg : "bg-slate-300 dark:bg-slate-700"
                              }`}
                              title={allowDirectExt ? "Dahili tuşlamayı kapat" : "Dahili tuşlamayı aç"}
                            >
                              <span
                                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                                  allowDirectExt ? "translate-x-6" : "translate-x-1"
                                }`}
                              />
                            </button>
                          </div>

                          {allowDirectExt && (
                            <div className="flex flex-col gap-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-800/80">
                              {/* Search + Bulk Actions Bar */}
                              <div className="flex flex-wrap items-center gap-1.5">
                                <div className="relative flex-1 min-w-[140px]">
                                  <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                                  <input
                                    type="text"
                                    value={menuExtSearch}
                                    onChange={(e) => setMenuExtSearch(e.target.value)}
                                    placeholder="Dahili veya isim ara..."
                                    className="w-full pl-7 pr-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-[11px] text-slate-800 dark:text-white focus:outline-none"
                                  />
                                </div>
                                <button
                                  type="button"
                                  disabled={allAvailableCount === 0}
                                  onClick={handleAddAll}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[10px] font-bold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${bg} ${hover} text-white`}
                                  title="Tüm dahilileri sağ listeye ekle"
                                >
                                  <ChevronsRight size={13} />
                                  Tümünü Ekle
                                </button>
                                <button
                                  type="button"
                                  disabled={selectedExts.length === 0}
                                  onClick={handleRemoveAll}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[10px] font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                  title="Seçili tüm dahilileri kaldır"
                                >
                                  <ChevronsLeft size={13} />
                                  Tümünü Kaldır
                                </button>
                              </div>

                              {/* Dual-List Shuttle (Soldan Sağa Seçim) */}
                              <div className="grid grid-cols-2 gap-2">
                                {/* Left Panel: Available Extensions */}
                                <div className="flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                                  <div className="flex items-center justify-between px-2.5 py-1.5 bg-slate-100/80 dark:bg-slate-800/60 border-b border-slate-200/80 dark:border-slate-800">
                                    <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                      Mevcut Dahililer
                                    </span>
                                    <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                      {availableExts.length}
                                    </span>
                                  </div>
                                  <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
                                    {availableExts.length === 0 ? (
                                      <div className="px-2.5 py-6 text-center text-[10px] text-slate-400 italic">
                                        {allExtItems.length === 0
                                          ? "Sistemde dahili bulunamadı"
                                          : allAvailableCount === 0
                                            ? "Tüm dahililer sağ tarafa eklendi"
                                            : "Aramaya uygun dahili yok"}
                                      </div>
                                    ) : (
                                      availableExts.map((item) => (
                                        <button
                                          key={item.ext}
                                          type="button"
                                          onClick={() => handleAddOne(item.ext)}
                                          className="w-full flex items-center justify-between gap-1.5 px-2.5 py-1.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition cursor-pointer group"
                                          title={`${item.ext} dahilisini sağ listeye ekle`}
                                        >
                                          <div className="min-w-0 flex items-center gap-1.5">
                                            <span className="font-mono text-[10px] font-extrabold text-slate-700 dark:text-slate-200 shrink-0">
                                              {item.ext}
                                            </span>
                                            <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                              {item.name}
                                            </span>
                                          </div>
                                          <ArrowRight size={12} className={`shrink-0 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition ${text}`} />
                                        </button>
                                      ))
                                    )}
                                  </div>
                                </div>

                                {/* Right Panel: Selected Dialable Extensions */}
                                <div className={`flex flex-col rounded-xl border ${borderLight} bg-white dark:bg-slate-900 overflow-hidden`}>
                                  <div className={`flex items-center justify-between px-2.5 py-1.5 ${lightBg} border-b ${borderLight}`}>
                                    <span className={`text-[9px] font-extrabold uppercase tracking-wider ${lightText}`}>
                                      Tuşlanabilir Dahililer
                                    </span>
                                    <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 ${text} border ${borderLight}`}>
                                      {selectedExts.length}
                                    </span>
                                  </div>
                                  <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
                                    {selectedExts.length === 0 ? (
                                      <div className="px-2.5 py-6 text-center text-[10px] text-slate-400 italic">
                                        Soldan dahili seçin veya &quot;Tümünü Ekle&quot; butonuna basın
                                      </div>
                                    ) : (
                                      selectedExts.map((item) => (
                                        <button
                                          key={item.ext}
                                          type="button"
                                          onClick={() => handleRemoveOne(item.ext)}
                                          className="w-full flex items-center justify-between gap-1.5 px-2.5 py-1.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition cursor-pointer group"
                                          title={`${item.ext} dahilisini çıkar`}
                                        >
                                          <div className="min-w-0 flex items-center gap-1.5">
                                            <ArrowLeft size={12} className="shrink-0 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200 group-hover:-translate-x-0.5 transition" />
                                            <span className={`font-mono text-[10px] font-extrabold shrink-0 ${text}`}>
                                              {item.ext}
                                            </span>
                                            <span className="text-[10px] text-slate-600 dark:text-slate-300 truncate">
                                              {item.name}
                                            </span>
                                          </div>
                                          <X size={11} className="shrink-0 text-slate-300 group-hover:text-slate-600 dark:group-hover:text-slate-200" />
                                        </button>
                                      ))
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="text-[9px] text-slate-500 dark:text-slate-400 flex items-center justify-between px-1">
                                <span>
                                  {selectedExts.length > 0
                                    ? `${selectedExts.length} dahili menüden doğrudan tuşlanabilir (tek tuşlu menü seçenekleriyle çakışmaz).`
                                    : "Henüz dahili seçilmedi — en az bir dahili eklemezseniz doğrudan dahili tuşlama devreye girmez."}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Error / Retry Counter (Hata Sayıcı) Section */}
                    <div className="flex flex-col gap-3 p-3 bg-rose-50/40 dark:bg-rose-950/20 border border-rose-200/60 dark:border-rose-900/40 rounded-2xl">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-rose-700 dark:text-rose-300 font-extrabold uppercase tracking-wider">Hata Sayıcı & Tekrar Deneme (Retry Counter)</span>
                        <span className="text-[9px] font-mono bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 font-bold">
                          Maks: {node.extra_fields?.max_retries || 3} Deneme
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="flex flex-col gap-1">
                          <span className="text-[9px] text-slate-500 font-bold">Hatalı Tuşlama / Zaman Aşımı Tekrar Sayısı</span>
                          <input
                            type="number"
                            min={1}
                            max={10}
                            value={node.extra_fields?.max_retries ?? 3}
                            onChange={(e) => handleUpdateNodeExtraField("max_retries", Number(e.target.value) || 1)}
                            className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-850 dark:text-white focus:outline-none"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <span className="text-[9px] text-slate-500 font-bold">Tuşlama Bekleme Süresi (Sn)</span>
                          <input
                            type="number"
                            min={2}
                            max={30}
                            value={node.extra_fields?.timeout_seconds ?? 8}
                            onChange={(e) => handleUpdateNodeExtraField("timeout_seconds", Number(e.target.value) || 8)}
                            className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-850 dark:text-white focus:outline-none"
                          />
                        </div>
                      </div>
                      <div className="flex flex-col gap-1">
                        <span className="text-[9px] text-slate-500 font-bold">Hatalı Tuşlamada Okunacak Uyarı Mesajı (TTS)</span>
                        <input
                          type="text"
                          value={node.extra_fields?.retry_prompt ?? "Hatalı tuşlama yaptınız, lütfen tekrar deneyin."}
                          onChange={(e) => handleUpdateNodeExtraField("retry_prompt", e.target.value)}
                          placeholder="Hatalı tuşlama yaptınız, lütfen tekrar deneyin."
                          className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-850 dark:text-white focus:outline-none"
                        />
                      </div>
                    </div>

                  </div>
                );
              })()}

              {/* User Input (Multi-Digit Collector + Error Counter) Node parameter */}
              {node.type === "user_input" && (() => {
                const customMenuList = announcements
                  .filter((a) => {
                    const v = String(a?.type || "").trim().toLowerCase();
                    return v !== "moh" && v !== "music" && v !== "hold_music" && v !== "system" && v !== "sistem";
                  })
                  .map((a) => ({ id: a.filename || a.id, name: a.name || a.title || a.filename || "Anons" }));
                const announcementsList = customMenuList.length > 0
                  ? customMenuList
                  : [{ id: "default_announcement.wav", name: "Varsayılan Anons" }];
                const announcementType = node.extra_fields?.announcement_type || "tts";

                return (
                  <div className="flex flex-col gap-4 text-left">
                    <div className="p-3 rounded-2xl bg-violet-50/60 dark:bg-violet-950/25 border border-violet-200/70 dark:border-violet-800/50 space-y-1">
                      <div className="text-xs font-extrabold text-violet-800 dark:text-violet-300 flex items-center gap-1.5">
                        <Hash size={13} /> Çok Haneli Numara Tuşlatma (Sipariş / Abone / T.C. No)
                      </div>
                      <p className="text-[10px] text-violet-700/90 dark:text-violet-300/80 leading-relaxed">
                        Arayanın tuşladığı numara otomatik olarak <code className="font-mono font-bold bg-white/80 dark:bg-slate-900 px-1.5 py-0.5 rounded">{"{{tuslanan_numara}}"}</code> değişkenine kaydedilir ve bir sonraki <strong>Web Servis (API)</strong> veya <strong>Karşılaştırma</strong> düğümünde kullanılır.
                      </p>
                    </div>

                    {/* Prompt Announcement */}
                    <div className="flex flex-col gap-3 p-3 bg-slate-50 dark:bg-slate-950/40 border border-slate-105 dark:border-slate-800/80 rounded-2xl">
                      <div className="text-[10px] text-slate-450 dark:text-slate-550 font-bold uppercase tracking-wider">Karşılama / Tuşlama İsteme Anonsu</div>
                      <div className="flex gap-2">
                        {[
                          { id: "tts", label: "Ses Sentezleme (TTS)" },
                          { id: "recorded", label: "Kayıtlı Anons Dosyası" }
                        ].map((t) => {
                          const active = announcementType === t.id;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => handleUpdateNodeExtraField("announcement_type", t.id)}
                              className={`flex-1 py-1.5 rounded-lg border text-center text-xs font-bold transition cursor-pointer ${
                                active
                                  ? "bg-indigo-50 dark:bg-indigo-950/20 text-primary border-indigo-200"
                                  : "bg-white dark:bg-slate-900 text-slate-400 border-slate-200 dark:border-slate-800"
                              }`}
                            >
                              {t.label}
                            </button>
                          );
                        })}
                      </div>

                      {announcementType === "tts" ? (
                        <textarea
                          value={node.value || ""}
                          onChange={(e) => handleUpdateNodeField("value", e.target.value)}
                          placeholder="Örn: Lütfen sipariş numaranızı tuşlayıp kare tuşuna basınız..."
                          rows={2}
                          className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-850 dark:text-white focus:outline-none leading-relaxed italic"
                        />
                      ) : (
                        <select
                          value={node.value || ""}
                          onChange={(e) => handleUpdateNodeField("value", e.target.value)}
                          className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-850 dark:text-white focus:outline-none"
                        >
                          <option value="">-- Özel Anons Seçin --</option>
                          {announcementsList.map((a) => (
                            <option key={a.id} value={a.id}>{a.name} ({a.id})</option>
                          ))}
                        </select>
                      )}
                    </div>

                    {/* Digit Constraints */}
                    <div className="grid grid-cols-3 gap-2 p-3 bg-slate-50 dark:bg-slate-950/40 border border-slate-105 dark:border-slate-800/80 rounded-2xl">
                      <div className="flex flex-col gap-1">
                        <span className="text-[9px] text-slate-500 font-bold">Min. Hane Sayısı</span>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={node.extra_fields?.min_digits ?? 1}
                          onChange={(e) => handleUpdateNodeExtraField("min_digits", Number(e.target.value) || 1)}
                          className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-850 dark:text-white focus:outline-none"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <span className="text-[9px] text-slate-500 font-bold">Maks. Hane Sayısı</span>
                        <input
                          type="number"
                          min={1}
                          max={24}
                          value={node.extra_fields?.max_digits ?? 11}
                          onChange={(e) => handleUpdateNodeExtraField("max_digits", Number(e.target.value) || 11)}
                          className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-850 dark:text-white focus:outline-none"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <span className="text-[9px] text-slate-500 font-bold">Onay / Bitirme Tuşu</span>
                        <select
                          value={node.extra_fields?.submit_key ?? "#"}
                          onChange={(e) => handleUpdateNodeExtraField("submit_key", e.target.value)}
                          className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-850 dark:text-white focus:outline-none"
                        >
                          <option value="#"># (Kare Tuşu)</option>
                          <option value="*">* (Yıldız Tuşu)</option>
                          <option value="none">Tuşsuz (Süre Sonunda)</option>
                        </select>
                      </div>
                    </div>

                    {/* Error Counter / Retry Settings */}
                    <div className="flex flex-col gap-2.5 p-3 bg-rose-50/40 dark:bg-rose-950/20 border border-rose-200/60 dark:border-rose-900/40 rounded-2xl">
                      <div className="text-[10px] text-rose-700 dark:text-rose-300 font-extrabold uppercase tracking-wider">
                        Hata Sayıcı (Eksik veya Yanlış Tuşlama Yönetimi)
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="flex flex-col gap-1">
                          <span className="text-[9px] text-slate-500 font-bold">Maksimum Hatalı Deneme Hakkı</span>
                          <input
                            type="number"
                            min={1}
                            max={10}
                            value={node.extra_fields?.max_retries ?? 3}
                            onChange={(e) => handleUpdateNodeExtraField("max_retries", Number(e.target.value) || 1)}
                            className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-850 dark:text-white focus:outline-none"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <span className="text-[9px] text-slate-500 font-bold">Tuşlama Zaman Aşımı (Sn)</span>
                          <input
                            type="number"
                            min={2}
                            max={25}
                            value={node.extra_fields?.timeout_seconds ?? 6}
                            onChange={(e) => handleUpdateNodeExtraField("timeout_seconds", Number(e.target.value) || 6)}
                            className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-850 dark:text-white focus:outline-none"
                          />
                        </div>
                      </div>
                      <div className="flex flex-col gap-1">
                        <span className="text-[9px] text-slate-500 font-bold">Hatalı / Eksik Girişte Okunacak Uyarı Mesajı</span>
                        <input
                          type="text"
                          value={node.extra_fields?.retry_prompt ?? "Eksik veya hatalı tuşlama yaptınız, lütfen tekrar deneyin."}
                          onChange={(e) => handleUpdateNodeExtraField("retry_prompt", e.target.value)}
                          className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-850 dark:text-white focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* HTTP Request / Web Service / Script Node parameter */}
              {node.type === "http_request" && (
                <div className="flex flex-col gap-3.5 text-left">
                  <div className="p-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/70 dark:border-amber-800/50 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                        <Server size={13} /> Dış Web Servis / Script (JSON Webhook)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          handleUpdateNodeField("value", "http://127.0.0.1:8000/api/v1/demo/order-lookup");
                          handleUpdateNodeExtraField("method", "POST");
                          handleUpdateNodeExtraField("body_template", '{\n  "siparis_no": "{{tuslanan_numara}}",\n  "arayan": "{{arayan_numara}}",\n  "hat": "{{aranan_hat}}"\n}');
                          handleUpdateNodeExtraField("response_key", "target_number");
                          handleUpdateNodeExtraField("response_tts_key", "message");
                        }}
                        className="px-2 py-0.5 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-[9px] font-bold transition cursor-pointer"
                        title="Dahili test servisini otomatik doldur (12345 -> 05321112233 döner)"
                      >
                        Örnek Test Servisi Doldur
                      </button>
                    </div>
                    <p className="text-[10px] text-amber-700/90 dark:text-amber-300/80 leading-relaxed">
                      Müşterinin API adresine JSON gönderir, dönen yanıttaki telefon numarasını <code className="font-mono font-bold">{"{{api_numara}}"}</code> değişkenine kaydeder.
                    </p>
                  </div>

                  {/* Method & URL */}
                  <div className="flex gap-2">
                    <div className="w-24 flex flex-col gap-1">
                      <span className="text-[9px] text-slate-400 font-bold uppercase">Metot</span>
                      <select
                        value={node.extra_fields?.method || "POST"}
                        onChange={(e) => handleUpdateNodeExtraField("method", e.target.value)}
                        className="px-2.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-extrabold text-slate-850 dark:text-white focus:outline-none"
                      >
                        <option value="POST">POST</option>
                        <option value="GET">GET</option>
                      </select>
                    </div>
                    <div className="flex-1 flex flex-col gap-1">
                      <span className="text-[9px] text-slate-400 font-bold uppercase">Müşteri Web Servis (API) URL Adresi</span>
                      <input
                        type="text"
                        value={node.value || ""}
                        onChange={(e) => handleUpdateNodeField("value", e.target.value)}
                        placeholder="https://musteri.com/api/siparis-sorgula"
                        className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-mono text-slate-850 dark:text-white focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Optional Auth Header */}
                  <div className="flex flex-col gap-1">
                    <span className="text-[9px] text-slate-400 font-bold uppercase">Yetkilendirme Başlığı / Bearer Token (Opsiyonel)</span>
                    <input
                      type="text"
                      value={node.extra_fields?.auth_header || ""}
                      onChange={(e) => handleUpdateNodeExtraField("auth_header", e.target.value)}
                      placeholder="Örn: Bearer eyJhbGci... veya X-API-Key: gizli_anahtar"
                      className="px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-mono text-slate-850 dark:text-white focus:outline-none"
                    />
                  </div>

                  {/* JSON Body Template */}
                  {(node.extra_fields?.method || "POST") === "POST" && (
                    <div className="flex flex-col gap-1.5 p-3 bg-slate-50 dark:bg-slate-950/40 border border-slate-105 dark:border-slate-800/80 rounded-2xl">
                      <div className="flex items-center justify-between">
                        <span className="text-[9px] text-slate-500 font-bold uppercase">Karşı Tarafa Gönderilecek JSON Şablonu</span>
                        <span className="text-[8px] text-slate-400">Değişken eklemek için tıklayın:</span>
                      </div>
                      <div className="flex flex-wrap gap-1 mb-1">
                        {[
                          { tag: "{{tuslanan_numara}}", label: "Tuşlanan Numara" },
                          { tag: "{{arayan_numara}}", label: "Arayan Numara (ANI)" },
                          { tag: "{{aranan_hat}}", label: "Aranan Hat (DID)" },
                          { tag: "{{cagri_id}}", label: "Çağrı ID" }
                        ].map((chip) => (
                          <button
                            key={chip.tag}
                            type="button"
                            onClick={() => {
                              const cur = node.extra_fields?.body_template || "";
                              handleUpdateNodeExtraField("body_template", cur + chip.tag);
                            }}
                            className="px-2 py-0.5 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 rounded text-[9px] font-mono font-bold text-primary hover:bg-indigo-100 transition cursor-pointer"
                            title={`${chip.label} değişkenini ekle`}
                          >
                            + {chip.tag}
                          </button>
                        ))}
                      </div>
                      <textarea
                        rows={4}
                        value={node.extra_fields?.body_template ?? '{\n  "girilen_kod": "{{tuslanan_numara}}",\n  "arayan": "{{arayan_numara}}"\n}'}
                        onChange={(e) => handleUpdateNodeExtraField("body_template", e.target.value)}
                        className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-mono text-slate-850 dark:text-white focus:outline-none leading-relaxed"
                      />
                    </div>
                  )}

                  {/* Response Mapping */}
                  <div className="grid grid-cols-2 gap-2 p-3 bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-900/40 rounded-2xl">
                    <div className="flex flex-col gap-1">
                      <span className="text-[9px] text-emerald-800 dark:text-emerald-300 font-bold">Dönen JSON&apos;daki Telefon Alanı</span>
                      <input
                        type="text"
                        value={node.extra_fields?.response_key ?? "target_number"}
                        onChange={(e) => handleUpdateNodeExtraField("response_key", e.target.value)}
                        placeholder="Örn: target_number, number, data.phone"
                        className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-mono font-bold text-slate-850 dark:text-white focus:outline-none"
                      />
                      <span className="text-[8px] text-slate-400">Örn: <code className="font-mono">target_number</code>, <code className="font-mono">number</code>, <code className="font-mono">data.phone</code></span>
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="text-[9px] text-emerald-800 dark:text-emerald-300 font-bold">Dönen Mesaj Alanı (Opsiyonel TTS)</span>
                      <input
                        type="text"
                        value={node.extra_fields?.response_tts_key ?? "message"}
                        onChange={(e) => handleUpdateNodeExtraField("response_tts_key", e.target.value)}
                        placeholder="Örn: message veya aciklama"
                        className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-mono font-bold text-slate-850 dark:text-white focus:outline-none"
                      />
                      <span className="text-[8px] text-slate-400">Dinamik TTS düğümünde <code className="font-mono">{"{{api_mesaj}}"}</code> ile okunur.</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Setvalue Node parameter */}
              {node.type === "setvalue" && (
                <div className="flex flex-col gap-1.5 text-left">
                  <label className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Değişken Ataması</label>
                  <input
                    type="text"
                    value={node.value}
                    onChange={(e) => handleUpdateNodeField("value", e.target.value)}
                    placeholder="Örn: MUSTERI_TIPI = 'VIP'"
                    className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200/65 dark:border-slate-800 rounded-xl text-xs text-slate-850 dark:text-white focus:outline-none font-mono"
                  />
                </div>
              )}

              {/* Transfer Node parameter */}
              {node.type === "transfer" && (() => {
                const extensionsList = systemUsers.length > 0
                  ? systemUsers.map((u) => ({
                      id: String(u.extension || u.id),
                      name: `${u.extension || u.id} - ${u.full_name || u.username || 'Abone'}`
                    }))
                  : [{ id: "1000", name: "1000 - ANIL ACAR" }];

                const queuesList = queues.length > 0
                  ? queues.map((q) => ({
                      id: String(q.extension || q.id),
                      name: `${q.extension || q.id} - ${q.name || 'Kuyruk'}`
                    }))
                  : [{ id: "2000", name: "2000 - PBX Kuyruğu" }];

                const ringGroupsList = ringGroups.map((rg) => ({
                  id: String(rg.extension || rg.id),
                  name: `${rg.extension || rg.id} - ${rg.name || 'Çalma Grubu'}`
                }));

                const trunksList = trunks.length > 0
                  ? trunks.map((t) => ({
                      id: String(t.id),
                      name: t.name || `Trunk #${t.id}`,
                      username: t.username || t.host || ""
                    }))
                  : [{ id: "1", name: "Operator_Trunk (İkon Telekom)", username: "908503607390" }];

                const otherWorkflowsList = workflows
                  .filter((w) => String(w.id) !== String(currentWfId))
                  .map((w) => ({ id: String(w.id), name: `${w.name} (#${w.id})` }));

                const transferSystemAnns = announcements
                  .filter((a) => {
                    const v = String(a?.type || "").trim().toLowerCase();
                    return v === "system" || v === "sistem";
                  })
                  .map((a) => ({
                    id: a.filename || a.id,
                    name: a.name || a.title || a.filename || "Sistem Anonsu"
                  }));
                const transferCustomAnns = announcements
                  .filter((a) => {
                    const v = String(a?.type || "").trim().toLowerCase();
                    return v !== "moh" && v !== "music" && v !== "hold_music" && v !== "system" && v !== "sistem";
                  })
                  .map((a) => ({
                    id: a.filename || a.id,
                    name: a.name || a.title || a.filename || "Özel Anons"
                  }));
                const announcementsList = [...transferSystemAnns, ...transferCustomAnns];

                const currentType = node.extra_fields?.transfer_type || "dahili";
                const playAnnouncement = node.extra_fields?.play_announcement || false;
                const announcementType = node.extra_fields?.announcement_type || "tts";

                const activeList = currentType === "dahili" ? extensionsList : (currentType === "ring_group" ? ringGroupsList : queuesList);
                const isMatch = activeList.some((item) => String(item.id) === String(node.value));
                const selectedValue = isMatch ? String(node.value) : (activeList[0]?.id || "");

                return (
                  <div className="flex flex-col gap-4 text-left">
                    
                    {/* Destination Selection Section */}
                    <div className="flex flex-col gap-3 p-3 bg-slate-50 dark:bg-slate-950/40 border border-slate-105 dark:border-slate-800/80 rounded-2xl">
                      <div className="text-[10px] text-slate-450 dark:text-slate-555 font-bold uppercase tracking-wider">Transfer Hedefi</div>
                      
                      {/* Transfer Target Type Select */}
                      <div className="flex flex-col gap-1">
                        <span className="text-[9px] text-slate-400 font-bold">Hedef Türü</span>
                        <div className="grid grid-cols-3 gap-1.5">
                          {[
                            { id: "dahili", label: "Dahili Abone" },
                            { id: "ring_group", label: "Çalma Grubu" },
                            ...(hasQueuesLicense ? [{ id: "kuyruk", label: "Kuyruk" }] : []),
                            { id: "external", label: "Harici Numara" },
                            { id: "api_dynamic", label: "API Numarası (Trunk)" },
                            { id: "call_flow", label: "Başka Arama Akışı" }
                          ].map((t) => {
                            const active = currentType === t.id;
                            return (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => {
                                  handleUpdateNodeExtraField("transfer_type", t.id);
                                  if (t.id === "dahili") {
                                    handleUpdateNodeField("value", extensionsList[0]?.id || "1000");
                                  } else if (t.id === "ring_group") {
                                    handleUpdateNodeField("value", ringGroupsList[0]?.id || "");
                                  } else if (t.id === "kuyruk") {
                                    handleUpdateNodeField("value", queuesList[0]?.id || "2000");
                                  } else if (t.id === "call_flow") {
                                    handleUpdateNodeField("value", otherWorkflowsList[0]?.id || "");
                                  } else if (t.id === "api_dynamic") {
                                    handleUpdateNodeField("value", "{{api_numara}}");
                                    if (!node.extra_fields?.trunk_id && trunksList.length > 0) {
                                      handleUpdateNodeExtraField("trunk_id", trunksList[0].id);
                                    }
                                  } else {
                                    handleUpdateNodeField("value", "");
                                    if (!node.extra_fields?.trunk_id && trunksList.length > 0) {
                                      handleUpdateNodeExtraField("trunk_id", trunksList[0].id);
                                    }
                                  }
                                }}
                                className={`py-1.5 px-2 rounded-lg border text-center text-[11px] font-bold transition cursor-pointer ${
                                  active
                                    ? "bg-indigo-50 dark:bg-indigo-950/20 text-primary border-indigo-200"
                                    : "bg-white dark:bg-slate-900 text-slate-400 border-slate-200 dark:border-slate-800"
                                }`}
                              >
                                {t.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Controls for specific destination */}
                      {(currentType === "external" || currentType === "api_dynamic") ? (
                        <div className="flex flex-col gap-3">
                          {currentType === "api_dynamic" ? (
                            <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/70 dark:border-amber-800/50 text-[10px] text-amber-800 dark:text-amber-300 leading-relaxed">
                              <strong>Web Servis (API) Düğümünden</strong> dönen telefon numarası (<code className="font-mono font-bold">{"{{api_numara}}"}</code>) aşağıda seçtiğiniz <strong>Çıkış Trunk (Dış Hat)</strong> üzerinden otomatik aranır ve çağrı aktarılır.
                            </div>
                          ) : (
                            <div className="flex flex-col gap-1">
                              <span className="text-[9px] text-slate-400 font-bold">Harici Telefon Numarası</span>
                              <input
                                type="text"
                                value={node.value || ""}
                                onChange={(e) => handleUpdateNodeField("value", e.target.value)}
                                placeholder="Örn: 05321234567 veya {{api_numara}}"
                                className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold font-mono text-slate-850 dark:text-white focus:outline-none"
                              />
                            </div>
                          )}

                          {/* Outbound Trunk Selector */}
                          <div className="flex flex-col gap-1">
                            <span className="text-[9px] text-slate-400 font-bold">Çıkış Yapılacak SIP Trunk (Dış Hat) Seçin</span>
                            <select
                              value={node.extra_fields?.trunk_id || (trunksList[0]?.id || "")}
                              onChange={(e) => handleUpdateNodeExtraField("trunk_id", e.target.value)}
                              className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-850 dark:text-white focus:outline-none"
                            >
                              {trunksList.map((tr) => (
                                <option key={tr.id} value={tr.id}>
                                  {tr.name} {tr.username ? `(${tr.username})` : ''}
                                </option>
                              ))}
                            </select>
                          </div>

                          {/* Optional Prefix & Caller ID Mode */}
                          <div className="grid grid-cols-2 gap-2">
                            <div className="flex flex-col gap-1">
                              <span className="text-[9px] text-slate-400 font-bold">Numara Ön Eki / Prefix (Opsiyonel)</span>
                              <input
                                type="text"
                                value={node.extra_fields?.prefix || ""}
                                onChange={(e) => handleUpdateNodeExtraField("prefix", e.target.value)}
                                placeholder="Örn: 9 veya +90 (Boş bırakılabilir)"
                                className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-mono text-slate-850 dark:text-white focus:outline-none"
                              />
                            </div>
                            <div className="flex flex-col gap-1">
                              <span className="text-[9px] text-slate-400 font-bold">Giden Arayan Kimliği (Caller ID)</span>
                              <select
                                value={node.extra_fields?.caller_id_mode || "trunk_did"}
                                onChange={(e) => handleUpdateNodeExtraField("caller_id_mode", e.target.value)}
                                className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-850 dark:text-white focus:outline-none"
                              >
                                <option value="trunk_did">Santral / Trunk Numarası (Önerilen)</option>
                                <option value="orig_caller">Arayan Müşterinin Numarası</option>
                              </select>
                            </div>
                          </div>

                          {currentType === "api_dynamic" && (
                            <div className="flex flex-col gap-1">
                              <span className="text-[9px] text-slate-400 font-bold">API Numara Döndürmezse Yedek Hedef (Dahili / Kuyruk)</span>
                              <input
                                type="text"
                                value={node.extra_fields?.fallback_target || "1000"}
                                onChange={(e) => handleUpdateNodeExtraField("fallback_target", e.target.value)}
                                placeholder="Örn: 1000 veya 2000"
                                className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-mono text-slate-850 dark:text-white focus:outline-none"
                              />
                            </div>
                          )}
                        </div>
                      ) : currentType === "call_flow" ? (
                        <div className="flex flex-col gap-2">
                          <span className="text-[9px] text-slate-400 font-bold">Bağlanacak Arama Akışı (Alt IVR Şeması) Seçin</span>
                          {otherWorkflowsList.length === 0 ? (
                            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[10px] text-amber-700 dark:text-amber-300">
                              Henüz başka bir arama akışı bulunmuyor. Büyük IVR&apos;ları bölmek için yeni bir arama akışı oluşturup buradan birbirine bağlayabilirsiniz.
                            </div>
                          ) : (
                            <select
                              value={node.value || (otherWorkflowsList[0]?.id || "")}
                              onChange={(e) => handleUpdateNodeField("value", e.target.value)}
                              className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-850 dark:text-white focus:outline-none"
                            >
                              <option value="">-- Arama Akışı Seçin --</option>
                              {otherWorkflowsList.map((wf) => (
                                <option key={wf.id} value={wf.id}>{wf.name}</option>
                              ))}
                            </select>
                          )}
                        </div>
                      ) : (
                        <div className="flex flex-col gap-1">
                          <span className="text-[9px] text-slate-400 font-bold">
                            {currentType === "dahili" ? "Abone Seçin" : "Kuyruk Seçin"}
                          </span>
                          <select
                            value={selectedValue}
                            onChange={(e) => handleUpdateNodeField("value", e.target.value)}
                            className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-850 dark:text-white focus:outline-none"
                          >
                            {currentType === "dahili" 
                              ? extensionsList.map((e) => (
                                  <option key={e.id} value={e.id}>{e.name}</option>
                                ))
                              : currentType === "ring_group"
                              ? (ringGroupsList.length > 0
                                  ? ringGroupsList.map((rg) => (
                                      <option key={rg.id} value={rg.id}>{rg.name}</option>
                                    ))
                                  : <option value="">Tanımlı Çalma Grubu Yok</option>)
                              : queuesList.map((q) => (
                                  <option key={q.id} value={q.id}>{q.name}</option>
                                ))
                            }
                          </select>
                        </div>
                      )}
                    </div>

                    {/* Play Announcement Before Transfer Section */}
                    <div className="flex flex-col gap-3 p-3 bg-slate-50 dark:bg-slate-950/40 border border-slate-105 dark:border-slate-800/80 rounded-2xl">
                      <div className="flex items-center justify-between">
                        <div className="flex flex-col text-left">
                          <span className="text-[10px] text-slate-700 dark:text-slate-300 font-bold uppercase tracking-wider">Transfer Öncesi Anons</span>
                          <span className="text-[9px] text-slate-400">Çağrı aktarılmadan önce arayana anons dinletilsin mi?</span>
                        </div>
                        
                        <button
                          type="button"
                          onClick={() => handleUpdateNodeExtraField("play_announcement", !playAnnouncement)}
                          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                            playAnnouncement ? "bg-primary" : "bg-slate-200 dark:bg-slate-800"
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-205 ease-in-out ${
                              playAnnouncement ? "translate-x-4" : "translate-x-0"
                            }`}
                          />
                        </button>
                      </div>

                      {playAnnouncement && (
                        <div className="flex flex-col gap-3 border-t border-slate-105 dark:border-slate-850/60 pt-3 animate-in fade-in duration-200">
                          {/* Announcement Type Selector */}
                          <div className="flex flex-col gap-1">
                            <span className="text-[9px] text-slate-400 font-bold">Anons Türü</span>
                            <div className="flex gap-2">
                              {[
                                { id: "tts", label: "Ses Sentezleme (TTS)" },
                                { id: "recorded", label: "Kayıtlı Anons Dosyası" }
                              ].map((t) => {
                                const active = announcementType === t.id;
                                return (
                                  <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => handleUpdateNodeExtraField("announcement_type", t.id)}
                                    className={`flex-1 py-1.5 rounded-lg border text-center text-xs font-bold transition cursor-pointer ${
                                      active
                                        ? "bg-indigo-50 dark:bg-indigo-950/20 text-primary border-indigo-200"
                                        : "bg-white dark:bg-slate-900 text-slate-400 border-slate-200 dark:border-slate-800"
                                    }`}
                                  >
                                    {t.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Announcement Input Fields */}
                          {announcementType === "tts" ? (
                            <div className="flex flex-col gap-1">
                              <span className="text-[9px] text-slate-450 dark:text-slate-555 font-bold">Seslendirilecek Mesaj Metni (TTS)</span>
                              <textarea
                                value={node.extra_fields?.announcement_tts || ""}
                                onChange={(e) => handleUpdateNodeExtraField("announcement_tts", e.target.value)}
                                placeholder="Örn: Müşteri temsilcisine aktarılıyorsunuz, lütfen bekleyin..."
                                rows={3}
                                className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-850 dark:text-white focus:outline-none leading-relaxed italic"
                              />
                            </div>
                          ) : (
                            <div className="flex flex-col gap-1">
                              <span className="text-[9px] text-slate-450 dark:text-slate-555 font-bold">Transfer Anonsu Seçin (Sistem / Özel Anonslar)</span>
                              <select
                                value={node.extra_fields?.announcement_recorded || ""}
                                onChange={(e) => handleUpdateNodeExtraField("announcement_recorded", e.target.value)}
                                className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-850 dark:text-white focus:outline-none"
                              >
                                <option value="">-- Anons Seçin --</option>
                                {node.extra_fields?.announcement_recorded &&
                                  !announcementsList.some((a) => String(a.id) === String(node.extra_fields?.announcement_recorded)) && (
                                    <option value={node.extra_fields.announcement_recorded}>
                                      {node.extra_fields.announcement_recorded} (Kayıtlı Anons)
                                    </option>
                                  )}
                                {transferSystemAnns.length > 0 && (
                                  <optgroup label="Sistem Anonsları">
                                    {transferSystemAnns.map((a) => (
                                      <option key={a.id} value={a.id}>{a.name} ({a.id})</option>
                                    ))}
                                  </optgroup>
                                )}
                                {transferCustomAnns.length > 0 && (
                                  <optgroup label="Özel Anonslar">
                                    {transferCustomAnns.map((a) => (
                                      <option key={a.id} value={a.id}>{a.name} ({a.id})</option>
                                    ))}
                                  </optgroup>
                                )}
                              </select>
                            </div>
                          )}

                        </div>
                      )}
                    </div>

                  </div>
                );
              })()}

              {/* TTS Node parameter */}
              {node.type === "tts" && (
                <div className="flex flex-col gap-2 text-left">
                  <label className="text-[10px] text-slate-400 dark:text-slate-555 font-bold uppercase tracking-wider">Seslendirilecek Dinamik Mesaj Metni (TTS)</label>
                  <div className="flex flex-wrap gap-1">
                    {["{{api_mesaj}}", "{{tuslanan_numara}}", "{{api_numara}}", "{{arayan_numara}}"].map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => handleUpdateNodeField("value", (node.value || "") + " " + tag)}
                        className="px-2 py-0.5 bg-fuchsia-50 dark:bg-fuchsia-950/40 border border-fuchsia-200 dark:border-fuchsia-800 rounded text-[9px] font-mono font-bold text-fuchsia-700 dark:text-fuchsia-300 hover:bg-fuchsia-100 transition cursor-pointer"
                      >
                        + {tag}
                      </button>
                    ))}
                  </div>
                  <textarea
                    value={node.value}
                    onChange={(e) => handleUpdateNodeField("value", e.target.value)}
                    placeholder="Örn: {{api_mesaj}} veya Girdiğiniz {{tuslanan_numara}} numarası için işleminiz yapılıyor..."
                    rows={4}
                    className="px-3 py-2 bg-slate-50 dark:bg-slate-955 border border-slate-200/65 dark:border-slate-800 rounded-xl text-xs text-slate-850 dark:text-white focus:outline-none leading-relaxed italic"
                  />
                </div>
              )}

              {/* WhatsApp Notification Node parameter */}
              {node.type === "whatsapp_notify" && (
                <div className="flex flex-col gap-3 text-left">
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] text-slate-400 dark:text-slate-555 font-bold uppercase tracking-wider">Alıcı Telefon Numarası</label>
                    <input
                      type="text"
                      value={node.extra_fields?.recipient ?? "{{arayan_numara}}"}
                      onChange={(e) => handleUpdateNodeExtraField("recipient", e.target.value)}
                      placeholder="{{arayan_numara}} veya 05321234567"
                      className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200/65 dark:border-slate-800 rounded-xl text-xs font-mono font-bold text-slate-850 dark:text-white focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] text-slate-400 dark:text-slate-555 font-bold uppercase tracking-wider">Gönderilecek WhatsApp Mesajı</label>
                    <div className="flex flex-wrap gap-1">
                      {["{{tuslanan_numara}}", "{{api_mesaj}}", "{{api_numara}}", "{{arayan_numara}}"].map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => handleUpdateNodeField("value", (node.value || "") + " " + tag)}
                          className="px-2 py-0.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded text-[9px] font-mono font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 transition cursor-pointer"
                        >
                          + {tag}
                        </button>
                      ))}
                    </div>
                    <textarea
                      value={node.value || ""}
                      onChange={(e) => handleUpdateNodeField("value", e.target.value)}
                      placeholder="Merhaba, {{tuslanan_numara}} numaralı talebiniz alınmıştır."
                      rows={3}
                      className="px-3 py-2 bg-slate-50 dark:bg-slate-955 border border-slate-200/65 dark:border-slate-800 rounded-xl text-xs text-slate-850 dark:text-white focus:outline-none leading-relaxed"
                    />
                  </div>
                </div>
              )}

              {/* SR Node parameters */}
              {node.type === "sr" && (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-col gap-1 text-left">
                    <label className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Tanıma Context Şablonu</label>
                    <input
                      type="text"
                      value={node.value}
                      onChange={(e) => handleUpdateNodeField("value", e.target.value)}
                      placeholder="Örn: evethayir veya ilSecimi"
                      className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200/65 dark:border-slate-800 rounded-xl text-xs text-slate-850 dark:text-white focus:outline-none font-mono"
                    />
                  </div>
                  <div className="flex flex-col gap-1 text-left">
                    <label className="text-[10px] text-slate-400 dark:text-slate-555 font-bold uppercase tracking-wider">Sonucun Kaydedileceği Değişken</label>
                    <input
                      type="text"
                      value={node.extra_fields?.variable_name || ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNodes((prev) => prev.map((n) => {
                          if (n.id === node.id) {
                            return {
                              ...n,
                              extra_fields: {
                                ...n.extra_fields,
                                variable_name: val
                              }
                            };
                          }
                          return n;
                        }));
                      }}
                      placeholder="Örn: TEYIT_DURUMU"
                      className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200/65 dark:border-slate-800 rounded-xl text-xs text-slate-850 dark:text-white focus:outline-none font-mono"
                    />
                  </div>
                </div>
              )}

              {/* Compare (Karşılaştırma / Koşul) Node parameter */}
              {node.type === "compare" && (
                <div className="flex flex-col gap-3 text-left">
                  <div className="p-3 rounded-2xl bg-cyan-50/60 dark:bg-cyan-950/25 border border-cyan-200/70 dark:border-cyan-800/50 text-[10px] text-cyan-800 dark:text-cyan-300 leading-relaxed">
                    Seçilen değişkeni belirttiğiniz değerle karşılaştırır. Koşul sağlanırsa <strong>Evet (true)</strong> portundan, sağlanmazsa <strong>Hayır (false)</strong> portundan devam eder.
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex flex-col gap-1">
                      <label className="text-[9px] text-slate-400 font-bold uppercase">Kontrol Edilecek Değer</label>
                      <select
                        value={node.extra_fields?.source || "tuslanan_numara"}
                        onChange={(e) => handleUpdateNodeExtraField("source", e.target.value)}
                        className="px-2.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-850 dark:text-white focus:outline-none"
                      >
                        <option value="tuslanan_numara">Tuşlanan Numara (DTMF)</option>
                        <option value="api_numara">API&apos;den Dönen Numara</option>
                        <option value="api_mesaj">API&apos;den Dönen Mesaj</option>
                        <option value="arayan_numara">Arayan Numara (Caller ID)</option>
                        <option value="aranan_hat">Aranan Hat (DID)</option>
                        <option value="input_length">Tuşlanan Hane Uzunluğu</option>
                      </select>
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[9px] text-slate-400 font-bold uppercase">Karşılaştırma Operatörü</label>
                      <select
                        value={node.extra_fields?.operator || "equals"}
                        onChange={(e) => handleUpdateNodeExtraField("operator", e.target.value)}
                        className="px-2.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-850 dark:text-white focus:outline-none"
                      >
                        <option value="equals">Eşittir (==)</option>
                        <option value="not_equals">Eşit Değildir (!=)</option>
                        <option value="starts_with">İle Başlar</option>
                        <option value="contains">İçerir</option>
                        <option value="length_equals">Hane Sayısı Eşittir</option>
                        <option value="greater_than">Büyüktür (&gt;)</option>
                        <option value="less_than">Küçüktür (&lt;)</option>
                        <option value="not_empty">Dolu / Boş Değil</option>
                        <option value="is_empty">Boş</option>
                      </select>
                    </div>
                  </div>
                  {!["not_empty", "is_empty"].includes(node.extra_fields?.operator) && (
                    <div className="flex flex-col gap-1">
                      <label className="text-[9px] text-slate-400 font-bold uppercase">Karşılaştırılacak Değer (Örn: 0, 100, VIP)</label>
                      <input
                        type="text"
                        value={node.value || ""}
                        onChange={(e) => handleUpdateNodeField("value", e.target.value)}
                        placeholder="Örn: 0"
                        className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200/65 dark:border-slate-800 rounded-xl text-xs text-slate-850 dark:text-white focus:outline-none font-mono font-bold"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Loop / Counter (Döngü / Sayaç) Node parameter */}
              {node.type === "loop" && (
                <div className="flex flex-col gap-3 text-left">
                  <div className="p-3 rounded-2xl bg-orange-50/60 dark:bg-orange-950/25 border border-orange-200/70 dark:border-orange-800/50 text-[10px] text-orange-800 dark:text-orange-300 leading-relaxed">
                    Çağrı bu düğüme her geldiğinde sayacı 1 artırır. Belirttiğiniz limite kadar <strong>Tekrarla (loop)</strong> çıkışına, limit dolduğunda ise <strong>Limit Doldu (completed)</strong> çıkışına yönlendirir.
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[9px] text-slate-400 font-bold uppercase">Maksimum Tekrar Sayısı</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={node.extra_fields?.max_loops ?? (Number(node.value) || 3)}
                      onChange={(e) => {
                        const v = Number(e.target.value) || 1;
                        handleUpdateNodeField("value", String(v));
                        handleUpdateNodeExtraField("max_loops", v);
                      }}
                      className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200/65 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-850 dark:text-white focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* Timerule Node parameters */}
              {node.type === "timerule" && (() => {
                const useCentralCal = node.extra_fields?.use_system_work_hours !== false;
                const whCfg = systemWorkHours?.work_hours || null;
                const whLive = systemWorkHours?.live_status || null;
                const whSchedule = whCfg?.weekly_schedule || {};
                const whHolidays = Array.isArray(whCfg?.holidays) ? whCfg.holidays.filter((h) => h && h.active !== false) : [];
                const centralDayRows = [
                  { key: "monday", short: "Pzt", label: "Pazartesi", code: "Mon" },
                  { key: "tuesday", short: "Sal", label: "Salı", code: "Tue" },
                  { key: "wednesday", short: "Çar", label: "Çarşamba", code: "Wed" },
                  { key: "thursday", short: "Per", label: "Perşembe", code: "Thu" },
                  { key: "friday", short: "Cum", label: "Cuma", code: "Fri" },
                  { key: "saturday", short: "Cmt", label: "Cumartesi", code: "Sat" },
                  { key: "sunday", short: "Paz", label: "Pazar", code: "Sun" }
                ];

                const formatCentralHolidayDate = (h) => {
                  if (!h) return "";
                  if (h.recurring && h.month_day) {
                    const [mm, dd] = String(h.month_day).split("-");
                    return dd && mm ? `${dd}.${mm} (Her Yıl)` : h.month_day;
                  }
                  const fmtIso = (iso) => {
                    if (!iso) return "";
                    const parts = String(iso).split("-");
                    return parts.length === 3 ? `${parts[2]}.${parts[1]}.${parts[0]}` : iso;
                  };
                  const s = fmtIso(h.start_date);
                  const e = fmtIso(h.end_date);
                  if (s && e && s !== e) return `${s} – ${e}`;
                  return s || e || "Tarih belirtilmedi";
                };

                return (
                <div className="flex flex-col gap-3">
                  <div className={`p-3 rounded-xl border ${borderLight} ${lightBg} flex flex-col gap-2`}>
                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                        <Clock size={13} className={text} />
                        Merkezi Mesai &amp; Resmi Tatil Takvimini Kullan
                      </span>
                      <input
                        type="checkbox"
                        checked={useCentralCal}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          if (checked) {
                            fetchSystemWorkHours();
                          }
                          setNodes((prev) =>
                            prev.map((n) => {
                              if (n.id !== node.id) return n;
                              const nextEf = {
                                ...n.extra_fields,
                                use_system_work_hours: checked
                              };
                              // Switching to manual mode: seed empty fields from central schedule if available
                              if (!checked && whCfg) {
                                const enabledCentralDays = centralDayRows
                                  .filter((d) => whSchedule[d.key]?.enabled)
                                  .map((d) => d.code);
                                const firstOpen = centralDayRows.find((d) => whSchedule[d.key]?.enabled);
                                if (!nextEf.start_time && firstOpen) {
                                  nextEf.start_time = whSchedule[firstOpen.key]?.start || "09:00";
                                }
                                if (!nextEf.end_time && firstOpen) {
                                  nextEf.end_time = whSchedule[firstOpen.key]?.end || "18:00";
                                }
                                if ((!Array.isArray(nextEf.days) || nextEf.days.length === 0) && enabledCentralDays.length > 0) {
                                  nextEf.days = enabledCentralDays;
                                }
                              }
                              return { ...n, extra_fields: nextEf };
                            })
                          );
                        }}
                        className="h-4 w-4 rounded accent-primary cursor-pointer"
                      />
                    </label>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      Aktif olduğunda sistem genelindeki haftalık çalışma saatleri, öğle molası ve resmi/dini tatil günleri otomatik değerlendirilir.
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {onOpenWorkHours && (
                        <button
                          type="button"
                          onClick={onOpenWorkHours}
                          className={`text-[10px] font-bold ${text} hover:underline flex items-center gap-1 cursor-pointer`}
                        >
                          Mesai &amp; Resmi Tatil Ayarlarını Aç <ArrowRight size={11} />
                        </button>
                      )}
                      {useCentralCal && whLive && (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-extrabold border ${
                            whLive.is_open
                              ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30"
                              : whLive.is_holiday
                                ? "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30"
                                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                          }`}
                        >
                          Şu An: {whLive.is_open ? "Mesai İçi" : whLive.is_holiday ? "Resmi Tatil" : "Mesai Dışı"}
                        </span>
                      )}
                    </div>
                  </div>

                  {useCentralCal ? (
                    <div className="flex flex-col gap-3 text-left">
                      {systemWorkHoursLoading && !whCfg ? (
                        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 text-center text-[11px] text-slate-400">
                          Sistem mesai ve tatil takvimi yükleniyor...
                        </div>
                      ) : (
                        <>
                          {/* Weekly Schedule from Central System */}
                          <div className="flex flex-col gap-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider flex items-center gap-1">
                                <Clock size={11} className={text} />
                                Sistem Haftalık Mesai Saatleri
                              </span>
                              <span className="text-[9px] font-mono text-slate-400">
                                {whCfg?.timezone || "Europe/Istanbul"}
                              </span>
                            </div>
                            <div className="grid grid-cols-1 gap-1 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-2">
                              {centralDayRows.map((dRow) => {
                                const dayCfg = whSchedule[dRow.key];
                                const isOpenDay = dayCfg ? dayCfg.enabled !== false : dRow.key !== "saturday" && dRow.key !== "sunday";
                                const sVal = dayCfg?.start || "09:00";
                                const eVal = dayCfg?.end || (dRow.key === "saturday" ? "13:00" : "18:00");
                                return (
                                  <div
                                    key={dRow.key}
                                    className="flex items-center justify-between px-2 py-1 rounded-lg bg-white dark:bg-slate-900/80 border border-slate-100 dark:border-slate-800/80 text-[11px]"
                                  >
                                    <span className="font-bold text-slate-700 dark:text-slate-200">
                                      {dRow.label}
                                    </span>
                                    {isOpenDay ? (
                                      <span className={`font-mono font-extrabold text-[10px] px-2 py-0.5 rounded-md ${lightBg} ${text} border ${borderLight}`}>
                                        {sVal} – {eVal}
                                      </span>
                                    ) : (
                                      <span className="text-[10px] font-semibold text-slate-400 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800">
                                        Kapalı
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                            {whCfg?.lunch_break_enabled && (
                              <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/40 text-[10px] text-amber-800 dark:text-amber-300 font-bold">
                                <span className="flex items-center gap-1.5">
                                  <Coffee size={12} /> Öğle Molası (Mesai Dışı Sayılır)
                                </span>
                                <span className="font-mono">
                                  {whCfg.lunch_start || "12:30"} – {whCfg.lunch_end || "13:30"}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Central Holidays List */}
                          <div className="flex flex-col gap-1.5 border-t border-slate-100 dark:border-slate-800/80 pt-3">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider flex items-center gap-1">
                                <Calendar size={11} className={text} />
                                Sistem Resmi &amp; Özel Tatil Günleri
                              </span>
                              <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${lightBg} ${text} ${borderLight}`}>
                                {whHolidays.length} Gün
                              </span>
                            </div>
                            <div className="flex flex-col border border-slate-200/80 dark:border-slate-800 rounded-xl max-h-[160px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80 bg-slate-50/40 dark:bg-slate-950/30">
                              {whHolidays.length === 0 ? (
                                <div className="text-center py-4 text-[10px] text-slate-400 font-semibold italic">
                                  Merkezi takvimde tanımlı resmi tatil günü bulunmamaktadır.
                                </div>
                              ) : (
                                whHolidays.map((h, hIdx) => (
                                  <div key={h.id || hIdx} className="px-2.5 py-2 flex items-center justify-between gap-2 bg-white/70 dark:bg-slate-900/50">
                                    <div className="min-w-0 flex flex-col">
                                      <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 truncate">
                                        {h.name || "Resmi Tatil"}
                                      </span>
                                      <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                        {formatCentralHolidayDate(h)}
                                      </span>
                                    </div>
                                    <span
                                      className={`shrink-0 text-[9px] font-bold px-2 py-0.5 rounded-md border ${
                                        h.mode === "custom_hours"
                                          ? "bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                                          : "bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800"
                                      }`}
                                    >
                                      {h.mode === "custom_hours"
                                        ? `${h.custom_start || "09:00"}–${h.custom_end || "13:00"}`
                                        : "Tam Gün Kapalı"}
                                    </span>
                                  </div>
                                ))
                              )}
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-2 text-left">
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Başlangıç Saati</label>
                          <input
                            type="time"
                            value={node.extra_fields?.start_time || "09:00"}
                            onChange={(e) => {
                              const val = e.target.value;
                              setNodes((prev) => prev.map((n) => {
                                if (n.id === node.id) {
                                  return {
                                    ...n,
                                    extra_fields: {
                                      ...n.extra_fields,
                                      start_time: val
                                    }
                                  };
                                }
                                return n;
                              }));
                            }}
                            className="px-2 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200/65 dark:border-slate-800 rounded-xl text-xs focus:outline-none font-mono text-slate-800 dark:text-white"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Bitiş Saati</label>
                          <input
                            type="time"
                            value={node.extra_fields?.end_time || "18:00"}
                            onChange={(e) => {
                              const val = e.target.value;
                              setNodes((prev) => prev.map((n) => {
                                if (n.id === node.id) {
                                  return {
                                    ...n,
                                    extra_fields: {
                                      ...n.extra_fields,
                                      end_time: val
                                    }
                                  };
                                }
                                return n;
                              }));
                            }}
                            className="px-2 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200/65 dark:border-slate-800 rounded-xl text-xs focus:outline-none font-mono text-slate-800 dark:text-white"
                          />
                        </div>
                      </div>

                      <div className="flex flex-col gap-1">
                        <label className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Aktif Günler</label>
                        <div className="grid grid-cols-4 gap-1 mt-1 text-[9px] font-bold">
                          {[
                            { id: "Mon", label: "Pzt" },
                            { id: "Tue", label: "Sal" },
                            { id: "Wed", label: "Çar" },
                            { id: "Thu", label: "Per" },
                            { id: "Fri", label: "Cum" },
                            { id: "Sat", label: "Cmt" },
                            { id: "Sun", label: "Paz" }
                          ].map((day) => {
                            const isChecked = node.extra_fields?.days?.includes(day.id) || false;
                            return (
                              <button
                                type="button"
                                key={day.id}
                                onClick={() => {
                                  let newDays = [...(node.extra_fields?.days || [])];
                                  if (isChecked) {
                                    newDays = newDays.filter((d) => d !== day.id);
                                  } else {
                                    newDays.push(day.id);
                                  }
                                  setNodes((prev) => prev.map((n) => {
                                    if (n.id === node.id) {
                                      return {
                                        ...n,
                                        extra_fields: {
                                          ...n.extra_fields,
                                          days: newDays
                                        }
                                      };
                                    }
                                    return n;
                                  }));
                                }}
                                className={`py-1.5 rounded-lg border text-center transition cursor-pointer ${
                                  isChecked
                                    ? `${lightBg} ${text} ${borderLight}`
                                    : "bg-slate-50 dark:bg-slate-950 text-slate-400 border-slate-200 dark:border-slate-800"
                                }`}
                              >
                                {day.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Holidays / Özel Günler (Manuel) */}
                      <div className="flex flex-col gap-2 border-t border-slate-100 dark:border-slate-800/80 pt-3 text-left">
                        <label className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Özel Günler / Resmi Tatiller</label>
                        
                        {/* Add holiday inputs row */}
                        <div className="flex gap-2">
                          <div className="flex-1 flex flex-col gap-1">
                            <span className="text-[9px] text-slate-400 dark:text-slate-550 font-bold">Tarih (Örn: 29.10 veya 15.07.2026)</span>
                            <input
                              type="text"
                              value={newHolidayDate}
                              onChange={(e) => setNewHolidayDate(e.target.value)}
                              placeholder="GG.AA veya GG.AA.YYYY"
                              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200/65 dark:border-slate-800 rounded-xl text-xs font-mono text-slate-800 dark:text-white focus:outline-none"
                            />
                          </div>
                          <div className="flex-1 flex flex-col gap-1">
                            <span className="text-[9px] text-slate-400 dark:text-slate-550 font-bold">Açıklama (Örn: Bayram)</span>
                            <input
                              type="text"
                              value={newHolidayLabel}
                              onChange={(e) => setNewHolidayLabel(e.target.value)}
                              placeholder="Açıklama girin"
                              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200/65 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-white focus:outline-none"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAddHoliday(node.id)}
                            className={`self-end px-3 py-1.5 ${bg} ${hover} text-white text-xs font-bold rounded-xl h-[34px] transition cursor-pointer`}
                          >
                            Ekle
                          </button>
                        </div>

                        {/* Holiday List container */}
                        <div className="flex flex-col gap-1.5 mt-1">
                          <div className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Tanımlı Tatil Günleri</div>
                          <div className="flex flex-col border border-slate-105 dark:border-slate-850 rounded-xl max-h-[140px] overflow-y-auto divide-y divide-slate-105 dark:divide-slate-850 bg-slate-50/20">
                            {getHolidayList(node).length === 0 ? (
                              <div className="text-center py-4 text-[10px] text-slate-400 font-semibold italic">
                                Tanımlı tatil günü bulunmamaktadır.
                              </div>
                            ) : (
                              getHolidayList(node).map((holiday, idx) => (
                                <div key={idx} className="p-2 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-950/40 transition">
                                  <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-300">{holiday}</span>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteHoliday(node.id, idx)}
                                    className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-500 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                  >
                                    <Trash2 size={11} />
                                  </button>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
                );
              })()}

              {/* AI Agent Node parameters */}
              {node.type === "ai_agent" && (
                <div className="flex flex-col gap-4 text-left">
                  {/* Select Agent */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] text-slate-400 dark:text-slate-550 font-bold uppercase tracking-wider">Gemini Yapay Zeka Temsilcisi</label>
                    <select
                      value={node.value}
                      onChange={(e) => handleUpdateNodeField("value", e.target.value)}
                      className="px-3 py-2 bg-slate-50 dark:bg-slate-955 border border-slate-200/65 dark:border-slate-800 rounded-xl text-xs text-slate-850 dark:text-white focus:outline-none font-bold"
                    >
                      <option value="">-- Temsilci Seçin --</option>
                      {aiAgents.map((agent) => (
                        <option key={agent.id} value={agent.id}>
                          {agent.name} ({agent.model})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Transfer Rules / Intent Routing */}
                  <div className="flex flex-col gap-2.5 border-t border-slate-100 dark:border-slate-800/80 pt-3">
                    <div className="flex flex-col gap-1">
                      <span className="text-xs font-bold text-primary dark:text-purple-400 flex items-center gap-1">
                        <ArrowRight size={13} /> Çağrı Aktarma Kuralları (Intent Routing) 
                      </span>
                      <p className="text-[10px] text-slate-500 dark:text-slate-450 leading-normal">
                        Yapay zeka görüşme esnasında algılayacağı müşteri taleplerini girin. Tanımladığınız her talep, kanvasta bu düğüm üzerinde ayrı birer **Çıkış Portu** oluşturacak ve istediğiniz düğüme (Anons, Menü, Transfer vb.) bağlayabileceksiniz.
                      </p>
                    </div>

                    {/* Add Transfer Rule Form */}
                    <div className="flex gap-2 items-center bg-slate-50/50 dark:bg-slate-950/20 border border-slate-105 dark:border-slate-850 p-2.5 rounded-xl">
                      <div className="flex-1 flex flex-col gap-1">
                        <span className="text-[9px] text-slate-400 dark:text-slate-550 font-bold">Talep / Intent (Örn: satis, destek, muhasebe)</span>
                        <input
                          type="text"
                          value={newAgentIntent}
                          onChange={(e) => setNewAgentIntent(e.target.value)}
                          placeholder="Talep adı (intent)"
                          className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-955 border border-slate-200/65 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-white focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAddAgentOption(node.id)}
                        className="px-4 py-1.5 bg-primary hover:bg-primary text-white text-xs font-bold rounded-xl h-[34px] transition cursor-pointer self-end shrink-0"
                      >
                        Ekle
                      </button>
                    </div>

                    {/* Configured Rules List */}
                    <div className="flex flex-col gap-1.5 mt-1">
                      <div className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Aktif Yönlendirme Çıkışları (Intents)</div>
                      <div className="flex flex-col border border-slate-105 dark:border-slate-850 rounded-xl max-h-[140px] overflow-y-auto divide-y divide-slate-105 dark:divide-slate-850 bg-slate-50/20">
                        {(!node.options || node.options.length === 0) ? (
                          <div className="text-center py-4 text-[10px] text-slate-400 font-semibold italic">
                            Tanımlı aktarma çıkışı bulunmamaktadır.
                          </div>
                        ) : (
                          node.options.map((opt, idx) => (
                            <div key={idx} className="p-2 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-955 transition text-xs">
                              <span className="font-bold text-primary dark:text-purple-400 bg-purple-50 dark:bg-purple-950/40 px-2 py-0.5 rounded text-[10px]">
                                {opt}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleDeleteAgentOption(node.id, opt)}
                                className="p-1 text-slate-400 hover:text-primary dark:hover:text-primary rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <Trash2 size={11} />
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Hangup / Kapat Node parameters */}
              {node.type === "hangup" && (
                <div className="flex flex-col gap-1.5 text-left">
                  <div className="p-3 bg-rose-50/20 dark:bg-rose-950/10 border border-rose-100/40 dark:border-rose-900/35 rounded-xl flex flex-col gap-2">
                    <span className="text-xs font-bold text-primary dark:text-rose-400 flex items-center gap-1.5">
                      <PhoneOff size={13} className="text-primary" /> Çağrıyı Sonlandırma Düğümü
                    </span>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-normal">
                      Bu düğüme gelen aramalar otomatik olarak sonlandırılır (hangup). Bu işlem sonrasında akış biter.
                    </p>
                  </div>
                </div>
              )}

              {/* Stargate In / Yıldız Geçidi Girişi parameters */}
              {node.type === "stargate_in" && (
                <div className="flex flex-col gap-3 text-left">
                  <div className="p-3 bg-cyan-50/20 dark:bg-cyan-950/10 border border-cyan-100/40 dark:border-cyan-900/35 rounded-xl flex flex-col gap-2">
                    <span className="text-xs font-bold text-cyan-600 dark:text-cyan-400 flex items-center gap-1.5">
                      <LogOut size={13} className="rotate-90 text-cyan-500" /> Yıldız Geçidi Girişi (Portal Entrance)
                    </span>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-normal">
                      Çağrıyı aynı isimli <strong>Yıldız Geçidi Çıkışı</strong> düğümüne kablosuz olarak aktarır. Böylece karmaşık bağlantı çizgilerinden kaçınabilirsiniz.
                    </p>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Geçit (Portal) Adı</label>
                    <input
                      type="text"
                      value={node.value}
                      onChange={(e) => handleUpdateNodeField("value", e.target.value)}
                      className="px-3 py-2 bg-slate-50 dark:bg-slate-955 border border-slate-200/65 dark:border-slate-800 rounded-xl text-xs text-slate-850 dark:text-white focus:outline-none font-bold"
                      placeholder="Örn: Ana Menü veya YG-1"
                    />
                  </div>
                </div>
              )}

              {/* Stargate Out / Yıldız Geçidi Çıkışı parameters */}
              {node.type === "stargate_out" && (
                <div className="flex flex-col gap-3 text-left">
                  <div className="p-3 bg-teal-50/20 dark:bg-teal-950/10 border border-teal-100/40 dark:border-teal-900/35 rounded-xl flex flex-col gap-2">
                    <span className="text-xs font-bold text-teal-600 dark:text-teal-400 flex items-center gap-1.5">
                      <LogIn size={13} className="rotate-90 text-teal-500" /> Yıldız Geçidi Çıkışı (Portal Exit)
                    </span>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-normal">
                      Bu düğüm, aynı isimli <strong>Yıldız Geçidi Girişi</strong> düğümünden ışınlanan çağrının çıkış noktasıdır.
                    </p>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Geçit (Portal) Adı</label>
                    <input
                      type="text"
                      value={node.value}
                      onChange={(e) => handleUpdateNodeField("value", e.target.value)}
                      className="px-3 py-2 bg-slate-50 dark:bg-slate-955 border border-slate-200/65 dark:border-slate-800 rounded-xl text-xs text-slate-850 dark:text-white focus:outline-none font-bold"
                      placeholder="Örn: Ana Menü veya YG-1"
                    />
                  </div>
                </div>
              )}

              {/* Footer */}
              <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-800 mt-2">
                <button
                  type="button"
                  onClick={closeNodeModal}
                  className={`px-5 py-2.5 ${bg} ${hover} text-white text-xs font-bold rounded-xl shadow-md transition cursor-pointer`}
                >
                  Tamam
                </button>
              </div>
            </div>
            )}
          </dialog>
        );
      })()}

      {/* Live CallFlow Simulator Modal */}
      {isSimulatorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 animate-in fade-in duration-150"
          onClick={() => setIsSimulatorOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-2xl w-full max-h-[88vh] overflow-y-auto p-6 flex flex-col gap-4 text-slate-800 dark:text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-600 text-white">
                  <Play size={16} className="fill-current" />
                </div>
                <div className="text-left">
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Canlı Akış Simülatörü (Call Flow Test Aracı)
                  </h3>
                  <p className="text-[10px] text-slate-400">
                    Gerçek telefon araması yapmadan tuşlamaları, karşılaştırmaları ve müşteri Web Servis (API) sorgularını adım adım test edin.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSimulatorOpen(false)}
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Simulation Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-105 dark:border-slate-800 rounded-2xl text-left">
              <div className="flex flex-col gap-1">
                <label className="text-[9px] text-slate-400 font-bold uppercase">Arayan Numara (Caller ID)</label>
                <input
                  type="text"
                  value={simCallerNumber}
                  onChange={(e) => setSimCallerNumber(e.target.value)}
                  placeholder="05321234567"
                  className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-mono font-bold text-slate-850 dark:text-white focus:outline-none"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[9px] text-slate-400 font-bold uppercase">Aranan Hat (DID)</label>
                <input
                  type="text"
                  value={simDidNumber}
                  onChange={(e) => setSimDidNumber(e.target.value)}
                  placeholder="08503607390"
                  className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-mono font-bold text-slate-850 dark:text-white focus:outline-none"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[9px] text-emerald-700 dark:text-emerald-400 font-bold uppercase">Tuşlanan Numara / Kod (DTMF)</label>
                <input
                  type="text"
                  value={simDtmfInput}
                  onChange={(e) => setSimDtmfInput(e.target.value)}
                  placeholder="Örn: 12345 veya 0"
                  className="px-3 py-2 bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 rounded-xl text-xs font-mono font-extrabold text-emerald-700 dark:text-emerald-300 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5 text-[10px]">
                <span className="text-slate-400 self-center font-bold">Hızlı Test Kodları:</span>
                {[
                  { val: "12345", label: "12345 (Kurye: 05321112233)" },
                  { val: "99999", label: "99999 (Mağaza: 05449998877)" },
                  { val: "100", label: "100 (VIP: 1000)" },
                  { val: "0", label: "0 (Operatör)" }
                ].map((preset) => (
                  <button
                    key={preset.val}
                    type="button"
                    onClick={() => setSimDtmfInput(preset.val)}
                    className="px-2 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-slate-600 dark:text-slate-300 rounded-lg font-mono text-[9px] font-bold transition cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleRunSimulation}
                disabled={simRunning}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-extrabold shadow-md transition flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Play size={13} className="fill-current" />
                {simRunning ? "Simüle Ediliyor..." : "Simülasyonu Başlat"}
              </button>
            </div>

            {/* Simulation Results */}
            {simResult && (
              <div className="flex flex-col gap-3 border-t border-slate-100 dark:border-slate-800 pt-3 text-left">
                {/* Final Destination Summary Banner */}
                <div className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
                  simResult.final_result?.status === "ok"
                    ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60"
                    : "bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60"
                }`}>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                      Simülasyon Nihai Sonucu
                    </span>
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                      {simResult.final_result?.target_label || simResult.message || "Tamamlandı"}
                    </span>
                    {simResult.final_result?.trunk_id && (
                      <span className="text-[10px] font-mono text-amber-700 dark:text-amber-300 font-bold">
                        Çıkış Trunk ID: #{simResult.final_result.trunk_id} | Hedef Numara: {simResult.final_result.extension}
                      </span>
                    )}
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-[10px] font-bold text-slate-600 dark:text-slate-300 shrink-0">
                    {simResult.steps?.length || 0} Adım İşlendi
                  </span>
                </div>

                {/* Flow Variables Snapshot */}
                {simResult.flow_vars && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 flex flex-wrap gap-2 text-[10px] font-mono">
                    <span className="font-bold text-slate-400">Değişkenler:</span>
                    <span className="px-2 py-0.5 rounded bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 font-bold">
                      tuslanan_numara = &quot;{simResult.flow_vars.tuslanan_numara || ""}&quot;
                    </span>
                    <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-bold">
                      api_numara = &quot;{simResult.flow_vars.api_numara || ""}&quot;
                    </span>
                    {simResult.flow_vars.api_mesaj && (
                      <span className="px-2 py-0.5 rounded bg-fuchsia-50 dark:bg-fuchsia-950/40 text-fuchsia-700 dark:text-fuchsia-300 font-bold">
                        api_mesaj = &quot;{simResult.flow_vars.api_mesaj}&quot;
                      </span>
                    )}
                  </div>
                )}

                {/* Step-by-Step Trace */}
                <div className="flex flex-col gap-1.5 max-h-[260px] overflow-y-auto pr-1">
                  {(simResult.steps || []).map((st, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-xl bg-white dark:bg-slate-950/60 border border-slate-105 dark:border-slate-800/80 flex flex-col gap-1 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold flex items-center justify-center shrink-0">
                            {st.step}
                          </span>
                          <span className="font-extrabold text-slate-800 dark:text-slate-100">{st.title}</span>
                          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 uppercase">
                            {st.node_type}
                          </span>
                        </div>
                        {st.port && (
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-primary">
                            Çıkış: {st.port}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 pl-7">
                        {st.detail}
                      </div>
                      {st.http_detail && (
                        <div className="ml-7 mt-1 p-2 rounded-lg bg-slate-900 text-emerald-300 font-mono text-[10px] overflow-x-auto">
                          <div>HTTP {st.http_detail.status_code} ({st.http_detail.elapsed_ms} ms) — Çıkarılan Numara: <strong>{st.http_detail.extracted_number || "Yok"}</strong></div>
                          <div className="text-slate-400 truncate mt-0.5">Yanıt: {st.http_detail.raw_preview}</div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
