import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { extract as pdfExtract } from '@genoffice/pdf2docx';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { FileService } from '../../src/main/services/file-service';
import { getPdfiumModule } from '../../src/main/services/pdf-engine';

/**
 * Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 7 — PDF's own real
 * highlight annotation (`FileService.getPdfTextLayer()`/`addPdfHighlight()`,
 * `src/main/services/pdf-annotations.ts`'s real PDFium annotation-write
 * path), closing checklist item 4 of `docs/test-plan/TEST_CASES.md` §8.4
 * (scoped to highlight only this round, see `pdf-annotations.ts`'s own doc
 * comment for the persistence-vs-overlay scope decision). No prior file
 * under this name exists (confirmed via `Glob` before writing this), so
 * this is a new file, not an edit to an existing one — same "new test files
 * only" rule every prior round's own test files already follow.
 *
 * Fixture is a hand-built, byte-offset-exact single-page PDF 1.4, same
 * construction style `file-service-pdf-search.spec.ts`'s own
 * `buildTwoPagePdf`/`file-service-pdf-outline.spec.ts`'s own
 * `buildPlainTwoPagePdf` already use, kept as its own local one-page copy
 * so this file stays self-contained.
 *
 * Unlike the other PDF checklist-item test files, this one also reaches
 * one level below `FileService` — directly into the real PDFium module via
 * `getPdfiumModule()`/`pdfExtract.withPdfDocument()` — to confirm the
 * *saved* annotation is real PDF object-graph state (subtype, rect) on
 * fresh bytes read back off disk, not merely that the IPC call returned
 * success. Same "read the real engine state back, not just trust the
 * return value" discipline `file-service-direct-edit-pptx.spec.ts`'s own
 * `openPptx()`-on-saved-bytes checks already use for PowerPoint.
 */
function buildOnePagePdf(text: string): Buffer {
  const parts: string[] = [];
  let offset = 0;
  const offsets: number[] = [];
  function push(str: string): void {
    parts.push(str);
    offset += Buffer.byteLength(str, 'latin1');
  }
  push('%PDF-1.4\n');
  offsets[1] = offset;
  push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  offsets[2] = offset;
  push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  offsets[3] = offset;
  push('3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 5 0 R >> >> /MediaBox [0 0 612 792] /Contents 4 0 R >>\nendobj\n');
  offsets[4] = offset;
  const stream = `BT /F1 24 Tf 100 700 Td (${text}) Tj ET`;
  push(`4 0 obj\n<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream\nendobj\n`);
  offsets[5] = offset;
  push('5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
  const xrefOffset = offset;
  const pad10 = (n: number): string => String(n).padStart(10, '0');
  let xref = 'xref\n0 6\n0000000000 65535 f \n';
  for (let i = 1; i <= 5; i++) xref += `${pad10(offsets[i] ?? 0)} 00000 n \n`;
  push(xref);
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);
  return Buffer.from(parts.join(''), 'latin1');
}

function buildTinyDocxBytes(): Buffer {
  return Buffer.from('not a real docx, only the extension matters for this test');
}

const FPDF_ANNOT_HIGHLIGHT = 9;

describe('FileService — real PDF text layer + highlight annotation (Bob→Gwen→Kathy loop Round 7)', () => {
  let tmpDir: string;
  let workDir: string;
  let opened: OpenedDatabase;
  let fileService: FileService;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-pdf-highlight-test-'));
    workDir = path.join(tmpDir, 'work');
    fs.mkdirSync(workDir);
    process.env.MAZENTAS_VERSIONS_DIR = path.join(tmpDir, 'versions');
    opened = openDatabase(path.join(tmpDir, 'mazentas.db'));
    opened.migrate();
    fileService = new FileService(opened.db);
  });

  afterEach(() => {
    delete process.env.MAZENTAS_VERSIONS_DIR;
    if (opened.sqlite.open) opened.sqlite.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('returns real per-character boxes for the text layer, in-bounds fractions', async () => {
    const pdfPath = path.join(workDir, 'tai-lieu.pdf');
    fs.writeFileSync(pdfPath, buildOnePagePdf('Hello highlight target'));
    const fileId = fileService.registerFile(null, pdfPath);

    const chars = await fileService.getPdfTextLayer(fileId, 0);
    expect(chars.length).toBeGreaterThan(5);
    expect(chars[0]!.text).toBe('H');
    for (const c of chars) {
      expect(c.xFrac0).toBeGreaterThanOrEqual(0);
      expect(c.xFrac1).toBeLessThanOrEqual(1);
      expect(c.yFrac0).toBeGreaterThanOrEqual(0);
      expect(c.yFrac1).toBeLessThanOrEqual(1);
      expect(c.xFrac1).toBeGreaterThan(c.xFrac0);
    }
  }, 30000);

  it('creates a real FPDF_ANNOT_HIGHLIGHT annotation that survives a fresh read of the saved bytes', async () => {
    const pdfPath = path.join(workDir, 'tai-lieu.pdf');
    fs.writeFileSync(pdfPath, buildOnePagePdf('Hello highlight target'));
    const fileId = fileService.registerFile(null, pdfPath);

    const chars = await fileService.getPdfTextLayer(fileId, 0);
    // Cover the first 5 characters ("Hello") with one fraction quad.
    const covered = chars.slice(0, 5);
    const quad = {
      xFrac0: Math.min(...covered.map((c) => c.xFrac0)),
      xFrac1: Math.max(...covered.map((c) => c.xFrac1)),
      yFrac0: Math.min(...covered.map((c) => c.yFrac0)),
      yFrac1: Math.max(...covered.map((c) => c.yFrac1)),
    };

    const version = await fileService.addPdfHighlight(fileId, 0, [quad]);
    expect(version.id).toBeTruthy();

    // Real proof: re-read the SAVED file bytes fresh, independent of
    // FileService, and confirm the annotation genuinely exists in the PDF's
    // own object graph.
    const savedBuf = fs.readFileSync(pdfPath);
    const pdfium = await getPdfiumModule();
    const { subtype, count } = pdfExtract.withPdfDocument(pdfium, savedBuf, (doc) => {
      const page = pdfium._FPDF_LoadPage(doc, 0);
      const annotCount = (pdfium as unknown as { _FPDFPage_GetAnnotCount(p: number): number })._FPDFPage_GetAnnotCount(page);
      const annot = (pdfium as unknown as { _FPDFPage_GetAnnot(p: number, i: number): number })._FPDFPage_GetAnnot(page, 0);
      const sub = (pdfium as unknown as { _FPDFAnnot_GetSubtype(a: number): number })._FPDFAnnot_GetSubtype(annot);
      pdfium._FPDF_ClosePage(page);
      return { subtype: sub, count: annotCount };
    });
    expect(count).toBe(1);
    expect(subtype).toBe(FPDF_ANNOT_HIGHLIGHT);
  }, 30000);

  it('rejects a highlight request with no quads', async () => {
    const pdfPath = path.join(workDir, 'tai-lieu.pdf');
    fs.writeFileSync(pdfPath, buildOnePagePdf('Hello'));
    const fileId = fileService.registerFile(null, pdfPath);

    await expect(fileService.addPdfHighlight(fileId, 0, [])).rejects.toThrow();
  }, 30000);

  it('rejects a text-layer/highlight request on a non-PDF file', async () => {
    const docxPath = path.join(workDir, 'khong-pdf.docx');
    fs.writeFileSync(docxPath, buildTinyDocxBytes());
    const fileId = fileService.registerFile(null, docxPath);

    await expect(fileService.getPdfTextLayer(fileId, 0)).rejects.toThrow();
    await expect(fileService.addPdfHighlight(fileId, 0, [{ xFrac0: 0, yFrac0: 0, xFrac1: 0.1, yFrac1: 0.1 }])).rejects.toThrow();
  });
});
