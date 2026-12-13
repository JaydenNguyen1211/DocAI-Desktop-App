import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { FileService } from '../../src/main/services/file-service';

/**
 * Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 2 — the real PDF page-
 * raster viewer's own write-free read path (`FileService.renderPdfPage()`),
 * closing PDF's 0% starting point per `docs/test-plan/TEST_CASES.md` §8.4
 * items 1/11. No prior file under this name exists (confirmed via `Glob`
 * before writing this), so this is a new file, not an edit to an existing
 * one — same "new test files only" rule every prior round's own test files
 * already follow.
 *
 * Fixture mirrors `file-service-pdf-read.spec.ts`'s own hand-built minimal
 * PDF 1.4 (one Type1 Helvetica text run, byte-offset-exact xref) — kept as
 * its own local copy rather than importing that spec file's helper, so this
 * file stays self-contained and never needs that other spec file edited.
 */
function buildMinimalPdf(text: string): Buffer {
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

/** Minimal valid `.docx` ("word"-kind) fixture — enough for `fileKindForName`
 * to resolve `word`, which is all the "rejects on a non-PDF file" test needs
 * (it never has to successfully open as a document). */
function buildTinyDocxBytes(): Buffer {
  // A real, minimal but genuinely valid .docx is a zip; building one from
  // scratch here would duplicate `file-service-genoffice-engines.spec.ts`'s
  // own fixture machinery. This test only needs `registerFile`/`renderPdfPage`'s
  // own `fileKindForName` check to resolve a non-pdf kind, which it does from
  // the file's *name* (`.docx` extension), never its bytes — so arbitrary
  // bytes under a `.docx` name are sufficient and keep this file self-contained.
  return Buffer.from('not a real docx, only the extension matters for this test');
}

describe('FileService — real PDFium page-raster viewer (Bob→Gwen→Kathy Round 2)', () => {
  let tmpDir: string;
  let workDir: string;
  let opened: OpenedDatabase;
  let fileService: FileService;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-pdf-render-test-'));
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

  it('renders a real page as a genuine PNG raster via PDFium, not a placeholder', async () => {
    const pdfPath = path.join(workDir, 'hop-dong.pdf');
    fs.writeFileSync(pdfPath, buildMinimalPdf('Hop dong mua ban'));
    const fileId = fileService.registerFile(null, pdfPath);

    const render = await fileService.renderPdfPage(fileId, 0, 1.5);
    expect(render.dataUrl.startsWith('data:image/png;base64,')).toBe(true);
    expect(render.pixelWidth).toBeGreaterThan(0);
    expect(render.pixelHeight).toBeGreaterThan(0);

    // Real PNG signature bytes (not an empty/corrupt buffer) — decode the
    // base64 payload and check the real file magic, proving this is a
    // genuine raster, not a stubbed string.
    const base64 = render.dataUrl.slice('data:image/png;base64,'.length);
    const bytes = Buffer.from(base64, 'base64');
    expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  }, 30000);

  it('a higher scale renders larger real pixel dimensions than a lower one (genuine PDFium zoom, not a fixed-size stub)', async () => {
    const pdfPath = path.join(workDir, 'hop-dong.pdf');
    fs.writeFileSync(pdfPath, buildMinimalPdf('Zoom test'));
    const fileId = fileService.registerFile(null, pdfPath);

    const small = await fileService.renderPdfPage(fileId, 0, 1);
    const big = await fileService.renderPdfPage(fileId, 0, 2);
    expect(big.pixelWidth).toBeGreaterThan(small.pixelWidth);
    expect(big.pixelHeight).toBeGreaterThan(small.pixelHeight);
  }, 30000);

  it("openFile's real pdf content exposes the real PDFium page count", async () => {
    const pdfPath = path.join(workDir, 'hop-dong.pdf');
    fs.writeFileSync(pdfPath, buildMinimalPdf('One page only'));
    const fileId = fileService.registerFile(null, pdfPath);

    const result = await fileService.openFile(fileId);
    expect(result.content.kind).toBe('pdf');
    if (result.content.kind === 'pdf') {
      expect(result.content.pageCount).toBe(1);
    }
  }, 30000);

  it('rejects page rendering on a non-PDF file', async () => {
    const docxPath = path.join(workDir, 'hop-dong.docx');
    fs.writeFileSync(docxPath, buildTinyDocxBytes());
    const fileId = fileService.registerFile(null, docxPath);

    await expect(fileService.renderPdfPage(fileId, 0, 1)).rejects.toThrow();
  });
});
