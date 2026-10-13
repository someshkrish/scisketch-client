/**
 * graphSheetsReducer.js
 * Reducer for managing sheets, cell modifications, and lightweight undo/redo history stacks.
 */

export const initialGraphSheetsState = {
    sheets: [], // array of { id, name, fileId, data: null, columns: [], columnTypes: [], tableFormat: 'xy', dirty: false }
    undoStack: [], // history actions
    redoStack: []
};

// The parts of a sheet a structural edit (row/column insert or delete, header rename) can change.
const pickSheetShape = (sheet) => ({
    data: sheet.data,
    columns: sheet.columns,
    items: sheet.items,
    columnTypes: sheet.columnTypes
});

export function graphSheetsReducer(state, action) {
    switch (action.type) {
        case 'INIT_SHEETS': {
            const sheets = action.payload.map(s => ({
                id: s.id,
                backendId: s.id,
                name: s.name,
                fileId: s.fileId,
                data: null,
                columns: s.project_metadata?.columns || [],
                columnTypes: s.project_metadata?.columnTypes || [],
                tableFormat: s.project_metadata?.tableFormat || 'xy',
                items: s.project_metadata?.items || [],
                dirty: false
            }));
            return {
                ...state,
                sheets,
                undoStack: [],
                redoStack: []
            };
        }

        case 'SET_SHEETS_DIRECT': {
            return {
                ...state,
                sheets: action.payload
            };
        }

        case 'SET_SHEET_DATA': {
            const sheets = state.sheets.map((s, idx) => {
                if (idx !== action.payload.sheetIndex) return s;
                return {
                    ...s,
                    data: action.payload.data,
                    columns: action.payload.columns || s.columns,
                    columnTypes: action.payload.columnTypes || s.columnTypes,
                    tableFormat: action.payload.tableFormat || s.tableFormat,
                    dirty: false
                };
            });
            return { ...state, sheets };
        }

        case 'UPDATE_CELL': {
            const { sheetIndex, rowIndex, colKey, value } = action.payload;
            const sheet = state.sheets[sheetIndex];
            if (!sheet) return state;

            const rows = [...(sheet.data || [])];
            while (rows.length <= rowIndex) {
                rows.push({});
            }
            const oldVal = rows[rowIndex][colKey] ?? "";
            if (oldVal === value) return state;

            rows[rowIndex] = {
                ...rows[rowIndex],
                [colKey]: value
            };

            const newSheets = state.sheets.map((s, idx) => {
                if (idx !== sheetIndex) return s;
                const nextCols = s.columns.includes(colKey) ? s.columns : [...s.columns, colKey];
                return { ...s, data: rows, columns: nextCols, dirty: true };
            });

            const historyEntry = {
                type: 'cell_change',
                sheetIndex,
                fileId: sheet.fileId || sheet.id,
                row: rowIndex,
                col: colKey,
                oldVal,
                newVal: value
            };

            return {
                ...state,
                sheets: newSheets,
                undoStack: [...state.undoStack, historyEntry],
                redoStack: []
            };
        }

        case 'UPDATE_CELL_BATCH': {
            const { sheetIndex, changes, ensureColumns } = action.payload;
            const sheet = state.sheets[sheetIndex];
            if (!sheet) return state;

            const rows = [...(sheet.data || [])];
            const historyBatch = [];
            const nextColsSet = new Set(sheet.columns);
            // Columns that must exist, in grid order, even if no pasted cell touches them (e.g. the
            // empty columns between the last real one and a paste origin further right).
            // Registering them first keeps pasted columns at the clicked position instead of
            // being appended right after the last real column.
            let addedColumns = false;
            (ensureColumns || []).forEach(k => {
                if (!nextColsSet.has(k)) { nextColsSet.add(k); addedColumns = true; }
            });

            changes.forEach(change => {
                while (rows.length <= change.rowIndex) {
                    rows.push({});
                }
                const oldVal = rows[change.rowIndex][change.colKey] ?? "";
                if (oldVal !== change.value) {
                    rows[change.rowIndex] = {
                        ...rows[change.rowIndex],
                        [change.colKey]: change.value
                    };
                    nextColsSet.add(change.colKey);
                    historyBatch.push({
                        type: 'cell_change',
                        sheetIndex,
                        fileId: sheet.fileId || sheet.id,
                        row: change.rowIndex,
                        col: change.colKey,
                        oldVal,
                        newVal: change.value
                    });
                }
            });

            if (historyBatch.length === 0 && !addedColumns) return state;

            const newSheets = state.sheets.map((s, idx) => {
                if (idx !== sheetIndex) return s;
                return { ...s, data: rows, columns: Array.from(nextColsSet), dirty: true };
            });

            // A paste that created columns changes the sheet's shape, which cell-level history
            // can't revert -- record it as one snapshot step instead.
            const historyEntry = addedColumns
                ? { kind: 'snapshot', sheetIndex, before: pickSheetShape(sheet) }
                : historyBatch;

            return {
                ...state,
                sheets: newSheets,
                undoStack: [...state.undoStack, historyEntry],
                redoStack: []
            };
        }

        case 'PUSH_SNAPSHOT': {
            const { sheetIndex, before } = action.payload;
            return {
                ...state,
                undoStack: [...state.undoStack, { kind: 'snapshot', sheetIndex, before }],
                redoStack: []
            };
        }

        case 'UNDO': {
            if (state.undoStack.length === 0) return state;
            const nextUndo = [...state.undoStack];
            const actionEntry = nextUndo.pop();

            const newSheets = [...state.sheets];

            // Structural edit (insert/delete rows or columns, header rename): swap the whole
            // sheet shape back, remembering the current shape so REDO can restore it.
            if (actionEntry && actionEntry.kind === 'snapshot') {
                const s = newSheets[actionEntry.sheetIndex];
                if (!s) return { ...state, undoStack: nextUndo };
                const after = pickSheetShape(s);
                newSheets[actionEntry.sheetIndex] = { ...s, ...actionEntry.before, dirty: true };
                return {
                    ...state,
                    sheets: newSheets,
                    undoStack: nextUndo,
                    redoStack: [...state.redoStack, { ...actionEntry, after }]
                };
            }

            const revertCell = (change) => {
                const s = newSheets[change.sheetIndex];
                if (!s || !s.data) return;
                const nextRows = [...s.data];
                nextRows[change.row] = {
                    ...nextRows[change.row],
                    [change.col]: change.oldVal
                };
                newSheets[change.sheetIndex] = { ...s, data: nextRows, dirty: true };
            };

            if (Array.isArray(actionEntry)) {
                for (let i = actionEntry.length - 1; i >= 0; i--) {
                    revertCell(actionEntry[i]);
                }
            } else {
                revertCell(actionEntry);
            }

            return {
                ...state,
                sheets: newSheets,
                undoStack: nextUndo,
                redoStack: [...state.redoStack, actionEntry]
            };
        }

        case 'REDO': {
            if (state.redoStack.length === 0) return state;
            const nextRedo = [...state.redoStack];
            const actionEntry = nextRedo.pop();

            const newSheets = [...state.sheets];

            if (actionEntry && actionEntry.kind === 'snapshot') {
                const s = newSheets[actionEntry.sheetIndex];
                if (!s) return { ...state, redoStack: nextRedo };
                const before = pickSheetShape(s);
                newSheets[actionEntry.sheetIndex] = { ...s, ...actionEntry.after, dirty: true };
                return {
                    ...state,
                    sheets: newSheets,
                    redoStack: nextRedo,
                    undoStack: [...state.undoStack, { kind: 'snapshot', sheetIndex: actionEntry.sheetIndex, before }]
                };
            }

            const applyCell = (change) => {
                const s = newSheets[change.sheetIndex];
                if (!s || !s.data) return;
                const nextRows = [...s.data];
                nextRows[change.row] = {
                    ...nextRows[change.row],
                    [change.col]: change.newVal
                };
                newSheets[change.sheetIndex] = { ...s, data: nextRows, dirty: true };
            };

            if (Array.isArray(actionEntry)) {
                actionEntry.forEach(applyCell);
            } else {
                applyCell(actionEntry);
            }

            return {
                ...state,
                sheets: newSheets,
                undoStack: [...state.undoStack, actionEntry],
                redoStack: nextRedo
            };
        }

        case 'ADD_SHEET': {
            const newSheet = {
                id: action.payload.id,
                backendId: action.payload.id,
                name: action.payload.name,
                fileId: action.payload.fileId,
                data: action.payload.data || [],
                columns: action.payload.columns || [],
                columnTypes: action.payload.columnTypes || [],
                tableFormat: action.payload.tableFormat || 'xy',
                items: action.payload.items || [],
                dirty: false
            };
            return {
                ...state,
                sheets: [...state.sheets, newSheet]
            };
        }

        case 'DELETE_SHEET': {
            const newSheets = state.sheets.filter((_, idx) => idx !== action.payload.sheetIndex);
            return {
                ...state,
                sheets: newSheets,
                undoStack: [],
                redoStack: []
            };
        }

        case 'RENAME_SHEET': {
            const newSheets = state.sheets.map((s, idx) => {
                if (idx !== action.payload.sheetIndex) return s;
                return { ...s, name: action.payload.newName };
            });
            return { ...state, sheets: newSheets };
        }

        case 'CLEAR_DIRTY': {
            const cleanSheets = state.sheets.map(s => ({ ...s, dirty: false }));
            return { ...state, sheets: cleanSheets };
        }

        // Clears dirty only for sheets that are still the exact object that was saved (action.payload = the
        // snapshot). Every edit builds a new sheet object, so one edited while the save was in flight stays
        // dirty and goes out with the next sync (DG3).
        case 'CLEAR_DIRTY_IF_UNCHANGED': {
            const saved = action.payload || [];
            const cleanSheets = state.sheets.map(s => (saved.includes(s) ? { ...s, dirty: false } : s));
            return { ...state, sheets: cleanSheets };
        }

        case 'RESET': {
            return initialGraphSheetsState;
        }

        default:
            return state;
    }
}
