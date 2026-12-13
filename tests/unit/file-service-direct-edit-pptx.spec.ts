import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { FileService } from '../../src/main/services/file-service';
import { createBlankPptx, addElement, openPptx, savePptx } from '@genoffice/pptx-engine';

/**
 * Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 1 — PowerPoint's own
 * real direct-edit surface (`FileService.saveDirectEditSlideText()`, wired
 * to `SlideCanvas.tsx`'s own double-click-to-edit overlay) and the real
 * per-element geometry projection (`FileContent.slides.slidesLayout`, built
 * by `FileService`'s own `slideLayoutOf()`) behind the new visual slide
 * canvas. No prior file under this name exists (confirmed via `Glob` before
 * writing this), so this is a new file, not an edit to an existing one.
 *
 * Fixture-building mirrors `tests/unit/file-service-pptx-write.spec.ts`'s
 * own `buildPptxWithOneTextSlide` helper (built entirely through
 * `pptx-engine`'s own real, already-production-used `createBlankPptx`/
 * `addElement` — never hand-authored slide XML).
 */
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

describe('FileService — PowerPoint direct-edit + slide layout (Bob→Gwen→Kathy loop Round 1)', () => {
  let tmpDir: string;
  let workDir: string;
  let opened: OpenedDatabase;
  let fileService: FileService;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-pptx-direct-edit-test-'));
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

  it('openFile exposes real per-element geometry for the visual canvas, marking exactly one element editable', async () => {
    const pptxPath = path.join(workDir, 'bai-thuyet-trinh.pptx');
    fs.writeFileSync(pptxPath, await buildPptxWithOneTextSlide('Tieu de ban dau'));
    const fileId = fileService.registerFile(null, pptxPath);

    const result = await fileService.openFile(fileId);
    expect(result.content.kind).toBe('slides');
    if (result.content.kind !== 'slides') return;
    expect(result.content.slidesLayout).toHaveLength(1);
    const slide = result.content.slidesLayout[0];
    expect(slide?.sizeEmu.cx).toBeGreaterThan(0);
    expect(slide?.sizeEmu.cy).toBeGreaterThan(0);
    const editableEls = slide?.elements.filter((e) => e.editable) ?? [];
    expect(editableEls).toHaveLength(1);
    expect(editableEls[0]?.text).toBe('Tieu de ban dau');
    expect(editableEls[0]?.bold).toBe(true);
    // Real EMU geometry, not a placeholder zero box.
    expect(editableEls[0]?.cxEmu).toBeGreaterThan(0);
    expect(editableEls[0]?.cyEmu).toBeGreaterThan(0);
  });

  it('a direct slide-text edit writes real, re-readable bytes — not a Phase-4 pending change_set', async () => {
    const pptxPath = path.join(workDir, 'bai-thuyet-trinh.pptx');
    const originalBytes = await buildPptxWithOneTextSlide('Tieu de ban dau');
    fs.writeFileSync(pptxPath, originalBytes);
    const fileId = fileService.registerFile(null, pptxPath);

    const version = await fileService.saveDirectEditSlideText(fileId, 0, 'Tieu de boss tu sua');
    expect(version.author).toBe('boss');
    expect(version.approvedTaskId).toBeNull();

    const rawBytesAfter = fs.readFileSync(pptxPath);
    expect(rawBytesAfter.equals(originalBytes)).toBe(false);

    const reopened = await fileService.openFile(fileId);
    expect(reopened.content.kind).toBe('slides');
    if (reopened.content.kind === 'slides') {
      expect(reopened.content.slideTexts[0]).toBe('Tieu de boss tu sua');
    }
    expect(reopened.pendingChangeSets).toHaveLength(0);
    expect(reopened.versions).toHaveLength(1);
    expect(reopened.versions[0]?.author).toBe('boss');
  });

  it('rejects direct slide-text editing on a non-PowerPoint file rather than silently corrupting it', async () => {
    const txtPath = path.join(workDir, 'ghi-chu.txt');
    fs.writeFileSync(txtPath, 'xin chao');
    const fileId = fileService.registerFile(null, txtPath);

    await expect(fileService.saveDirectEditSlideText(fileId, 0, 'abc')).rejects.toThrow();
  });
});
