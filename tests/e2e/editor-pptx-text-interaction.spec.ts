import { test, expect, _electron as electron, type ElectronApplication } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Module from 'node:module';
import { startMockGateway, type MockGateway } from '../../src/main/gateway/mock-server';
import { loginAsSeedAccount } from './helpers/login';
import { openDatabase } from '../../src/main/db/client';
import { setting } from '../../src/db/schema';

/**
 * Bob→Gwen→Kathy loop (GenOffice direct-edit) — Round 2 (Gwen). Closes
 * another slice of the "code-read only, not independently re-run by Gwen"
 * gap flagged in Round 1's own report, this time for
 * `docs/test-plan/TEST_CASES.md` §8.3 (PowerPoint): items 2 (double-click
 * opens a text-edit overlay sized/positioned to the element), 4 (Escape
 * cancels an in-progress edit), 6 (bold/italic reflected visually) and 7
 * (text alignment reflected visually) were all either "live-verified only"
 * against Bob's own disclosed, since-deleted script, or asserted on data
 * only. This file drives the real rendered `.mz-ed-slide-el`/
 * `.mz-ed-slide-el-editor` surface directly with real `page.mouse`/
 * `page.keyboard` events against a real `.pptx` fixture built through
 * genoffice's own real, already-production-used `pptx-engine`
 * (`createBlankPptx`/`addElement`, mirroring
 * `tests/unit/file-service-direct-edit-pptx.spec.ts`'s own fixture
 * technique — not hand-authored slide XML).
 *
 * `@genoffice/pptx-engine` is only resolvable as a bare specifier through
 * Vite's own `resolve.alias` (main-process build) or Vitest's own
 * equivalent `resolve.alias` (unit tests) — neither applies to Playwright's
 * own Node runtime, which has never imported a `@genoffice/*` package
 * before in any existing e2e spec (confirmed via `Grep` before writing
 * this). Rather than editing `playwright.config.ts` (not a test file, but
 * still outside this file's own scope and a shared config every other e2e
 * spec also runs under), this file requires the already-built
 * `dist/pptx-engine/src/index.js` directly by its real file path and
 * patches `Module._resolveFilename` for just the one bare specifier that
 * file's own internal `zip.ts` import needs (`@genoffice/zip-gate`) —
 * scoped to this file's own module cache, touching no shared config.
 *
 * Split into independent tests (each its own fresh app launch), same
 * reasoning `editor-excel-cell-interaction.spec.ts` (this round's sibling
 * file) uses. No prior file under this name exists (confirmed via `Glob`
 * before writing), so this is net-new, not an edit to any existing spec.
 */

const genofficeDist = path.join(__dirname, '..', '..', 'src', 'main', 'vendor', 'genoffice', 'dist');
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ModuleAny = Module as any;
const originalResolveFilename = ModuleAny._resolveFilename.bind(Module);
ModuleAny._resolveFilename = (request: string, ...rest: unknown[]) => {
  if (request === '@genoffice/zip-gate') return path.join(genofficeDist, 'zip-gate', 'src', 'index.js');
  return originalResolveFilename(request, ...rest);
};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const pptxEngine = require(path.join(genofficeDist, 'pptx-engine', 'src', 'index.js')) as {
  createBlankPptx: () => Promise<Uint8Array>;
  addElement: (slide: unknown, opts: Record<string, unknown>) => unknown;
  openPptx: (buf: Buffer) => Promise<{ deck: { slides: { elements: { text?: { paragraphs: { runs: { text: string }[] }[] } }[] }[] } }>;
  savePptx: (opened: unknown) => Promise<Uint8Array>;
};

const MAIN_PATH = path.join(__dirname, '..', '..', '.vite', 'build', 'main.cjs');

async function launchAgainstDb(dbPath: string): Promise<{ gateway: MockGateway; app: ElectronApplication }> {
  const gateway = await startMockGateway();
  const app = await electron.launch({
    args: [MAIN_PATH],
    env: { ...process.env, NODE_ENV: 'test', MAZENTAS_GATEWAY_URL: gateway.url, MAZENTAS_DB_PATH: dbPath },
  });
  return { gateway, app };
}

/** Mirrors `tests/unit/file-service-direct-edit-pptx.spec.ts`'s own
 * `buildPptxWithOneTextSlide` — duplicated here (not imported), per this
 * repo's existing "fixtures aren't shared across spec files" convention.
 * Adds `italic`/`align: 'right'` on top of that helper's own `bold: true`,
 * since this file's own job is specifically to verify those two render
 * visually, which that unit test never needed to check. */
async function buildPptxWithStyledTextSlide(initialText: string): Promise<Buffer> {
  const blank = await pptxEngine.createBlankPptx();
  const opened = await pptxEngine.openPptx(Buffer.from(blank));
  const slide = (opened.deck.slides as unknown[])[0] as { id?: string };
  if (!slide) throw new Error('blank pptx has no slide');
  pptxEngine.addElement(slide, {
    kind: 'textbox',
    offset: { x: 457200, y: 457200, cx: 8229600, cy: 1143000 },
    paragraphs: [{ runs: [{ text: initialText, bold: true, italic: true }], align: 'right' }],
  });
  const out = await pptxEngine.savePptx(opened);
  return Buffer.from(out);
}

function seedDefaultFolder(dbPath: string, folderPath: string): void {
  const opened = openDatabase(dbPath);
  opened.db
    .insert(setting)
    .values({ key: 'settings.defaultFolder', value: JSON.stringify(folderPath) })
    .onConflictDoUpdate({ target: setting.key, set: { value: JSON.stringify(folderPath) } })
    .run();
  opened.sqlite.close();
}

interface Harness {
  app: ElectronApplication;
  gateway: MockGateway;
  dbDir: string;
  workDir: string;
  pptxPath: string;
}

async function setUp(): Promise<Harness> {
  const dbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-e2e-pptx-db-'));
  const dbPath = path.join(dbDir, 'mazentas.db');
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-e2e-pptx-work-'));
  const pptxPath = path.join(workDir, 'bai-thuyet-trinh.pptx');
  fs.writeFileSync(pptxPath, await buildPptxWithStyledTextSlide('Tieu de ban dau'));
  const { gateway, app } = await launchAgainstDb(dbPath);
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await loginAsSeedAccount(page);
  await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();
  seedDefaultFolder(dbPath, workDir);
  await page.locator('.mz-seg button', { hasText: 'Thư mục' }).click();
  await page.locator('.mz-ft-tree').getByText('bai-thuyet-trinh.pptx').click();
  await expect(page.locator('.mz-ed-slide-el-text')).toBeVisible();
  return { app, gateway, dbDir, workDir, pptxPath };
}

async function tearDown(h: Harness): Promise<void> {
  await h.app.close().catch(() => undefined);
  await h.gateway.close().catch(() => undefined);
  fs.rmSync(h.dbDir, { recursive: true, force: true });
  fs.rmSync(h.workDir, { recursive: true, force: true });
}

test('PowerPoint: bold/italic/right-alignment reflected visually on the real rendered element (items 6/7)', async () => {
  const h = await setUp();
  try {
    const page = await h.app.firstWindow();
    const textBody = page.locator('.mz-ed-slide-el-text-body');
    await expect(textBody).toHaveText('Tieu de ban dau');
    // Real computed style, not the inline `style` attribute string — so
    // this would also catch a CSS-specificity regression a plain attribute
    // check would miss.
    const computed = await textBody.evaluate((el) => {
      const s = getComputedStyle(el);
      return { fontWeight: s.fontWeight, fontStyle: s.fontStyle, textAlign: s.textAlign };
    });
    expect(Number(computed.fontWeight)).toBeGreaterThanOrEqual(700);
    expect(computed.fontStyle).toBe('italic');
    expect(computed.textAlign).toBe('right');
  } finally {
    await tearDown(h);
  }
});

test('PowerPoint: double-click opens a text-edit overlay sized/positioned to the element, caret inside the existing text (item 2)', async () => {
  const h = await setUp();
  try {
    const page = await h.app.firstWindow();
    const slideEl = page.locator('.mz-ed-slide-el-text');
    const elBox = await slideEl.boundingBox();
    await slideEl.dblclick();
    const editor = page.locator('.mz-ed-slide-el-editor');
    await expect(editor).toBeVisible();
    await expect(editor).toHaveValue('Tieu de ban dau');
    const editorBox = await editor.boundingBox();
    expect(elBox).not.toBeNull();
    expect(editorBox).not.toBeNull();
    if (elBox && editorBox) {
      expect(Math.abs(editorBox.x - elBox.x)).toBeLessThan(4);
      expect(Math.abs(editorBox.y - elBox.y)).toBeLessThan(4);
      expect(Math.abs(editorBox.width - elBox.width)).toBeLessThan(4);
      expect(Math.abs(editorBox.height - elBox.height)).toBeLessThan(4);
    }
  } finally {
    await tearDown(h);
  }
});

test('PowerPoint: Escape cancels an in-progress edit — no write happens, original text stays shown (item 4)', async () => {
  const h = await setUp();
  try {
    const page = await h.app.firstWindow();
    const slideEl = page.locator('.mz-ed-slide-el-text');
    const textBody = slideEl.locator('.mz-ed-slide-el-text-body');

    await slideEl.dblclick();
    await expect(page.locator('.mz-ed-slide-el-editor')).toBeVisible();
    await page.keyboard.press('Control+a');
    await page.keyboard.type('Du thao, chua luu');
    await page.keyboard.press('Escape');
    await expect(page.locator('.mz-ed-slide-el-editor')).toHaveCount(0);
    await expect(textBody).toHaveText('Tieu de ban dau');

    const rawBytesAfter = fs.readFileSync(h.pptxPath);
    const reopened = await pptxEngine.openPptx(rawBytesAfter);
    const texts = reopened.deck.slides[0]?.elements.flatMap((el) => el.text?.paragraphs.flatMap((p) => p.runs.map((r) => r.text)) ?? []) ?? [];
    expect(texts).toContain('Tieu de ban dau');
    expect(texts).not.toContain('Du thao, chua luu');
  } finally {
    await tearDown(h);
  }
});

test('PowerPoint: blur commits the edited text — real overlay, real blur, real write (item 3, live overlay path)', async () => {
  const h = await setUp();
  try {
    const page = await h.app.firstWindow();
    const slideEl = page.locator('.mz-ed-slide-el-text');
    const textBody = slideEl.locator('.mz-ed-slide-el-text-body');

    await slideEl.dblclick();
    await page.keyboard.press('Control+a');
    await page.keyboard.type('Tieu de da sua truc tiep');
    // Blur by clicking the slide-number chrome rather than pressing a key
    // this element has no handler for besides Escape.
    await page.locator('.mz-ed-slide-no').click();
    await expect(page.locator('.mz-ed-slide-el-editor')).toHaveCount(0, { timeout: 10000 });
    await expect(textBody).toHaveText('Tieu de da sua truc tiep', { timeout: 10000 });

    const rawBytesAfter = fs.readFileSync(h.pptxPath);
    const reopened = await pptxEngine.openPptx(rawBytesAfter);
    const texts = reopened.deck.slides[0]?.elements.flatMap((el) => el.text?.paragraphs.flatMap((p) => p.runs.map((r) => r.text)) ?? []) ?? [];
    expect(texts).toContain('Tieu de da sua truc tiep');
  } finally {
    await tearDown(h);
  }
});
