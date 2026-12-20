import React, { useEffect, useRef, useState } from "react";

export const VALID_UI_MOTION_MODES = ["fluid", "minimal", "off"];

export function normalizeUiMotionMode(raw) {
  if (typeof raw === "string" && VALID_UI_MOTION_MODES.includes(raw)) {
    return raw;
  }
  return "fluid";
}

export function getEffectiveMotionMode(preferredMode = "fluid") {
  const mode = normalizeUiMotionMode(preferredMode);
  if (typeof window === "undefined") return mode;
  if (mode === "off") return "off";
  try {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return "off";
    }
  } catch (e) {}
  return mode;
}

export function applyDocumentMotionMode(mode) {
  if (typeof document === "undefined") return;
  const normalized = normalizeUiMotionMode(mode);
  document.documentElement.setAttribute("data-ui-motion", normalized);
  try {
    localStorage.setItem("aida_ui_motion_mode", normalized);
  } catch (e) {}
}

export function readDocumentMotionMode() {
  if (typeof document === "undefined") return "fluid";
  const attr = document.documentElement.getAttribute("data-ui-motion");
  if (attr && VALID_UI_MOTION_MODES.includes(attr)) {
    return attr;
  }
  try {
    const saved = localStorage.getItem("aida_ui_motion_mode");
    if (saved && VALID_UI_MOTION_MODES.includes(saved)) {
      return saved;
    }
  } catch (e) {}
  return "fluid";
}

/**
 * Runs an element-scoped View Transition on a container subtree when supported,
 * keeping fixed headers, WebRTC banners, and [popover] elements interactive on top.
 */
export function runStageViewTransition(stageEl, updateDOM, motionMode = "fluid") {
  const effective = getEffectiveMotionMode(motionMode);
  if (
    effective !== "fluid" ||
    typeof Element === "undefined" ||
    !stageEl ||
    !("startViewTransition" in Element.prototype)
  ) {
    updateDOM();
    return;
  }

  try {
    const transition = stageEl.startViewTransition(() => {
      updateDOM();
    });
    if (transition && transition.ready && typeof transition.ready.catch === "function") {
      transition.ready.catch(() => {});
    }
  } catch (e) {
    updateDOM();
  }
}

let cachedSupportsSiblingIndex = null;
function supportsCssSiblingIndex() {
  if (cachedSupportsSiblingIndex !== null) return cachedSupportsSiblingIndex;
  if (typeof window === "undefined" || !window.CSS || typeof window.CSS.supports !== "function") {
    cachedSupportsSiblingIndex = false;
    return false;
  }
  try {
    cachedSupportsSiblingIndex = window.CSS.supports("animation-delay: calc(sibling-index() * 0.1s)");
  } catch (e) {
    cachedSupportsSiblingIndex = false;
  }
  return cachedSupportsSiblingIndex;
}

/**
 * Automatically decorates newly revealed screen content (KPI grids, cards, tables,
 * and progress/chart bars) with GPU-composited staggered entry animations.
 */
export function decorateStageSubtreeForMotion(rootEl) {
  if (!rootEl || typeof window === "undefined") return;
  const effective = getEffectiveMotionMode(readDocumentMotionMode());
  if (effective === "off") return;

  const needsSiblingIndexVar = !supportsCssSiblingIndex();

  try {
    // 1. Decorate top-level vertical section stacks so header -> KPIs -> charts -> tables cascade gently
    const sectionStacks = rootEl.querySelectorAll(
      ":scope > .space-y-4, :scope > .space-y-5, :scope > .space-y-6, :scope > .flex-col.gap-5, :scope > .flex-col.gap-6"
    );
    sectionStacks.forEach((stack, sIdx) => {
      if (sIdx > 3) return;
      if (stack.closest("[popover], [role='dialog'], .aida-no-stagger")) return;
      const children = Array.from(stack.children).filter(
        (ch) => ch.nodeType === 1 && !ch.classList.contains("fixed")
      );
      if (children.length < 2 || children.length > 10) return;
      stack.classList.add("aida-stagger-sections");
      if (needsSiblingIndexVar) {
        children.forEach((child, idx) => {
          child.style.setProperty("--sibling-index", String(Math.min(idx + 1, 8)));
        });
      }
    });

    // 2. Decorate multi-card grids for staggered cascade
    const grids = rootEl.querySelectorAll(".grid");
    grids.forEach((grid, gIdx) => {
      if (gIdx > 8) return; // Cap per screen for zero overhead
      if (grid.closest("[popover], [role='dialog'], .aida-no-stagger")) return;
      const children = Array.from(grid.children).filter(
        (ch) => ch.nodeType === 1 && !ch.classList.contains("fixed")
      );
      if (children.length < 2 || children.length > 16) return;
      grid.classList.add("aida-stagger-grid");
      if (needsSiblingIndexVar) {
        children.forEach((child, idx) => {
          child.style.setProperty("--sibling-index", String(Math.min(idx + 1, 10)));
        });
      }
    });

    // 2. Decorate horizontal percentage fill bars inside progress tracks
    const widthBars = rootEl.querySelectorAll('div[style*="width"]');
    widthBars.forEach((bar, bIdx) => {
      if (bIdx > 40) return;
      if (bar.dataset.aidaBarAnimated === "1") return;
      const parent = bar.parentElement;
      if (!parent) return;
      const pCls = typeof parent.className === "string" ? parent.className : "";
      const bCls = typeof bar.className === "string" ? bar.className : "";
      const looksLikeTrack =
        (pCls.includes("overflow-hidden") && (pCls.includes("rounded-full") || pCls.includes("h-1") || pCls.includes("h-2") || pCls.includes("h-3") || pCls.includes("h-4") || pCls.includes("h-5") || pCls.includes("h-6"))) ||
        bCls.includes("bg-gradient-to-r");
      if (looksLikeTrack && !bCls.includes("aida-chart-bar-x")) {
        bar.dataset.aidaBarAnimated = "1";
        bar.classList.add("aida-chart-bar-x");
      }
    });

    // 3. Decorate vertical column chart bars (height percentage bars)
    const heightBars = rootEl.querySelectorAll('div[style*="height"]');
    heightBars.forEach((bar, hIdx) => {
      if (hIdx > 48) return;
      if (bar.dataset.aidaBarAnimated === "1") return;
      const inlineH = bar.style?.height || "";
      if (!inlineH.endsWith("%")) return;
      const bCls = typeof bar.className === "string" ? bar.className : "";
      if (
        (bCls.includes("rounded-t") || bCls.includes("bg-primary") || bCls.includes("bg-emerald") || bCls.includes("bg-indigo") || bCls.includes("bg-purple") || bCls.includes("bg-rose") || bCls.includes("bg-amber") || bCls.includes("bg-blue")) &&
        !bCls.includes("aida-chart-bar-y")
      ) {
        bar.dataset.aidaBarAnimated = "1";
        bar.classList.add("aida-chart-bar-y");
      }
    });
  } catch (e) {}
}

/**
 * React hook that triggers smooth GPU reveal & child stagger whenever `triggerKey` changes
 * (including lazy-loaded panels arriving asynchronously via next/dynamic or API fetches).
 */
export function useStageRevealObserver(containerRef, triggerKey) {
  const prevTriggerKeyRef = useRef(null);

  useEffect(() => {
    const el = containerRef?.current;
    if (!el || typeof window === "undefined") return;

    const prevKey = prevTriggerKeyRef.current;
    if (prevKey === triggerKey) {
      return;
    }
    prevTriggerKeyRef.current = triggerKey;

    const mode = getEffectiveMotionMode(readDocumentMotionMode());
    if (mode === "off") {
      el.setAttribute("data-aida-stage-settled", "true");
      return;
    }

    // Detect data-ready transitions on the SAME already-visible panel (e.g. "pano-table-loading" -> "pano-table-ready"
    // or "report-main-false" -> "report-main-true") so we NEVER blank and re-open the entire screen a second time.
    const stripLoadSuffix = (k) =>
      String(k || "")
        .replace(/-(loading|ready|true|false)$/i, "");
    const isDataArrivalOnSameView =
      prevKey !== null &&
      stripLoadSuffix(prevKey) === stripLoadSuffix(triggerKey) &&
      /-(loading|false)$/i.test(String(prevKey)) &&
      /-(ready|true)$/i.test(String(triggerKey));

    // If this element is nested inside an outer `.aida-stage-active` container that already animates tab entry,
    // skip a duplicate full-container opacity/transform fade on initial mount so the screen doesn't animate twice.
    const isNestedInsideActiveStage =
      prevKey === null &&
      !el.classList.contains("aida-stage-active") &&
      Boolean(el.parentElement?.closest(".aida-stage-active"));

    el.removeAttribute("data-aida-stage-settled");

    // Deterministically run Web Animations API stage glide on the compositor (leaves no resting transform)
    let stageAnim = null;
    if (!isDataArrivalOnSameView && !isNestedInsideActiveStage && typeof el.animate === "function") {
      try {
        const isMinimal = mode === "minimal";
        stageAnim = el.animate(
          isMinimal
            ? [{ opacity: 0 }, { opacity: 1 }]
            : [
                { opacity: 0, transform: "translate3d(0, 12px, 0) scale(0.992)" },
                { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" },
              ],
          {
            duration: isMinimal ? 180 : 360,
            easing: "cubic-bezier(0.22, 0.95, 0.32, 1)",
            fill: "none",
          }
        );
      } catch (e) {}
    }

    const raf1 = window.requestAnimationFrame(() => {
      decorateStageSubtreeForMotion(el);
    });

    // Lock the stage after initial entry animation finishes (1800ms) so background polling re-renders never flicker
    const settleTimer = window.setTimeout(() => {
      try {
        el.setAttribute("data-aida-stage-settled", "true");
        el.querySelectorAll(".aida-stagger-sections, .aida-stagger-grid").forEach((node) => {
          node.classList.remove("aida-stagger-sections", "aida-stagger-grid");
        });
      } catch (e) {}
    }, 1800);

    return () => {
      window.cancelAnimationFrame(raf1);
      if (stageAnim) {
        try {
          stageAnim.cancel();
        } catch (e) {}
      }
      window.clearTimeout(settleTimer);
    };
  }, [containerRef, triggerKey]);
}

/**
 * Smoothly animates a numeric KPI counter (or formatted metric string like "%94", "12 / 15", "148")
 * using requestAnimationFrame without layout thrashing.
 */
export function AnimatedNumber({
  value,
  prefix = "",
  suffix = "",
  decimals = 0,
  duration = 1500,
  className = "",
}) {
  const numericTarget = typeof value === "number" ? value : Number(value);
  const isPureNumber = Number.isFinite(numericTarget) && value !== "" && value !== null && typeof value !== "boolean";

  const [displayVal, setDisplayVal] = useState(() => (isPureNumber ? 0 : value));
  const prevNumericRef = useRef(null);

  useEffect(() => {
    if (!isPureNumber) {
      setDisplayVal(value);
      return;
    }

    const mode = getEffectiveMotionMode(readDocumentMotionMode());
    if (mode === "off") {
      prevNumericRef.current = numericTarget;
      setDisplayVal(numericTarget);
      return;
    }

    const effectiveDuration = mode === "minimal" ? Math.min(420, duration) : duration;
    const fromVal = prevNumericRef.current !== null ? prevNumericRef.current : 0;
    prevNumericRef.current = numericTarget;

    if (fromVal === numericTarget) {
      setDisplayVal(numericTarget);
      return;
    }

    let rafId = null;
    let startTs = null;

    const step = (ts) => {
      if (startTs === null) startTs = ts;
      const elapsed = ts - startTs;
      const progress = Math.min(1, elapsed / effectiveDuration);
      // Smooth cubic ease-out for calm, clearly visible count-up settle
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = fromVal + (numericTarget - fromVal) * eased;
      setDisplayVal(current);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        setDisplayVal(numericTarget);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [numericTarget, isPureNumber, value, duration]);

  if (!isPureNumber) {
    return <span className={className}>{prefix}{value}{suffix}</span>;
  }

  const formatted =
    decimals > 0
      ? Number(displayVal).toFixed(decimals)
      : String(Math.round(Number(displayVal)));

  return (
    <span className={`tabular-nums ${className}`.trim()}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

function parseMetricSegments(rawStr) {
  const trimmed = rawStr.trim();
  if (!trimmed) return null;
  // Never animate dates or long phone/reference numbers
  if (
    /\b\d{4}-\d{2}-\d{2}\b/.test(trimmed) ||
    /\b\d{2}\.\d{2}\.\d{4}\b/.test(trimmed) ||
    /\b\d{2}\/\d{2}\/\d{4}\b/.test(trimmed) ||
    /\d{7,}/.test(trimmed)
  ) {
    return null;
  }

  const regex = /(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+[.,]\d+|\d+)/g;
  const parts = [];
  const nums = [];
  let lastIdx = 0;
  let match;

  while ((match = regex.exec(trimmed)) !== null) {
    if (match.index > lastIdx) {
      parts.push({ type: "text", text: trimmed.slice(lastIdx, match.index) });
    }
    const token = match[0];
    let target = NaN;
    let decimals = 0;
    let decSep = ".";
    let useDotThousands = false;
    let padLen = 0;

    if (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(token)) {
      useDotThousands = true;
      decSep = ",";
      const [intPart, fracPart] = token.split(",");
      decimals = fracPart ? fracPart.length : 0;
      target = Number(`${intPart.replace(/\./g, "")}${fracPart ? `.${fracPart}` : ""}`);
    } else if (/^\d+[.,]\d+$/.test(token)) {
      decSep = token.includes(",") ? "," : ".";
      const [, fracPart] = token.split(decSep);
      decimals = fracPart ? fracPart.length : 0;
      target = Number(token.replace(",", "."));
    } else {
      target = Number(token);
      if (token.length >= 2 && token.startsWith("0")) {
        padLen = token.length;
      }
    }

    if (!Number.isFinite(target)) {
      parts.push({ type: "text", text: token });
    } else {
      const idx = nums.length;
      const numMeta = { target, decimals, decSep, useDotThousands, padLen };
      nums.push(numMeta);
      parts.push({ type: "num", idx, meta: numMeta });
    }
    lastIdx = regex.lastIndex;
  }

  if (lastIdx < trimmed.length) {
    parts.push({ type: "text", text: trimmed.slice(lastIdx) });
  }

  if (nums.length === 0 || nums.length > 4) return null;
  const signature = parts.map((p) => (p.type === "text" ? p.text : "#")).join("");
  return { parts, nums, signature };
}

function formatMetricToken(val, meta) {
  const safeVal = Number.isFinite(val) ? val : 0;
  if (meta.useDotThousands) {
    const fixed = safeVal.toFixed(meta.decimals);
    const [intPart, fracPart] = fixed.split(".");
    const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return fracPart !== undefined ? `${grouped}${meta.decSep}${fracPart}` : grouped;
  }
  if (meta.decimals > 0) {
    const fixed = safeVal.toFixed(meta.decimals);
    return meta.decSep === "," ? fixed.replace(".", ",") : fixed;
  }
  const rounded = String(Math.round(safeVal));
  if (meta.padLen > 0) {
    return rounded.padStart(meta.padLen, "0");
  }
  return rounded;
}

/**
 * Smart wrapper for KPI values & composite metric strings like "%85", "14 / 20",
 * "1 dk 25 sn", "02:15", "4.40 / 4.50", "142", or "₺1.250,50".
 * Smoothly animates all numeric segments synchronously while preserving labels/units intact.
 */
export function AnimatedMetricText({ value, duration = 1500, className = "" }) {
  const isPureNumber = typeof value === "number" && Number.isFinite(value);
  const parsed = !isPureNumber && typeof value === "string" ? parseMetricSegments(value) : null;
  const targetNumsKey = parsed ? `${parsed.signature}|${parsed.nums.map((n) => n.target).join(",")}` : "";

  const [displayNums, setDisplayNums] = useState(() => (parsed ? parsed.nums.map(() => 0) : null));
  const prevStateRef = useRef({ signature: null, nums: null });

  useEffect(() => {
    if (!parsed) {
      prevStateRef.current = { signature: null, nums: null };
      setDisplayNums(null);
      return;
    }

    const targets = parsed.nums.map((n) => n.target);
    const mode = getEffectiveMotionMode(readDocumentMotionMode());
    if (mode === "off") {
      prevStateRef.current = { signature: parsed.signature, nums: targets };
      setDisplayNums(targets);
      return;
    }

    const canContinue =
      prevStateRef.current.signature === parsed.signature &&
      Array.isArray(prevStateRef.current.nums) &&
      prevStateRef.current.nums.length === targets.length;
    const fromVals = canContinue ? prevStateRef.current.nums : targets.map(() => 0);
    prevStateRef.current = { signature: parsed.signature, nums: targets };

    const allEqual = targets.every((t, i) => t === fromVals[i]);
    if (allEqual) {
      setDisplayNums(targets);
      return;
    }

    const effectiveDuration = mode === "minimal" ? Math.min(420, duration) : duration;
    let rafId = null;
    let startTs = null;

    const step = (ts) => {
      if (startTs === null) startTs = ts;
      const elapsed = ts - startTs;
      const progress = Math.min(1, elapsed / effectiveDuration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = targets.map((t, i) => fromVals[i] + (t - fromVals[i]) * eased);
      setDisplayNums(next);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        setDisplayNums(targets);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [targetNumsKey, duration]);

  if (isPureNumber) {
    const decimals = Number.isInteger(value) ? 0 : 1;
    return <AnimatedNumber value={value} decimals={decimals} duration={duration} className={className} />;
  }

  if (parsed) {
    const activeNums =
      Array.isArray(displayNums) && displayNums.length === parsed.nums.length
        ? displayNums
        : parsed.nums.map((n) => n.target);
    return (
      <span className={`tabular-nums ${className}`.trim()}>
        {parsed.parts.map((part, idx) =>
          part.type === "text" ? (
            <React.Fragment key={idx}>{part.text}</React.Fragment>
          ) : (
            <React.Fragment key={idx}>{formatMetricToken(activeNums[part.idx], part.meta)}</React.Fragment>
          )
        )}
      </span>
    );
  }

  return <span className={className}>{value}</span>;
}

/**
 * GPU-composited Shimmer Skeleton shown while lazy chunks or initial API payloads load.
 */
export function PanelShimmerSkeleton({ variant = "default" }) {
  if (variant === "cards") {
    return (
      <div className="w-full space-y-4 py-2 aida-panel-enter" aria-busy="true" aria-label="İçerik yükleniyor">
        <div className="h-12 w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-3.5 flex items-center justify-between overflow-hidden relative aida-shimmer-surface">
          <div className="h-3.5 w-44 rounded-lg bg-slate-200/80 dark:bg-slate-800" />
          <div className="h-7 w-24 rounded-xl bg-slate-200/70 dark:bg-slate-800" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-32 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-4 space-y-3 relative overflow-hidden aida-shimmer-surface"
            >
              <div className="h-3 w-28 rounded-md bg-slate-200/80 dark:bg-slate-800" />
              <div className="h-6 w-20 rounded-lg bg-slate-200/90 dark:bg-slate-800" />
              <div className="h-2.5 w-3/4 rounded-md bg-slate-100 dark:bg-slate-800/70" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === "table") {
    return (
      <div className="w-full space-y-4 py-1 aida-panel-enter" aria-busy="true" aria-label="Tablo verileri yükleniyor">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-24 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-4 flex flex-col justify-between relative overflow-hidden aida-shimmer-surface"
            >
              <div className="h-2.5 w-20 rounded bg-slate-200/80 dark:bg-slate-800" />
              <div className="h-5 w-16 rounded-lg bg-slate-200/90 dark:bg-slate-800" />
              <div className="h-2 w-24 rounded bg-slate-100 dark:bg-slate-800/70" />
            </div>
          ))}
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-4 space-y-3 relative overflow-hidden aida-shimmer-surface">
          <div className="h-8 w-full rounded-xl bg-slate-100 dark:bg-slate-800/80" />
          {[1, 2, 3, 4, 5].map((r) => (
            <div key={r} className="h-9 w-full rounded-xl bg-slate-50 dark:bg-slate-800/40" />
          ))}
        </div>
      </div>
    );
  }

  // Default / Dashboard full view skeleton
  return (
    <div className="w-full space-y-5 py-2 aida-panel-enter" aria-busy="true" aria-label="Ekran hazırlanıyor">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-5 w-52 rounded-lg bg-slate-200/80 dark:bg-slate-800 relative overflow-hidden aida-shimmer-surface" />
          <div className="h-3 w-72 rounded-md bg-slate-200/60 dark:bg-slate-800/70 relative overflow-hidden aida-shimmer-surface" />
        </div>
        <div className="h-9 w-32 rounded-xl bg-slate-200/70 dark:bg-slate-800 relative overflow-hidden aida-shimmer-surface" />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((k) => (
          <div
            key={k}
            className="h-24 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-4 flex flex-col justify-between relative overflow-hidden aida-shimmer-surface"
          >
            <div className="h-2.5 w-24 rounded bg-slate-200/80 dark:bg-slate-800" />
            <div className="h-6 w-16 rounded-lg bg-slate-200/90 dark:bg-slate-800" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 h-64 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-5 space-y-4 relative overflow-hidden aida-shimmer-surface">
          <div className="h-3.5 w-40 rounded bg-slate-200/80 dark:bg-slate-800" />
          <div className="h-44 w-full rounded-2xl bg-slate-100/80 dark:bg-slate-800/50" />
        </div>
        <div className="h-64 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-5 space-y-3 relative overflow-hidden aida-shimmer-surface">
          <div className="h-3.5 w-32 rounded bg-slate-200/80 dark:bg-slate-800" />
          {[1, 2, 3, 4].map((row) => (
            <div key={row} className="h-9 w-full rounded-xl bg-slate-100/80 dark:bg-slate-800/50" />
          ))}
        </div>
      </div>
    </div>
  );
}
