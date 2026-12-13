import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { FileService } from '../../src/main/services/file-service';

/**
 * Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 6 — PDF's own real
 * outline/bookmarks tree (`FileService.getPdfOutline()`, `readPdfOutline()`
 * in `src/main/services/pdf-outline.ts`), closing checklist item 12 of
 * `docs/test-plan/TEST_CASES.md` §8.4 (`OutlinePanel.tsx`/`heading-outline.ts`
 * in genoffice's real `apps/pdf`). No prior file under this name exists
 * (confirmed via `Glob` before writing this), so this is a new file, not an
 * edit to an existing one — same "new test files only" rule every prior
 * round's own test files already follow.
 *
 * Fixture is a hand-built, byte-offset-exact 2-page PDF 1.4, same
 * construction style `file-service-pdf-search.spec.ts`'s own
 * `buildTwoPagePdf` already uses — extended with a real `/Outlines`
 * dictionary (top-level bookmark, then one child per page, each with a
 * real explicit `/Dest` array), kept as its own local copy so this file
 * stays self-contained.
 */
function buildOutlinePdf(): Buffer {
  const parts: string[] = [];
  let offset = 0;
  const offsets: number[] = [];
  function push(str: string): void {
    parts.push(str);
    offset += Buffer.byteLength(str, 'latin1');
  }
  // Object numbering: 1 Catalog, 2 Pages, 3 Page1, 4 Content1, 5 Page2,
  // 6 Content2, 7 Font, 8 Outlines root, 9 top-level bookmark (no dest),
  // 10 "Chuong 1" child (-> page 1), 11 "Chuong 2" child (-> page 2).
  push('%PDF-1.4\n');
  offsets[1] = offset;
  push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R /Outlines 8 0 R >>\nendobj\n');
  offsets[2] = offset;
  push('2 0 obj\n<< /Type /Pages /Kids [3 0 R 5 0 R] /Count 2 >>\nendobj\n');
  offsets[3] = offset;
  push('3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 7 0 R >> >> /MediaBox [0 0 612 792] /Contents 4 0 R >>\nendobj\n');
  offsets[4] = offset;
  const stream1 = 'BT /F1 24 Tf 100 700 Td (Noi dung chuong 1) Tj ET';
  push(`4 0 obj\n<< /Length ${Buffer.byteLength(stream1, 'latin1')} >>\nstream\n${stream1}\nendstream\nendobj\n`);
  offsets[5] = offset;
  push('5 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 7 0 R >> >> /MediaBox [0 0 612 792] /Contents 6 0 R >>\nendobj\n');
  offsets[6] = offset;
  const stream2 = 'BT /F1 24 Tf 100 700 Td (Noi dung chuong 2) Tj ET';
  push(`6 0 obj\n<< /Length ${Buffer.byteLength(stream2, 'latin1')} >>\nstream\n${stream2}\nendstream\nendobj\n`);
  offsets[7] = offset;
  push('7 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
  offsets[8] = offset;
  push('8 0 obj\n<< /Type /Outlines /First 9 0 R /Last 9 0 R /Count 1 >>\nendobj\n');
  offsets[9] = offset;
  push('9 0 obj\n<< /Title (Muc luc) /Parent 8 0 R /First 10 0 R /Last 11 0 R /Count 2 >>\nendobj\n');
  offsets[10] = offset;
  push('10 0 obj\n<< /Title (Chuong 1) /Parent 9 0 R /Next 11 0 R /Dest [3 0 R /Fit] /Count 0 >>\nendobj\n');
  offsets[11] = offset;
  push('11 0 obj\n<< /Title (Chuong 2) /Parent 9 0 R /Prev 10 0 R /Dest [5 0 R /Fit] /Count 0 >>\nendobj\n');
  const xrefOffset = offset;
  const pad10 = (n: number): string => String(n).padStart(10, '0');
  let xref = 'xref\n0 12\n0000000000 65535 f \n';
  for (let i = 1; i <= 11; i++) xref += `${pad10(offsets[i] ?? 0)} 00000 n \n`;
  push(xref);
  push(`trailer\n<< /Size 12 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);
  return Buffer.from(parts.join(''), 'latin1');
}

/** 2-page PDF with no `/Outlines` entry at all on its Catalog. */
function buildPlainTwoPagePdf(): Buffer {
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
  push('3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << >> /MediaBox [0 0 612 792] /Contents 4 0 R >>\nendobj\n');
  offsets[4] = offset;
  const stream = 'BT 100 700 Td ET';
  push(`4 0 obj\n<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream\nendobj\n`);
  const xrefOffset = offset;
  const pad10 = (n: number): string => String(n).padStart(10, '0');
  let xref = 'xref\n0 5\n0000000000 65535 f \n';
  for (let i = 1; i <= 4; i++) xref += `${pad10(offsets[i] ?? 0)} 00000 n \n`;
  push(xref);
  push(`trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);
  return Buffer.from(parts.join(''), 'latin1');
}

function buildTinyDocxBytes(): Buffer {
  return Buffer.from('not a real docx, only the extension matters for this test');
}

describe('FileService — real PDF outline/bookmarks tree (Bob→Gwen→Kathy loop Round 6)', () => {
  let tmpDir: string;
  let workDir: string;
  let opened: OpenedDatabase;
  let fileService: FileService;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-pdf-outline-test-'));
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

  it('reads the real bookmark tree, with the right titles, nesting and destination pages', async () => {
    const pdfPath = path.join(workDir, 'sach.pdf');
    fs.writeFileSync(pdfPath, buildOutlinePdf());
    const fileId = fileService.registerFile(null, pdfPath);

    const outline = await fileService.getPdfOutline(fileId);
    expect(outline).toHaveLength(1);
    expect(outline[0]!.title).toBe('Muc luc');
    expect(outline[0]!.pageIndex).toBeNull(); // no /Dest of its own
    expect(outline[0]!.children).toHaveLength(2);
    expect(outline[0]!.children[0]).toEqual({ title: 'Chuong 1', pageIndex: 0, children: [] });
    expect(outline[0]!.children[1]).toEqual({ title: 'Chuong 2', pageIndex: 1, children: [] });
  }, 30000);

  it('returns an empty array for a PDF with no outline at all', async () => {
    const pdfPath = path.join(workDir, 'khong-muc-luc.pdf');
    fs.writeFileSync(pdfPath, buildPlainTwoPagePdf());
    const fileId = fileService.registerFile(null, pdfPath);

    const outline = await fileService.getPdfOutline(fileId);
    expect(outline).toEqual([]);
  }, 30000);

  it('rejects an outline request on a non-PDF file', async () => {
    const docxPath = path.join(workDir, 'khong-pdf.docx');
    fs.writeFileSync(docxPath, buildTinyDocxBytes());
    const fileId = fileService.registerFile(null, docxPath);

    await expect(fileService.getPdfOutline(fileId)).rejects.toThrow();
  });
});
