/**
 * Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 7 — the boss's own real
 * mouse-drag text selection → per-page highlight quads, ported from
 * genoffice's own real `apps/pdf/src/renderer/annotations.ts`
 * `selectionQuadsByPage()`/`normalizeSelectionRects()`/`dropEnclosingRects()`
 * (cloned fresh to scratch and read directly this round, same discipline
 * every prior round used). Adapted here to emit fraction-of-page-size boxes
 * (the same top-left-origin, y-down unit `PdfSearchMatch`'s own rects and
 * `PdfTextLayerChar` already use) instead of genoffice's own PDF-point
 * quads — the PDF-point conversion happens main-process side in
 * `FileService.addPdfHighlight()`/`./pdf-annotations.ts`, which already
 * knows each page's real point size, so this module stays pure DOM-geometry
 * math with no PDFium/unit knowledge of its own. Deliberately dropped vs.
 * genoffice's own real version: page rotation (`viewToPdf`'s own rotation
 * switch) and `/UserUnit` scaling — same already-disclosed "no rotation
 * support" limitation `PdfViewer.tsx`'s own file-level doc comment already
 * carries for search/outline, not a new gap this round introduces.
 */

interface ViewRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface SelectionLine {
  crossStart: number;
  crossEnd: number;
  minCrossSize: number;
  rects: ViewRect[];
}

const crossBounds = (r: ViewRect): [number, number] => [r.top, r.bottom];
const mainBounds = (r: ViewRect): [number, number] => [r.left, r.right];

/** Pick the one common line band that overlaps most; ties stay independent.
 * Ported verbatim (semantics, not formatting) from genoffice's own
 * `matchingLine()`. */
function matchingLine(lines: readonly SelectionLine[], rect: ViewRect): SelectionLine | null {
  const [start, end] = crossBounds(rect);
  const crossSize = end - start;
  let match: SelectionLine | null = null;
  let bestOverlap = -1;
  let tied = false;
  for (const line of lines) {
    const overlap = Math.min(end, line.crossEnd) - Math.max(start, line.crossStart);
    if (overlap * 2 < Math.min(crossSize, line.minCrossSize)) continue;
    if (overlap > bestOverlap) {
      match = line;
      bestOverlap = overlap;
      tied = false;
    } else if (overlap === bestOverlap) tied = true;
  }
  return tied ? null : match;
}

/** Unify each nearby fragment cluster on a visual line, without crossing
 * wide gaps. Ported verbatim from genoffice's own `normalizeSelectionRects()`. */
function normalizeSelectionRects(rects: readonly ViewRect[]): ViewRect[] {
  const lineBands: SelectionLine[] = [];
  for (const rect of rects) {
    const [crossStart, crossEnd] = crossBounds(rect);
    const crossSize = crossEnd - crossStart;
    const line = matchingLine(lineBands, rect);
    if (line) {
      line.crossStart = Math.max(line.crossStart, crossStart);
      line.crossEnd = Math.min(line.crossEnd, crossEnd);
      line.minCrossSize = Math.min(line.minCrossSize, crossSize);
      line.rects.push(rect);
    } else lineBands.push({ crossStart, crossEnd, minCrossSize: crossSize, rects: [rect] });
  }

  return lineBands.flatMap((line) => {
    const clusters: ViewRect[] = [];
    for (const rect of [...line.rects].sort((a, b) => a.left - b.left)) {
      const previous = clusters.at(-1);
      if (!previous) {
        clusters.push(rect);
        continue;
      }
      const [previousStart, previousEnd] = mainBounds(previous);
      const [start, end] = mainBounds(rect);
      const gap = Math.max(start - previousEnd, previousStart - end, 0);
      if (gap <= line.minCrossSize / 2) {
        clusters[clusters.length - 1] = {
          left: Math.min(previous.left, rect.left),
          right: Math.max(previous.right, rect.right),
          top: Math.min(previous.top, rect.top),
          bottom: Math.max(previous.bottom, rect.bottom),
        };
      } else clusters.push(rect);
    }
    return clusters;
  });
}

/** Drop the element/line-level boxes that merely enclose span/char-level
 * ones (`getClientRects()` hands back both). Ported verbatim from
 * genoffice's own `dropEnclosingRects()`. */
function dropEnclosingRects(rects: readonly DOMRect[]): DOMRect[] {
  const enclosing = new Set<DOMRect>();
  const open: DOMRect[] = [];
  for (const r of rects) {
    while (open.length > 0) {
      const top = open[open.length - 1]!;
      if (r.left < top.right - 1 && r.top < top.bottom - 1) break;
      open.pop();
    }
    for (const c of open) {
      if (r.left < c.left - 1 || r.right > c.right + 1 || r.top < c.top - 1 || r.bottom > c.bottom + 1) continue;
      if (r.width < c.width - 1 || r.height < c.height - 1) enclosing.add(c);
    }
    open.push(r);
  }
  return rects.filter((r) => !enclosing.has(r));
}

export interface FracQuad {
  xFrac0: number;
  yFrac0: number;
  xFrac1: number;
  yFrac1: number;
}

/**
 * Current `window.getSelection()` selection → per-page fraction quads.
 * `pageEls` must be in page-index order (index = page index). Returns
 * `null` when the selection is empty/collapsed or doesn't live inside
 * `scrollEl` at all.
 */
export function selectionFracQuadsByPage(scrollEl: HTMLElement, pageEls: readonly HTMLElement[]): Map<number, FracQuad[]> | null {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  if (!scrollEl.contains(range.commonAncestorContainer)) return null;

  const pageRects = pageEls.map((el) => el.getBoundingClientRect());
  const raw = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1);
  const rects = dropEnclosingRects(raw);

  const rectsByPage = new Map<number, ViewRect[]>();
  const seen = new Set<string>();
  for (const r of rects) {
    const cx = (r.left + r.right) / 2;
    const cy = (r.top + r.bottom) / 2;
    const idx = pageRects.findIndex((p) => cx >= p.left && cx <= p.right && cy >= p.top && cy <= p.bottom);
    if (idx < 0) continue;
    const key = `${idx}:${Math.round(r.left)}:${Math.round(r.right)}:${Math.round(r.top)}:${Math.round(r.bottom)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const list = rectsByPage.get(idx);
    if (list) list.push(r);
    else rectsByPage.set(idx, [r]);
  }

  const byPage = new Map<number, FracQuad[]>();
  for (const [idx, pageSelRects] of rectsByPage) {
    const p = pageRects[idx]!;
    if (p.width <= 0 || p.height <= 0) continue;
    const merged = normalizeSelectionRects(pageSelRects);
    const quads = merged.map((r) => ({
      xFrac0: (r.left - p.left) / p.width,
      xFrac1: (r.right - p.left) / p.width,
      yFrac0: (r.top - p.top) / p.height,
      yFrac1: (r.bottom - p.top) / p.height,
    }));
    if (quads.length > 0) byPage.set(idx, quads);
  }
  return byPage.size > 0 ? byPage : null;
}
