import React, { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback } from "react";
import {
  Play,
  GitBranch,
  PhoneForwarded,
  PhoneOutgoing,
  PhoneCall,
  Bot,
  Clock,
  Volume2,
  MessageSquare,
  Globe,
  Hash,
  Repeat,
  PhoneOff,
  CheckCircle2,
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
  Crosshair,
  RotateCcw,
  Radio,
  AlertTriangle,
  Sparkles,
  Scale,
  X,
} from "lucide-react";
import { useTheme } from "../../utils/theme";

const STATUS_LABELS = {
  entering: "Akışa Girdi",
  playing_audio: "Anons Çalınıyor",
  waiting_dtmf: "Tuşlama Bekleniyor",
  evaluating: "Değerlendiriliyor",
  ringing: "Çalıyor",
  in_queue: "Kuyrukta Bekliyor",
  talking: "Görüşmede",
  ai_active: "AI Konuşuyor",
  completed: "Tamamlandı",
  hangup: "Sonlandı",
  abandoned: "Menüde Terk",
  missed: "Cevapsız",
  error: "Hata",
  active: "Aktif",
};

function getMenuRenderedPorts(node) {
  const opts = Array.isArray(node?.options) ? node.options : [];
  const dtr =
    node?.extra_fields && typeof node.extra_fields.digit_time_rules === "object"
      ? node.extra_fields.digit_time_rules
      : {};
  const list = [];
  for (const opt of opts) {
    const key = String(opt);
    const isSpecial = key === "timeout" || key === "error";
    const trCfg = !isSpecial ? dtr[key] : null;
    if (trCfg && trCfg.enabled) {
      const timeTag =
        trCfg.use_system_work_hours !== false
          ? "Mesai"
          : `${trCfg.start_time || "09:00"}-${trCfg.end_time || "18:00"}`;
      list.push({ id: key, digit: key, variant: "active", label: `${key} (${timeTag})` });
      if (trCfg.after_hours_action === "canvas_port") {
        list.push({ id: `${key}:inactive`, digit: key, variant: "inactive", label: `${key} • Dışı` });
      }
      if (trCfg.holiday_action === "canvas_port") {
        list.push({ id: `${key}:holiday`, digit: key, variant: "holiday", label: `${key} • Tatil` });
      }
    } else {
      list.push({
        id: key,
        digit: key,
        variant: isSpecial ? "special" : "default",
        label: key === "timeout" ? "Z.Aşımı" : key === "error" ? "Hata" : key,
      });
    }
  }
  return list;
}

function getNodeDimensions(node) {
  switch (node?.type) {
    case "play":
    case "announcement":
      return { w: 175, h: node.value ? 92 : 70 };
    case "menu": {
      const hasBadge = !!node.value;
      const baseHeight = 56 + (hasBadge ? 24 : 0);
      const menuPorts = getMenuRenderedPorts(node);
      const hasAnyTimePort = menuPorts.some(
        (p) => p.variant === "active" || p.variant === "inactive" || p.variant === "holiday"
      );
      return { w: hasAnyTimePort ? 190 : 165, h: baseHeight + (menuPorts.length || 4) * 34 };
    }
    case "user_input":
      return { w: 190, h: 138 };
    case "http_request":
      return { w: 198, h: 138 };
    case "setvalue":
      return { w: 175, h: 70 };
    case "transfer":
      return { w: 195, h: node.extra_fields?.play_announcement ? 92 : 78 };
    case "tts":
      return { w: 210, h: 112 };
    case "whatsapp_notify":
      return { w: 190, h: 92 };
    case "sr":
      return { w: 180, h: 215 };
    case "compare":
      return { w: 188, h: 132 };
    case "loop":
      return { w: 185, h: 132 };
    case "start":
      return { w: 190, h: 82 };
    case "timerule":
      return { w: 185, h: 176 };
    case "ai_agent": {
      const len = node.options?.length || 0;
      return { w: 185, h: len > 0 ? 84 + len * 34 : 78 };
    }
    case "hangup":
      return { w: 150, h: 70 };
    case "outbound_caller": {
      const hasDev = !!node?.extra_fields?.device_label;
      return { w: 205, h: hasDev ? 106 : 86 };
    }
    case "outbound_route": {
      const ef = node?.extra_fields || {};
      const extraRows = (ef.pattern ? 1 : 0) + (ef.transform ? 1 : 0) + (ef.caller_id ? 1 : 0);
      return { w: 215, h: 78 + extraRows * 22 };
    }
    case "outbound_trunk": {
      const ef = node?.extra_fields || {};
      const tPorts = Array.isArray(ef.trunk_ports) ? ef.trunk_ports : [];
      if (tPorts.length > 1) {
        return { w: 225, h: 66 + tPorts.length * 36 };
      }
      const extraRows = (ef.did_number ? 1 : 0) + (ef.vlan_ip ? 1 : 0);
      return { w: 215, h: 82 + extraRows * 20 };
    }
    case "outbound_target":
      return { w: 205, h: 98 };
    case "outbound_result": {
      const hasEnd = !!node?.extra_fields?.ended_by;
      return { w: 195, h: hasEnd ? 102 : 84 };
    }
    default:
      return { w: 175, h: 74 };
  }
}

function getHeaderStyle(type, node = null) {
  switch (type) {
    case "start":
      return { bg: "bg-emerald-600", icon: Play, label: "Akış Başlangıcı" };
    case "outbound_caller":
      return { bg: "bg-sky-600", icon: PhoneOutgoing, label: "Dahili Abone" };
    case "outbound_route":
      return { bg: "bg-indigo-600", icon: GitBranch, label: "Arama Planı" };
    case "outbound_trunk":
      return { bg: "bg-teal-600", icon: Globe, label: "Dış Hat (Trunk)" };
    case "outbound_target":
      return { bg: "bg-slate-700", icon: PhoneCall, label: "Aranan Hedef" };
    case "outbound_result": {
      const ok = node?.extra_fields?.answered === true || node?.extra_fields?.outcome === "completed";
      return {
        bg: ok ? "bg-emerald-600" : "bg-rose-600",
        icon: ok ? CheckCircle2 : PhoneOff,
        label: "Çağrı Sonucu",
      };
    }
    case "menu":
      return { bg: "bg-sky-500", icon: GitBranch, label: "IVR Menü" };
    case "transfer":
      return { bg: "bg-slate-700", icon: PhoneForwarded, label: "Transfer" };
    case "ai_agent":
      return { bg: "bg-emerald-600", icon: Bot, label: "AI Agent" };
    case "timerule":
      return { bg: "bg-amber-500", icon: Clock, label: "Mesai Kontrolü" };
    case "play":
    case "announcement":
      return { bg: "bg-violet-600", icon: Volume2, label: "Anons Çal" };
    case "tts":
      return { bg: "bg-indigo-600", icon: Sparkles, label: "Dinamik TTS" };
    case "user_input":
      return { bg: "bg-cyan-600", icon: Hash, label: "Tuşlama Al" };
    case "http_request":
      return { bg: "bg-amber-600", icon: Globe, label: "Web Servis" };
    case "compare":
      return { bg: "bg-indigo-500", icon: Scale, label: "Karşılaştır" };
    case "loop":
      return { bg: "bg-orange-500", icon: Repeat, label: "Döngü" };
    case "whatsapp_notify":
      return { bg: "bg-emerald-500", icon: MessageSquare, label: "WhatsApp" };
    case "hangup":
      return { bg: "bg-rose-600", icon: PhoneOff, label: "Çağrıyı Kapat" };
    default:
      return { bg: "bg-slate-600", icon: GitBranch, label: type || "Adım" };
  }
}

function formatTransferSummary(node) {
  const ef = node?.extra_fields || {};
  const raw = String(node?.value || ef.target || "").trim();
  const tType = String(ef.target_type || ef.transfer_type || "").toLowerCase();
  const label = String(ef.target_label || ef.display_label || "").trim();
  if (label) return label;
  if (tType === "queue") return `Kuyruk: ${raw || "—"}`;
  if (tType === "ring_group") return `Çalma Grubu: ${raw || "—"}`;
  if (tType === "external") return `Dış Hat: ${raw || "—"}`;
  if (tType === "call_flow") return `Alt Akış: ${raw || "—"}`;
  if (raw) return raw.includes(":") ? raw : `Dahili / Hedef: ${raw}`;
  return "Hedef Seçilmemiş";
}

function CanvasInner({
  workflow,
  trace,
  isLive = true,
  heightClass = "h-[360px]",
  fillHeight = false,
  isFullscreen = false,
  onToggleFullscreen,
}) {
  const { bg, text } = useTheme();
  const viewportRef = useRef(null);
  const contentRef = useRef(null);

  const nodes = useMemo(() => (Array.isArray(workflow?.nodes) ? workflow.nodes : []), [workflow]);
  const connections = useMemo(() => (Array.isArray(workflow?.connections) ? workflow.connections : []), [workflow]);

  const [zoom, setZoom] = useState(0.85);
  const [pan, setPan] = useState({ x: 24, y: 24 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef({ x: 0, y: 0, origX: 0, origY: 0 });
  const [portOffsets, setPortOffsets] = useState({});
  const hasAutoFittedRef = useRef("");

  const visitedSet = useMemo(
    () => new Set((trace?.visited_node_ids || []).map((x) => String(x))),
    [trace]
  );
  const currentNodeId = String(trace?.current_node_id || "");
  const currentStatus = String(trace?.current_node_status || "active");
  const currentDetail = String(trace?.current_node_detail || "");
  const nodeEvents = trace?.node_events && typeof trace.node_events === "object" ? trace.node_events : {};
  const traversedEdges = useMemo(
    () => (Array.isArray(trace?.traversed_edges) ? trace.traversed_edges : []),
    [trace]
  );

  // Measure actual rendered port centers relative to their node card top-left
  useLayoutEffect(() => {
    if (!contentRef.current || nodes.length === 0) return;
    const raf = requestAnimationFrame(() => {
      const nextOffsets = {};
      const nodeEls = contentRef.current?.querySelectorAll("[data-cf-node-id]");
      if (!nodeEls) return;
      nodeEls.forEach((nEl) => {
        const nid = nEl.getAttribute("data-cf-node-id");
        const nRect = nEl.getBoundingClientRect();
        if (!nid || nRect.width === 0) return;
        const ports = nEl.querySelectorAll("[data-cf-port-id]");
        ports.forEach((pEl) => {
          const pid = pEl.getAttribute("data-cf-port-id");
          const pRect = pEl.getBoundingClientRect();
          if (!pid) return;
          const dx = (pRect.left + pRect.width / 2 - nRect.left) / (zoom || 1);
          const dy = (pRect.top + pRect.height / 2 - nRect.top) / (zoom || 1);
          nextOffsets[`${nid}::${pid}`] = { dx, dy };
        });
      });
      if (Object.keys(nextOffsets).length > 0) {
        setPortOffsets(nextOffsets);
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [nodes, zoom, isFullscreen]);

  const computeBounds = useCallback(() => {
    if (!nodes.length) return { minX: 0, minY: 0, maxX: 600, maxY: 360 };
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const n of nodes) {
      const dims = getNodeDimensions(n);
      const nx = Number(n.x || 0);
      const ny = Number(n.y || 0);
      minX = Math.min(minX, nx);
      minY = Math.min(minY, ny);
      maxX = Math.max(maxX, nx + dims.w);
      maxY = Math.max(maxY, ny + dims.h + 26);
    }
    return { minX, minY, maxX, maxY };
  }, [nodes]);

  const handleFitView = useCallback(() => {
    if (!viewportRef.current || !nodes.length) return;
    const rect = viewportRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const b = computeBounds();
    const pad = 44;
    const contentW = Math.max(200, b.maxX - b.minX + pad * 2);
    const contentH = Math.max(150, b.maxY - b.minY + pad * 2);
    const scaleX = rect.width / contentW;
    const scaleY = rect.height / contentH;
    const nextZoom = Math.max(0.35, Math.min(1.08, Math.min(scaleX, scaleY)));
    const centeredX = (rect.width - (b.maxX - b.minX) * nextZoom) / 2 - b.minX * nextZoom;
    const centeredY = (rect.height - (b.maxY - b.minY) * nextZoom) / 2 - b.minY * nextZoom;
    setZoom(nextZoom);
    setPan({ x: centeredX, y: centeredY });
  }, [nodes, computeBounds]);

  const handleFocusActive = useCallback(() => {
    if (!viewportRef.current || !currentNodeId) {
      handleFitView();
      return;
    }
    const target = nodes.find((n) => String(n.id) === currentNodeId);
    if (!target) {
      handleFitView();
      return;
    }
    const rect = viewportRef.current.getBoundingClientRect();
    const dims = getNodeDimensions(target);
    const targetZoom = isFullscreen ? 1.0 : 0.88;
    const cx = Number(target.x || 0) + dims.w / 2;
    const cy = Number(target.y || 0) + dims.h / 2;
    setZoom(targetZoom);
    setPan({
      x: rect.width / 2 - cx * targetZoom,
      y: rect.height / 2 - cy * targetZoom,
    });
  }, [nodes, currentNodeId, isFullscreen, handleFitView]);

  // Auto-fit once per workflow / fullscreen mode
  useEffect(() => {
    const fitKey = `${workflow?.id || ""}:${nodes.length}:${isFullscreen ? "fs" : "inline"}`;
    if (nodes.length > 0 && hasAutoFittedRef.current !== fitKey) {
      hasAutoFittedRef.current = fitKey;
      const t = setTimeout(handleFitView, 40);
      return () => clearTimeout(t);
    }
  }, [workflow?.id, nodes.length, isFullscreen, handleFitView]);

  const getPortCoords = useCallback(
    (nodeId, portId) => {
      const node = nodes.find((n) => String(n.id) === String(nodeId));
      if (!node) return { x: 0, y: 0 };
      const nx = Number(node.x || 0);
      const ny = Number(node.y || 0);
      const measured = portOffsets[`${node.id}::${portId}`];
      if (measured) {
        return { x: nx + measured.dx, y: ny + measured.dy };
      }
      const dims = getNodeDimensions(node);
      if (portId === "input") return { x: nx, y: ny + dims.h / 2 };
      if (portId === "output") return { x: nx + dims.w, y: ny + dims.h / 2 };
      if (node.type === "menu") {
        const ports = getMenuRenderedPorts(node);
        const idx = ports.findIndex((p) => p.id === String(portId));
        if (idx !== -1) {
          const hasBadge = !!node.value;
          return { x: nx + dims.w, y: ny + (57 + (hasBadge ? 24 : 0)) + idx * 34 };
        }
      }
      if (node.type === "timerule") {
        const idx = ["active", "inactive", "holiday"].indexOf(String(portId));
        if (idx !== -1) return { x: nx + dims.w, y: ny + 83 + idx * 34 };
      }
      if (node.type === "compare") {
        const idx = ["true", "false"].indexOf(String(portId));
        if (idx !== -1) return { x: nx + dims.w, y: ny + 68 + idx * 34 };
      }
      if (node.type === "http_request") {
        const idx = ["success", "error"].indexOf(String(portId));
        if (idx !== -1) return { x: nx + dims.w, y: ny + 72 + idx * 34 };
      }
      if (node.type === "outbound_trunk") {
        const tPorts = Array.isArray(node.extra_fields?.trunk_ports) ? node.extra_fields.trunk_ports : [];
        const idx = tPorts.findIndex((p) => p.id === String(portId));
        if (idx !== -1) return { x: nx + dims.w, y: ny + 54 + idx * 34 };
      }
      if (node.type === "user_input") {
        const idx = ["output", "error"].indexOf(String(portId));
        if (idx !== -1) return { x: nx + dims.w, y: ny + 72 + idx * 34 };
      }
      if (node.type === "loop") {
        const idx = ["loop", "completed"].indexOf(String(portId));
        if (idx !== -1) return { x: nx + dims.w, y: ny + 68 + idx * 34 };
      }
      return { x: nx + dims.w, y: ny + dims.h / 2 };
    },
    [nodes, portOffsets]
  );

  // Match a connection against traversed_edges (exact fromNode + fromPort + toNode, with port fallback)
  const matchTraversedEdge = useCallback(
    (conn) => {
      const fn = String(conn.fromNode || "");
      const tn = String(conn.toNode || "");
      const fp = String(conn.fromPort || "output");
      let foundIdx = -1;
      for (let i = 0; i < traversedEdges.length; i++) {
        const te = traversedEdges[i];
        if (String(te.from_node) === fn && String(te.to_node) === tn) {
          const tfp = String(te.from_port || "output");
          if (tfp === fp || (fp === "output" && !te.from_port)) {
            foundIdx = i;
          }
        }
      }
      if (foundIdx !== -1) {
        return { matched: true, edge: traversedEdges[foundIdx], isLatest: foundIdx === traversedEdges.length - 1 };
      }
      return { matched: false, edge: null, isLatest: false };
    },
    [traversedEdges]
  );

  const traversedPortSet = useMemo(() => {
    const s = new Set();
    for (const te of traversedEdges) {
      s.add(`${te.from_node}::${te.from_port || "output"}`);
    }
    return s;
  }, [traversedEdges]);

  const handleMouseDown = (e) => {
    if (e.button !== 0) return;
    setIsPanning(true);
    panStartRef.current = { x: e.clientX, y: e.clientY, origX: pan.x, origY: pan.y };
  };

  const handleMouseMove = (e) => {
    if (!isPanning) return;
    const dx = e.clientX - panStartRef.current.x;
    const dy = e.clientY - panStartRef.current.y;
    setPan({ x: panStartRef.current.origX + dx, y: panStartRef.current.origY + dy });
  };

  const handleMouseUp = () => setIsPanning(false);

  const handleWheel = (e) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.08 : 0.08;
    setZoom((z) => Math.max(0.3, Math.min(1.6, Math.round((z + delta) * 100) / 100)));
  };

  const activeStatusBadgeText = STATUS_LABELS[currentStatus] || currentStatus;
  const isAbandoned = currentStatus === "abandoned" || currentStatus === "missed" || currentStatus === "error";

  return (
    <div className={`flex flex-col rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950 overflow-hidden ${isFullscreen || fillHeight ? "h-full flex-1 min-h-0" : ""}`}>
      {/* Top Toolbar */}
      <div className="px-3.5 py-2 border-b border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 flex items-center justify-between gap-2 flex-wrap shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider ${
            isLive
              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
              : "bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-300/60 dark:border-slate-700"
          }`}>
            {isLive ? <Radio size={11} className="animate-pulse" /> : <CheckCircle2 size={11} />}
            {isLive ? "Canlı Akış" : "Geçmiş Akış İzi"}
          </span>
          <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100 truncate">
            {workflow?.name || trace?.workflow_name || "Arama Akışı"}
          </span>
          {trace?.reconstructed && (
            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
              IVR İzinden Oluşturuldu
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.3, Math.round((z - 0.12) * 100) / 100))}
            title="Uzaklaştır"
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-pointer"
          >
            <ZoomOut size={13} />
          </button>
          <span className="text-[10px] font-mono font-bold text-slate-500 w-9 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.6, Math.round((z + 0.12) * 100) / 100))}
            title="Yakınlaştır"
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-pointer"
          >
            <ZoomIn size={13} />
          </button>
          <button
            type="button"
            onClick={handleFitView}
            title="Tüm Akışı Sığdır"
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-pointer"
          >
            <RotateCcw size={13} />
          </button>
          {currentNodeId && (
            <button
              type="button"
              onClick={handleFocusActive}
              title={isLive ? "Aktif Adıma Odaklan" : "Son Adıma Odaklan"}
              className={`px-2 py-1 rounded-lg text-[10px] font-extrabold flex items-center gap-1 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 ${text}`}
            >
              <Crosshair size={12} />
              <span className="hidden sm:inline">{isLive ? "Aktif Adım" : "Son Adım"}</span>
            </button>
          )}
          {onToggleFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              title={isFullscreen ? "Tam Ekrandan Çık" : "Tam Ekran İncele"}
              className={`ml-1 px-2 py-1 rounded-lg text-[10px] font-extrabold text-white flex items-center gap-1 cursor-pointer ${bg}`}
            >
              {isFullscreen ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
              <span>{isFullscreen ? "Küçült" : "Tam Ekran"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Dotted Interactive Viewport */}
      <div
        ref={viewportRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
        className={`relative w-full ${isFullscreen || fillHeight ? "flex-1 min-h-0" : heightClass} overflow-hidden select-none ${
          isPanning ? "cursor-grabbing" : "cursor-grab"
        }`}
        style={{
          backgroundImage:
            "radial-gradient(rgba(148,163,184,0.32) 1px, transparent 1px)",
          backgroundSize: "18px 18px",
        }}
      >
        <div
          ref={contentRef}
          className="absolute top-0 left-0 origin-top-left"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            width: 2600,
            height: 2000,
          }}
        >
          {/* SVG Bezier Edges */}
          <svg className="absolute top-0 left-0 w-[2600px] h-[2000px] pointer-events-none z-0 overflow-visible">
            <defs>
              <filter id="cf-glow-emerald" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="2.2" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            {connections.map((c) => {
              const start = getPortCoords(c.fromNode, c.fromPort || "output");
              const end = getPortCoords(c.toNode, c.toPort || "input");
              const dx = Math.max(40, Math.abs(end.x - start.x) * 0.5);
              const pathData = `M ${start.x} ${start.y} C ${start.x + dx} ${start.y}, ${end.x - dx} ${end.y}, ${end.x} ${end.y}`;
              const { matched, isLatest } = matchTraversedEdge(c);
              const isActiveEdge = matched && isLive && (isLatest || String(c.toNode) === currentNodeId);

              return (
                <g key={c.id || `${c.fromNode}-${c.fromPort}-${c.toNode}`}>
                  <path
                    d={pathData}
                    fill="none"
                    stroke={matched ? "#10b981" : "#94a3b8"}
                    strokeOpacity={matched ? 0.95 : 0.35}
                    strokeWidth={matched ? 3.4 : 2}
                    strokeDasharray={isActiveEdge ? "7 4" : undefined}
                    filter={matched ? "url(#cf-glow-emerald)" : undefined}
                  />
                  {isActiveEdge && (
                    <circle r="5" fill="#10b981" stroke="#ffffff" strokeWidth="1.5">
                      <animateMotion dur="1.35s" repeatCount="indefinite" path={pathData} />
                    </circle>
                  )}
                </g>
              );
            })}
          </svg>

          {/* Nodes Layer */}
          <div className="absolute top-0 left-0 w-[2600px] h-[2000px] pointer-events-none z-10">
            {nodes.map((node) => {
              const nid = String(node.id || "");
              const isCurrent = nid === currentNodeId;
              const isVisited = visitedSet.has(nid);
              const ev = nodeEvents[nid] || {};
              const dims = getNodeDimensions(node);
              const hdr = getHeaderStyle(node.type, node);
              const IconComp = hdr.icon;

              const cardRing = isCurrent
                ? isLive
                  ? "ring-4 ring-rose-500/35 border-rose-500 shadow-lg shadow-rose-500/20"
                  : isAbandoned
                    ? "ring-4 ring-amber-500/35 border-amber-500 shadow-lg shadow-amber-500/15"
                    : "ring-4 ring-emerald-500/35 border-emerald-500 shadow-lg shadow-emerald-500/15"
                : isVisited
                  ? "ring-2 ring-emerald-500/60 border-emerald-500/90 shadow-md shadow-emerald-500/10"
                  : "border-slate-200/90 dark:border-slate-800 opacity-45";

              return (
                <div
                  key={nid}
                  data-cf-node-id={nid}
                  style={{
                    left: Number(node.x || 0),
                    top: Number(node.y || 0),
                    width: dims.w,
                  }}
                  className={`absolute rounded-2xl bg-white dark:bg-slate-900 border-2 transition-all pointer-events-auto ${cardRing}`}
                >
                  {/* Top-Right Status Pill */}
                  {isCurrent && (
                    <div
                      className={`absolute -top-3 right-2 z-30 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider text-white shadow-md ${
                        isLive
                          ? "bg-rose-600 animate-pulse"
                          : isAbandoned
                            ? "bg-amber-600"
                            : "bg-emerald-600"
                      }`}
                    >
                      {isLive ? (
                        <Radio size={9} />
                      ) : isAbandoned ? (
                        <AlertTriangle size={9} />
                      ) : (
                        <CheckCircle2 size={9} />
                      )}
                      <span>{isLive ? "CANLI" : isAbandoned ? activeStatusBadgeText : "SON ADIM"}</span>
                    </div>
                  )}
                  {!isCurrent && isVisited && (
                    <div className="absolute -top-2.5 right-2 z-30 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-black shadow-sm">
                      <CheckCircle2 size={9} />
                      {ev.duration_sec > 0 ? <span>{ev.duration_sec}s</span> : <span>GEÇTİ</span>}
                    </div>
                  )}

                  {/* Left Input Port */}
                  {node.type !== "start" && node.type !== "outbound_caller" && (
                    <div
                      data-cf-port-id="input"
                      className={`absolute -left-[6px] top-1/2 -translate-y-1/2 w-3 h-3 rounded-full border-2 border-white dark:border-slate-900 z-20 ${
                        isVisited || isCurrent ? "bg-emerald-500 scale-110" : "bg-rose-500"
                      }`}
                    />
                  )}

                  {/* Card Header */}
                  <div className={`${hdr.bg} text-white px-3 py-1.5 rounded-t-[13px] flex items-center gap-1.5`}>
                    <IconComp size={12} className="shrink-0" />
                    <span className="text-[11px] font-extrabold truncate">
                      {node.title || hdr.label}
                    </span>
                  </div>

                  {/* Card Body */}
                  <div className="p-2.5 space-y-1.5 relative">
                    {node.type === "start" && (
                      <div className="text-center py-1 px-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-800/50 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                        Çağrı Giriş Noktası
                      </div>
                    )}

                    {node.type === "menu" && (
                      <div className="flex flex-col gap-1 w-full">
                        {node.value && (
                          <div className="text-[8px] font-bold text-sky-700 dark:text-sky-300 bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/60 dark:border-sky-800/40 rounded px-1.5 py-0.5 text-center truncate italic">
                            {node.extra_fields?.announcement_type === "tts" ? "TTS" : "Ses"} • Hata:{" "}
                            {node.extra_fields?.max_retries || 3}x
                          </div>
                        )}
                        {getMenuRenderedPorts(node).map((mp) => {
                          const portHit = traversedPortSet.has(`${nid}::${mp.id}`);
                          return (
                            <div
                              key={mp.id}
                              className={`h-[30px] flex items-center justify-end pr-2.5 pl-2 border rounded-lg relative ${
                                portHit
                                  ? "bg-emerald-500/15 border-emerald-500 text-emerald-800 dark:text-emerald-200 font-black"
                                  : "bg-slate-50/80 dark:bg-slate-950/40 border-slate-200/70 dark:border-slate-800 text-slate-600 dark:text-slate-400"
                              }`}
                            >
                              {portHit && (
                                <CheckCircle2 size={10} className="mr-auto text-emerald-600 shrink-0" />
                              )}
                              <span className="font-mono text-[10px] truncate">{mp.label}</span>
                              <div
                                data-cf-port-id={mp.id}
                                className={`absolute -right-[11px] top-1/2 -translate-y-1/2 w-3 h-3 rounded-full border-2 border-white dark:border-slate-900 z-20 ${
                                  portHit ? "bg-emerald-500 scale-125" : "bg-emerald-600/70"
                                }`}
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {node.type === "timerule" && (
                      <div className="flex flex-col gap-1">
                        {[
                          { id: "active", label: "Mesai İçi" },
                          { id: "inactive", label: "Mesai Dışı" },
                          { id: "holiday", label: "Resmi Tatil" },
                        ].map((opt) => {
                          const portHit = traversedPortSet.has(`${nid}::${opt.id}`);
                          return (
                            <div
                              key={opt.id}
                              className={`h-[30px] flex items-center justify-end pr-2.5 pl-2 border rounded-lg relative ${
                                portHit
                                  ? "bg-emerald-500/15 border-emerald-500 text-emerald-800 dark:text-emerald-200 font-black"
                                  : "bg-slate-50/80 dark:bg-slate-950/40 border-slate-200/70 dark:border-slate-800 text-slate-600 dark:text-slate-400"
                              }`}
                            >
                              {portHit && <CheckCircle2 size={10} className="mr-auto text-emerald-600" />}
                              <span className="text-[9px] font-bold">{opt.label}</span>
                              <div
                                data-cf-port-id={opt.id}
                                className={`absolute -right-[11px] top-1/2 -translate-y-1/2 w-3 h-3 rounded-full border-2 border-white dark:border-slate-900 z-20 ${
                                  portHit ? "bg-emerald-500 scale-125" : "bg-amber-500"
                                }`}
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {node.type === "compare" && (
                      <div className="flex flex-col gap-1">
                        {[
                          { id: "true", label: "Doğru" },
                          { id: "false", label: "Yanlış" },
                        ].map((opt) => {
                          const portHit = traversedPortSet.has(`${nid}::${opt.id}`);
                          return (
                            <div
                              key={opt.id}
                              className={`h-[30px] flex items-center justify-end pr-2.5 pl-2 border rounded-lg relative ${
                                portHit
                                  ? "bg-emerald-500/15 border-emerald-500 text-emerald-800 dark:text-emerald-200 font-black"
                                  : "bg-slate-50/80 dark:bg-slate-950/40 border-slate-200/70 dark:border-slate-800 text-slate-600 dark:text-slate-400"
                              }`}
                            >
                              <span className="text-[9px] font-bold">{opt.label}</span>
                              <div
                                data-cf-port-id={opt.id}
                                className={`absolute -right-[11px] top-1/2 -translate-y-1/2 w-3 h-3 rounded-full border-2 border-white dark:border-slate-900 z-20 ${
                                  portHit ? "bg-emerald-500 scale-125" : "bg-indigo-500"
                                }`}
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {node.type === "http_request" && (
                      <div className="flex flex-col gap-1">
                        {[
                          { id: "success", label: "Başarılı" },
                          { id: "error", label: "Hata / Yok" },
                        ].map((opt) => {
                          const portHit = traversedPortSet.has(`${nid}::${opt.id}`);
                          return (
                            <div
                              key={opt.id}
                              className={`h-[30px] flex items-center justify-end pr-2.5 pl-2 border rounded-lg relative ${
                                portHit
                                  ? "bg-emerald-500/15 border-emerald-500 text-emerald-800 dark:text-emerald-200 font-black"
                                  : "bg-slate-50/80 dark:bg-slate-950/40 border-slate-200/70 dark:border-slate-800 text-slate-600 dark:text-slate-400"
                              }`}
                            >
                              <span className="text-[9px] font-bold">{opt.label}</span>
                              <div
                                data-cf-port-id={opt.id}
                                className={`absolute -right-[11px] top-1/2 -translate-y-1/2 w-3 h-3 rounded-full border-2 border-white dark:border-slate-900 z-20 ${
                                  portHit ? "bg-emerald-500 scale-125" : opt.id === "error" ? "bg-rose-500" : "bg-emerald-500"
                                }`}
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {node.type === "user_input" && (
                      <div className="flex flex-col gap-1">
                        {[
                          { id: "output", label: "Tuşlandı" },
                          { id: "error", label: "Hata / Limit" },
                        ].map((opt) => {
                          const portHit = traversedPortSet.has(`${nid}::${opt.id}`);
                          return (
                            <div
                              key={opt.id}
                              className={`h-[30px] flex items-center justify-end pr-2.5 pl-2 border rounded-lg relative ${
                                portHit
                                  ? "bg-emerald-500/15 border-emerald-500 text-emerald-800 dark:text-emerald-200 font-black"
                                  : "bg-slate-50/80 dark:bg-slate-950/40 border-slate-200/70 dark:border-slate-800 text-slate-600 dark:text-slate-400"
                              }`}
                            >
                              <span className="text-[9px] font-bold">{opt.label}</span>
                              <div
                                data-cf-port-id={opt.id}
                                className={`absolute -right-[11px] top-1/2 -translate-y-1/2 w-3 h-3 rounded-full border-2 border-white dark:border-slate-900 z-20 ${
                                  portHit ? "bg-emerald-500 scale-125" : opt.id === "error" ? "bg-rose-500" : "bg-cyan-500"
                                }`}
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {node.type === "loop" && (
                      <div className="flex flex-col gap-1">
                        {[
                          { id: "loop", label: "Tekrarla" },
                          { id: "completed", label: "Limit Doldu" },
                        ].map((opt) => {
                          const portHit = traversedPortSet.has(`${nid}::${opt.id}`);
                          return (
                            <div
                              key={opt.id}
                              className={`h-[30px] flex items-center justify-end pr-2.5 pl-2 border rounded-lg relative ${
                                portHit
                                  ? "bg-emerald-500/15 border-emerald-500 text-emerald-800 dark:text-emerald-200 font-black"
                                  : "bg-slate-50/80 dark:bg-slate-950/40 border-slate-200/70 dark:border-slate-800 text-slate-600 dark:text-slate-400"
                              }`}
                            >
                              <span className="text-[9px] font-bold">{opt.label}</span>
                              <div
                                data-cf-port-id={opt.id}
                                className={`absolute -right-[11px] top-1/2 -translate-y-1/2 w-3 h-3 rounded-full border-2 border-white dark:border-slate-900 z-20 ${
                                  portHit ? "bg-emerald-500 scale-125" : "bg-orange-500"
                                }`}
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {node.type === "transfer" && (
                      <div className="text-[10px] font-extrabold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800 rounded-lg px-2 py-1.5 truncate">
                        ➔ {formatTransferSummary(node)}
                      </div>
                    )}

                    {node.type === "ai_agent" && (
                      <div className="text-[10px] font-extrabold text-emerald-800 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/50 rounded-lg px-2 py-1.5 flex items-center gap-1.5 truncate">
                        <Bot size={12} className="shrink-0" />
                        <span className="truncate">{node.extra_fields?.agent_name || node.value || "AI Temsilci"}</span>
                      </div>
                    )}

                    {node.type === "outbound_caller" && (
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200/70 dark:border-sky-800/50">
                          <span className="text-[10px] font-extrabold text-sky-900 dark:text-sky-100 truncate">
                            {node.value || "Abone"}
                          </span>
                          {node.extra_fields?.extension && (
                            <span className="text-[9px] font-mono font-black px-1.5 py-0.5 rounded bg-sky-600 text-white shrink-0">
                              {node.extra_fields.extension}
                            </span>
                          )}
                        </div>
                        {node.extra_fields?.device_label && (
                          <div
                            className="text-[8.5px] font-bold text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 rounded px-1.5 py-0.5 truncate"
                            title={node.extra_fields.device_label}
                          >
                            Cihaz: {node.extra_fields.device_label}
                          </div>
                        )}
                      </div>
                    )}

                    {node.type === "outbound_route" && (
                      <div className="flex flex-col gap-1">
                        <div className="text-[10px] font-extrabold text-indigo-900 dark:text-indigo-100 bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200/70 dark:border-indigo-800/50 rounded-lg px-2 py-1 truncate">
                          {node.value || "Varsayılan Çıkış"}
                        </div>
                        {node.extra_fields?.pattern && (
                          <div className="text-[8.5px] font-mono font-bold text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 rounded px-1.5 py-0.5 truncate">
                            Kalıp: {node.extra_fields.pattern}
                          </div>
                        )}
                        {node.extra_fields?.transform && (
                          <div className="text-[8.5px] font-mono font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/40 rounded px-1.5 py-0.5 truncate">
                            {node.extra_fields.transform}
                          </div>
                        )}
                        {node.extra_fields?.caller_id && (
                          <div className="text-[8.5px] font-mono font-bold text-slate-500 dark:text-slate-400 px-1 truncate">
                            Çıkış CID: {node.extra_fields.caller_id}
                          </div>
                        )}
                      </div>
                    )}

                    {node.type === "outbound_trunk" && (
                      <div className="flex flex-col gap-1">
                        {Array.isArray(node.extra_fields?.trunk_ports) && node.extra_fields.trunk_ports.length > 1 ? (
                          node.extra_fields.trunk_ports.map((tp, idxTp) => {
                            const portHit = traversedPortSet.has(`${nid}::${tp.id}`) || tp.is_selected;
                            return (
                              <div
                                key={tp.id}
                                className={`h-[30px] flex items-center justify-between gap-1 pr-2.5 pl-2 border rounded-lg relative ${
                                  portHit
                                    ? "bg-emerald-500/15 border-emerald-500 text-emerald-800 dark:text-emerald-200 font-black"
                                    : "bg-slate-50/80 dark:bg-slate-950/40 border-slate-200/70 dark:border-slate-800 text-slate-500 dark:text-slate-400"
                                }`}
                              >
                                <span className="inline-flex items-center gap-1 min-w-0 truncate text-[9px]">
                                  {portHit ? (
                                    <CheckCircle2 size={10} className="text-emerald-600 shrink-0" />
                                  ) : (
                                    <span className="text-[8px] font-mono opacity-60 shrink-0">#{idxTp + 1}</span>
                                  )}
                                  <span className="truncate">{tp.label}</span>
                                </span>
                                <div
                                  data-cf-port-id={tp.id}
                                  className={`absolute -right-[11px] top-1/2 -translate-y-1/2 w-3 h-3 rounded-full border-2 border-white dark:border-slate-900 z-20 ${
                                    portHit ? "bg-emerald-500 scale-125" : "bg-slate-400/60"
                                  }`}
                                />
                              </div>
                            );
                          })
                        ) : (
                          <>
                            <div className="text-[10px] font-extrabold text-teal-900 dark:text-teal-100 bg-teal-50/80 dark:bg-teal-950/40 border border-teal-200/70 dark:border-teal-800/50 rounded-lg px-2 py-1 truncate">
                              {node.value || "SIP Trunk"}
                            </div>
                            {node.extra_fields?.did_number && node.extra_fields.did_number !== node.value && (
                              <div className="text-[8.5px] font-mono font-bold text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 rounded px-1.5 py-0.5 truncate">
                                Hat: {node.extra_fields.did_number}
                              </div>
                            )}
                            {node.extra_fields?.vlan_ip && (
                              <div className="text-[8.5px] font-mono font-bold text-teal-700 dark:text-teal-300 px-1 truncate">
                                VLAN IP: {node.extra_fields.vlan_ip}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}

                    {node.type === "outbound_target" && (
                      <div className="flex flex-col gap-1">
                        <div className="text-[10px] font-mono font-extrabold text-slate-800 dark:text-slate-100 bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 rounded-lg px-2 py-1 truncate">
                          {node.value || "Hedef"}
                        </div>
                        <div className="flex items-center gap-1 flex-wrap">
                          {Number(node.extra_fields?.ring_sec || 0) > 0 && (
                            <span className="text-[8.5px] font-bold px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/50">
                              Çalma: {node.extra_fields.ring_sec}sn
                            </span>
                          )}
                          {node.extra_fields?.answered ? (
                            <span className="text-[8.5px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/50">
                              Yanıtlandı
                            </span>
                          ) : (
                            <span className="text-[8.5px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                              {isLive ? "Çaldırılıyor" : "Yanıt Yok"}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {node.type === "outbound_result" && (
                      <div className="flex flex-col gap-1">
                        <div
                          className={`text-[10px] font-extrabold rounded-lg px-2 py-1 text-center truncate border ${
                            node.extra_fields?.answered
                              ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border-emerald-200/70 dark:border-emerald-800/50"
                              : "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-200 border-rose-200/70 dark:border-rose-800/50"
                          }`}
                        >
                          {node.value || "Tamamlandı"}
                        </div>
                        {node.extra_fields?.ended_by && (
                          <div className="text-[8.5px] font-bold text-slate-500 dark:text-slate-400 px-1 truncate text-center">
                            Kapatan: {node.extra_fields.ended_by}
                          </div>
                        )}
                      </div>
                    )}

                    {![
                      "start",
                      "menu",
                      "timerule",
                      "compare",
                      "http_request",
                      "user_input",
                      "loop",
                      "transfer",
                      "ai_agent",
                      "outbound_caller",
                      "outbound_route",
                      "outbound_trunk",
                      "outbound_target",
                      "outbound_result",
                    ].includes(node.type) && (
                      <div className="text-[10px] font-bold text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800 rounded-lg px-2 py-1 truncate">
                        {node.value || hdr.label}
                      </div>
                    )}

                    {/* Current Node Live / Final Detail Footer */}
                    {isCurrent && node.type !== "outbound_result" && (currentDetail || activeStatusBadgeText) && (
                      <div
                        className={`mt-1 px-2 py-1 rounded-lg text-[9px] font-extrabold flex items-center gap-1 truncate ${
                          isLive
                            ? "bg-rose-500/15 text-rose-700 dark:text-rose-200 border border-rose-500/30"
                            : isAbandoned
                              ? "bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-500/30"
                              : "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 border border-emerald-500/30"
                        }`}
                        title={currentDetail || activeStatusBadgeText}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${isLive ? "bg-rose-500 animate-ping" : isAbandoned ? "bg-amber-500" : "bg-emerald-500"}`} />
                        <span className="truncate">{currentDetail || activeStatusBadgeText}</span>
                      </div>
                    )}
                  </div>

                  {/* Single Right Output Port for single-output nodes */}
                  {(
                    [
                      "start",
                      "play",
                      "announcement",
                      "tts",
                      "whatsapp_notify",
                      "setvalue",
                      "transfer",
                      "ai_agent",
                      "stargate_in",
                      "stargate_out",
                      "outbound_caller",
                      "outbound_route",
                      "outbound_target",
                    ].includes(node.type) ||
                    (node.type === "outbound_trunk" &&
                      !(Array.isArray(node.extra_fields?.trunk_ports) && node.extra_fields.trunk_ports.length > 1))
                  ) && (
                    <div
                      data-cf-port-id="output"
                      className={`absolute -right-[6px] top-1/2 -translate-y-1/2 w-3 h-3 rounded-full border-2 border-white dark:border-slate-900 z-20 ${
                        traversedPortSet.has(`${nid}::output`) ? "bg-emerald-500 scale-125" : "bg-emerald-600/70"
                      }`}
                    />
                  )}
                </div>
              );
            })}
          </div>

          {/* Top Edge Pill Labels Overlay (always above node borders, never clipped) */}
          <svg className="absolute top-0 left-0 w-[2600px] h-[2000px] pointer-events-none z-20 overflow-visible">
            {connections.map((c) => {
              const { matched, edge } = matchTraversedEdge(c);
              if (!matched || !edge?.label) return null;
              const start = getPortCoords(c.fromNode, c.fromPort || "output");
              const end = getPortCoords(c.toNode, c.toPort || "input");
              const midX = (start.x + end.x) / 2;
              const midY = (start.y + end.y) / 2;
              const displayLbl = edge.label.length > 20 ? `${edge.label.slice(0, 19)}…` : edge.label;
              const pillW = Math.max(54, displayLbl.length * 6.3 + 16);
              return (
                <g key={`lbl-${c.id || `${c.fromNode}-${c.fromPort}-${c.toNode}`}`} transform={`translate(${midX}, ${midY - 14})`}>
                  <rect
                    x={-pillW / 2}
                    y={-10}
                    width={pillW}
                    height={20}
                    rx={7}
                    fill="#059669"
                    stroke="#ffffff"
                    strokeWidth="1.5"
                  />
                  <text
                    textAnchor="middle"
                    dy="3.5"
                    fill="#ffffff"
                    fontSize="9.5"
                    fontWeight="800"
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    {displayLbl}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Legend Footer */}
      <div className="px-3.5 py-2 border-t border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 flex items-center justify-between gap-3 flex-wrap text-[10px] font-bold text-slate-500 dark:text-slate-400 shrink-0">
        <div className="flex items-center gap-3.5 flex-wrap">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            Geçilen Adım ({visitedSet.size})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className={`w-2.5 h-2.5 rounded-full ${isLive ? "bg-rose-500 animate-pulse" : isAbandoned ? "bg-amber-500" : "bg-emerald-600"}`} />
            {isLive ? "Şu An Bulunduğu Adım" : "Çağrının Son Adımı"}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-5 h-0.5 bg-emerald-500 rounded-full" />
            Geçilen Bağlantı ({traversedEdges.length})
          </span>
        </div>
        <span className="text-[9px] text-slate-400 hidden sm:inline">
          Sürükle: Kaydır • Tekerlek: Yakınlaştır
        </span>
      </div>
    </div>
  );
}

export default function LiveCallFlowCanvas({
  workflow,
  trace,
  isLive = true,
  heightClass = "h-[360px]",
  fillHeight = false,
}) {
  const [fullscreen, setFullscreen] = useState(false);

  if (!workflow || !Array.isArray(workflow.nodes) || workflow.nodes.length === 0) {
    return null;
  }

  return (
    <>
      <CanvasInner
        workflow={workflow}
        trace={trace}
        isLive={isLive}
        heightClass={heightClass}
        fillHeight={fillHeight}
        isFullscreen={false}
        onToggleFullscreen={() => setFullscreen(true)}
      />

      {fullscreen && (
        <div
          className="fixed inset-0 z-[260] bg-slate-950/80 backdrop-blur-sm p-4 sm:p-6 flex items-center justify-center"
          onClick={() => setFullscreen(false)}
        >
          <div
            className="w-full h-full max-w-7xl max-h-[92vh] relative flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <CanvasInner
              workflow={workflow}
              trace={trace}
              isLive={isLive}
              isFullscreen={true}
              onToggleFullscreen={() => setFullscreen(false)}
            />
            <button
              type="button"
              onClick={() => setFullscreen(false)}
              title="Kapat (ESC)"
              className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
