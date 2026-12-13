import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { FileService } from '../../src/main/services/file-service';
import { executeTool } from '../../src/main/agents/tools';
import { task } from '../../src/db/schema';
import { createBlankPptx, addElement, openPptx, savePptx } from '@genoffice/pptx-engine';

/**
 * Phase 5 (restarted) — Gwen, catalog-maintenance round (2026-12-11),
 * regression coverage for TC-EC-47 (new edge-case code, see
 * `docs/test-plan/TEST_CASES.md` group 3 — not yet in `docs/SPEC.md` §9's
 * literal 46-row table, flagged there for the coordinator/Huy to add
 * officially).
 *
 * This is a **currently-failing (red) regression test by design** — per the
 * coordinator's own instruction, documenting a confirmed, unfixed bug rather
 * than papering over it. It will go green only once Peter fixes the real
 * `propose_edit` pipeline so an accepted AI-proposed edit genuinely changes
 * the file's bytes on disk. Do not "fix" this file to make it pass — fix
 * `src/main/gateway/mock-llm-routes.ts` / `src/main/agents/tools.ts` /
 * `src/main/services/file-service.ts`'s `acceptChangeSet()` instead.
 *
 * **The bug, confirmed by direct code reading (not self-report):**
 * - `mock-llm-routes.ts`'s `/llm/stream` route emits
 *   `{ type: 'tool_call', name: 'propose_edit', args: { fileId, summary } }`
 *   for every existing-file edit request — never an `ops` field. This test's
 *   `args` below is that exact shape, not a hypothetical worse one.
 * - `tools.ts`'s `executeTool('propose_edit', ...)` stores
 *   `opsJson: JSON.stringify({ summary })` — again, no `ops` key — so this is
 *   the real shape every real chat-driven edit proposal is stored as today,
 *   reached here through the real function, not a hand-seeded DB row.
 * - `file-service.ts`'s `acceptChangeSet()` parses `opsJson` expecting
 *   `{ summary, ops }` and calls `.filter()`/`.map()` on `parsed.ops`
 *   (`undefined`) for every file kind; the resulting `TypeError` is caught
 *   and only logged (`file.acceptChange.writeFailed`), after which
 *   `acceptChangeSet()` falls through to its bookkeeping-only branch: the
 *   `change_set` row flips to `status: 'accepted'`, a `file_version` is
 *   recorded, but the live file's bytes are never touched.
 *
 * Every existing green test that proves the real write engines work
 * (`file-service-genoffice-engines.spec.ts`, `file-service-pptx-write.spec.ts`,
 * `editor-pending-change-card.spec.ts`, etc.) does so via `FileService
 * .proposeChange()` (which *does* serialize a real `ops` array) or a
 * hand-seeded `change_set` row with a correctly-shaped `ops` array — none of
 * them drive the real `propose_edit` tool-call shape through to
 * `acceptChangeSet()`, so none of them catch this. This file is the first to
 * do so, for all three affected file kinds (word/excel/ppt).
 */

function buildMinimalDocx(paragraphs: string[]): Promise<Buffer> {
  const zip = new JSZip();
  const body = paragraphs.map((p) => `<w:p><w:r><w:t xml:space="preserve">${p}</w:t></w:r></w:p>`).join('');
  const documentXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    `<w:body>${body}<w:sectPr/></w:body></w:document>`;
  zip.file('word/document.xml', documentXml);
  return zip.generateAsync({ type: 'nodebuffer' });
}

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

async function buildPptxWithOneTextSlide(initialText: string): Promise<Buffer> {
  const blank = await createBlankPptx();
  const opened = await openPptx(blank);
  const slide = opened.deck.slides[0];
  if (!slide) throw new Error('blank pptx has no slide');
  addElement(slide, {
    kind: 'textbox',
    offset: { x: 457200, y: 457200, cx: 8229600, cy: 1143000 },
    paragraphs: [{ runs: [{ text: initialText, bold: true }] }],
  });
  const out = await savePptx(opened);
  return Buffer.from(out);
}

describe('propose_edit ops-shape bug — real tool-call shape into real acceptChangeSet() (TC-EC-47)', () => {
  let tmpDir: string;
  let workDir: string;
  let opened: OpenedDatabase;
  let fileService: FileService;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-propose-edit-bug-test-'));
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

  function seedTask(id: string): void {
    opened.db.insert(task).values({ id, parentTaskId: null, assigneeStaffId: null, status: 'needs_review', stepIndex: 0, costMicro: 0, createdAt: Date.now() }).run();
  }

  /** Drives the exact real path: `executeTool('propose_edit', ...)` with the
   * exact `{ fileId, summary }` args shape `mock-llm-routes.ts` really sends
   * (confirmed by reading that file directly — see this file's own doc
   * comment), then the real `FileService.acceptChangeSet()` on whatever
   * `change_set` row that real call produced. */
  async function proposeViaRealToolCallThenAccept(taskId: string, fileId: string): Promise<{ changeSetId: string }> {
    const result = executeTool(
      'propose_edit',
      { fileId, summary: 'Cập nhật tài liệu theo yêu cầu' },
      { taskId, staffId: 'staff-1', db: opened.db, grantedFileIds: new Set([fileId]) },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('propose_edit unexpectedly rejected');
    const changeSetId = String(result.data.changeSetId);
    await fileService.acceptChangeSet(changeSetId);
    return { changeSetId };
  }

  it('word (.docx): accepting a real propose_edit-shaped change_set should change the file bytes, but does not today', async () => {
    const docxPath = path.join(workDir, 'hop-dong.docx');
    const originalBytes = await buildMinimalDocx(['Bên A ký hợp đồng', 'Bên B đồng ý']);
    fs.writeFileSync(docxPath, originalBytes);
    const fileId = fileService.registerFile(null, docxPath);
    seedTask('t-word-bug');

    await proposeViaRealToolCallThenAccept('t-word-bug', fileId);

    const bytesAfter = fs.readFileSync(docxPath);
    // This is the real bar from the bug report: a boss who clicks "Duyệt" on
    // a real AI-proposed edit must see the file's bytes actually change.
    // Today they don't — `parsed.ops` is `undefined`, `buildDocxSaveBlocks`
    // throws inside `acceptChangeSet`'s try/catch, the error is swallowed,
    // and the original bytes are left untouched.
    expect(bytesAfter.equals(originalBytes)).toBe(false);
  });

  it('excel (.xlsx): accepting a real propose_edit-shaped change_set should change the file bytes, but does not today', async () => {
    const xlsxPath = path.join(workDir, 'bang-ke.xlsx');
    const originalBytes = await buildMinimalXlsx('BangKe', [{ ref: 'A1', value: '100000' }]);
    fs.writeFileSync(xlsxPath, originalBytes);
    const fileId = fileService.registerFile(null, xlsxPath);
    seedTask('t-excel-bug');

    await proposeViaRealToolCallThenAccept('t-excel-bug', fileId);

    const bytesAfter = fs.readFileSync(xlsxPath);
    // Same bug, excel branch: `parsed.ops.filter(...)` throws on `undefined`
    // inside `acceptChangeSet`'s try/catch before any `setCell` is ever
    // applied; swallowed, original bytes untouched.
    expect(bytesAfter.equals(originalBytes)).toBe(false);
  });

  it('powerpoint (.pptx): accepting a real propose_edit-shaped change_set should change the file bytes, but does not today', async () => {
    const pptxPath = path.join(workDir, 'bai-thuyet-trinh.pptx');
    const originalBytes = await buildPptxWithOneTextSlide('Tieu de ban dau');
    fs.writeFileSync(pptxPath, originalBytes);
    const fileId = fileService.registerFile(null, pptxPath);
    seedTask('t-ppt-bug');

    await proposeViaRealToolCallThenAccept('t-ppt-bug', fileId);

    const bytesAfter = fs.readFileSync(pptxPath);
    // Same bug, ppt branch: `parsed.ops.filter(...)` throws on `undefined`
    // before any `setSlideText` op is ever applied; swallowed, original
    // bytes untouched.
    expect(bytesAfter.equals(originalBytes)).toBe(false);
  });
});
