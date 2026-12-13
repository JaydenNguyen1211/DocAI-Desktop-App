import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { FileService } from '../../src/main/services/file-service';

/**
 * Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 1 (Gwen's own measurement
 * round) — closing a gap found while building the Word genoffice-parity
 * checklist: `FileService.saveDirectEdit()` genuinely persists real
 * `<w:rFonts>`/`<w:sz>`/`<w:jc>` OOXML for font-family/size/paragraph-align
 * (Phase 5 Round 5's own work, confirmed by reading `runXml()`/`paraAlignXml()`/
 * `docxEditableSlots()` in `file-service.ts` directly), but through this
 * round no test exercised that round-trip at the `FileService` layer itself
 * — only `tests/unit/file-service-direct-edit.spec.ts`'s bold/italic/
 * underline coverage and `EditorScreen.tsx`'s own renderer-side serialization
 * logic (untested at this layer) ever touched it. No prior file under this
 * name exists (confirmed via `Glob` before writing this), so this is a new
 * file, not an edit to an existing one — and no existing test is modified.
 *
 * Fixture-building mirrors `tests/unit/file-service-direct-edit.spec.ts`'s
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

describe('FileService — Word direct-edit font/size/alignment round-trip (Bob→Gwen→Kathy loop Round 1, Gwen)', () => {
  let tmpDir: string;
  let workDir: string;
  let opened: OpenedDatabase;
  let fileService: FileService;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-word-font-align-test-'));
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

  it('saveDirectEdit() persists real font-family/size and paragraph alignment as OOXML, genuinely round-tripped through a fresh re-parse', async () => {
    const docxPath = path.join(workDir, 'thong-bao.docx');
    fs.writeFileSync(docxPath, await buildMinimalDocx(['Dòng một', 'Dòng hai']));
    const fileId = fileService.registerFile(null, docxPath);

    const version = await fileService.saveDirectEdit(
      fileId,
      [[{ text: 'Dòng một mới', fontFamily: 'Arial', fontSizeHalfPoints: 28 }], [{ text: 'Dòng hai mới' }]],
      ['center', 'right'],
    );
    expect(version.author).toBe('boss');

    const rawBytesAfter = fs.readFileSync(docxPath);
    const zipAfter = await JSZip.loadAsync(rawBytesAfter);
    const xml = await zipAfter.file('word/document.xml')!.async('text');
    expect(xml).toContain('w:ascii="Arial"');
    expect(xml).toContain('<w:sz w:val="28"/>');
    expect(xml).toContain('<w:jc w:val="center"/>');
    expect(xml).toContain('<w:jc w:val="right"/>');

    // Genuinely re-readable, not a write-only illusion — a fresh openFile()
    // sees the same font/size/align back out, through docx-engine's own parser.
    const reopened = await fileService.openFile(fileId);
    expect(reopened.editableParagraphs).toEqual([
      [{ text: 'Dòng một mới', fontFamily: 'Arial', fontSizeHalfPoints: 28 }],
      [{ text: 'Dòng hai mới' }],
    ]);
    expect(reopened.editableParagraphAlign).toEqual(['center', 'right']);
  });
});
