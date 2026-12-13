import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { FileService } from '../../src/main/services/file-service';
import { task } from '../../src/db/schema';
import { createBlankPptx, addElement, openPptx, savePptx } from '@genoffice/pptx-engine';

/**
 * Phase 5 (restarted) Round 6 — `.pptx`'s real write path (carried forward
 * since Round 1, closed this round). No prior file under this name exists
 * (confirmed via `Glob` before writing this), so this is a new file, not
 * an edit to an existing one.
 *
 * The fixture is built entirely through `pptx-engine`'s own real,
 * already-production-used functions (`createBlankPptx` — the same builder
 * the "New blank" flow uses — plus `addElement`, the same shape-insertion
 * helper that flow's own insert tooling uses), never hand-authored slide
 * XML, so a bug in this test's own fixture-building can't masquerade as a
 * passing write-path test — every byte of the starting deck is something
 * the real engine already vouches for.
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

describe('FileService — real pptx-engine write path (Phase 5 restarted Round 6)', () => {
  let tmpDir: string;
  let workDir: string;
  let opened: OpenedDatabase;
  let fileService: FileService;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-pptx-write-test-'));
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

  it('reads a real .pptx slide text through openPptx, as before this round', async () => {
    const pptxPath = path.join(workDir, 'bai-thuyet-trinh.pptx');
    fs.writeFileSync(pptxPath, await buildPptxWithOneTextSlide('Tieu de ban dau'));
    const fileId = fileService.registerFile(null, pptxPath);

    const opened1 = await fileService.openFile(fileId);
    expect(opened1.content.kind).toBe('slides');
    if (opened1.content.kind === 'slides') {
      expect(opened1.content.slideTexts[0]).toBe('Tieu de ban dau');
    }
    expect(opened1.file.fileKind).toBe('ppt');
  });

  it('accepting a setSlideText change_set against a real .pptx writes real, re-readable new slide text', async () => {
    const pptxPath = path.join(workDir, 'bai-thuyet-trinh.pptx');
    const originalBytes = await buildPptxWithOneTextSlide('Tieu de ban dau');
    fs.writeFileSync(pptxPath, originalBytes);
    const fileId = fileService.registerFile(null, pptxPath);
    seedTask('t-ppt-1');

    const cs = fileService.proposeChange('t-ppt-1', fileId, [{ type: 'setSlideText', slide: 0, text: 'Tieu de da sua' }], 'Sua tieu de slide 1');
    const accepted = await fileService.acceptChangeSet(cs.id);
    expect(accepted.status).toBe('accepted');

    // Re-open through the real engine again, from the real bytes on disk —
    // not the in-memory `opened` object a bug could leave stale.
    const rawBytesAfter = fs.readFileSync(pptxPath);
    expect(rawBytesAfter.equals(originalBytes)).toBe(false);
    const reopenedArchive = await openPptx(rawBytesAfter);
    expect(reopenedArchive.deck.slides[0]?.elements[0]?.type === 'text' || reopenedArchive.deck.slides[0]?.elements[0]?.type === 'shape').toBe(true);

    const reopened = await fileService.openFile(fileId);
    expect(reopened.content.kind).toBe('slides');
    if (reopened.content.kind === 'slides') {
      expect(reopened.content.slideTexts[0]).toBe('Tieu de da sua');
    }
    expect(reopened.versions).toHaveLength(1);
    expect(reopened.versions[0]?.approvedTaskId).toBe('t-ppt-1');
  });

  it('a setSlideText op against a slide with no text element inserts a new text box rather than doing nothing', async () => {
    const pptxPath = path.join(workDir, 'trang-trong.pptx');
    const blankBytes = Buffer.from(await createBlankPptx());
    fs.writeFileSync(pptxPath, blankBytes);
    const fileId = fileService.registerFile(null, pptxPath);
    seedTask('t-ppt-2');

    const opened0 = await fileService.openFile(fileId);
    expect(opened0.content.kind).toBe('slides');
    if (opened0.content.kind === 'slides') expect(opened0.content.slideTexts[0]).toBe('');

    const cs = fileService.proposeChange('t-ppt-2', fileId, [{ type: 'setSlideText', slide: 0, text: 'Noi dung moi' }], 'Them noi dung');
    await fileService.acceptChangeSet(cs.id);

    const reopened = await fileService.openFile(fileId);
    expect(reopened.content.kind).toBe('slides');
    if (reopened.content.kind === 'slides') {
      expect(reopened.content.slideTexts[0]).toBe('Noi dung moi');
    }
  });

  it('rejecting a setSlideText change_set never touches the real pptx bytes', async () => {
    const pptxPath = path.join(workDir, 'bai-thuyet-trinh.pptx');
    const originalBytes = await buildPptxWithOneTextSlide('Tieu de ban dau');
    fs.writeFileSync(pptxPath, originalBytes);
    const fileId = fileService.registerFile(null, pptxPath);
    seedTask('t-ppt-3');

    const cs = fileService.proposeChange('t-ppt-3', fileId, [{ type: 'setSlideText', slide: 0, text: 'Khong duoc ap dung' }], 'Thu sua');
    fileService.rejectChangeSet(cs.id);

    expect(fs.readFileSync(pptxPath).equals(originalBytes)).toBe(true);
  });
});
