import { test, expect, _electron as electron, type ElectronApplication } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startMockGateway, type MockGateway } from '../../src/main/gateway/mock-server';
import { loginAsSeedAccount } from './helpers/login';
import { openDatabase } from '../../src/main/db/client';
import { setting } from '../../src/db/schema';

/**
 * Bob→Gwen→Kathy loop (GenOffice direct-edit) — Round 5. This is PDF's first
 * ever KEPT, COMMITTED e2e spec file — `docs/test-plan/TEST_CASES.md` §8.4's
 * own items 1 (real page rendering), 2 (thumbnails/page navigation) and 11
 * (zoom) have rested on code-read plus three separate rounds' own disclosed-
 * then-deleted scratch Playwright scripts (Rounds 2, 3, 4) without a single
 * re-runnable test ever landing in the repo — this file finally closes that
 * gap. It also drives this round's own new capability, item 3 (real text
 * search via `pdf2docx`'s own real char-level extraction,
 * `FileService.searchPdfText()`), end to end against the real rendered
 * `.mz-ed-pdf-search-bar`/`.mz-ed-pdf-search-hit` UI — not just the unit-level
 * `file-service-pdf-search.spec.ts` coverage of the backend alone.
 *
 * Fixture is a real, hand-built 2-page PDF (PDF 1.4, byte-offset-exact xref,
 * one Type1 Helvetica text run per page) — same construction technique
 * `file-service-pdf-render.spec.ts`/`file-service-pdf-search.spec.ts` already
 * use for their own unit-level fixtures, built fresh here (not imported) so
 * this file stays self-contained, same convention every prior e2e spec in
 * this repo follows for its own fixtures.
 *
 * Split into independent tests (each its own fresh app launch), same
 * reasoning `editor-pptx-text-interaction.spec.ts`/
 * `editor-excel-cell-interaction.spec.ts` already use. No prior file under
 * this name exists (confirmed via `Glob` before writing), so this is net-new,
 * not an edit to any existing spec.
 */

const MAIN_PATH = path.join(__dirname, '..', '..', '.vite', 'build', 'main.cjs');

async function launchAgainstDb(dbPath: string): Promise<{ gateway: MockGateway; app: ElectronApplication }> {
  const gateway = await startMockGateway();
  const app = await electron.launch({
    args: [MAIN_PATH],
    env: { ...process.env, NODE_ENV: 'test', MAZENTAS_GATEWAY_URL: gateway.url, MAZENTAS_DB_PATH: dbPath },
  });
  return { gateway, app };
}

/** Same construction technique as `file-service-pdf-search.spec.ts`'s own
 * `buildTwoPagePdf` — duplicated here, not imported, per this repo's
 * existing "fixtures aren't shared across spec files" convention. */
function buildTwoPagePdf(page1Text: string, page2Text: string): Buffer {
  const parts: string[] = [];
  let offset = 0;
  const offsets: number[] = [];
  function push(str: string): void {
    parts.push(str);
    offset += Buffer.byteLength(str, 'latin1');
  }
  push('%PDF-1.4\n');
  offsets[1] = offset;
  push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  offsets[2] = offset;
  push('2 0 obj\n<< /Type /Pages /Kids [3 0 R 5 0 R] /Count 2 >>\nendobj\n');
  offsets[3] = offset;
  push('3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 7 0 R >> >> /MediaBox [0 0 612 792] /Contents 4 0 R >>\nendobj\n');
  offsets[4] = offset;
  const stream1 = `BT /F1 24 Tf 100 700 Td (${page1Text}) Tj ET`;
  push(`4 0 obj\n<< /Length ${Buffer.byteLength(stream1, 'latin1')} >>\nstream\n${stream1}\nendstream\nendobj\n`);
  offsets[5] = offset;
  push('5 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 7 0 R >> >> /MediaBox [0 0 612 792] /Contents 6 0 R >>\nendobj\n');
  offsets[6] = offset;
  const stream2 = `BT /F1 24 Tf 100 700 Td (${page2Text}) Tj ET`;
  push(`6 0 obj\n<< /Length ${Buffer.byteLength(stream2, 'latin1')} >>\nstream\n${stream2}\nendstream\nendobj\n`);
  offsets[7] = offset;
  push('7 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
  const xrefOffset = offset;
  const pad10 = (n: number): string => String(n).padStart(10, '0');
  let xref = 'xref\n0 8\n0000000000 65535 f \n';
  for (let i = 1; i <= 7; i++) xref += `${pad10(offsets[i] ?? 0)} 00000 n \n`;
  push(xref);
  push(`trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);
  return Buffer.from(parts.join(''), 'latin1');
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
  pdfPath: string;
}

async function setUp(page1Text = 'Hop dong mua ban nha dat', page2Text = 'Dieu khoan thanh toan chi tiet'): Promise<Harness> {
  const dbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-e2e-pdf-db-'));
  const dbPath = path.join(dbDir, 'mazentas.db');
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-e2e-pdf-work-'));
  const pdfPath = path.join(workDir, 'hop-dong.pdf');
  fs.writeFileSync(pdfPath, buildTwoPagePdf(page1Text, page2Text));
  const { gateway, app } = await launchAgainstDb(dbPath);
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await loginAsSeedAccount(page);
  await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();
  seedDefaultFolder(dbPath, workDir);
  await page.locator('.mz-seg button', { hasText: 'Thư mục' }).click();
  await page.locator('.mz-ft-tree').getByText('hop-dong.pdf').click();
  await expect(page.locator('.mz-ed-pdf-page-img').first()).toBeVisible({ timeout: 15000 });
  return { app, gateway, dbDir, workDir, pdfPath };
}

async function tearDown(h: Harness): Promise<void> {
  await h.app.close().catch(() => undefined);
  await h.gateway.close().catch(() => undefined);
  fs.rmSync(h.dbDir, { recursive: true, force: true });
  fs.rmSync(h.workDir, { recursive: true, force: true });
}

test('PDF: real page rendering, thumbnail navigation and zoom (items 1/2/11)', async () => {
  const h = await setUp();
  try {
    const page = await h.app.firstWindow();

    // Item 1 — real page rendering: the rendered page is a genuine `<img>`
    // with a real `data:image/png;base64,` source, not a placeholder box.
    const firstPageImg = page.locator('.mz-ed-pdf-page-img').first();
    const src = await firstPageImg.getAttribute('src');
    expect(src).toMatch(/^data:image\/png;base64,/);

    // Item 2 — thumbnail rail shows exactly 2 thumbnails for this 2-page
    // fixture, and clicking the second one navigates the main view to page 2
    // (real click-through, not just "the rail exists").
    const thumbs = page.locator('.mz-ed-pdf-thumb');
    await expect(thumbs).toHaveCount(2);
    await expect(page.locator('.mz-ed-pdf-page-indicator')).toHaveText('Trang 1 / 2');
    await thumbs.nth(1).click();
    await expect(page.locator('.mz-ed-pdf-page-indicator')).toHaveText('Trang 2 / 2');

    // Next/prev page buttons also real-navigate.
    await page.locator('.mz-ed-pdf-toolbar .mz-ed-toolbar-btn', { hasText: '‹' }).click();
    await expect(page.locator('.mz-ed-pdf-page-indicator')).toHaveText('Trang 1 / 2');

    // Item 11 — zoom genuinely re-renders at a larger real pixel size, not a
    // CSS-only scale: query the real decoded `naturalWidth` before/after.
    const widthBefore = await firstPageImg.evaluate((img) => (img as HTMLImageElement).naturalWidth);
    const zoomInBtn = page.locator('.mz-ed-pdf-toolbar .mz-ed-toolbar-btn', { hasText: '+' });
    await zoomInBtn.click();
    await zoomInBtn.click();
    await expect.poll(() => firstPageImg.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(widthBefore);
  } finally {
    await tearDown(h);
  }
});

test('PDF: real text search finds the right page, highlights the hit, and prev/next steps through results (item 3)', async () => {
  const h = await setUp();
  try {
    const page = await h.app.firstWindow();

    // No search bar until opened.
    await expect(page.locator('.mz-ed-pdf-search-bar')).toHaveCount(0);
    await page.locator('.mz-ed-pdf-toolbar .mz-ed-toolbar-btn', { hasText: '🔍' }).click();
    const searchInput = page.locator('.mz-ed-pdf-search-input');
    await expect(searchInput).toBeVisible();
    await expect(searchInput).toBeFocused();

    // The query only exists on page 2 — searching for it should both report
    // a real match count and navigate the main view there.
    await searchInput.fill('thanh toan');
    await expect(page.locator('.mz-ed-pdf-search-count')).toHaveText('1/1', { timeout: 10000 });
    await expect(page.locator('.mz-ed-pdf-page-indicator')).toHaveText('Trang 2 / 2', { timeout: 10000 });

    // A real highlight box is painted over the rendered page, marked current.
    const hit = page.locator('.mz-ed-pdf-search-hit-cur');
    await expect(hit).toHaveCount(1);
    const box = await hit.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(box.width).toBeGreaterThan(0);
      expect(box.height).toBeGreaterThan(0);
    }

    // A query with no hits reports "no results", not a stale count.
    await searchInput.fill('khong ton tai');
    await expect(page.locator('.mz-ed-pdf-search-count')).toHaveText('Không có kết quả', { timeout: 10000 });
    await expect(page.locator('.mz-ed-pdf-search-hit')).toHaveCount(0);

    // Escape closes the panel.
    await searchInput.press('Escape');
    await expect(page.locator('.mz-ed-pdf-search-bar')).toHaveCount(0);
  } finally {
    await tearDown(h);
  }
});

test('PDF: next/prev wrap around multiple real matches (item 3, stepping)', async () => {
  // A dedicated fixture whose first page repeats the search term twice (and
  // whose second page has it once more), so stepping has three real matches
  // across two pages to cycle through, not just one.
  const h = await setUp('thanh toan lan mot va thanh toan lan hai', 'thanh toan lan ba');
  try {
    const page = await h.app.firstWindow();
    await page.locator('.mz-ed-pdf-toolbar .mz-ed-toolbar-btn', { hasText: '🔍' }).click();
    const searchInput = page.locator('.mz-ed-pdf-search-input');
    await searchInput.fill('thanh toan');
    await expect(page.locator('.mz-ed-pdf-search-count')).toHaveText('1/3', { timeout: 10000 });

    const nextBtn = page.locator('.mz-ed-pdf-search-bar .mz-ed-toolbar-btn', { hasText: '›' });
    const prevBtn = page.locator('.mz-ed-pdf-search-bar .mz-ed-toolbar-btn', { hasText: '‹' });
    await nextBtn.click();
    await expect(page.locator('.mz-ed-pdf-search-count')).toHaveText('2/3');
    await nextBtn.click();
    await expect(page.locator('.mz-ed-pdf-search-count')).toHaveText('3/3');
    // Stepping forward past the last match wraps around to the first.
    await nextBtn.click();
    await expect(page.locator('.mz-ed-pdf-search-count')).toHaveText('1/3');
    // Stepping back from the first wraps around to the last.
    await prevBtn.click();
    await expect(page.locator('.mz-ed-pdf-search-count')).toHaveText('3/3');
  } finally {
    await tearDown(h);
  }
});
