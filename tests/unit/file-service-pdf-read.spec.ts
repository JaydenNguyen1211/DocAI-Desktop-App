import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { FileService } from '../../src/main/services/file-service';

/**
 * Phase 5 (restarted) Round 6 — the real `pdf2docx` read path (carried
 * forward since Round 1, closed this round): proves `FileService.openFile()`
 * genuinely runs a `.pdf` through PDFium + `pdf2docx` + `docx-engine`, not a
 * mocked/stubbed reader. No prior file under this name exists (confirmed via
 * `Glob` before writing this), so this is a new file, not an edit to an
 * existing one.
 *
 * The fixture is a hand-built, byte-offset-exact minimal PDF 1.4 file (no
 * compression, one Type1 Helvetica text run) — the same "minimal-but-valid"
 * spirit `file-service-genoffice-engines.spec.ts`'s own OOXML fixtures
 * already use, just in PDF's own object/xref syntax instead of a zip. Parsed
 * by the real PDFium WASM engine (`@embedpdf/pdfium`), not a hand-rolled
 * PDF parser, so this is a genuine end-to-end proof, not a mocked one.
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

describe('FileService — real pdf2docx + PDFium read path (Phase 5 restarted Round 6)', () => {
  let tmpDir: string;
  let workDir: string;
  let opened: OpenedDatabase;
  let fileService: FileService;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-pdf-read-test-'));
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

  it('opens a real .pdf through PDFium + pdf2docx and reads its real text, instead of the generic unsupported-preview fallback', async () => {
    const pdfPath = path.join(workDir, 'hop-dong.pdf');
    fs.writeFileSync(pdfPath, buildMinimalPdf('Hop dong mua ban'));
    const fileId = fileService.registerFile(null, pdfPath);

    const opened1 = await fileService.openFile(fileId);
    expect(opened1.file.fileKind).toBe('pdf');
    expect(opened1.content.kind).toBe('pdf');
    if (opened1.content.kind === 'pdf') {
      const joined = opened1.content.paragraphs.join(' ');
      expect(joined).toContain('Hop dong mua ban');
    }
  }, 30000);

  it('a real .pdf never gets the write-back/direct-edit surface (no editableParagraphs, bookkeeping-only accept)', async () => {
    const pdfPath = path.join(workDir, 'hop-dong.pdf');
    fs.writeFileSync(pdfPath, buildMinimalPdf('Chi mot dong'));
    const fileId = fileService.registerFile(null, pdfPath);

    const opened1 = await fileService.openFile(fileId);
    expect(opened1.editableParagraphs).toBeNull();
    expect(opened1.editableParagraphAlign).toBeNull();
  }, 30000);
});
