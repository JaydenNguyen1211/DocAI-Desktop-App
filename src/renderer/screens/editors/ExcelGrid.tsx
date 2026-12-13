import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { t } from '../../locales';

/**
 * Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 1 — Excel's own real
 * cell-editing surface. genoffice's own `apps/sheets` is a full Univer-based
 * app (`@univerjs/*`, a canvas-rendered spreadsheet engine with its own
 * selection/formula-bar/cell-editor model, confirmed by reading
 * `apps/sheets/src/renderer/App.tsx`, `cell-mode.ts`, `data-tools-actions.ts`
 * in the real genoffice clone) — too large a dependency to transplant whole
 * into this one-process app in one round (disclosed in this round's own
 * report, not silently skipped). This ports genoffice's own real
 * *interaction shape* instead of its rendering engine:
 * - A real, addressable grid (A/B/C… column letters, 1-based row numbers —
 *   `data-tools-actions.ts`'s own `columnLetter`/`activeCellLabel` convention).
 * - A real "Ready / Enter / Edit" cell-mode distinction (`cell-mode.ts`'s own
 *   `CellMode` union): clicking a cell only *selects* it (Ready); typing a
 *   printable character starts editing in **replace** mode (Enter mode —
 *   the typed character replaces the cell's old content, matching Excel's
 *   own real "just start typing" behavior); double-click or F2 starts
 *   editing in **in-place** mode (Edit mode — the caret lands inside the
 *   existing text, nothing is replaced).
 * - Enter commits and moves the selection down a row; Tab commits and moves
 *   right; Escape cancels and restores the pre-edit value; blur commits —
 *   the same commit triggers genoffice's own editor bridge uses.
 * Each commit calls through `FileService.saveDirectEditCell()` (new, this
 * round) → genoffice's real `xlsx-gateway` `applyCellEditsToXlsx` — the
 * exact same write path the AI `setCell` change-set op already uses, not a
 * hand-rolled parallel one.
 */
export interface ExcelGridProps {
  fileId: string;
  sheetName: string;
  rows: string[][];
  /** Bob→Gwen→Kathy loop Round 3 — sparse same-shape formula overlay (see
   * `FileContent`'s `grid.formulas` doc comment in `src/shared/types.ts`).
   * `undefined`/missing means "no formula cells at all" or "no cell here is
   * a formula" — never treated as an error, just "show the value". */
  formulas?: (string | null)[][];
  /** `false` while an AI change_set is still pending on this file — same
   * concurrent-edit boundary Word's own `isEditableSurface` already applies
   * (see `EditorScreen.tsx`), never editable mid-review. */
  editable: boolean;
  /** Re-reads the file fresh from disk after a real write lands, the same
   * round-trip-proof discipline `EditorScreen.handleSave()` already uses —
   * never trusts the in-memory optimistic update alone. */
  onSaved: () => void;
}

/** genoffice `data-tools-actions.ts`'s own `columnLetter` convention:
 * 0→A, 1→B, …, 25→Z, 26→AA, … */
function columnLetter(index: number): string {
  let n = index;
  let out = '';
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return out;
}

interface Selected {
  row: number;
  col: number;
}

export function ExcelGrid({ fileId, sheetName, rows, formulas, editable, onSaved }: ExcelGridProps): ReactNode {
  // Deliberately no local synced copy of `rows` (a `useEffect` that calls
  // `setState` to mirror a prop is exactly the cascading-render anti-pattern
  // React's own docs warn against — https://react.dev/learn/you-might-not-need-an-effect).
  // `rows` is read directly; the only local state is the in-flight edit's
  // own typed value (never derived from a prop, so there's nothing to
  // resync). After a real commit, `onSaved()` triggers `EditorScreen.load()`,
  // which re-reads the file fresh from disk and passes a new `rows` prop
  // down — the same round-trip-proof discipline `EditorScreen.handleSave()`
  // already uses for Word, here too: the UI reflects the real committed
  // bytes, not an assumed optimistic value.
  const [selected, setSelected] = useState<Selected | null>(null);
  // Bob→Gwen→Kathy loop Round 3, item 14 — genoffice `cell-mode.ts`'s own
  // range-selection shape: `selected` stays the *anchor* cell (where typing/
  // double-click/F2 edit), `rangeEnd` is the opposite corner of a
  // shift+click/shift+arrow extended rectangle. `null` means "no range,
  // just the single anchor cell" — the common case, and the only state
  // single click/plain arrow-key nav ever produces.
  const [rangeEnd, setRangeEnd] = useState<Selected | null>(null);
  const [editingValue, setEditingValue] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Round 3, item 13 — editing has *two* possible input surfaces now (the
  // formula bar and the in-cell editor), both bound to the same shared
  // `editingValue`. A real bug found live while verifying this round's own
  // formula-bar work: the in-cell input's old unconditional `autoFocus`
  // steals DOM focus away from the formula bar the instant the user clicks
  // into it to start editing (`onFormulaBarFocus` -> `startEdit()` ->
  // re-render -> the in-cell input mounts with `autoFocus`) — the formula
  // bar's own `onBlur` then fires and (wrongly) commits the just-started,
  // unedited value before the user types anything. Fixed by replacing the
  // unconditional `autoFocus` with this effect, which only steals focus
  // into the in-cell input when the formula bar doesn't already have it,
  // plus a `relatedTarget` guard on both inputs' own `onBlur` so focus
  // moving between the pair never counts as "leaving the edit" (only focus
  // leaving *both* does).
  const cellInputRef = useRef<HTMLInputElement | null>(null);
  const formulaInputRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    if (editingValue === null) return;
    if (document.activeElement === formulaInputRef.current) return;
    cellInputRef.current?.focus();
    // Only re-run when editing starts/stops or the edited cell changes —
    // not on every `editingValue` keystroke, which would re-steal focus
    // away from the formula bar mid-type.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingValue !== null, selected?.row, selected?.col]);

  const colCount = Math.max(1, ...rows.map((r) => r.length));

  function cellValue(row: number, col: number): string {
    return rows[row]?.[col] ?? '';
  }

  /** The formula bar's own source of truth for the selected cell: the real
   * formula text when the cell is a formula (so editing starts from
   * `"=SUM(A1:A2)"`, never the cached number), the display value otherwise —
   * matching real Excel's own "formula bar always shows the formula" split. */
  function formulaOrValue(row: number, col: number): string {
    return formulas?.[row]?.[col] ?? cellValue(row, col);
  }

  function rangeBounds(): { r0: number; r1: number; c0: number; c1: number } | null {
    if (!selected || !rangeEnd) return null;
    return {
      r0: Math.min(selected.row, rangeEnd.row),
      r1: Math.max(selected.row, rangeEnd.row),
      c0: Math.min(selected.col, rangeEnd.col),
      c1: Math.max(selected.col, rangeEnd.col),
    };
  }

  function inRange(row: number, col: number): boolean {
    const bounds = rangeBounds();
    if (!bounds) return false;
    return row >= bounds.r0 && row <= bounds.r1 && col >= bounds.c0 && col <= bounds.c1;
  }

  async function commit(row: number, col: number, value: string): Promise<void> {
    setError(null);
    const res = await window.mazentas.file.setCellValue(fileId, sheetName, row, col, value);
    if (res.ok) {
      onSaved();
    } else {
      setError(res.error.message);
    }
  }

  function selectCell(row: number, col: number, extend = false): void {
    if (editingValue !== null) return;
    if (extend && selected) {
      // Shift+click (item 14): extend the range from the existing anchor,
      // the anchor itself never moves — matching real Excel's own
      // shift+click behavior, not a fresh single-cell selection.
      setRangeEnd({ row, col });
      return;
    }
    setSelected({ row, col });
    setRangeEnd(null);
  }

  function startEdit(row: number, col: number, initial?: string): void {
    setSelected({ row, col });
    setRangeEnd(null);
    setEditingValue(initial ?? formulaOrValue(row, col));
  }

  async function commitEdit(moveRow: number, moveCol: number): Promise<void> {
    if (!selected || editingValue === null) return;
    const { row, col } = selected;
    const value = editingValue;
    setEditingValue(null);
    await commit(row, col, value);
    const nextRow = Math.max(0, row + moveRow);
    const nextCol = Math.max(0, col + moveCol);
    setSelected({ row: nextRow, col: nextCol });
    setRangeEnd(null);
  }

  function cancelEdit(): void {
    setEditingValue(null);
  }

  function onGridKeyDown(e: KeyboardEvent<HTMLDivElement>): void {
    if (!editable || !selected || editingValue !== null) return;
    const { row, col } = selected;
    if (e.key === 'Enter' || e.key === 'F2') {
      e.preventDefault();
      startEdit(row, col);
      return;
    }
    // Item 14 — shift+arrow extends the range from the anchor (`selected`)
    // without moving it, matching real Excel; plain arrow-key nav (no
    // shift) always collapses any existing range and moves the anchor
    // itself, same as before this round.
    const from = rangeEnd ?? selected;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (e.shiftKey) setRangeEnd({ row: from.row + 1, col: from.col });
      else {
        setSelected({ row: row + 1, col });
        setRangeEnd(null);
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (e.shiftKey) setRangeEnd({ row: Math.max(0, from.row - 1), col: from.col });
      else {
        setSelected({ row: Math.max(0, row - 1), col });
        setRangeEnd(null);
      }
      return;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (e.shiftKey) setRangeEnd({ row: from.row, col: Math.max(0, from.col - 1) });
      else {
        setSelected({ row, col: Math.max(0, col - 1) });
        setRangeEnd(null);
      }
      return;
    }
    if (e.key === 'ArrowRight' || e.key === 'Tab') {
      e.preventDefault();
      if (e.key === 'ArrowRight' && e.shiftKey) setRangeEnd({ row: from.row, col: from.col + 1 });
      else {
        setSelected({ row, col: col + 1 });
        setRangeEnd(null);
      }
      return;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // Enter mode (genoffice `cell-mode.ts`): typing replaces the old value.
      // Must preventDefault() here too, matching the Enter/F2/arrow-key
      // branches above: the newly-mounted controlled `<input autoFocus>`
      // that `startEdit()` triggers claims DOM focus mid-dispatch of this
      // same physical keystroke, so without preventDefault() the browser's
      // own native text-insertion for that same key fires a second time on
      // top of the value already set programmatically, doubling the
      // character (e.g. "z" -> "zz"). Round 2 Gwen's own confirmed repro.
      e.preventDefault();
      startEdit(row, col, e.key);
    }
  }

  function onEditKeyDown(e: KeyboardEvent<HTMLInputElement>): void {
    if (e.key === 'Enter') {
      e.preventDefault();
      void commitEdit(1, 0);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      void commitEdit(0, 1);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancelEdit();
    }
  }

  const bounds = rangeBounds();
  const addressLabel = !selected
    ? t('editor.gridNoSelection')
    : bounds && (bounds.r0 !== bounds.r1 || bounds.c0 !== bounds.c1)
      ? `${columnLetter(bounds.c0)}${bounds.r0 + 1}:${columnLetter(bounds.c1)}${bounds.r1 + 1}`
      : `${columnLetter(selected.col)}${selected.row + 1}`;

  // Item 13 — the formula bar's own live text: while a cell is being
  // edited it mirrors that same `editingValue` (typing in either the
  // formula bar or the cell itself updates the one shared value, same as
  // real Excel keeps them in lockstep); otherwise it shows the selected
  // cell's real formula (or value, if it isn't a formula).
  const formulaBarValue = editingValue !== null ? editingValue : selected ? formulaOrValue(selected.row, selected.col) : '';

  function onFormulaBarFocus(): void {
    if (!editable || !selected || editingValue !== null) return;
    // Clicking into the formula bar starts editing the selected cell
    // in-place (never replace-mode) — same `startEdit(row, col)` path F2
    // already uses.
    startEdit(selected.row, selected.col);
  }

  return (
    <div className="mz-ed-grid-wrap">
      <div className="mz-ed-grid-sheet">{sheetName}</div>
      <div className="mz-ed-grid-address-bar">
        <span className="mz-ed-grid-address">{addressLabel}</span>
        <span className="mz-ed-grid-formula-fx" aria-hidden="true">
          fx
        </span>
        <input
          ref={formulaInputRef}
          className="mz-ed-grid-formula-input"
          value={formulaBarValue}
          disabled={!editable || !selected}
          onFocus={onFormulaBarFocus}
          onChange={(e) => {
            if (editingValue === null) return;
            setEditingValue(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void commitEdit(1, 0);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              cancelEdit();
            }
          }}
          onBlur={(e) => {
            // Focus moving to the in-cell editor (the same edit, the other
            // surface) is never "leaving the edit" — see this round's own
            // bug-fix doc comment above.
            if (e.relatedTarget === cellInputRef.current) return;
            if (editingValue !== null) void commitEdit(0, 0);
          }}
        />
        {error ? <span className="mz-ed-save-error">{t('editor.saveFailed', { message: error })}</span> : null}
      </div>
      <div className="mz-ed-grid-scroll" tabIndex={0} onKeyDown={onGridKeyDown}>
        <table className="mz-ed-grid">
          <thead>
            <tr>
              <th className="mz-ed-grid-corner" />
              {Array.from({ length: colCount }, (_, c) => (
                <th key={c} className="mz-ed-grid-colhead">
                  {columnLetter(c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(rows.length > 0 ? rows : [[]]).map((row, r) => (
              <tr key={r}>
                <th className="mz-ed-grid-rowhead">{r + 1}</th>
                {Array.from({ length: colCount }, (_, c) => {
                  const isSelected = selected?.row === r && selected?.col === c;
                  const isEditing = isSelected && editingValue !== null;
                  const isRanged = inRange(r, c);
                  const cellClass = [
                    isSelected ? 'mz-ed-grid-cell-selected' : null,
                    isRanged && !isSelected ? 'mz-ed-grid-cell-ranged' : null,
                  ]
                    .filter(Boolean)
                    .join(' ');
                  return (
                    <td
                      key={c}
                      className={cellClass || undefined}
                      onClick={(e) => editable && selectCell(r, c, e.shiftKey)}
                      onDoubleClick={() => editable && startEdit(r, c)}
                    >
                      {isEditing ? (
                        <input
                          ref={cellInputRef}
                          className="mz-ed-grid-cell-input"
                          value={editingValue ?? ''}
                          onChange={(e) => setEditingValue(e.target.value)}
                          onBlur={(e) => {
                            // Same relatedTarget guard as the formula bar's
                            // own onBlur, mirrored: moving focus to it is
                            // never "leaving the edit".
                            if (e.relatedTarget === formulaInputRef.current) return;
                            void commitEdit(0, 0);
                          }}
                          onKeyDown={onEditKeyDown}
                        />
                      ) : (
                        row[c] ?? ''
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
