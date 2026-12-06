import React, { useState, useEffect, useRef, useCallback } from "react";
import { Settings } from "lucide-react";

/**
 * Reusable gear icon button ("Görünür Sütunlar") for report panels.
 * Automatically discovers non-modal data table columns inside `containerRef`,
 * lets users show/hide columns cleanly with localStorage persistence, and
 * re-applies visibility whenever rows paginate, filter, or switch tabs.
 */
export default function TableColumnGearButton({
  containerRef,
  storageKey = "default_report",
  refreshKey = ""
}) {
  const [open, setOpen] = useState(false);
  const [columns, setColumns] = useState([]);
  const [hiddenCols, setHiddenCols] = useState([]);
  const dropdownRef = useRef(null);

  // Load saved hidden columns when storageKey changes
  useEffect(() => {
    setOpen(false);
    if (typeof window === "undefined") {
      setHiddenCols([]);
      return;
    }
    try {
      const raw = window.localStorage.getItem(`nornia_report_cols:${storageKey}`);
      const parsed = raw ? JSON.parse(raw) : [];
      setHiddenCols(Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : []);
    } catch {
      setHiddenCols([]);
    }
  }, [storageKey]);

  const getReportTables = useCallback(() => {
    const root = containerRef?.current;
    if (!root) return [];
    const tables = Array.from(root.querySelectorAll("table"));
    return tables.filter((tbl) => !tbl.closest(".fixed, [role='dialog']"));
  }, [containerRef]);

  const syncAndApply = useCallback(() => {
    const tables = getReportTables();
    const discovered = [];
    const seen = new Set();
    const hiddenSet = new Set(hiddenCols);

    tables.forEach((tbl) => {
      const headRow = tbl.querySelector("thead tr");
      if (!headRow) return;
      const ths = Array.from(headRow.children).filter((el) => el.tagName === "TH");
      if (ths.length <= 1) return;

      const colLabels = ths.map((th) => String(th.textContent || "").replace(/\s+/g, " ").trim());
      const hiddenIdxSet = new Set();

      colLabels.forEach((lbl, idx) => {
        if (lbl && !seen.has(lbl)) {
          seen.add(lbl);
          discovered.push(lbl);
        }
        if (lbl && hiddenSet.has(lbl)) {
          hiddenIdxSet.add(idx);
        }
      });

      // Apply to header cells
      ths.forEach((th, idx) => {
        const shouldHide = hiddenIdxSet.has(idx);
        const cur = th.style.display;
        if (shouldHide && cur !== "none") {
          th.style.display = "none";
        } else if (!shouldHide && cur === "none") {
          th.style.display = "";
        }
      });

      // Apply to body rows (skip colSpan > 1 empty-state/detail rows)
      const bodyRows = Array.from(tbl.querySelectorAll("tbody tr"));
      bodyRows.forEach((tr) => {
        const cells = Array.from(tr.children).filter((el) => el.tagName === "TD" || el.tagName === "TH");
        if (cells.length !== ths.length) return;
        cells.forEach((td, idx) => {
          if (td.colSpan && td.colSpan > 1) return;
          const shouldHide = hiddenIdxSet.has(idx);
          const cur = td.style.display;
          if (shouldHide && cur !== "none") {
            td.style.display = "none";
          } else if (!shouldHide && cur === "none") {
            td.style.display = "";
          }
        });
      });
    });

    setColumns((prev) => {
      if (prev.length === discovered.length && prev.every((v, i) => v === discovered[i])) {
        return prev;
      }
      return discovered;
    });
  }, [getReportTables, hiddenCols]);

  // Observe DOM changes inside containerRef (pagination, tab switch, async data load)
  useEffect(() => {
    const root = containerRef?.current;
    if (!root) return;

    let rafId = null;
    const schedule = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        syncAndApply();
      });
    };

    syncAndApply();
    const timer = window.setTimeout(syncAndApply, 80);

    const observer = new MutationObserver(() => {
      schedule();
    });
    observer.observe(root, { childList: true, subtree: true });

    return () => {
      window.clearTimeout(timer);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [containerRef, syncAndApply, refreshKey]);

  // Close dropdown on outside click
  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [open]);

  const persistHidden = (nextHidden) => {
    setHiddenCols(nextHidden);
    try {
      window.localStorage.setItem(`nornia_report_cols:${storageKey}`, JSON.stringify(nextHidden));
    } catch {}
  };

  const toggleColumn = (label) => {
    const isCurrentlyHidden = hiddenCols.includes(label);
    if (!isCurrentlyHidden) {
      // Always keep at least 1 column visible
      const visibleCount = columns.filter((c) => !hiddenCols.includes(c)).length;
      if (visibleCount <= 1) return;
      persistHidden([...hiddenCols, label]);
    } else {
      persistHidden(hiddenCols.filter((c) => c !== label));
    }
  };

  const hiddenVisibleCount = columns.filter((c) => hiddenCols.includes(c)).length;

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => {
          syncAndApply();
          setOpen((v) => !v);
        }}
        title="Görünür Sütunlar"
        className={`relative h-8 w-8 rounded-xl border flex items-center justify-center shrink-0 transition cursor-pointer ${
          open
            ? "bg-slate-200/80 dark:bg-slate-700 text-slate-900 dark:text-white border-slate-300 dark:border-slate-600"
            : "bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700"
        }`}
      >
        <Settings size={14} />
        {hiddenVisibleCount > 0 && (
          <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-primary ring-2 ring-white dark:ring-slate-900" />
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-60 max-h-80 overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3 shadow-xl z-40 flex flex-col gap-2 animate-in fade-in slide-in-from-top-2 duration-150">
          <div className="flex items-center justify-between gap-2 mb-0.5">
            <h4 className="font-bold text-[9px] text-slate-400 dark:text-slate-500 uppercase tracking-wider">
              Görünür Sütunlar
            </h4>
            {hiddenVisibleCount > 0 && (
              <button
                type="button"
                onClick={() => persistHidden([])}
                className="text-[10px] font-bold text-primary hover:underline cursor-pointer"
              >
                Tümünü Göster
              </button>
            )}
          </div>
          {columns.length === 0 ? (
            <p className="text-[11px] text-slate-400 py-2 text-center">Sütun bulunamadı.</p>
          ) : (
            columns.map((label) => {
              const checked = !hiddenCols.includes(label);
              return (
                <label
                  key={label}
                  className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer select-none hover:bg-slate-50 dark:hover:bg-slate-800/60 px-1.5 py-1 rounded-lg transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleColumn(label)}
                    className="rounded border-slate-300 text-primary focus:ring-primary cursor-pointer"
                  />
                  <span className="truncate">{label}</span>
                </label>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
