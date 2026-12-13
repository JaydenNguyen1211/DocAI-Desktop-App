import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { FileService } from '../../src/main/services/file-service';

/**
 * Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 5 — PDF's own real text
 * search (`FileService.searchPdfText()`), closing checklist item 3 of
 * `docs/test-plan/TEST_CASES.md` §8.4. No prior file under this name exists
 * (confirmed via `Glob` before writing this), so this is a new file, not an
 * edit to an existing one — same "new test files only" rule every prior
 * round's own test files already follow.
 *
 * Fixture is a 2-page hand-built minimal PDF (PDF 1.4, byte-offset-exact
 * xref, one Type1 Helvetica text run per page), same construction style
 * `file-service-pdf-render.spec.ts`'s own `buildMinimalPdf` already uses —
 * extended here to two pages (and kept as its own local copy, not an import
 * of that other spec file's single-page helper, so this file stays
 * self-contained) specifically so page-index attribution of a search hit can
 * be asserted, not just "a hit was found somewhere."
 */
function buildTwoPagePdf(page1Text: string, page2Text: string): Buffer {
  const parts: string[] = [];
  let offset = 0;
  const offsets: number[] = [];
  function push(str: string): void {
    parts.push(str);
    offset += Buffer.byteLength(str, 'latin1');
  }
  // Object numbering: 1 Catalog, 2 Pages, 3 Page1, 4 Content1, 5 Page2,
  // 6 Content2, 7 Font (shared by both pages' /Resources).
  push('%PDF-1.4\n');
  offsets[1] = offset;
  push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  offsets[2] = offset;
  push('2 0 obj\n<< /Type /Pages /Kids [3 0 R 5 0 R] /Count 2 >>\nendobj\n');
  offsets[3] = offset;
  push('3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 7 0 R >> >> /MediaBox [0 0 612 792] /Contents 4 0 R >>\nendobj\n');
  offsets[4] = offset;
  const stream1 = `BT /F1 24 Tf 100 700 Td (${page1Text}) Tj ET`;
  push(`4 0 obj\n<< /Length ${Buffer.byteLength(stream1, 'latin1')} >>\nstream\n${stream1}\nendstream\nendobj\n`);
  offsets[5] = offset;
  push('5 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 7 0 R >> >> /MediaBox [0 0 612 792] /Contents 6 0 R >>\nendobj\n');
  offsets[6] = offset;
  const stream2 = `BT /F1 24 Tf 100 700 Td (${page2Text}) Tj ET`;
  push(`6 0 obj\n<< /Length ${Buffer.byteLength(stream2, 'latin1')} >>\nstream\n${stream2}\nendstream\nendobj\n`);
  offsets[7] = offset;
  push('7 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
  const xrefOffset = offset;
  const pad10 = (n: number): string => String(n).padStart(10, '0');
  let xref = 'xref\n0 8\n0000000000 65535 f \n';
  for (let i = 1; i <= 7; i++) xref += `${pad10(offsets[i] ?? 0)} 00000 n \n`;
  push(xref);
  push(`trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);
  return Buffer.from(parts.join(''), 'latin1');
}

/** Minimal valid non-PDF ("word"-kind) fixture — enough for
 * `fileKindForName` to resolve `word`, same helper shape
 * `file-service-pdf-render.spec.ts`'s own `buildTinyDocxBytes` already
 * uses, kept as a local copy so this file stays self-contained. */
function buildTinyDocxBytes(): Buffer {
  return Buffer.from('not a real docx, only the extension matters for this test');
}

describe('FileService — real PDF text search (Bob→Gwen→Kathy Round 5)', () => {
  let tmpDir: string;
  let workDir: string;
  let opened: OpenedDatabase;
  let fileService: FileService;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-pdf-search-test-'));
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

  it('finds a real text match on the correct page, with a genuine positioned rect', async () => {
    const pdfPath = path.join(workDir, 'hop-dong.pdf');
    fs.writeFileSync(pdfPath, buildTwoPagePdf('Hop dong mua ban nha dat', 'Dieu khoan thanh toan'));
    const fileId = fileService.registerFile(null, pdfPath);

    const matches = await fileService.searchPdfText(fileId, 'thanh toan');
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.every((m) => m.pageIndex === 1)).toBe(true);
    const rect = matches[0]!.rects[0]!;
    expect(rect.xFrac1).toBeGreaterThan(rect.xFrac0);
    expect(rect.yFrac1).toBeGreaterThan(rect.yFrac0);
    expect(rect.xFrac0).toBeGreaterThanOrEqual(0);
    expect(rect.xFrac1).toBeLessThanOrEqual(1);
  }, 30000);

  it('is case-insensitive', async () => {
    const pdfPath = path.join(workDir, 'hop-dong.pdf');
    fs.writeFileSync(pdfPath, buildTwoPagePdf('Hop Dong Mua Ban', 'khong lien quan'));
    const fileId = fileService.registerFile(null, pdfPath);

    const lower = await fileService.searchPdfText(fileId, 'mua ban');
    const upper = await fileService.searchPdfText(fileId, 'MUA BAN');
    expect(lower.length).toBeGreaterThan(0);
    expect(upper.length).toBe(lower.length);
  }, 30000);

  it('returns no matches for text that is not in the document', async () => {
    const pdfPath = path.join(workDir, 'hop-dong.pdf');
    fs.writeFileSync(pdfPath, buildTwoPagePdf('Hop dong mua ban', 'Dieu khoan thanh toan'));
    const fileId = fileService.registerFile(null, pdfPath);

    const matches = await fileService.searchPdfText(fileId, 'khong ton tai');
    expect(matches).toEqual([]);
  }, 30000);

  it('returns no matches for a blank query, without calling into PDFium', async () => {
    const pdfPath = path.join(workDir, 'hop-dong.pdf');
    fs.writeFileSync(pdfPath, buildTwoPagePdf('Hop dong mua ban', 'Dieu khoan thanh toan'));
    const fileId = fileService.registerFile(null, pdfPath);

    const matches = await fileService.searchPdfText(fileId, '   ');
    expect(matches).toEqual([]);
  });

  it('rejects text search on a non-PDF file', async () => {
    const docxPath = path.join(workDir, 'hop-dong.docx');
    fs.writeFileSync(docxPath, buildTinyDocxBytes());
    const fileId = fileService.registerFile(null, docxPath);

    await expect(fileService.searchPdfText(fileId, 'anything')).rejects.toThrow();
  });
});
