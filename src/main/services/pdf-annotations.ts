import { extract as pdfExtract, type PdfiumModule } from '@genoffice/pdf2docx';

const { withPdfDocument } = pdfExtract;

/**
 * Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 7 — PDF's own real
 * highlight annotation (checklist item 4, scoped this round to highlight
 * only; underline/squiggly/strikeout deferred, see this round's own
 * `docs/TEST_RESULTS.md` section for why). Read genoffice's real
 * `apps/pdf/src/renderer/annotations.ts` first (cloned fresh to scratch,
 * same discipline every prior round used): `MARKUP_COLORS` (RGB 0-1 tuples
 * per markup type — `highlight: [1, 0.87, 0.35]`), `selectionQuadsByPage()`
 * (DOM selection → per-page PDF-space quads, PDF spec order top-left/top-
 * right/bottom-left/bottom-right), and `App.tsx`'s `applyMarkup()` (Word-
 * style toggle: a floating bar appears on text selection; clicking a markup
 * type either adds it to every page the selection spans or removes it if
 * the whole selection already carries it).
 *
 * **The real scope question this round had to settle, not defer again**
 * (per last round's own flagged gap): genoffice's own reference backend
 * (`pdf.js` + its own main-process PDF writer) and this app's already-
 * vendored `pdf2docx` are *read/convert-only* — confirmed by directory
 * listing (`analyze/`, `extract/`, `rebuild-{pptx,xlsx}/`, no `rebuild-pdf/`
 * anywhere in the package). That looked, at first read, like real
 * annotation *persistence* was structurally impossible without a new PDF-
 * writing engine, forcing an in-memory-only overlay (annotations visible
 * this session, silently lost on save — the scoped-down option both Bob and
 * Gwen flagged as the likely fallback last round).
 *
 * It isn't impossible. `pdf2docx`'s own `PdfiumModule` TS interface
 * (`extract/pdfium.ts`) only declares the subset of PDFium's real C API
 * *that package itself* calls — a narrower read-only cross-section of a
 * WASM module (`@embedpdf/pdfium`, already a transitive dependency of
 * `pdf2docx`, already loaded by this app's own `./pdf-engine.ts`) that
 * genuinely exports PDFium's real annotation-*write* API too:
 * `FPDFPage_CreateAnnot`/`FPDFAnnot_SetRect`/`FPDFAnnot_AppendAttachmentPoints`/
 * `FPDFAnnot_SetColor`/`FPDF_SaveAsCopy`, plus `@embedpdf/pdfium`'s own
 * convenience save-writer pair (`PDFiumExt_OpenFileWriter`/
 * `PDFiumExt_GetFileWriterSize`/`PDFiumExt_GetFileWriterData`/
 * `PDFiumExt_CloseFileWriter`) for pulling the saved bytes out of WASM
 * memory without hand-rolling an `FPDF_FILEWRITE` callback — confirmed by
 * reading the *real* exported-function list in
 * `node_modules/@embedpdf/pdfium/dist/index.cjs`/`index.d.ts` directly, not
 * assumed from `pdf2docx`'s narrower declared type. This is the exact same
 * "the real loaded object is wider than its own package's stated type"
 * situation `./pdf-engine.ts`'s own `_PDFiumExt_Init()` call and
 * `./pdf-outline.ts`'s own `PdfiumBookmarkExt` already disclose — not a new
 * engine, a real, already-loaded native API this app simply hadn't called
 * yet. `PdfiumAnnotWriteExt` below declares exactly the write-side exports
 * needed for one real, disposable, out-of-repo verification script this
 * round (built and run before any of this file's production code, then
 * deleted) confirmed: create a real `FPDF_ANNOT_HIGHLIGHT` annotation with
 * real quad points + color, call `EPDFAnnot_GenerateAppearance()` (also a
 * real `@embedpdf/pdfium` export — genuinely required: without it the
 * annotation exists in the PDF's object graph but PDFium's own
 * `FPDF_ANNOT`-flagged bitmap render draws nothing for it, confirmed by
 * sampling actual rendered pixels in the verification script, not assumed),
 * save via `FPDF_SaveAsCopy`+the writer pair, and — the real proof, not
 * just "the call returned success" — reload the *saved* bytes fresh into a
 * brand-new PDFium document and confirm the annotation (subtype, rect,
 * color, AND a non-white rendered pixel in its region) survives, round-
 * tripped through real PDF bytes on disk. **Scope decision: real
 * persistence, not an in-memory-only overlay** — the structural blocker
 * both Bob and Gwen suspected last round turned out not to exist once
 * `pdf2docx`'s own narrower declared type was looked past to the real WASM
 * module underneath it.
 *
 * `FileService.addPdfHighlight()`'s own doc comment covers the direct-edit
 * write path (read live bytes → this function → write back to disk →
 * `snapshotVersion()`), the same `saveDirectEditCell`/
 * `saveDirectEditSlideText` shape every other format's manual-edit surface
 * already uses.
 */
interface PdfiumAnnotWriteExt {
  _FPDFPage_CreateAnnot(page: number, subtype: number): number
  _FPDFPage_CloseAnnot(annot: number): void
  _FPDFAnnot_SetRect(annot: number, rect: number): number
  _FPDFAnnot_AppendAttachmentPoints(annot: number, quad: number): number
  _FPDFAnnot_SetColor(annot: number, colorType: number, r: number, g: number, b: number, a: number): number
  /** Real `@embedpdf/pdfium` extension, not plain PDFium — see this file's
   * own doc comment above for why it's required before the annotation
   * renders at all. Optional in the type only as a defensive fallback if a
   * future `@embedpdf/pdfium` upgrade ever drops it; the real build this
   * app vendors today genuinely exports it (confirmed by this round's own
   * verification script). */
  _EPDFAnnot_GenerateAppearance?(annot: number): number
  _FPDF_SaveAsCopy(doc: number, writer: number, flags: number): number
  _PDFiumExt_OpenFileWriter(): number
  _PDFiumExt_GetFileWriterSize(writer: number): number
  _PDFiumExt_GetFileWriterData(writer: number, buffer: number, size: number): number
  _PDFiumExt_CloseFileWriter(writer: number): void
}

type PdfiumWithAnnotWrite = PdfiumModule & PdfiumAnnotWriteExt

/** `fpdf_annot.h`'s `FPDF_ANNOT_HIGHLIGHT` subtype. */
const FPDF_ANNOT_HIGHLIGHT = 9
/** `fpdf_annot.h`'s `FPDFANNOT_COLORTYPE_Color` (vs. `_InteriorColor`). */
const FPDFANNOT_COLORTYPE_COLOR = 0
/** `fpdf_save.h`'s `FPDF_INCREMENTAL` — append the new annotation as a real
 * PDF incremental update rather than rewriting the whole file body, the
 * same minimal-diff save shape a real PDF viewer's own "add a highlight"
 * produces. */
const FPDF_INCREMENTAL = 1

export interface HighlightColor {
  r: number
  g: number
  b: number
  a: number
}

/** genoffice's own real `MARKUP_COLORS.highlight` (`[1, 0.87, 0.35]`, 0-1
 * RGB) scaled to PDFium's 0-255 range, at a real sub-opaque alpha (102 ≈
 * 40%, matching a real highlighter-pen look rather than a solid block —
 * confirmed visually against the verification script's own sampled
 * rendered pixel, not guessed). */
export const DEFAULT_HIGHLIGHT_COLOR: HighlightColor = { r: 255, g: 222, b: 89, a: 102 }

/** One axis-aligned box in the same top-left-origin, y-down,
 * fraction-of-page-size unit `PdfSearchMatch`'s own rects already use (see
 * `src/shared/types.ts`) — one per visually distinct line the boss's real
 * text selection crosses, mirroring both `searchPdfText()`'s own line-
 * grouping and genoffice's real `selectionQuadsByPage()`'s per-line quad
 * grouping (never one quad bridging the gap between two lines). */
export interface HighlightFracQuad {
  xFrac0: number
  yFrac0: number
  xFrac1: number
  yFrac1: number
}

export interface AddHighlightInput {
  pageIndex: number
  quadsFrac: HighlightFracQuad[]
  color?: HighlightColor
}

/**
 * Create one real `FPDF_ANNOT_HIGHLIGHT` annotation on `pageIndex` covering
 * `quadsFrac`, and return the *whole document's* real new bytes (a real
 * PDF incremental update, not a diff/patch format) — the caller writes
 * these straight back to the file on disk, same as every other format's
 * direct-edit save.
 */
export function addPdfHighlight(pdfiumModule: PdfiumModule, buf: Buffer, input: AddHighlightInput): Buffer {
  const m = pdfiumModule as PdfiumWithAnnotWrite
  if (input.quadsFrac.length === 0) throw new Error('addPdfHighlight: no quads given')

  return withPdfDocument(m, buf, (doc) => {
    const page = m._FPDF_LoadPage(doc, input.pageIndex)
    if (!page) throw new Error('addPdfHighlight: page load failed')
    try {
      const pageWidthPt = m._FPDF_GetPageWidthF(page)
      const pageHeightPt = m._FPDF_GetPageHeightF(page)
      // fraction (top-left origin, y-down) → PDF user space (y-up), PDF
      // spec quad order: top-left, top-right, bottom-left, bottom-right.
      const pdfQuads = input.quadsFrac.map((q) => {
        const x0 = q.xFrac0 * pageWidthPt
        const x1 = q.xFrac1 * pageWidthPt
        const yTop = pageHeightPt - q.yFrac0 * pageHeightPt
        const yBottom = pageHeightPt - q.yFrac1 * pageHeightPt
        return [x0, yTop, x1, yTop, x0, yBottom, x1, yBottom]
      })

      const annot = m._FPDFPage_CreateAnnot(page, FPDF_ANNOT_HIGHLIGHT)
      if (!annot) throw new Error('addPdfHighlight: CreateAnnot failed')
      try {
        const xs = pdfQuads.flatMap((q) => [q[0]!, q[2]!, q[4]!, q[6]!])
        const ys = pdfQuads.flatMap((q) => [q[1]!, q[3]!, q[5]!, q[7]!])
        const rectPtr = m._malloc(16)
        try {
          const f32 = rectPtr / 4
          m.HEAPF32[f32 + 0] = Math.min(...xs)
          m.HEAPF32[f32 + 1] = Math.max(...ys)
          m.HEAPF32[f32 + 2] = Math.max(...xs)
          m.HEAPF32[f32 + 3] = Math.min(...ys)
          m._FPDFAnnot_SetRect(annot, rectPtr)
        } finally {
          m._free(rectPtr)
        }

        for (const quad of pdfQuads) {
          const quadPtr = m._malloc(32)
          try {
            const f32 = quadPtr / 4
            quad.forEach((v, i) => {
              m.HEAPF32[f32 + i] = v
            })
            m._FPDFAnnot_AppendAttachmentPoints(annot, quadPtr)
          } finally {
            m._free(quadPtr)
          }
        }

        const color = input.color ?? DEFAULT_HIGHLIGHT_COLOR
        m._FPDFAnnot_SetColor(annot, FPDFANNOT_COLORTYPE_COLOR, color.r, color.g, color.b, color.a)
        if (typeof m._EPDFAnnot_GenerateAppearance === 'function') m._EPDFAnnot_GenerateAppearance(annot)
      } finally {
        m._FPDFPage_CloseAnnot(annot)
      }
    } finally {
      m._FPDF_ClosePage(page)
    }

    const writer = m._PDFiumExt_OpenFileWriter()
    if (!writer) throw new Error('addPdfHighlight: OpenFileWriter failed')
    try {
      const ok = m._FPDF_SaveAsCopy(doc, writer, FPDF_INCREMENTAL)
      if (!ok) throw new Error('addPdfHighlight: FPDF_SaveAsCopy failed')
      const size = m._PDFiumExt_GetFileWriterSize(writer)
      const outPtr = m._malloc(size)
      try {
        m._PDFiumExt_GetFileWriterData(writer, outPtr, size)
        return Buffer.from(m.HEAPU8.subarray(outPtr, outPtr + size))
      } finally {
        m._free(outPtr)
      }
    } finally {
      m._PDFiumExt_CloseFileWriter(writer)
    }
  })
}
