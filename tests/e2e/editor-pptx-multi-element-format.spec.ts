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
 * Bob→Gwen→Kathy loop (GenOffice direct-edit) — Round 4 (Bob). Real,
 * independently re-runnable live coverage for checklist items 11
 * ("editing more than one text element per slide") and 21/22 (inline
 * font-family/bold/italic controls on the edit overlay) — read genoffice's
 * own `apps/slides/src/renderer/dblclick-action.ts`/`active-edit.ts`/
 * `components/RibbonHomeTab.tsx` first (every element with `ctx.editable`
 * is individually double-click-editable, addressed by its own `sourceId`;
 * bold/italic toggle buttons use `onMouseDown`+`preventDefault` so clicking
 * them never blurs the active edit) before building `SlideCanvas.tsx`'s own
 * multi-element/toolbar support this round. No prior file under this name
 * exists (confirmed via `Glob` before writing this) — `tests/e2e/
 * editor-pptx-text-interaction.spec.ts` (Round 2, single-element-only) is
 * untouched.
 *
 * Same `@genoffice/pptx-engine` direct-`dist`-require technique that file
 * already uses (bare specifier only resolvable through Vite's/Vitest's own
 * `resolve.alias`, neither of which applies to Playwright's own Node
 * runtime) — duplicated here deliberately, per this repo's own "fixtures/
 * harness helpers aren't shared across e2e spec files" convention that file
 * itself documents.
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
  openPptx: (buf: Buffer) => Promise<{
    deck: { slides: { elements: { text?: { paragraphs: { runs: { text: string; bold?: boolean; italic?: boolean; fontFamily?: string }[] }[] } }[] }[] };
  }>;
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

/** Two real top-level text boxes on one slide, mirroring
 * `tests/unit/file-service-pptx-multi-element-edit.spec.ts`'s own
 * `buildPptxWithTwoTextBoxes` (duplicated, not imported, per this repo's
 * existing fixture convention). */
async function buildPptxWithTwoTextBoxes(firstText: string, secondText: string): Promise<Buffer> {
  const blank = await pptxEngine.createBlankPptx();
  const opened = await pptxEngine.openPptx(Buffer.from(blank));
  const slide = (opened.deck.slides as unknown[])[0] as { id?: string };
  if (!slide) throw new Error('blank pptx has no slide');
  pptxEngine.addElement(slide, {
    kind: 'textbox',
    offset: { x: 457200, y: 457200, cx: 8229600, cy: 1143000 },
    paragraphs: [{ runs: [{ text: firstText }] }],
  });
  pptxEngine.addElement(slide, {
    kind: 'textbox',
    offset: { x: 457200, y: 2286000, cx: 8229600, cy: 1143000 },
    paragraphs: [{ runs: [{ text: secondText }] }],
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
  const dbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-e2e-pptx-multi-db-'));
  const dbPath = path.join(dbDir, 'mazentas.db');
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-e2e-pptx-multi-work-'));
  const pptxPath = path.join(workDir, 'bai-thuyet-trinh-hai-o.pptx');
  fs.writeFileSync(pptxPath, await buildPptxWithTwoTextBoxes('O thu nhat', 'O thu hai'));
  const { gateway, app } = await launchAgainstDb(dbPath);
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await loginAsSeedAccount(page);
  await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();
  seedDefaultFolder(dbPath, workDir);
  await page.locator('.mz-seg button', { hasText: 'Thư mục' }).click();
  await page.locator('.mz-ft-tree').getByText('bai-thuyet-trinh-hai-o.pptx').click();
  await expect(page.locator('.mz-ed-slide-el-text')).toHaveCount(2);
  return { app, gateway, dbDir, workDir, pptxPath };
}

async function tearDown(h: Harness): Promise<void> {
  await h.app.close().catch(() => undefined);
  await h.gateway.close().catch(() => undefined);
  fs.rmSync(h.dbDir, { recursive: true, force: true });
  fs.rmSync(h.workDir, { recursive: true, force: true });
}

test('PowerPoint: both text elements on a slide are independently double-click editable (item 11)', async () => {
  const h = await setUp();
  try {
    const page = await h.app.firstWindow();
    const firstBody = page.locator('.mz-ed-slide-el-text-body').nth(0);
    const secondBody = page.locator('.mz-ed-slide-el-text-body').nth(1);
    await expect(firstBody).toHaveText('O thu nhat');
    await expect(secondBody).toHaveText('O thu hai');

    // Edit the SECOND element only.
    await page.locator('.mz-ed-slide-el-text').nth(1).dblclick();
    const editor = page.locator('.mz-ed-slide-el-editor');
    await expect(editor).toBeVisible();
    await expect(editor).toHaveValue('O thu hai');
    await page.keyboard.press('Control+a');
    await page.keyboard.type('O thu hai da sua');
    await page.locator('.mz-ed-slide-no').click();
    await expect(page.locator('.mz-ed-slide-el-editor')).toHaveCount(0, { timeout: 10000 });
    await expect(secondBody).toHaveText('O thu hai da sua', { timeout: 10000 });
    // First element's rendered text is genuinely untouched.
    await expect(firstBody).toHaveText('O thu nhat');

    const rawBytesAfter = fs.readFileSync(h.pptxPath);
    const reopened = await pptxEngine.openPptx(rawBytesAfter);
    const elTexts = reopened.deck.slides[0]?.elements.map((el) => el.text?.paragraphs.flatMap((p) => p.runs.map((r) => r.text)).join('')) ?? [];
    expect(elTexts).toEqual(['O thu nhat', 'O thu hai da sua']);
  } finally {
    await tearDown(h);
  }
});

test('PowerPoint: the edit overlay shows a real inline Bold/Italic/font toolbar, and toggling Bold commits real formatting (items 21/22)', async () => {
  const h = await setUp();
  try {
    const page = await h.app.firstWindow();
    await page.locator('.mz-ed-slide-el-text').nth(0).dblclick();
    const editor = page.locator('.mz-ed-slide-el-editor');
    await expect(editor).toBeVisible();

    const boldBtn = page.locator('.mz-ed-slide-el-toolbar .mz-ed-slide-fmt-btn').nth(0);
    const italicBtn = page.locator('.mz-ed-slide-el-toolbar .mz-ed-slide-fmt-btn').nth(1);
    const fontSelect = page.locator('.mz-ed-slide-el-toolbar .mz-ed-slide-fmt-select');
    await expect(boldBtn).toBeVisible();
    await expect(italicBtn).toBeVisible();
    await expect(fontSelect).toBeVisible();

    // Toggling Bold must not blur/commit the edit — the textarea stays open
    // and focused the whole time (genoffice's own `onMouseDown`+
    // `preventDefault` pattern, ported into `SlideCanvas.tsx`).
    await boldBtn.click();
    await expect(editor).toBeVisible();
    await expect(boldBtn).toHaveClass(/mz-ed-slide-fmt-btn-active/);
    const liveWeight = await editor.evaluate((el) => getComputedStyle(el).fontWeight);
    expect(Number(liveWeight)).toBeGreaterThanOrEqual(700);

    await fontSelect.selectOption('Georgia');
    // The select briefly takes focus; the edit must still be open afterward
    // (the `relatedTarget` guard pair keeps it from committing early).
    await expect(editor).toBeVisible();

    await page.locator('.mz-ed-slide-no').click();
    await expect(page.locator('.mz-ed-slide-el-editor')).toHaveCount(0, { timeout: 10000 });
    // `commit()` clears `editingId` (closing the overlay) *before* awaiting
    // the real async save — the overlay disappearing is not itself proof
    // the on-disk write has landed yet. Wait on the real rendered text
    // body's own computed style instead: it only reflects the new `bold`
    // once `onSaved()` → `load()` has re-read the real saved bytes and
    // re-rendered, which is a genuine, race-free synchronization point.
    const firstBody = page.locator('.mz-ed-slide-el-text-body').nth(0);
    await expect(async () => {
      const weight = await firstBody.evaluate((el) => getComputedStyle(el).fontWeight);
      expect(Number(weight)).toBeGreaterThanOrEqual(700);
    }).toPass({ timeout: 10000 });

    const rawBytesAfter = fs.readFileSync(h.pptxPath);
    const reopened = await pptxEngine.openPptx(rawBytesAfter);
    const firstRun = reopened.deck.slides[0]?.elements[0]?.text?.paragraphs[0]?.runs[0];
    expect(firstRun?.bold).toBe(true);
    expect(firstRun?.fontFamily).toBe('Georgia');
  } finally {
    await tearDown(h);
  }
});
