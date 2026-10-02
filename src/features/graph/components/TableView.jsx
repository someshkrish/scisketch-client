import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '@/features/i18n';

//  Constants 
const ROW_NUM_W      = 42;
const DEFAULT_COL_W  = 130;
const MIN_COL_W      = 60;
const HEADER_H       = 36;
const ROW_H          = 34;
const EXTRA_ROWS     = 1000;
const EXTRA_COLS     = 200;
const TOOLBAR_H      = 44;
const GROUP_KEY      = 'scisketch.groupnames.v1';
const PHANTOM_PREFIX = '__ph_';
const OVERSCAN_ROWS  = 6;
const OVERSCAN_COLS  = 4;

//  Helpers 
function autoGroupLabel(ci) {
  if (ci < 26) return `Group ${String.fromCharCode(65 + ci)}`;
  return `Group ${String.fromCharCode(64 + Math.floor(ci / 26))}${String.fromCharCode(65 + (ci % 26))}`;
}
const AUTO_GROUP_RE = /^Group [A-Z]{1,2}$/;
// Only names the user typed are stored. Older versions also froze every automatic "Group X"
// label here (keyed by column name, shared across sheets), which later showed the wrong letter;
// those entries are dropped on load.
function loadGroupNames() {
  try {
    const stored = JSON.parse(localStorage.getItem(GROUP_KEY) || '{}');
    return Object.fromEntries(Object.entries(stored).filter(([, v]) => !AUTO_GROUP_RE.test(String(v))));
  } catch { return {}; }
}
function saveGroupNames(obj) {
  try { localStorage.setItem(GROUP_KEY, JSON.stringify(obj)); } catch { /* ignore */ }
}

//  Component 
export default function TableView({
  tableData          = [],
  tableColumns       = [],
  tableFormat        = 'xy',
  onTableFormatChange,
  handleSaveCell,
  handleBatchSaveCells,
  handleDeleteRows,
  handleDeleteCols,
  handleDeleteCells,
  handleInsertRows,
  handleInsertCols,
  handleInsertCells,
}) {
  const { t } = useI18n();
  //  Real columns 
  const realCols = useMemo(() => {
    if (Array.isArray(tableColumns) && tableColumns.length > 0) return tableColumns;
    if (Array.isArray(tableData) && tableData.length > 0) return Object.keys(tableData[0]);
    return [];
  }, [tableColumns, tableData]);

  const realColsKey = realCols.join('|');

  // Placeholder columns get a name no real column can have (the "p" keeps them distinct from the
  // older "__ph_N" keys that edits used to save as real columns).
  const displayCols = useMemo(() => {
    const phantoms = Array.from({ length: EXTRA_COLS }, (_, i) =>
      `${PHANTOM_PREFIX}p${realCols.length + i}`
    );
    return [...realCols, ...phantoms];
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [realColsKey]);

  const realColSet = useMemo(() => new Set(realCols),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [realColsKey]);

  // A real column that happens to carry a legacy "__ph_N" name is still a real column.
  const isPhantom = useCallback(
    (col) => typeof col === 'string' && col.startsWith(PHANTOM_PREFIX) && !realColSet.has(col),
    [realColSet]
  );

  // Real keys for the placeholder columns up to display index `upToCi`, in grid order:
  // { [displayIndex]: 'Column N' }. Each key is unique against real columns and against the
  // others, so filling placeholder columns never collides with (or mirrors) another column.
  const buildPhantomKeys = useCallback((upToCi) => {
    const taken = new Set(realCols);
    const out = {};
    for (let ci = realCols.length; ci <= upToCi; ci++) {
      let n = ci + 1;
      while (taken.has(`Column ${n}`)) n++;
      out[ci] = `Column ${n}`;
      taken.add(out[ci]);
    }
    return out;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [realColsKey]);

  //  Display rows 
  const realRowCount = Array.isArray(tableData) ? tableData.length : 0;
  const totalRows    = realRowCount + EXTRA_ROWS;

  //  Group names 
  const [groupNames, setGroupNames] = useState(() => loadGroupNames());


  //  Column widths 
  const [colWidthMap, setColWidthMap] = useState({});

  // Precompute prefix sums for column positions (used by virtualization)
  const colMeta = useMemo(() => {
    let offset = 0;
    return displayCols.map(col => {
      const w = colWidthMap[col] ?? DEFAULT_COL_W;
      const start = offset;
      offset += w;
      return { col, w, start, end: offset };
    });
  }, [displayCols, colWidthMap]);

  const totalContentW = ROW_NUM_W + (colMeta.length > 0 ? colMeta[colMeta.length - 1].end : 0);

  const isXY = tableFormat === 'xy';

  //  Edit state 
  const [editState, setEditState] = useState(null);
  const [ctxMenu, setCtxMenu]     = useState(null); // { x, y, ax, ay, ready }
  // Debounced save status: 'idle' | 'pending' | 'saved'
  const [saveStatus, setSaveStatus] = useState('idle');
  const saveStatusTimerRef = useRef(null);
  const markSaved = useCallback(() => {
    setSaveStatus('pending');
    if (saveStatusTimerRef.current) clearTimeout(saveStatusTimerRef.current);
    saveStatusTimerRef.current = setTimeout(() => setSaveStatus('saved'), 1500);
    setTimeout(() => setSaveStatus(s => s === 'saved' ? 'idle' : s), 4000);
  }, []);
  const ctxMenuRef                 = useRef(null);
  const [editDraft, setEditDraft] = useState('');
  const inputRef = useRef(null);
  const [selectedCell, setSelectedCell] = useState(null); // { colIdx, rowIdx } — active/cursor end
  const [selectionAnchor, setSelectionAnchor] = useState(null); // fixed start of range
  const containerRef = useRef(null);
  // Row drag-select (Excel-style: mousedown + drag on row numbers)
  const rowDragRef  = useRef({ active: false, anchorRow: 0 });
  // Fill-handle drag (the dot at bottom-right of selection) — free 2D
  const fillDragRef  = useRef({ active: false, anchorRow: 0, anchorCol: 0 });
  // Cell-to-cell drag select (click + drag across cells)
  const cellDragRef  = useRef({ active: false });

  useEffect(() => {
    if (editState && inputRef.current) {
      inputRef.current.focus();
      try {
        const len = inputRef.current.value.length;
        inputRef.current.setSelectionRange(len, len);
      } catch { /* ignore */ }
    }
  }, [editState]);

  useEffect(() => { setEditState(null); setEditDraft(''); }, [realColsKey]);

  // Stop row/fill/cell drag-select on mouseup anywhere
  useEffect(() => {
    const stop = () => {
      rowDragRef.current.active  = false;
      fillDragRef.current.active = false;
      cellDragRef.current.active = false;
    };
    window.addEventListener('mouseup', stop);
    return () => window.removeEventListener('mouseup', stop);
  }, []);

  // Fill-handle drag: free 2D mousemove
  useEffect(() => {
    const onMove = (e) => {
      const d = fillDragRef.current;
      if (!d.active) return;
      const container = scrollContainerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      // Resolve row from Y
      const relY = e.clientY - rect.top + container.scrollTop - 2 * HEADER_H;
      const targetRow = Math.max(0, Math.min(realRowCount - 1, Math.floor(relY / ROW_H)));
      // Resolve col from X
      const relX = e.clientX - rect.left + container.scrollLeft - ROW_NUM_W;
      let targetCol = d.anchorCol;
      for (let i = 0; i < colMeta.length; i++) {
        if (relX < colMeta[i].end) { targetCol = i; break; }
        targetCol = i;
      }
      targetCol = Math.max(0, Math.min(realCols.length - 1, targetCol));
      setSelectionAnchor({ rowIdx: d.anchorRow, colIdx: d.anchorCol });
      setSelectedCell({ rowIdx: targetRow, colIdx: targetCol });
    };
    window.addEventListener('mousemove', onMove);
    return () => window.removeEventListener('mousemove', onMove);
  }, [colMeta, realRowCount, realCols]);

  // Close context menu on any outside click
  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [ctxMenu]);

  // Clamp context menu inside viewport after it renders
  useEffect(() => {
    if (!ctxMenu || ctxMenu.ready) return;
    const el = ctxMenuRef.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const ax = ctxMenu.x + width  > vw ? Math.max(8, vw - width  - 8) : ctxMenu.x;
    // Keep the whole menu on screen; a menu taller than the viewport is pinned to the top and
    // scrolls (see maxHeight below).
    const ay = ctxMenu.y + height > vh - 8 ? Math.max(8, vh - height - 8) : ctxMenu.y;
    setCtxMenu(prev => prev ? { ...prev, ax, ay, ready: true } : null);
  }, [ctxMenu]);

  const startEdit = useCallback((type, col, rowIndex, currentValue) => {
    setEditState({ type, col, rowIndex });
    setEditDraft(String(currentValue ?? ''));
  }, []);

  const commitEdit = useCallback(() => {
    if (!editState) return;
    const { type, col, rowIndex } = editState;
    const trimmed = editDraft.trim();
    if (type === 'group') {
      if (trimmed) {
        setGroupNames(prev => {
          const next = { ...prev, [col]: trimmed };
          saveGroupNames(next);
          return next;
        });
      }
    } else if (type === 'header') {
      if (trimmed) { handleSaveCell(0, col, 'sub', trimmed); markSaved(); }
    } else if (type === 'data') {
      if (isPhantom(col)) {
        // Typing into an empty placeholder column: save under a real "Column N" key (creating any
        // skipped columns before it) instead of the internal placeholder name.
        if (editDraft !== '') {
          const ci = displayCols.indexOf(col);
          const keys = buildPhantomKeys(ci);
          const payload = [{ rowIndex, colKey: keys[ci], value: editDraft }];
          if (handleBatchSaveCells) handleBatchSaveCells(payload, Object.values(keys));
          else handleSaveCell(rowIndex, keys[ci], 'data', editDraft);
          markSaved();
        }
      } else {
        handleSaveCell(rowIndex, col, 'data', editDraft); markSaved();
      }
    }
    setEditState(null);
    setEditDraft('');
  }, [editState, editDraft, handleSaveCell, handleBatchSaveCells, markSaved, isPhantom, displayCols, buildPhantomKeys]);

  const cancelEdit = useCallback(() => { setEditState(null); setEditDraft(''); }, []);

  const isEditing = useCallback((type, col, ri = null) =>
    editState?.type === type && editState?.col === col && editState?.rowIndex === ri,
  [editState]);

  // Range selection helpers
  const selRange = useMemo(() => {
    if (!selectedCell || !selectionAnchor) return null;
    const ar = selectionAnchor.rowIdx;
    const cr = selectedCell.rowIdx;
    const includeHeader = ar === null || cr === null;
    const dataRows = [ar, cr].filter(r => r !== null);
    // When the header is one endpoint the data range must start at row 0
    // so all rows between the header and the cursor are highlighted.
    let r1, r2;
    if (dataRows.length === 0) {
      r1 = null; r2 = null; // header-only selection
    } else if (includeHeader) {
      r1 = 0;                          // always start from first data row
      r2 = Math.max(...dataRows);      // down to the furthest cursor row
    } else {
      r1 = Math.min(...dataRows);
      r2 = Math.max(...dataRows);
    }
    return {
      includeHeader,
      r1,
      r2,
      c1: Math.min(selectionAnchor.colIdx, selectedCell.colIdx),
      c2: Math.max(selectionAnchor.colIdx, selectedCell.colIdx),
    };
  }, [selectedCell, selectionAnchor]);

  // Is a data cell (ri is number) inside the selected range?
  const isInRange = useCallback((ci, ri) => {
    if (!selRange || ri === null) return false;
    if (selRange.r1 === null) return false; // header-only selection
    return ri >= selRange.r1 && ri <= selRange.r2 && ci >= selRange.c1 && ci <= selRange.c2;
  }, [selRange]);

  // Is a header cell (rowIdx null) inside the selected column range?
  const isHeaderInRange = useCallback((ci) => {
    if (!selRange || !selRange.includeHeader) return false;
    return ci >= selRange.c1 && ci <= selRange.c2;
  }, [selRange]);

  const isMultiRange = selRange
    ? selRange.includeHeader
        ? true // header + anything is always multi
        : selRange.r1 !== selRange.r2 || selRange.c1 !== selRange.c2
    : false;

  // Resolve current selection to row indices and real col keys (for context menu)
  const getSelRows = useCallback(() => {
    if (selRange && selRange.r1 !== null)
      return Array.from({ length: selRange.r2 - selRange.r1 + 1 }, (_, k) => selRange.r1 + k);
    if (selectedCell && selectedCell.rowIdx !== null) return [selectedCell.rowIdx];
    return [];
  }, [selRange, selectedCell]);

  const getSelCols = useCallback(() => {
    if (selRange) {
      return Array.from({ length: selRange.c2 - selRange.c1 + 1 }, (_, k) => selRange.c1 + k)
        .map(ci => displayCols[ci]).filter(c => c && !isPhantom(c));
    }
    if (selectedCell) {
      const c = displayCols[selectedCell.colIdx];
      return c && !isPhantom(c) ? [c] : [];
    }
    return [];
  }, [selRange, selectedCell, displayCols, isPhantom]);

  // Navigate to a cell by column index + row index and optionally start editing
  const navigateTo = useCallback((colIdx, rowIdx, shouldEdit, extendSelection = false) => {
    const ci = Math.max(0, Math.min(displayCols.length - 1, colIdx));
    const ri = rowIdx === null ? null : Math.max(0, Math.min(totalRows - 1, rowIdx));
    const col = displayCols[ci];
    if (!extendSelection) setSelectionAnchor({ colIdx: ci, rowIdx: ri });
    setSelectedCell({ colIdx: ci, rowIdx: ri });

    // Auto-scroll to keep cell visible
    const scrollEl = scrollContainerRef.current;
    if (scrollEl && colMeta[ci]) {
      const meta = colMeta[ci];
      const hdrH = isXY ? HEADER_H * 3 : HEADER_H * 2;
      const absLeft = ROW_NUM_W + meta.start;
      if (absLeft + meta.w > scrollEl.scrollLeft + scrollEl.clientWidth - 10)
        scrollEl.scrollLeft = absLeft + meta.w - scrollEl.clientWidth + 30;
      else if (meta.start < scrollEl.scrollLeft)
        scrollEl.scrollLeft = Math.max(0, meta.start - 20);
      if (ri !== null) {
        const top = hdrH + ri * ROW_H;
        if (top + ROW_H > scrollEl.scrollTop + scrollEl.clientHeight - 10)
          scrollEl.scrollTop = top + ROW_H - scrollEl.clientHeight + 30;
        else if (top < scrollEl.scrollTop + hdrH)
          scrollEl.scrollTop = Math.max(0, top - hdrH);
      }
    }

    if (shouldEdit) {
      const type = ri === null ? 'header' : 'data';
      const phantom = col.startsWith(PHANTOM_PREFIX);
      const val = ri !== null ? String((tableData[ri] || {})[col] ?? '') : phantom ? '' : col;
      startEdit(type, col, ri, val);
    } else {
      cancelEdit();
    }
    setTimeout(() => containerRef.current?.focus(), 0);
  }, [displayCols, totalRows, colMeta, isXY, tableData, startEdit, cancelEdit]);

  const onInputKeyDown = useCallback((e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      cancelEdit();
      // The input unmounts, which would drop focus to <body> and kill every grid shortcut.
      setTimeout(() => containerRef.current?.focus(), 0);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const snap = selectedCell;
      commitEdit();
      if (snap) {
        if (snap.rowIdx === null) {
          // After editing a header, move to first data row in selection mode (not edit mode)
          setTimeout(() => navigateTo(snap.colIdx, 0, false), 0);
        } else {
          setTimeout(() => navigateTo(snap.colIdx, snap.rowIdx + 1, true), 0);
        }
      }
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const snap = selectedCell;
      commitEdit();
      if (snap) setTimeout(() => navigateTo(e.shiftKey ? snap.colIdx - 1 : snap.colIdx + 1, snap.rowIdx, true), 0);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const snap = selectedCell;
      commitEdit();
      if (snap && snap.rowIdx !== null) setTimeout(() => navigateTo(snap.colIdx, Math.max(0, snap.rowIdx - 1), true), 0);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const snap = selectedCell;
      commitEdit();
      if (snap) setTimeout(() => navigateTo(snap.colIdx, snap.rowIdx !== null ? snap.rowIdx + 1 : 0, true), 0);
      return;
    }
    // ArrowLeft: move to left column only when cursor is at start of input
    if (e.key === 'ArrowLeft') {
      const inp = e.currentTarget;
      if (inp.selectionStart === 0 && inp.selectionEnd === 0) {
        e.preventDefault();
        const snap = selectedCell;
        commitEdit();
        if (snap && snap.colIdx > 0) setTimeout(() => navigateTo(snap.colIdx - 1, snap.rowIdx, true), 0);
      }
      return;
    }
    // ArrowRight: move to right column only when cursor is at end of input
    if (e.key === 'ArrowRight') {
      const inp = e.currentTarget;
      if (inp.selectionStart === inp.value.length && inp.selectionEnd === inp.value.length) {
        e.preventDefault();
        const snap = selectedCell;
        commitEdit();
        if (snap) setTimeout(() => navigateTo(snap.colIdx + 1, snap.rowIdx, true), 0);
      }
      return;
    }
  }, [commitEdit, cancelEdit, selectedCell, navigateTo]);

  // Copy selected range to clipboard (tab-separated, newline-delimited)
  const handleCopy = useCallback(() => {
    if (!selectedCell) return;
    const anchor = selectionAnchor || selectedCell;
    const c1 = Math.min(anchor.colIdx, selectedCell.colIdx);
    const c2 = Math.max(anchor.colIdx, selectedCell.colIdx);

    // Determine column header text for the selected column range
    const headerCells = [];
    for (let c = c1; c <= c2; c++) {
      const col = displayCols[c];
      headerCells.push(isPhantom(col) ? '' : col);
    }
    const lines = [];

    // Include header row if either end of the selection is in the header (rowIdx null)
    const anchorIsHeader  = anchor.rowIdx === null;
    const cursorIsHeader  = selectedCell.rowIdx === null;
    const includeHeader   = anchorIsHeader || cursorIsHeader;
    if (includeHeader) lines.push(headerCells.join('\t'));

    // Data row range — only add if at least one endpoint is a real data row
    const r1 = anchorIsHeader && cursorIsHeader
      ? null  // header-only selection → no data rows
      : Math.min(anchor.rowIdx ?? 0, selectedCell.rowIdx ?? 0);
    const r2 = anchorIsHeader && cursorIsHeader
      ? null
      : Math.max(anchor.rowIdx ?? 0, selectedCell.rowIdx ?? 0);

    if (r1 !== null) {
      for (let r = r1; r <= r2; r++) {
        const row = tableData[r] || {};
        const cells = [];
        for (let c = c1; c <= c2; c++) {
          const col = displayCols[c];
          cells.push(isPhantom(col) ? '' : String(row[col] ?? ''));
        }
        lines.push(cells.join('\t'));
      }
    }

    navigator.clipboard.writeText(lines.join('\n')).catch(() => {});
  }, [selectedCell, selectionAnchor, tableData, displayCols, isPhantom]);

  // Cut: copy to clipboard then clear the selected data cells
  const handleCut = useCallback(() => {
    if (!selectedCell) return;
    const anchor = selectionAnchor || selectedCell;
    const c1 = Math.min(anchor.colIdx, selectedCell.colIdx);
    const c2 = Math.max(anchor.colIdx, selectedCell.colIdx);
    const r1Raw = anchor.rowIdx;
    const r2Raw = selectedCell.rowIdx;
    const r1 = r1Raw === null && r2Raw === null ? null : Math.min(r1Raw ?? 0, r2Raw ?? 0);
    const r2 = r1Raw === null && r2Raw === null ? null : Math.max(r1Raw ?? 0, r2Raw ?? 0);

    // 1. Write to clipboard (same as handleCopy)
    const headerCells = [];
    for (let c = c1; c <= c2; c++) {
      const col = displayCols[c];
      headerCells.push(isPhantom(col) ? '' : col);
    }
    const lines = [];
    const anchorIsHeader = anchor.rowIdx === null;
    const cursorIsHeader = selectedCell.rowIdx === null;
    const includeHeader  = anchorIsHeader || cursorIsHeader;
    if (includeHeader) lines.push(headerCells.join('\t'));
    if (r1 !== null) {
      for (let r = r1; r <= r2; r++) {
        const row = tableData[r] || {};
        const cells = [];
        for (let c = c1; c <= c2; c++) {
          const col = displayCols[c];
          cells.push(isPhantom(col) ? '' : String(row[col] ?? ''));
        }
        lines.push(cells.join('\t'));
      }
    }
    navigator.clipboard.writeText(lines.join('\n')).catch(() => {});

    // 2. Clear data cells in the cut range (never touch headers)
    if (r1 !== null) {
      const changes = [];
      for (let r = r1; r <= r2; r++) {
        for (let c = c1; c <= c2; c++) {
          const col = displayCols[c];
          if (col && !isPhantom(col)) changes.push({ rowIndex: r, colKey: col, value: '' });
        }
      }
      if (changes.length > 0) {
        if (handleBatchSaveCells) handleBatchSaveCells(changes);
        else changes.forEach(({ rowIndex, colKey, value }) => handleSaveCell(rowIndex, colKey, 'data', value));
        markSaved();
      }
    }
  }, [selectedCell, selectionAnchor, tableData, displayCols, isPhantom, handleBatchSaveCells, handleSaveCell, markSaved]);

  // Paste from clipboard starting at selectedCell
  // `clipboardText` comes from the native paste event (no permission prompt); the async
  // clipboard API is only a fallback.
  const handlePaste = useCallback(async (clipboardText) => {
    if (!selectedCell) return;
    try {
      const text = typeof clipboardText === 'string' ? clipboardText : await navigator.clipboard.readText();
      const rows = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
      // filter trailing empty row that some apps append
      const trimmed = rows[rows.length - 1] === '' ? rows.slice(0, -1) : rows;
      if (trimmed.length === 0) return;

      // Resolve a column index → real key.
      // Phantom columns become "Column N" so empty sheets get real columns on paste.
      const phantomKeys = buildPhantomKeys(displayCols.length - 1);
      const resolveCol = (ci) => {
        const col = displayCols[ci];
        if (!col) return null;
        return isPhantom(col) ? phantomKeys[ci] : col;
      };

      // ── Pasting into the header row ──────────────────────────────────────
      if (selectedCell.rowIdx === null) {
        // First clipboard row → rename header cells.
        // Pre-compute the effective colKey for each pasted column BEFORE any
        // renames happen, so data rows can reference the same keys consistently.
        // Rule: if a non-empty header value is pasted, the column will be renamed
        // to that value — so use that value as the key; otherwise fall back to the
        // existing (possibly phantom) resolved key.
        const firstCells = trimmed[0].split('\t');
        const effectiveKeys = firstCells.map((val, dc) => {
          const ci = selectedCell.colIdx + dc;
          const oldKey = resolveCol(ci);
          const trimmedVal = val.trim();
          return trimmedVal !== '' ? trimmedVal : oldKey;
        });

        // Rename header cells (using the old resolved key so the rename targets
        // the correct column in its current state).
        firstCells.forEach((val, dc) => {
          const ci = selectedCell.colIdx + dc;
          const oldKey = resolveCol(ci);
          const trimmedVal = val.trim();
          if (oldKey && trimmedVal !== '') handleSaveCell(0, oldKey, 'sub', trimmedVal);
        });

        // If there are data rows after the header row, paste them using the
        // effective keys (new header names) so they land in the right columns.
        const dataRows = trimmed.slice(1);
        if (dataRows.length > 0) {
          const changes = [];
          dataRows.forEach((rowStr, dr) => {
            rowStr.split('\t').forEach((val, dc) => {
              const colKey = dc < effectiveKeys.length
                ? effectiveKeys[dc]
                : resolveCol(selectedCell.colIdx + dc);
              if (colKey) changes.push({ rowIndex: dr, colKey, value: val });
            });
          });
          if (changes.length > 0) {
            if (handleBatchSaveCells) handleBatchSaveCells(changes);
            else changes.forEach(({ rowIndex, colKey, value }) => handleSaveCell(rowIndex, colKey, 'data', value));
            markSaved();
          }
        }
        return;
      }

      // ── Pasting into data cells ───────────────────────────────────────────
      // Detect whether the first clipboard row is a header row that should be
      // skipped. This works for both real columns AND phantom/empty sheets
      // (where phantom names resolve to "Column 1", "Column 2", …).
      const firstCells = trimmed[0].split('\t');
      const allMatchHeaders = trimmed.length > 1 &&
        firstCells.length > 0 &&
        firstCells.every((val, dc) => {
          const ci = selectedCell.colIdx + dc;
          return ci < displayCols.length && resolveCol(ci) === val;
        });
      const dataRows = allMatchHeaders ? trimmed.slice(1) : trimmed;

      // Collect all cell changes then apply in one batch.
      const changes = [];
      dataRows.forEach((rowStr, dr) => {
        rowStr.split('\t').forEach((val, dc) => {
          const ri = selectedCell.rowIdx + dr;
          const ci = selectedCell.colIdx + dc;
          if (ci < displayCols.length) {
            const colKey = resolveCol(ci);
            if (colKey) changes.push({ rowIndex: ri, colKey, value: val });
          }
        });
      });

      if (changes.length === 0) return;
      // Empty columns between the last real column and the paste origin must be created too,
      // otherwise the pasted columns slide left to sit right after the last real column.
      const lastCi = Math.max(...dataRows.map(r => selectedCell.colIdx + r.split('\t').length - 1));
      const ensureKeys = [];
      for (let ci = 0; ci <= Math.min(lastCi, displayCols.length - 1); ci++) {
        if (isPhantom(displayCols[ci])) ensureKeys.push(resolveCol(ci));
      }
      if (handleBatchSaveCells) {
        handleBatchSaveCells(changes, ensureKeys);
      } else {
        changes.forEach(({ rowIndex, colKey, value }) => handleSaveCell(rowIndex, colKey, 'data', value));
      }
      markSaved();
    } catch (e) {
      console.error('Paste failed', e);
    }
  }, [selectedCell, displayCols, isPhantom, buildPhantomKeys, handleSaveCell, handleBatchSaveCells, markSaved]);

  // Clear the contents of the selected cell(s) without removing rows/columns (Delete key and the
  // "Clear Contents" menu item).
  const handleClearContents = useCallback(() => {
    if (!selectedCell) return;
    const rows = getSelRows();
    const cols = getSelCols();
    if (rows.length > 0 && cols.length > 0) {
      const changes = [];
      rows.forEach(ri => cols.forEach(col => changes.push({ rowIndex: ri, colKey: col, value: '' })));
      if (handleBatchSaveCells) handleBatchSaveCells(changes);
      else changes.forEach(({ rowIndex, colKey }) => handleSaveCell(rowIndex, colKey, 'data', ''));
      markSaved();
    } else if (selectedCell.rowIdx !== null) {
      // Single cell fallback
      const col = displayCols[selectedCell.colIdx];
      if (col && !isPhantom(col)) { handleSaveCell(selectedCell.rowIdx, col, 'data', ''); markSaved(); }
    }
  }, [selectedCell, getSelRows, getSelCols, handleBatchSaveCells, handleSaveCell, displayCols, isPhantom, markSaved]);

  // Keyboard handler on the outer container (fires when not in an input)
  const handleContainerKeyDown = useCallback((e) => {
    if (editState) return; // input handles its own keys
    if (!selectedCell) return;
    const { colIdx, rowIdx } = selectedCell;
    const extend = e.shiftKey;
    if (e.key === 'ArrowRight') { e.preventDefault(); navigateTo(colIdx + 1, rowIdx, false, extend); return; }
    if (e.key === 'ArrowLeft')  { e.preventDefault(); navigateTo(Math.max(0, colIdx - 1), rowIdx, false, extend); return; }
    if (e.key === 'ArrowDown')  { e.preventDefault(); navigateTo(colIdx, rowIdx !== null ? rowIdx + 1 : 0, false, extend); return; }
    if (e.key === 'ArrowUp')    { e.preventDefault(); if (rowIdx === null || rowIdx > 0) navigateTo(colIdx, rowIdx !== null ? rowIdx - 1 : 0, false, extend); return; }
    if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); navigateTo(colIdx, rowIdx, true); return; }
    // Delete / Backspace — clear selected cell(s) content
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      handleClearContents();
      return;
    }
    // Ctrl+C / Cmd+C — copy
    if ((e.ctrlKey || e.metaKey) && e.key === 'c') { e.preventDefault(); handleCopy(); return; }
    // Ctrl+X / Cmd+X — cut
    if ((e.ctrlKey || e.metaKey) && e.key === 'x') { e.preventDefault(); handleCut(); return; }
    // Ctrl+V / Cmd+V — paste is handled by the container's onPaste (native paste event)
    if ((e.ctrlKey || e.metaKey) && e.key === 'v') return;
    // Ctrl+A — select all real data
    if ((e.ctrlKey || e.metaKey) && e.key === 'a') {
      e.preventDefault();
      if (realColsKey && realRowCount > 0) {
        setSelectionAnchor({ colIdx: 0, rowIdx: 0 });
        setSelectedCell({ colIdx: realCols.length - 1, rowIdx: realRowCount - 1 });
      }
      return;
    }
    // Printable key: start editing with that character
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      const col = displayCols[colIdx];
      const type = rowIdx !== null ? 'data' : 'header';
      setSelectionAnchor({ colIdx, rowIdx });
      setEditState({ type, col, rowIndex: rowIdx });
      setEditDraft(e.key);
    }
  }, [editState, selectedCell, navigateTo, displayCols, handleCopy, handleCut, handlePaste, handleClearContents, realColsKey, realRowCount, realCols, getSelRows, getSelCols, handleBatchSaveCells, handleSaveCell, isPhantom, markSaved]);

  //  Column resize 
  const resizingRef = useRef(null);

  const onResizeMouseDown = useCallback((e, col) => {
    e.preventDefault(); e.stopPropagation();
    const startX = e.clientX;
    const startW = colWidthMap[col] ?? DEFAULT_COL_W;
    resizingRef.current = col;
    const onMove = (ev) => {
      const newW = Math.max(MIN_COL_W, startW + (ev.clientX - startX));
      setColWidthMap(prev => ({ ...prev, [resizingRef.current]: newW }));
    };
    const onUp = () => {
      resizingRef.current = null;
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }, [colWidthMap]);

  //  Format dropdown 
  const [fmtOpen, setFmtOpen] = useState(false);
  const fmtRef = useRef(null);

  useEffect(() => {
    if (!fmtOpen) return;
    const handler = (e) => { if (fmtRef.current && !fmtRef.current.contains(e.target)) setFmtOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [fmtOpen]);


  const FORMAT_OPTIONS = useMemo(() => [
    { value: 'column', label: 'Column' },
    { value: 'xy',     label: 'XY' },
  ], []);
  const activeFmtLabel = FORMAT_OPTIONS.find(o => o.value === tableFormat)?.label ?? tableFormat;

  const inlineInput = useMemo(() => ({
    display: 'block', width: '100%', height: '100%',
    background: 'transparent', outline: 'none', border: 'none',
    padding: '0 8px', fontSize: 13, fontFamily: 'inherit', boxSizing: 'border-box',
  }), []);

  //  Virtualization: viewport tracking 
  const scrollContainerRef = useRef(null);
  const [scrollTop,  setScrollTop]  = useState(0);
  const [scrollLeft, setScrollLeft] = useState(0);
  const [viewportH,  setViewportH]  = useState(600);
  const [viewportW,  setViewportW]  = useState(1200);

  const rafRef = useRef(null);
  const handleScroll = useCallback((e) => {
    const el = e.currentTarget;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      setScrollTop(el.scrollTop);
      setScrollLeft(el.scrollLeft);
    });
  }, []);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setViewportH(el.clientHeight);
      setViewportW(el.clientWidth);
    });
    ro.observe(el);
    setViewportH(el.clientHeight);
    setViewportW(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  //  Visible row range 
  const { firstRow, lastRow, topPad, bottomPad } = useMemo(() => {
    const headerH = isXY ? HEADER_H * 3 : HEADER_H * 2;
    const adj = Math.max(0, scrollTop - headerH);
    const first = Math.max(0, Math.floor(adj / ROW_H) - OVERSCAN_ROWS);
    const last  = Math.min(totalRows - 1, Math.ceil((adj + viewportH) / ROW_H) + OVERSCAN_ROWS);
    return {
      firstRow:  first,
      lastRow:   last,
      topPad:    first * ROW_H,
      bottomPad: Math.max(0, (totalRows - 1 - last) * ROW_H),
    };
  }, [scrollTop, viewportH, totalRows, isXY]);

  //  Visible column range 
  const { firstCol, lastCol, leftPad, rightPad } = useMemo(() => {
    if (colMeta.length === 0) return { firstCol: 0, lastCol: 0, leftPad: 0, rightPad: 0 };
    const viewStart = Math.max(0, scrollLeft - ROW_NUM_W);
    const viewEnd   = viewStart + viewportW;

    let first = 0;
    for (let i = 0; i < colMeta.length; i++) {
      if (colMeta[i].end > viewStart) { first = i; break; }
      if (i === colMeta.length - 1) first = i;
    }
    first = Math.max(0, first - OVERSCAN_COLS);

    let last = colMeta.length - 1;
    for (let i = first; i < colMeta.length; i++) {
      if (colMeta[i].start >= viewEnd) { last = Math.min(colMeta.length - 1, i + OVERSCAN_COLS); break; }
    }

    return {
      firstCol: first,
      lastCol:  last,
      leftPad:  colMeta[first].start,
      rightPad: Math.max(0, colMeta[colMeta.length - 1].end - colMeta[last].end),
    };
  }, [scrollLeft, viewportW, colMeta]);

  const visibleCols = useMemo(
    () => colMeta.slice(firstCol, lastCol + 1),
    [colMeta, firstCol, lastCol]
  );

  const resizeHandle = useMemo(() => ({
    position: 'absolute', right: 0, top: 0, bottom: 0, width: 5, cursor: 'col-resize', zIndex: 2,
  }), []);

  //  render 
  return (
    <>
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleContainerKeyDown}
      onPaste={(e) => {
        if (editState) return; // an open cell input pastes natively
        e.preventDefault();
        handlePaste(e.clipboardData?.getData('text/plain') ?? '');
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        containerRef.current?.focus();
        setCtxMenu({ x: e.clientX, y: e.clientY, ax: e.clientX, ay: e.clientY, ready: false });
      }}
      className="w-full flex-1 min-h-0 flex flex-col bg-white overflow-hidden relative outline-none rounded-b-2xl"
      style={{ fontFamily: 'Inter, system-ui, sans-serif', fontSize: 13, minWidth: 0, minHeight: 0 }}
    >
      {/*  Toolbar  */}
      <div style={{
        height: TOOLBAR_H, borderBottom: '1px solid #e5e7eb',
        display: 'flex', alignItems: 'center', gap: 10, padding: '0 16px',
        background: '#fff', flexShrink: 0,
      }}>
        <span style={{
          fontSize: 11, fontWeight: 600, color: '#000000',
          letterSpacing: '0.07em', textTransform: 'uppercase', userSelect: 'none',
        }}>
          Table format
        </span>

        <div ref={fmtRef} style={{ position: 'relative' }}>
          <button
            onClick={() => setFmtOpen(v => !v)}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              padding: '5px 10px 5px 12px', fontSize: 12, fontWeight: 600, color: '#2D4A3E',
              background: fmtOpen ? '#E8F5E9' : '#F2FBF7',
              border: `1px solid ${fmtOpen ? '#6FCF97' : '#C1E1C1'}`,
              borderRadius: 7, cursor: 'pointer',
              boxShadow: fmtOpen ? '0 0 0 3px rgba(47,143,106,0.15)' : '0 1px 2px rgba(0,0,0,0.06)',
              transition: 'background 0.12s, border-color 0.12s, box-shadow 0.12s',
              userSelect: 'none', whiteSpace: 'nowrap',
            }}
          >
            <svg width="13" height="13" viewBox="0 0 14 14" fill="none">
              <rect x="1" y="1" width="5" height="5" rx="1.2" fill="#2F8F6A"/>
              <rect x="8" y="1" width="5" height="5" rx="1.2" fill="#6FCF97"/>
              <rect x="1" y="8" width="5" height="5" rx="1.2" fill="#6FCF97"/>
              <rect x="8" y="8" width="5" height="5" rx="1.2" fill="#A7F3D0"/>
            </svg>
            {activeFmtLabel}
            <svg
              width="12" height="12" viewBox="0 0 12 12" fill="none"
              style={{ transition: 'transform 0.18s', transform: fmtOpen ? 'rotate(180deg)' : 'rotate(0deg)', marginLeft: 2 }}
            >
              <path d="M2.5 4.5L6 8L9.5 4.5" stroke="#2F8F6A" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>

          {fmtOpen && (
            <div style={{
              position: 'absolute', top: 'calc(100% + 6px)', left: 0, zIndex: 200,
              background: '#fff', border: '1px solid #e2e8f0', borderRadius: 10,
              boxShadow: '0 8px 24px rgba(0,0,0,0.10), 0 2px 6px rgba(0,0,0,0.07)',
              padding: '5px', minWidth: 148, animation: 'tvDropIn 0.14s ease',
            }}>
              <style>{`@keyframes tvDropIn{from{opacity:0;transform:translateY(-6px) scale(0.97)}to{opacity:1;transform:translateY(0) scale(1)}}`}</style>
              {FORMAT_OPTIONS.map(opt => {
                const selected = tableFormat === opt.value;
                return (
                  <div
                    key={opt.value}
                    onClick={() => { onTableFormatChange?.(opt.value); setFmtOpen(false); }}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px',
                      borderRadius: 7, cursor: 'pointer', fontSize: 13,
                      fontWeight: selected ? 600 : 400,
                      color: selected ? '#2D4A3E' : '#374151',
                      background: selected ? '#E8F5E9' : 'transparent',
                    }}
                    onMouseEnter={e => { if (!selected) e.currentTarget.style.background = '#F2FBF7'; }}
                    onMouseLeave={e => { e.currentTarget.style.background = selected ? '#E8F5E9' : 'transparent'; }}
                  >
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                      {selected && <path d="M2.5 7L5.5 10L11.5 4" stroke="#2F8F6A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>}
                    </svg>
                    {opt.label}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Auto-save status chip */}
        {saveStatus !== 'idle' && (
          <span style={{
            marginLeft: 'auto',
            fontSize: 11, fontWeight: 500,
            color: saveStatus === 'saved' ? '#16a34a' : '#f59e0b',
            background: saveStatus === 'saved' ? '#f0fdf4' : '#fffbeb',
            border: `1px solid ${saveStatus === 'saved' ? '#bbf7d0' : '#fde68a'}`,
            borderRadius: 20, padding: '2px 10px',
            transition: 'all 0.3s ease',
            userSelect: 'none',
          }}>
            {saveStatus === 'saved' ? '✓ Saved' : '● Saving…'}
          </span>
        )}
      </div>
      <div
        className="w-full overflow-auto"
        ref={scrollContainerRef}
        onScroll={handleScroll}
        style={{ flex: 1, minHeight: 0, overflow: 'auto', position: 'relative', overscrollBehavior: 'contain' }}
      >
        {/* Inner div: sets total scroll dimensions */}
        <div style={{ width: totalContentW, minWidth: '100%', position: 'relative' }}>

          {/*  HEADER ROW 1 – Groups  */}
          <div style={{
            display: 'flex', position: 'sticky', top: 0, zIndex: 25,
            height: HEADER_H, background: '#f9fafb', borderBottom: '1px solid #e5e7eb',
          }}>
            <div style={{
              position: 'sticky', left: 0, zIndex: 30,
              width: ROW_NUM_W, minWidth: ROW_NUM_W, flexShrink: 0,
              background: '#f9fafb', borderRight: '1px solid #e5e7eb',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              {isXY && (
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                  <rect x="1" y="1" width="14" height="14" rx="2" stroke="#9ca3af" strokeWidth="1.4"/>
                  <line x1="1" y1="6.5" x2="15" y2="6.5" stroke="#9ca3af" strokeWidth="1"/>
                  <line x1="6.5" y1="1" x2="6.5" y2="15" stroke="#9ca3af" strokeWidth="1"/>
                </svg>
              )}
            </div>
            {leftPad > 0 && <div style={{ width: leftPad, minWidth: leftPad, flexShrink: 0 }} />}
            {visibleCols.map(({ col, w }, idx) => {
              const ci         = firstCol + idx;
              const phantom    = isPhantom(col);
              const groupLabel = groupNames[col] || autoGroupLabel(ci);
              const editing    = isEditing('group', col, null);
              const isFirstXY  = isXY && ci === 0;
              const hdrInRange = isHeaderInRange(ci);
              const isHdrActive = selectedCell?.rowIdx === null && selectedCell?.colIdx === ci && !editState;
              return (
                <div key={`g-${idx}-${col}`} style={{
                  width: w, minWidth: w, height: HEADER_H, flexShrink: 0,
                  position: 'relative', borderRight: '1px solid #e5e7eb',
                  background: editing ? '#fff' : hdrInRange && isMultiRange ? '#E8F5E9' : isFirstXY ? '#F2FBF7' : '#f9fafb',
                  boxShadow: isHdrActive ? 'inset 0 0 0 2px #2F8F6A' : 'none',
                  display: 'flex', alignItems: 'center',
                }}>
                  {editing ? (
                    <input ref={inputRef} value={editDraft}
                      onChange={e => setEditDraft(e.target.value)}
                      onBlur={commitEdit} onKeyDown={onInputKeyDown}
                      style={{ ...inlineInput, fontWeight: 600, textAlign: 'center', boxShadow: 'inset 0 0 0 2px #2F8F6A' }}
                    />
                  ) : (
                    <span
                      onContextMenu={() => {
                        // Right-click must target the clicked column (unless it is already inside
                        // the current selection), otherwise Delete Column(s) hits a stale selection.
                        if (!hdrInRange) {
                          setSelectionAnchor({ colIdx: ci, rowIdx: null });
                          setSelectedCell({ colIdx: ci, rowIdx: null });
                          cancelEdit();
                        }
                        containerRef.current?.focus();
                      }}
                      onClick={(e) => {
                        if (e.shiftKey && selectedCell) {
                          setSelectedCell({ colIdx: ci, rowIdx: null });
                        } else {
                          setSelectionAnchor({ colIdx: ci, rowIdx: null });
                          setSelectedCell({ colIdx: ci, rowIdx: null });
                          cancelEdit();
                        }
                        containerRef.current?.focus();
                      }}
                      onDoubleClick={() => {
                        if (!isFirstXY) startEdit('group', col, null, groupLabel);
                      }}
                      style={{
                        display: 'block', width: '100%', padding: '0 8px',
                        fontWeight: 600, textAlign: 'center', overflow: 'hidden',
                        textOverflow: 'ellipsis', whiteSpace: 'nowrap', userSelect: 'none',
                        color: isFirstXY ? '#2D4A3E' : phantom ? '#d1d5db' : '#374151',
                        cursor: isFirstXY ? 'default' : 'cell',
                        fontStyle: phantom && !isFirstXY ? 'italic' : 'normal',
                      }}
                    >
                      {isFirstXY ? 'X' : groupLabel}
                    </span>
                  )}
                  <div onMouseDown={e => onResizeMouseDown(e, col)} style={resizeHandle}
                    onMouseEnter={e => { e.currentTarget.style.background = 'rgba(47,143,106,0.5)'; }}
                    onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
                  />
                </div>
              );
            })}
            {rightPad > 0 && <div style={{ width: rightPad, minWidth: rightPad, flexShrink: 0 }} />}
          </div>

          {/*  HEADER ROW 2 – Subheaders  */}
          <div style={{
            display: 'flex', position: 'sticky', top: HEADER_H, zIndex: 25,
            height: HEADER_H, background: '#fff', borderBottom: '1px solid #e5e7eb',
          }}>
            <div style={{
              position: 'sticky', left: 0, zIndex: 30,
              width: ROW_NUM_W, minWidth: ROW_NUM_W, flexShrink: 0,
              background: '#fff', borderRight: '1px solid #e5e7eb',
            }} />
            {leftPad > 0 && <div style={{ width: leftPad, minWidth: leftPad, flexShrink: 0 }} />}
            {visibleCols.map(({ col, w }, idx) => {
              const ci        = firstCol + idx;
              const phantom   = isPhantom(col);
              const editing   = isEditing('header', col, null);
              const isFirstXY = isXY && ci === 0;
              const hdrInRange = isHeaderInRange(ci);
              const isHdrActive = selectedCell?.rowIdx === null && selectedCell?.colIdx === ci && !editState;
              return (
                <div key={`h-${idx}-${col}`} style={{
                  width: w, minWidth: w, height: HEADER_H, flexShrink: 0,
                  position: 'relative', borderRight: '1px solid #e5e7eb',
                  background: editing ? '#fff' : hdrInRange && isMultiRange ? '#E8F5E9' : isFirstXY ? '#F2FBF7' : '#fff',
                  boxShadow: isHdrActive ? 'inset 0 0 0 2px #2F8F6A' : 'none',
                  display: 'flex', alignItems: 'center',
                }}>
                  {editing ? (
                    <input ref={inputRef} value={editDraft}
                      onChange={e => setEditDraft(e.target.value)}
                      onBlur={commitEdit} onKeyDown={onInputKeyDown}
                      style={{ ...inlineInput, boxShadow: 'inset 0 0 0 2px #2F8F6A' }}
                    />
                  ) : (
                    <span
                      onContextMenu={() => {
                        // Right-click must target the clicked column (unless it is already inside
                        // the current selection), otherwise Delete Column(s) hits a stale selection.
                        if (!hdrInRange) {
                          setSelectionAnchor({ colIdx: ci, rowIdx: null });
                          setSelectedCell({ colIdx: ci, rowIdx: null });
                          cancelEdit();
                        }
                        containerRef.current?.focus();
                      }}
                      onClick={(e) => {
                        if (e.shiftKey && selectedCell) {
                          setSelectedCell({ colIdx: ci, rowIdx: null });
                        } else {
                          setSelectionAnchor({ colIdx: ci, rowIdx: null });
                          setSelectedCell({ colIdx: ci, rowIdx: null });
                          cancelEdit();
                        }
                        containerRef.current?.focus();
                      }}
                      onDoubleClick={() => {
                        startEdit('header', col, null, phantom ? '' : col);
                      }}
                      style={{
                        display: 'block', width: '100%', padding: '0 8px',
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        userSelect: 'none', cursor: 'cell',
                        color: phantom ? '#d1d5db' : '#374151',
                        fontStyle: phantom ? 'italic' : 'normal',
                      }}
                    >
                      {phantom ? 'Title' : col}
                    </span>
                  )}
                  <div onMouseDown={e => onResizeMouseDown(e, col)} style={resizeHandle}
                    onMouseEnter={e => { e.currentTarget.style.background = 'rgba(47,143,106,0.5)'; }}
                    onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
                  />
                </div>
              );
            })}
            {rightPad > 0 && <div style={{ width: rightPad, minWidth: rightPad, flexShrink: 0 }} />}
          </div>

          {/*  HEADER ROW 3 – XY markers  */}
          {isXY && (
            <div style={{
              display: 'flex', position: 'sticky', top: HEADER_H * 2, zIndex: 25,
              height: HEADER_H, background: '#F2FBF7', borderBottom: '2px solid #A7F3D0',
            }}>
              <div style={{
                position: 'sticky', left: 0, zIndex: 30,
                width: ROW_NUM_W, minWidth: ROW_NUM_W, flexShrink: 0,
                background: '#F2FBF7', borderRight: '1px solid #e5e7eb',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <path d="M2 10L10 2M7 2H10V5" stroke="#9ca3af" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </div>
              {leftPad > 0 && <div style={{ width: leftPad, minWidth: leftPad, flexShrink: 0 }} />}
              {visibleCols.map(({ col, w }, idx) => {
                const ci      = firstCol + idx;
                const phantom = isPhantom(col);
                return (
                  <div key={`xy-${ci}-${col}`} style={{
                    width: w, minWidth: w, height: HEADER_H, flexShrink: 0,
                    borderRight: '1px solid #e5e7eb',
                    background: ci === 0 ? '#E8F5E9' : '#F2FBF7',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontWeight: 600, userSelect: 'none',
                    color: ci === 0 ? '#07634C' : phantom ? '#d1d5db' : '#6b7280',
                  }}>
                    {ci === 0 ? 'X' : 'Y'}
                  </div>
                );
              })}
              {rightPad > 0 && <div style={{ width: rightPad, minWidth: rightPad, flexShrink: 0 }} />}
            </div>
          )}

          {/*  TOP ROW SPACER  */}
          {topPad > 0 && <div style={{ height: topPad }} />}

          {/*  VISIBLE DATA ROWS  */}
          {Array.from({ length: lastRow - firstRow + 1 }, (_, i) => {
            const ri        = firstRow + i;
            const rowIsReal = ri < realRowCount;
            const row       = rowIsReal ? tableData[ri] : null;
            return (
              <div
                key={ri}
                style={{ display: 'flex', height: ROW_H, borderBottom: '1px solid #f3f4f6' }}
                onMouseEnter={e => { e.currentTarget.style.background = 'rgba(232,245,233,0.35)'; }}
                onMouseLeave={e => { e.currentTarget.style.background = ''; }}
              >
                {/* Row number – sticky left — click / drag to select rows */}
                <div
                  onMouseDown={(e) => {
                    if (!rowIsReal) return;
                    if (e.button === 2) {
                      // Right-click: select single row for context menu, unless it is already part
                      // of the selected row range.
                      if (selRange && selRange.r1 !== null && selRange.r2 !== null && ri >= selRange.r1 && ri <= selRange.r2) {
                        containerRef.current?.focus();
                        return;
                      }
                      setSelectionAnchor({ colIdx: 0, rowIdx: ri });
                      setSelectedCell({ colIdx: realCols.length - 1, rowIdx: ri });
                      cancelEdit();
                      containerRef.current?.focus();
                      return;
                    }
                    if (e.button !== 0) return;
                    e.preventDefault(); // prevent text selection while dragging
                    cancelEdit();
                    if (e.shiftKey && selectionAnchor) {
                      // Shift+click extends existing row selection
                      setSelectedCell({ colIdx: realCols.length - 1, rowIdx: ri });
                      setSelectionAnchor(prev => ({ ...prev, colIdx: 0 }));
                    } else {
                      setSelectionAnchor({ colIdx: 0, rowIdx: ri });
                      setSelectedCell({ colIdx: realCols.length - 1, rowIdx: ri });
                    }
                    rowDragRef.current = { active: true, anchorRow: ri };
                    containerRef.current?.focus();
                  }}
                  onMouseEnter={() => {
                    if (!rowIsReal || !rowDragRef.current.active) return;
                    const anchorRow = rowDragRef.current.anchorRow;
                    setSelectionAnchor({ colIdx: 0, rowIdx: anchorRow });
                    setSelectedCell({ colIdx: realCols.length - 1, rowIdx: ri });
                  }}
                  style={{
                    position: 'sticky', left: 0, zIndex: 10,
                    width: ROW_NUM_W, minWidth: ROW_NUM_W, flexShrink: 0,
                    background: isInRange(0, ri) && rowIsReal ? '#E8F5E9' : '#f9fafb',
                    borderRight: '1px solid #e5e7eb',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 11, color: rowIsReal ? '#9ca3af' : '#d1d5db',
                    fontWeight: 500, userSelect: 'none',
                    cursor: rowIsReal ? 'row-resize' : 'default',
                  }}>
                  {ri + 1}
                </div>

                {/* Left column spacer */}
                {leftPad > 0 && <div style={{ width: leftPad, minWidth: leftPad, flexShrink: 0 }} />}

                {/* Visible cells */}
                {visibleCols.map(({ col, w }, idx) => {
                  const ci        = firstCol + idx;
                  const phantom   = isPhantom(col);
                  const raw       = rowIsReal ? (row?.[col] ?? '') : '';
                  const cellVal   = String(raw);
                  const editing   = isEditing('data', col, ri);
                  const isFirstXY = isXY && ci === 0;
                  const inRange = isInRange(ci, ri);
                  const isActive = selectedCell?.colIdx === ci && selectedCell?.rowIdx === ri;
                  // Corner cell = bottom-right of the selection range (where the dot sits)
                  const isCornerCell = selRange
                    ? (ri === selRange.r2 && ci === selRange.c2)
                    : isActive;
                  return (
                    <div
                      key={`c-${ri}-${ci}-${col}`}
                      onMouseDown={(e) => {
                        if (e.button === 2) {
                          // Right-click: select this cell for context menu -- unless it is already
                          // inside a multi-cell selection, which the menu should act on as a whole.
                          const insideRange = !!selRange && selRange.r1 !== null && selRange.r2 !== null
                            && ci >= selRange.c1 && ci <= selRange.c2 && ri >= selRange.r1 && ri <= selRange.r2;
                          if (!e.shiftKey && !insideRange) {
                            setSelectionAnchor({ colIdx: ci, rowIdx: ri });
                            setSelectedCell({ colIdx: ci, rowIdx: ri });
                            cancelEdit();
                          }
                          containerRef.current?.focus();
                          return;
                        }
                        if (e.button !== 0 || editing) return;
                        e.preventDefault();
                        cancelEdit();
                        if (e.shiftKey && selectionAnchor) {
                          // Shift+click extends from existing anchor
                          setSelectedCell({ colIdx: ci, rowIdx: ri });
                        } else {
                          setSelectionAnchor({ colIdx: ci, rowIdx: ri });
                          setSelectedCell({ colIdx: ci, rowIdx: ri });
                        }
                        cellDragRef.current = { active: true };
                        containerRef.current?.focus();
                      }}
                      onMouseEnter={() => {
                        if (!cellDragRef.current.active) return;
                        setSelectedCell({ colIdx: ci, rowIdx: ri });
                      }}
                      onDoubleClick={() => {
                        if (!editing) startEdit('data', col, ri, cellVal);
                        containerRef.current?.focus();
                      }}
                      style={{
                        position: 'relative',
                        width: w, minWidth: w, height: ROW_H, flexShrink: 0,
                        borderRight: '1px solid #f3f4f6',
                        overflow: isCornerCell && !editState ? 'visible' : 'hidden',
                        cursor: 'cell',
                        background: editing
                          ? '#fff'
                          : inRange && isMultiRange
                            ? '#E8F5E9'
                            : isFirstXY
                              ? 'rgba(232,245,233,0.5)'
                              : 'transparent',
                        boxShadow: editing
                          ? 'inset 0 0 0 2px #2F8F6A'
                          : isActive && !editState
                            ? 'inset 0 0 0 2px #2F8F6A'
                            : 'none',
                      }}
                    >
                      {/* Inner content wrapper always clips text */}
                      <div style={{ display: 'flex', alignItems: 'center', width: '100%', height: '100%', overflow: 'hidden' }}>
                        {editing ? (
                          <input
                            ref={inputRef}
                            value={editDraft}
                            onChange={e => setEditDraft(e.target.value)}
                            onBlur={commitEdit}
                            onKeyDown={onInputKeyDown}
                            style={{
                              ...inlineInput,
                              textAlign: isFirstXY ? 'right' : 'left',
                              color: isFirstXY ? '#07634C' : '#1f2937',
                            }}
                          />
                        ) : (
                          <span style={{
                            display: 'block', width: '100%', padding: '0 8px',
                            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                            lineHeight: `${ROW_H}px`, userSelect: 'none', pointerEvents: 'none',
                            textAlign: isFirstXY ? 'right' : 'left',
                            color: phantom && !cellVal ? 'transparent' : isFirstXY ? '#07634C' : '#1f2937',
                          }}>
                            {cellVal}
                          </span>
                        )}
                      </div>
                      {/* Fill handle dot — drag right to extend columns, drag down to extend rows */}
                      {isCornerCell && !editState && (
                        <div
                          onMouseDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            fillDragRef.current = {
                              active: true,
                              direction: null,
                              startX: e.clientX,
                              startY: e.clientY,
                              anchorRow: selRange?.r1 ?? ri,
                              anchorCol: selRange?.c1 ?? ci,
                            };
                            setSelectionAnchor({ rowIdx: selRange?.r1 ?? ri, colIdx: selRange?.c1 ?? ci });
                            setSelectedCell({ rowIdx: selRange?.r2 ?? ri, colIdx: selRange?.c2 ?? ci });
                          }}
                          style={{
                            position: 'absolute', bottom: -4, right: -4,
                            width: 8, height: 8,
                            background: '#2F8F6A',
                            border: '2px solid #fff',
                            borderRadius: 1,
                            cursor: 'crosshair',
                            zIndex: 20,
                          }}
                        />
                      )}
                    </div>
                  );
                })}

                {/* Right column spacer */}
                {rightPad > 0 && <div style={{ width: rightPad, minWidth: rightPad, flexShrink: 0 }} />}
              </div>
            );
          })}

          {/*  BOTTOM ROW SPACER  */}
          {bottomPad > 0 && <div style={{ height: bottomPad }} />}

        </div>
      </div>
    </div>

    {/* ── Context Menu ─────────────────────────────────── */}
    {ctxMenu && createPortal(
      <div
        ref={ctxMenuRef}
        onMouseDown={e => e.stopPropagation()}
        style={{
          position: 'fixed', left: ctxMenu.ax, top: ctxMenu.ay, zIndex: 9999,
          background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8,
          boxShadow: '0 4px 20px rgba(0,0,0,0.13)', minWidth: 210,
          padding: '4px 0', fontSize: 13, userSelect: 'none',
          maxHeight: 'calc(100vh - 16px)', overflowY: 'auto',
          visibility: ctxMenu.ready ? 'visible' : 'hidden',
        }}
      >
        {/* Cut */}
        <div
          onClick={() => { handleCut(); setCtxMenu(null); }}
          style={{ padding: '8px 16px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, color: '#1f2937' }}
          onMouseEnter={e => e.currentTarget.style.background = '#f3f4f6'}
          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M2 2l12 12M2 14l4.5-4.5M10.5 5.5L14 2" stroke="#6b7280" strokeWidth="1.5" strokeLinecap="round"/><circle cx="4" cy="13" r="1.8" stroke="#6b7280" strokeWidth="1.3"/><circle cx="12" cy="13" r="1.8" stroke="#6b7280" strokeWidth="1.3"/></svg>
          Cut
          <span style={{ marginLeft: 'auto', color: '#9ca3af', fontSize: 11 }}>Ctrl+X</span>
        </div>

        {/* Copy */}
        <div
          onClick={() => { handleCopy(); setCtxMenu(null); }}
          style={{ padding: '8px 16px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, color: '#1f2937' }}
          onMouseEnter={e => e.currentTarget.style.background = '#f3f4f6'}
          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><rect x="5" y="1" width="8" height="10" rx="1.5" stroke="#6b7280" strokeWidth="1.3"/><rect x="2" y="5" width="8" height="10" rx="1.5" stroke="#6b7280" strokeWidth="1.3" fill="#fff"/></svg>
          Copy
          <span style={{ marginLeft: 'auto', color: '#9ca3af', fontSize: 11 }}>Ctrl+C</span>
        </div>

        {/* Clear Contents (individual cell delete) */}
        <div
          onClick={() => { handleClearContents(); setCtxMenu(null); }}
          style={{ padding: '8px 16px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, color: '#1f2937' }}
          onMouseEnter={e => e.currentTarget.style.background = '#f3f4f6'}
          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><rect x="2.5" y="3.5" width="11" height="9" rx="1.5" stroke="#6b7280" strokeWidth="1.4"/><path d="M6 6.5l4 3M10 6.5l-4 3" stroke="#6b7280" strokeWidth="1.4" strokeLinecap="round"/></svg>
          {t('sheet.ctx.clearContents')}
          <span style={{ marginLeft: 'auto', color: '#9ca3af', fontSize: 11 }}>Del</span>
        </div>

        <div style={{ height: 1, background: '#e5e7eb', margin: '4px 0' }} />

        {/* Delete Row(s) */}
        <div
          onClick={() => { handleDeleteRows?.(getSelRows()); setCtxMenu(null); }}
          style={{ padding: '8px 16px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, color: '#1f2937' }}
          onMouseEnter={e => e.currentTarget.style.background = '#f3f4f6'}
          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><rect x="1" y="5" width="14" height="2" rx="1" fill="#6b7280"/><rect x="1" y="9" width="14" height="2" rx="1" fill="#ef4444"/><path d="M2 13h12" stroke="#ef4444" strokeWidth="1.5" strokeLinecap="round"/></svg>
          Delete Row(s)
        </div>

        {/* Delete Column(s) */}
        <div
          onClick={() => { handleDeleteCols?.(getSelCols()); setCtxMenu(null); }}
          style={{ padding: '8px 16px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, color: '#1f2937' }}
          onMouseEnter={e => e.currentTarget.style.background = '#f3f4f6'}
          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><rect x="5" y="1" width="2" height="14" rx="1" fill="#6b7280"/><rect x="9" y="1" width="2" height="14" rx="1" fill="#ef4444"/><path d="M13 2v12" stroke="#ef4444" strokeWidth="1.5" strokeLinecap="round"/></svg>
          Delete Column(s)
        </div>

        <div style={{ height: 1, background: '#e5e7eb', margin: '4px 0' }} />

        {/* Delete Cells → Shift Up */}
        <div
          onClick={() => { handleDeleteCells?.(getSelRows(), getSelCols(), 'up'); setCtxMenu(null); }}
          style={{ padding: '8px 16px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, color: '#1f2937' }}
          onMouseEnter={e => e.currentTarget.style.background = '#f3f4f6'}
          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M8 12V4M8 4l-3 3M8 4l3 3" stroke="#6366f1" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
          Delete Cells — shift up
        </div>

        {/* Delete Cells → Shift Left */}
        <div
          onClick={() => { handleDeleteCells?.(getSelRows(), getSelCols(), 'left'); setCtxMenu(null); }}
          style={{ padding: '8px 16px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, color: '#1f2937' }}
          onMouseEnter={e => e.currentTarget.style.background = '#f3f4f6'}
          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M12 8H4M4 8l3-3M4 8l3 3" stroke="#6366f1" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
          Delete Cells — shift left
        </div>

        <div style={{ height: 1, background: '#e5e7eb', margin: '4px 0' }} />

        {/* Insert Row Above */}
        <div
          onClick={() => { const r = getSelRows()[0]; if (r != null) handleInsertRows?.(r, 'above'); setCtxMenu(null); }}
          style={{ padding: '8px 16px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, color: '#1f2937' }}
          onMouseEnter={e => e.currentTarget.style.background = '#f3f4f6'}
          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><rect x="1" y="2" width="14" height="2" rx="1" fill="#10b981"/><path d="M8 14V7M8 7l-3 3M8 7l3 3" stroke="#10b981" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
          Insert Row Above
        </div>

        {/* Insert Row Below */}
        <div
          onClick={() => { const r = getSelRows().slice(-1)[0]; if (r != null) handleInsertRows?.(r, 'below'); setCtxMenu(null); }}
          style={{ padding: '8px 16px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, color: '#1f2937' }}
          onMouseEnter={e => e.currentTarget.style.background = '#f3f4f6'}
          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><rect x="1" y="12" width="14" height="2" rx="1" fill="#10b981"/><path d="M8 2v7m0 0 3-3M8 9l-3-3" stroke="#10b981" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
          Insert Row Below
        </div>

        <div style={{ height: 1, background: '#e5e7eb', margin: '4px 0' }} />

        {/* Insert Column Before */}
        <div
          onClick={() => { const c = getSelCols()[0]; if (c) handleInsertCols?.(c, 'before'); setCtxMenu(null); }}
          style={{ padding: '8px 16px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, color: '#1f2937' }}
          onMouseEnter={e => e.currentTarget.style.background = '#f3f4f6'}
          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><rect x="2" y="1" width="2" height="14" rx="1" fill="#10b981"/><path d="M14 8H7M7 8l3-3M7 8l3 3" stroke="#10b981" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
          Insert Column Before
        </div>

        {/* Insert Column After */}
        <div
          onClick={() => { const c = getSelCols().slice(-1)[0]; if (c) handleInsertCols?.(c, 'after'); setCtxMenu(null); }}
          style={{ padding: '8px 16px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, color: '#1f2937' }}
          onMouseEnter={e => e.currentTarget.style.background = '#f3f4f6'}
          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><rect x="12" y="1" width="2" height="14" rx="1" fill="#10b981"/><path d="M2 8h7M9 8l-3-3M9 8l-3 3" stroke="#10b981" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
          Insert Column After
        </div>

        <div style={{ height: 1, background: '#e5e7eb', margin: '4px 0' }} />

        {/* Insert Cells — Shift Down */}
        <div
          onClick={() => { handleInsertCells?.(getSelRows(), getSelCols(), 'down'); setCtxMenu(null); }}
          style={{ padding: '8px 16px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, color: '#1f2937' }}
          onMouseEnter={e => e.currentTarget.style.background = '#f3f4f6'}
          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M8 4v8m0 8 3-3M8 12l-3-3" stroke="#10b981" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/><rect x="4" y="3" width="8" height="2" rx="1" fill="#10b981" opacity="0.4"/></svg>
          Insert Cells — shift down
        </div>

        {/* Insert Cells — Shift Right */}
        <div
          onClick={() => { handleInsertCells?.(getSelRows(), getSelCols(), 'right'); setCtxMenu(null); }}
          style={{ padding: '8px 16px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, color: '#1f2937' }}
          onMouseEnter={e => e.currentTarget.style.background = '#f3f4f6'}
          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M4 8h8m0 0-3-3m3 3-3 3" stroke="#10b981" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/><rect x="3" y="4" width="2" height="8" rx="1" fill="#10b981" opacity="0.4"/></svg>
          Insert Cells — shift right
        </div>
      </div>,
      document.body
    )}
    </>
  );
}
