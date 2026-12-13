import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { FileService } from '../../src/main/services/file-service';

/**
 * Phase 5 (restarted) Round 4 — net-new coverage for the real direct-edit
 * save path (`FileService.saveDirectEdit()` / `FileOpenResult.editableParagraphs`).
 * This is the round that answers the user's own confirmed complaint ("the
 * Word interface is still completely missing the editing features that
 * genoffice has") — through Round 3, `FileService` only ever wrote bytes
 * back for an AI-proposed `change_set`; there was no path at all for the
 * boss's own direct typing to reach real `saveDocx` bytes. No prior file
 * under this name exists (confirmed via `Glob` before writing), so this is
 * a new file, not an edit to an existing one.
 *
 * Fixtures are hand-built minimal-but-valid OOXML zips, same technique
 * `tests/unit/file-service-genoffice-engines.spec.ts` already verified
 * against `docx-engine`'s own tolerant part reader.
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

/** A docx with one real `<w:tbl>` block between two real paragraphs — the
 * fixture `buildDirectEditSaveBlocks`'s table-preservation branch needs to
 * prove anything at all (a document with no non-text block never exercises
 * that branch, see its own doc comment in `file-service.ts`). */
function buildDocxWithTable(before: string, cell: string, after: string): Promise<Buffer> {
  const zip = new JSZip();
  const tableXml =
    '<w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="2000"/></w:tblGrid>' +
    `<w:tr><w:tc><w:tcPr/><w:p><w:r><w:t xml:space="preserve">${cell}</w:t></w:r></w:p></w:tc></w:tr></w:tbl>`;
  const documentXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    `<w:body><w:p><w:r><w:t xml:space="preserve">${before}</w:t></w:r></w:p>${tableXml}` +
    `<w:p><w:r><w:t xml:space="preserve">${after}</w:t></w:r></w:p><w:sectPr/></w:body></w:document>`;
  zip.file('word/document.xml', documentXml);
  return zip.generateAsync({ type: 'nodebuffer' });
}

describe('FileService — direct boss edits (Phase 5 restarted Round 4)', () => {
  let tmpDir: string;
  let workDir: string;
  let opened: OpenedDatabase;
  let fileService: FileService;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-direct-edit-test-'));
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

  it('openFile() returns real editableParagraphs runs for a .docx, alongside the unchanged content.paragraphs shape', async () => {
    const docxPath = path.join(workDir, 'hop-dong.docx');
    fs.writeFileSync(docxPath, await buildMinimalDocx(['Bên A ký hợp đồng', 'Bên B đồng ý']));
    const fileId = fileService.registerFile(null, docxPath);

    const result = await fileService.openFile(fileId);
    // The pre-existing display shape is untouched by this round (same exact
    // assertion shape `file-service-genoffice-engines.spec.ts` already uses).
    expect(result.content).toEqual({ kind: 'paragraphs', paragraphs: ['Bên A ký hợp đồng', 'Bên B đồng ý'] });
    expect(result.editableParagraphs).toEqual([[{ text: 'Bên A ký hợp đồng' }], [{ text: 'Bên B đồng ý' }]]);
  });

  it('saveDirectEdit() writes real edited text + bold/italic/underline, genuinely round-tripped through a fresh re-parse', async () => {
    const docxPath = path.join(workDir, 'hop-dong.docx');
    fs.writeFileSync(docxPath, await buildMinimalDocx(['Bên A ký hợp đồng', 'Bên B đồng ý']));
    const fileId = fileService.registerFile(null, docxPath);

    const version = await fileService.saveDirectEdit(fileId, [
      [{ text: 'Bên A ' }, { text: 'ký hợp đồng mới', bold: true }],
      [{ text: 'Bên B ' }, { text: 'đồng ý', italic: true, underline: true }],
      [{ text: 'Điều khoản mới thêm' }],
    ]);
    expect(version.author).toBe('boss');
    expect(version.approvedTaskId).toBeNull();

    // Re-open through the real engine again, from scratch — not the
    // in-memory edit, the genuine bytes now on disk.
    const reopened = await fileService.openFile(fileId);
    expect(reopened.content).toEqual({
      kind: 'paragraphs',
      paragraphs: ['Bên A ký hợp đồng mới', 'Bên B đồng ý', 'Điều khoản mới thêm'],
    });
    expect(reopened.editableParagraphs).toEqual([
      [{ text: 'Bên A ' }, { text: 'ký hợp đồng mới', bold: true }],
      [{ text: 'Bên B ' }, { text: 'đồng ý', italic: true, underline: true }],
      [{ text: 'Điều khoản mới thêm' }],
    ]);

    // A genuinely different, valid docx zip is on disk — not the original
    // file left untouched.
    const rawBytesAfter = fs.readFileSync(docxPath);
    const zipAfter = await JSZip.loadAsync(rawBytesAfter);
    const xml = await zipAfter.file('word/document.xml')!.async('text');
    expect(xml).toContain('<w:b/>');
    expect(xml).toContain('<w:i/>');
    expect(xml).toContain('<w:u w:val="single"/>');

    expect(reopened.versions).toHaveLength(1);
    expect(reopened.versions[0]?.author).toBe('boss');
  });

  it('saveDirectEdit() on a .txt file writes real plain joined text, ignoring run formatting', async () => {
    const txtPath = path.join(workDir, 'ghi-chu.txt');
    fs.writeFileSync(txtPath, 'cũ');
    const fileId = fileService.registerFile(null, txtPath);

    await fileService.saveDirectEdit(fileId, [[{ text: 'dòng một', bold: true }], [{ text: 'dòng hai' }]]);

    expect(fs.readFileSync(txtPath, 'utf8')).toBe('dòng một\ndòng hai');
  });

  it('saveDirectEdit() preserves a real <w:tbl> untouched when the edited paragraph count matches the original text-slot count', async () => {
    const docxPath = path.join(workDir, 'co-bang.docx');
    fs.writeFileSync(docxPath, await buildDocxWithTable('Trước bảng', 'Ô bảng gốc', 'Sau bảng'));
    const fileId = fileService.registerFile(null, docxPath);

    const opened1 = await fileService.openFile(fileId);
    // The table's own blank-line slot still shows up in the pre-existing
    // (unchanged) display path, but never in the new editable-slot array —
    // exactly the safety property `docxEditableSlots`'s own doc comment
    // promises: a table is never one of the direct-edit surface's slots.
    expect(opened1.content).toEqual({ kind: 'paragraphs', paragraphs: ['Trước bảng', '', 'Sau bảng'] });
    expect(opened1.editableParagraphs).toEqual([[{ text: 'Trước bảng' }], [{ text: 'Sau bảng' }]]);

    await fileService.saveDirectEdit(fileId, [[{ text: 'Trước bảng (đã sửa)' }], [{ text: 'Sau bảng (đã sửa)' }]]);

    const rawBytesAfter = fs.readFileSync(docxPath);
    const zipAfter = await JSZip.loadAsync(rawBytesAfter);
    const xml = await zipAfter.file('word/document.xml')!.async('text');
    // The table's own original cell text survives byte-for-byte — never
    // replaced by a generated plain paragraph.
    expect(xml).toContain('<w:tbl>');
    expect(xml).toContain('Ô bảng gốc');

    const reopened = await fileService.openFile(fileId);
    expect(reopened.content).toEqual({ kind: 'paragraphs', paragraphs: ['Trước bảng (đã sửa)', '', 'Sau bảng (đã sửa)'] });
  });

  it('saveDirectEdit() rejects a paragraph-count change against a document that also has a table, rather than guessing', async () => {
    const docxPath = path.join(workDir, 'co-bang.docx');
    fs.writeFileSync(docxPath, await buildDocxWithTable('Trước bảng', 'Ô bảng gốc', 'Sau bảng'));
    const fileId = fileService.registerFile(null, docxPath);
    const originalBytes = fs.readFileSync(docxPath);

    await expect(
      fileService.saveDirectEdit(fileId, [[{ text: 'Trước bảng' }], [{ text: 'Một đoạn mới' }], [{ text: 'Sau bảng' }]]),
    ).rejects.toThrow();

    // Rejected before any write — the real bytes on disk are untouched.
    expect(fs.readFileSync(docxPath).equals(originalBytes)).toBe(true);
  });
});
