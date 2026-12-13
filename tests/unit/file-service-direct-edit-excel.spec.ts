import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { FileService } from '../../src/main/services/file-service';

/**
 * Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 1 — Excel's own real
 * direct-edit surface (`FileService.saveDirectEditCell()`, wired to
 * `ExcelGrid.tsx`): the boss's own manual cell edit, not an AI-proposed
 * `change_set` — parallel to `saveDirectEdit()`'s existing Word coverage,
 * now extended to Excel's own `applyCellEditsToXlsx` write path. No prior
 * file under this name exists (confirmed via `Glob` before writing this),
 * so this is a new file, not an edit to an existing one.
 *
 * Fixture-building mirrors `tests/unit/file-service-genoffice-engines.spec.ts`'s
 * own `buildMinimalXlsx` helper exactly (a hand-built minimal-but-valid
 * OOXML zip via `jszip`), not duplicated by accident — the same tolerant
 * `xlsx-gateway` reader both tests exercise accepts the same minimal shape.
 */
function buildMinimalXlsx(sheetName: string, cells: { ref: string; value: string }[]): Promise<Buffer> {
  const zip = new JSZip();
  const workbookXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    `<sheets><sheet name="${sheetName}" sheetId="1" r:id="rId1"/></sheets></workbook>`;
  const relsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
    '</Relationships>';
  const cellXml = cells.map((c) => `<c r="${c.ref}"><v>${c.value}</v></c>`).join('');
  const sheetXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<sheetData><row r="1">${cellXml}</row></sheetData></worksheet>`;
  zip.file('xl/workbook.xml', workbookXml);
  zip.file('xl/_rels/workbook.xml.rels', relsXml);
  zip.file('xl/worksheets/sheet1.xml', sheetXml);
  return zip.generateAsync({ type: 'nodebuffer' });
}

describe('FileService — Excel direct-edit (Bob→Gwen→Kathy loop Round 1)', () => {
  let tmpDir: string;
  let workDir: string;
  let opened: OpenedDatabase;
  let fileService: FileService;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-excel-direct-edit-test-'));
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

  it('a direct cell edit writes real, re-readable bytes — not a Phase-4 pending change_set', async () => {
    const xlsxPath = path.join(workDir, 'bang-ke.xlsx');
    const originalBytes = await buildMinimalXlsx('BangKe', [{ ref: 'A1', value: '100000' }]);
    fs.writeFileSync(xlsxPath, originalBytes);
    const fileId = fileService.registerFile(null, xlsxPath);

    const version = await fileService.saveDirectEditCell(fileId, 'BangKe', 0, 0, '777');
    expect(version.author).toBe('boss');
    expect(version.approvedTaskId).toBeNull();

    // Genuinely different bytes on disk, not an in-memory illusion.
    const rawBytesAfter = fs.readFileSync(xlsxPath);
    expect(rawBytesAfter.equals(originalBytes)).toBe(false);

    const reopened = await fileService.openFile(fileId);
    expect(reopened.content.kind).toBe('grid');
    if (reopened.content.kind === 'grid') {
      expect(reopened.content.rows[0]?.[0]).toBe('777');
    }
    // No `change_set` row was created — a direct edit has nothing to
    // accept/reject, same reasoning `saveDirectEdit()`'s own Word coverage
    // already establishes.
    expect(reopened.pendingChangeSets).toHaveLength(0);
    expect(reopened.versions).toHaveLength(1);
    expect(reopened.versions[0]?.author).toBe('boss');
  });

  it('a direct cell edit into a previously-empty cell creates real content, not a silent no-op', async () => {
    const xlsxPath = path.join(workDir, 'bang-ke.xlsx');
    fs.writeFileSync(xlsxPath, await buildMinimalXlsx('BangKe', [{ ref: 'A1', value: '100000' }]));
    const fileId = fileService.registerFile(null, xlsxPath);

    await fileService.saveDirectEditCell(fileId, 'BangKe', 2, 3, 'Ghi chu moi');

    const reopened = await fileService.openFile(fileId);
    expect(reopened.content.kind).toBe('grid');
    if (reopened.content.kind === 'grid') {
      expect(reopened.content.rows[2]?.[3]).toBe('Ghi chu moi');
    }
  });

  it('rejects direct cell editing on a non-Excel file rather than silently corrupting it', async () => {
    const txtPath = path.join(workDir, 'ghi-chu.txt');
    fs.writeFileSync(txtPath, 'xin chao');
    const fileId = fileService.registerFile(null, txtPath);

    await expect(fileService.saveDirectEditCell(fileId, 'Sheet1', 0, 0, '1')).rejects.toThrow();
  });
});
