import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { FileService } from '../../src/main/services/file-service';
import { createBlankPptx, addElement, openPptx, savePptx } from '@genoffice/pptx-engine';

/**
 * Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 4 — PowerPoint's own
 * real multi-element editing + inline formatting on the edit overlay
 * (checklist items 11, 21, 22). No prior file under this name exists
 * (confirmed via `Glob` before writing this), so this is a new file, not an
 * edit to an existing one — `tests/unit/file-service-direct-edit-pptx.spec.ts`
 * (Round 1) is untouched.
 *
 * Fixture-building mirrors that same file's own `buildPptxWithOneTextSlide`
 * helper, extended to two real top-level text boxes on one slide — built
 * entirely through `pptx-engine`'s own real, already-production-used
 * `createBlankPptx`/`addElement`, never hand-authored slide XML.
 */
async function buildPptxWithTwoTextBoxes(firstText: string, secondText: string): Promise<Buffer> {
  const blank = await createBlankPptx();
  const opened = await openPptx(blank);
  const slide = opened.deck.slides[0];
  if (!slide) throw new Error('blank pptx has no slide');
  addElement(slide, {
    kind: 'textbox',
    offset: { x: 457200, y: 457200, cx: 8229600, cy: 1143000 },
    paragraphs: [{ runs: [{ text: firstText }] }],
  });
  addElement(slide, {
    kind: 'textbox',
    offset: { x: 457200, y: 2286000, cx: 8229600, cy: 1143000 },
    paragraphs: [{ runs: [{ text: secondText, italic: true }] }],
  });
  const out = await savePptx(opened);
  return Buffer.from(out);
}

describe('FileService — PowerPoint multi-element editing + inline formatting (Bob→Gwen→Kathy loop Round 4)', () => {
  let tmpDir: string;
  let workDir: string;
  let opened: OpenedDatabase;
  let fileService: FileService;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-pptx-multi-el-test-'));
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

  it('openFile marks every top-level text-bearing element editable, not just the first (checklist item 11)', async () => {
    const pptxPath = path.join(workDir, 'hai-o-text.pptx');
    fs.writeFileSync(pptxPath, await buildPptxWithTwoTextBoxes('O thu nhat', 'O thu hai'));
    const fileId = fileService.registerFile(null, pptxPath);

    const result = await fileService.openFile(fileId);
    expect(result.content.kind).toBe('slides');
    if (result.content.kind !== 'slides') return;
    const slide = result.content.slidesLayout[0];
    const editableEls = slide?.elements.filter((e) => e.editable) ?? [];
    expect(editableEls).toHaveLength(2);
    expect(editableEls[0]?.text).toBe('O thu nhat');
    expect(editableEls[1]?.text).toBe('O thu hai');
    expect(editableEls[1]?.italic).toBe(true);
    // Each editable element's own `id` is the real top-level array index
    // `applySlideTextEdit()`'s `elementIndex` targets — not a shared/empty id.
    expect(editableEls[0]?.id).not.toBe(editableEls[1]?.id);
  });

  it('editing the second element by elementIndex writes only that element, leaving the first byte-identical in content', async () => {
    const pptxPath = path.join(workDir, 'hai-o-text.pptx');
    fs.writeFileSync(pptxPath, await buildPptxWithTwoTextBoxes('O thu nhat', 'O thu hai'));
    const fileId = fileService.registerFile(null, pptxPath);

    const version = await fileService.saveDirectEditSlideText(fileId, 0, 'O thu hai da sua', 1);
    expect(version.author).toBe('boss');

    const reopened = await fileService.openFile(fileId);
    expect(reopened.content.kind).toBe('slides');
    if (reopened.content.kind !== 'slides') return;
    const slide = reopened.content.slidesLayout[0];
    const editableEls = slide?.elements.filter((e) => e.editable) ?? [];
    expect(editableEls).toHaveLength(2);
    // First element untouched by an edit targeted at the second.
    expect(editableEls[0]?.text).toBe('O thu nhat');
    // Second element genuinely changed.
    expect(editableEls[1]?.text).toBe('O thu hai da sua');
  });

  it('editing with no elementIndex keeps the pre-Round-4 default behavior (first text-bearing element)', async () => {
    const pptxPath = path.join(workDir, 'hai-o-text.pptx');
    fs.writeFileSync(pptxPath, await buildPptxWithTwoTextBoxes('O thu nhat', 'O thu hai'));
    const fileId = fileService.registerFile(null, pptxPath);

    await fileService.saveDirectEditSlideText(fileId, 0, 'O dau da sua');

    const reopened = await fileService.openFile(fileId);
    expect(reopened.content.kind).toBe('slides');
    if (reopened.content.kind !== 'slides') return;
    const slide = reopened.content.slidesLayout[0];
    const editableEls = slide?.elements.filter((e) => e.editable) ?? [];
    expect(editableEls[0]?.text).toBe('O dau da sua');
    expect(editableEls[1]?.text).toBe('O thu hai');
  });

  it('inline bold/italic/font-family overrides on a direct edit genuinely round-trip through real .pptx bytes (checklist items 21/22)', async () => {
    const pptxPath = path.join(workDir, 'hai-o-text.pptx');
    fs.writeFileSync(pptxPath, await buildPptxWithTwoTextBoxes('O thu nhat', 'O thu hai'));
    const fileId = fileService.registerFile(null, pptxPath);

    await fileService.saveDirectEditSlideText(fileId, 0, 'O thu nhat dam nghieng', 0, {
      bold: true,
      italic: true,
      fontFamily: 'Georgia',
    });

    const reopened = await fileService.openFile(fileId);
    expect(reopened.content.kind).toBe('slides');
    if (reopened.content.kind !== 'slides') return;
    const slide = reopened.content.slidesLayout[0];
    const editableEls = slide?.elements.filter((e) => e.editable) ?? [];
    expect(editableEls[0]?.text).toBe('O thu nhat dam nghieng');
    expect(editableEls[0]?.bold).toBe(true);
    expect(editableEls[0]?.italic).toBe(true);
    expect(editableEls[0]?.fontFamily).toBe('Georgia');
    // The second element's own pre-existing italic formatting is untouched
    // by an edit targeted at the first.
    expect(editableEls[1]?.italic).toBe(true);
    expect(editableEls[1]?.bold).toBeFalsy();
  });

  it('an elementIndex pointing outside the slide throws rather than silently corrupting a different element', async () => {
    const pptxPath = path.join(workDir, 'hai-o-text.pptx');
    fs.writeFileSync(pptxPath, await buildPptxWithTwoTextBoxes('O thu nhat', 'O thu hai'));
    const fileId = fileService.registerFile(null, pptxPath);

    await expect(fileService.saveDirectEditSlideText(fileId, 0, 'abc', 99)).rejects.toThrow();
  });
});
