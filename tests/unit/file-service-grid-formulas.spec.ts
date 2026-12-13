import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { FileService } from '../../src/main/services/file-service';

/**
 * Bob→Gwen→Kathy loop (GenOffice direct-edit) — Round 3, checklist item 13
 * (Excel's formula bar). This tests the real data layer the formula bar
 * (`ExcelGrid.tsx`'s new `.mz-ed-grid-formula-input`) reads from:
 * `FileService.openFile()`'s `grid` content must expose each formula
 * cell's real formula text (`"=SUM(A1:A2)"`, read via the vendored
 * `xlsx-gateway`'s own `readBasicWorkbook`/`CellState.formula`), separate
 * from `rows`' own cached display value — never conflating the two, which
 * is exactly the bug a formula bar showing the cached number instead of
 * the formula would be. No prior file under this name exists (confirmed
 * via `Glob` before writing), so this is net-new, not an edit to an
 * existing spec.
 *
 * Fixture-building mirrors `tests/unit/file-service-direct-edit-excel.spec.ts`'s
 * own `buildMinimalXlsx` helper, extended with a `<f>` formula element —
 * duplicated rather than imported, per this repo's existing "fixtures
 * aren't shared across spec files" convention.
 */
function buildXlsxWithFormula(
  sheetName: string,
  cells: { ref: string; value?: string; formula?: string }[],
): Promise<Buffer> {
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
  // Grouped into real per-row `<row r="N">` elements (not all crammed into
  // one `<row r="1">`) — `worksheetRows()`'s own row-index math reads the
  // *enclosing* `<row>`'s `r` attribute, not each cell's own address, so a
  // multi-row fixture (A1/A2/A3 here) must reflect that or every cell
  // silently lands on row 0.
  const byRow = new Map<number, string[]>();
  for (const c of cells) {
    const rowNum = Number(/\d+$/.exec(c.ref)?.[0] ?? '1');
    const xml =
      c.formula !== undefined
        ? `<c r="${c.ref}"><f>${c.formula}</f><v>${c.value ?? ''}</v></c>`
        : `<c r="${c.ref}"><v>${c.value ?? ''}</v></c>`;
    const list = byRow.get(rowNum) ?? [];
    list.push(xml);
    byRow.set(rowNum, list);
  }
  const rowsXml = [...byRow.entries()]
    .sort(([a], [b]) => a - b)
    .map(([rowNum, cellXmls]) => `<row r="${rowNum}">${cellXmls.join('')}</row>`)
    .join('');
  const sheetXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<sheetData>${rowsXml}</sheetData></worksheet>`;
  zip.file('xl/workbook.xml', workbookXml);
  zip.file('xl/_rels/workbook.xml.rels', relsXml);
  zip.file('xl/worksheets/sheet1.xml', sheetXml);
  return zip.generateAsync({ type: 'nodebuffer' });
}

describe('FileService — Excel formula-bar data (Bob→Gwen→Kathy loop Round 3)', () => {
  let tmpDir: string;
  let workDir: string;
  let opened: OpenedDatabase;
  let fileService: FileService;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-excel-formula-test-'));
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

  it('exposes a formula cell\'s real formula text alongside its cached display value', async () => {
    const xlsxPath = path.join(workDir, 'bang-ke.xlsx');
    fs.writeFileSync(
      xlsxPath,
      await buildXlsxWithFormula('BangKe', [
        { ref: 'A1', value: '100' },
        { ref: 'A2', value: '200' },
        { ref: 'A3', value: '300', formula: 'SUM(A1:A2)' },
      ]),
    );
    const fileId = fileService.registerFile(null, xlsxPath);

    const opened2 = await fileService.openFile(fileId);
    expect(opened2.content.kind).toBe('grid');
    if (opened2.content.kind !== 'grid') return;

    // The cell's rendered value stays the cached display value...
    expect(opened2.content.rows[2]?.[0]).toBe('300');
    // ...but the formula overlay holds the real formula text for the
    // formula cell, and is absent (not a stray empty string) for the two
    // plain-value cells above it.
    expect(opened2.content.formulas?.[2]?.[0]).toBe('=SUM(A1:A2)');
    expect(opened2.content.formulas?.[0]?.[0]).toBeFalsy();
    expect(opened2.content.formulas?.[1]?.[0]).toBeFalsy();
  });

  it('omits the formulas overlay entirely for a workbook with no formula cells', async () => {
    const xlsxPath = path.join(workDir, 'plain.xlsx');
    fs.writeFileSync(xlsxPath, await buildXlsxWithFormula('Sheet1', [{ ref: 'A1', value: '42' }]));
    const fileId = fileService.registerFile(null, xlsxPath);

    const opened2 = await fileService.openFile(fileId);
    expect(opened2.content.kind).toBe('grid');
    if (opened2.content.kind !== 'grid') return;
    expect(opened2.content.formulas).toBeUndefined();
  });
});
