import React from "react";

/**
 * Standard unified enterprise table/list container used across Nornia PBX panels.
 * Uses a single outer frame with a subtle header bar and `divide-y` unified rows
 * (no separated floating cards, no scale jumps, no opacity-fading on rows).
 */
export function UnifiedListCard({ children, className = "" }) {
  return (
    <div
      className={`bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm w-full ${className}`}
    >
      {children}
    </div>
  );
}

export function UnifiedListHeader({ children, className = "" }) {
  return (
    <div
      className={`hidden sm:flex items-center justify-between px-4 py-3 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800/80 text-[10px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider select-none rounded-t-2xl ${className}`}
    >
      {children}
    </div>
  );
}

export function UnifiedListBody({ children, className = "" }) {
  return (
    <div className={`divide-y divide-slate-100 dark:divide-slate-800/60 ${className}`}>
      {children}
    </div>
  );
}

export function UnifiedListRow({
  children,
  selected = false,
  selectedClassName = "bg-primary/5",
  interactive = false,
  onClick,
  className = ""
}) {
  return (
    <div
      onClick={onClick}
      className={`px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors last:rounded-b-2xl relative w-full ${
        selected
          ? selectedClassName
          : "hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
      } ${interactive ? "cursor-pointer" : ""} ${className}`}
    >
      {children}
    </div>
  );
}

export default UnifiedListCard;
