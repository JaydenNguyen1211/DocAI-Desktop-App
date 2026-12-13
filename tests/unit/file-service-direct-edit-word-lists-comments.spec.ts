import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { FileService } from '../../src/main/services/file-service';

/**
 * Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 6 — Word's real
 * bulleted/numbered list toggling (`<w:numPr>`, genoffice `docx-engine`'s
 * own `resolveListNumbering()`/`paraPprXml()`) and real comment insert/view
 * (`word/comments.xml`, `docx-engine`'s own `CommentInfo`/`parseComments`/
 * `buildCommentsXml`). Closes checklist items 12 (bulleted/numbered list)
 * and 15 (comments) of `docs/test-plan/TEST_CASES.md` §8.1. No prior file
 * under this name exists (confirmed via `Glob` before writing this), so
 * this is a new file, not an edit to an existing one — same "new test
 * files only" rule every prior round's own test files already follow.
 *
 * Fixture-building mirrors `tests/unit/file-service-direct-edit-word-font-align.spec.ts`'s
 * own `buildMinimalDocx` helper exactly.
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

describe('FileService — Word direct-edit real lists + comments (Bob→Gwen→Kathy loop Round 6)', () => {
  let tmpDir: string;
  let workDir: string;
  let opened: OpenedDatabase;
  let fileService: FileService;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-word-lists-comments-test-'));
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

  it('saveDirectEdit() persists real bullet + numbered list membership as <w:numPr>, genuinely round-tripped through a fresh re-parse', async () => {
    const docxPath = path.join(workDir, 'danh-sach.docx');
    fs.writeFileSync(docxPath, await buildMinimalDocx(['Mục một', 'Mục hai', 'Dòng thường']));
    const fileId = fileService.registerFile(null, docxPath);

    await fileService.saveDirectEdit(
      fileId,
      [[{ text: 'Mục một' }], [{ text: 'Mục hai' }], [{ text: 'Dòng thường' }]],
      ['left', 'left', 'left'],
      ['bullet', 'number', null],
    );

    const zipAfter = await JSZip.loadAsync(fs.readFileSync(docxPath));
    const documentXml = await zipAfter.file('word/document.xml')!.async('text');
    expect(documentXml).toContain('<w:numId w:val="9001"/>'); // bullet
    expect(documentXml).toContain('<w:numId w:val="9002"/>'); // numbered
    const numberingXml = await zipAfter.file('word/numbering.xml')!.async('text');
    expect(numberingXml).toContain('w:abstractNumId');
    expect(numberingXml).toContain('<w:num w:numId="9001">');
    expect(numberingXml).toContain('<w:num w:numId="9002">');

    // Genuinely re-readable, not a write-only illusion.
    const reopened = await fileService.openFile(fileId);
    expect(reopened.editableParagraphs?.map((p) => p.map((r) => r.text))).toEqual([['Mục một'], ['Mục hai'], ['Dòng thường']]);
    expect(reopened.editableParagraphList).toEqual(['bullet', 'number', null]);
  });

  it('a second save with lists does not duplicate the numbering definitions (append-only, reused once already defined)', async () => {
    const docxPath = path.join(workDir, 'danh-sach-2.docx');
    fs.writeFileSync(docxPath, await buildMinimalDocx(['Một']));
    const fileId = fileService.registerFile(null, docxPath);

    await fileService.saveDirectEdit(fileId, [[{ text: 'Một' }]], ['left'], ['bullet']);
    await fileService.saveDirectEdit(fileId, [[{ text: 'Một sửa' }]], ['left'], ['bullet']);

    const zipAfter = await JSZip.loadAsync(fs.readFileSync(docxPath));
    const numberingXml = await zipAfter.file('word/numbering.xml')!.async('text');
    expect(numberingXml.match(/<w:num w:numId="9001">/g)?.length ?? 0).toBe(1);

    const reopened = await fileService.openFile(fileId);
    expect(reopened.editableParagraphList).toEqual(['bullet']);
    expect(reopened.editableParagraphs?.map((p) => p.map((r) => r.text))).toEqual([['Một sửa']]);
  });

  it('a plain, list-free save never touches word/numbering.xml at all', async () => {
    const docxPath = path.join(workDir, 'khong-danh-sach.docx');
    fs.writeFileSync(docxPath, await buildMinimalDocx(['Chỉ một đoạn thường']));
    const fileId = fileService.registerFile(null, docxPath);

    await fileService.saveDirectEdit(fileId, [[{ text: 'Chỉ một đoạn thường, đã sửa' }]], ['left']);

    const zipAfter = await JSZip.loadAsync(fs.readFileSync(docxPath));
    expect(zipAfter.file('word/numbering.xml')).toBeNull();
  });

  it('saveDirectEdit() with a new comment persists real word/comments.xml, genuinely readable back through openFile()', async () => {
    const docxPath = path.join(workDir, 'ghi-chu.docx');
    fs.writeFileSync(docxPath, await buildMinimalDocx(['Đoạn cần góp ý', 'Đoạn khác']));
    const fileId = fileService.registerFile(null, docxPath);

    await fileService.saveDirectEdit(
      fileId,
      [[{ text: 'Đoạn cần góp ý' }], [{ text: 'Đoạn khác' }]],
      ['left', 'left'],
      [null, null],
      [{ paragraphIndex: 0, text: 'Xem lại câu này nhé' }],
    );

    const zipAfter = await JSZip.loadAsync(fs.readFileSync(docxPath));
    const documentXml = await zipAfter.file('word/document.xml')!.async('text');
    expect(documentXml).toContain('<w:commentRangeStart w:id="0"/>');
    expect(documentXml).toContain('<w:commentReference w:id="0"/>');
    const commentsXml = await zipAfter.file('word/comments.xml')!.async('text');
    expect(commentsXml).toContain('Xem lại câu này nhé');
    expect(commentsXml).toContain('w:author="Mazen"');

    const reopened = await fileService.openFile(fileId);
    expect(reopened.comments).toEqual([{ id: '0', author: 'Mazen', date: expect.any(String), text: 'Xem lại câu này nhé', paragraphIndex: 0 }]);
  });

  it('a second comment on a different paragraph is added without losing the first (full comment list carried forward)', async () => {
    const docxPath = path.join(workDir, 'ghi-chu-2.docx');
    fs.writeFileSync(docxPath, await buildMinimalDocx(['Đoạn A', 'Đoạn B']));
    const fileId = fileService.registerFile(null, docxPath);

    await fileService.saveDirectEdit(fileId, [[{ text: 'Đoạn A' }], [{ text: 'Đoạn B' }]], ['left', 'left'], [null, null], [
      { paragraphIndex: 0, text: 'Ghi chú A' },
    ]);
    await fileService.saveDirectEdit(fileId, [[{ text: 'Đoạn A' }], [{ text: 'Đoạn B' }]], ['left', 'left'], [null, null], [
      { paragraphIndex: 1, text: 'Ghi chú B' },
    ]);

    const reopened = await fileService.openFile(fileId);
    expect(reopened.comments).toHaveLength(2);
    expect(reopened.comments.find((c) => c.text === 'Ghi chú A')?.paragraphIndex).toBe(0);
    expect(reopened.comments.find((c) => c.text === 'Ghi chú B')?.paragraphIndex).toBe(1);
  });

  it('a document with neither lists nor comments round-trips exactly as before (no regression)', async () => {
    const docxPath = path.join(workDir, 'binh-thuong.docx');
    fs.writeFileSync(docxPath, await buildMinimalDocx(['Dòng một']));
    const fileId = fileService.registerFile(null, docxPath);

    await fileService.saveDirectEdit(fileId, [[{ text: 'Dòng một mới', bold: true }]], ['left']);

    const reopened = await fileService.openFile(fileId);
    expect(reopened.editableParagraphList).toEqual([null]);
    expect(reopened.comments).toEqual([]);
  });
});
