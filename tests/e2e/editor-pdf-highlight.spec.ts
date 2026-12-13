import { test, expect, _electron as electron, type ElectronApplication } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startMockGateway, type MockGateway } from '../../src/main/gateway/mock-server';
import { loginAsSeedAccount } from './helpers/login';
import { openDatabase } from '../../src/main/db/client';
import { setting } from '../../src/db/schema';

/**
 * Bob→Gwen→Kathy loop (GenOffice direct-edit) — Round 7. Drives the real
 * selectable text layer + highlight-annotation direct edit (checklist item
 * 4, scoped to highlight only — see `src/main/services/pdf-annotations.ts`'s
 * own doc comment for the real persistence-vs-overlay scope decision) end
 * to end against the real rendered PDF viewer — a genuine mouse-drag text
 * selection (`page.mouse.move/down/up` over real `.mz-ed-pdf-textlayer-char`
 * spans), not a simulated/synthetic selection — followed by a real on-disk
 * byte re-read, confirming the saved PDF's own raw bytes carry a real
 * `/Subtype /Highlight` annotation with real `/QuadPoints`, not just a
 * successful IPC return value. (Deliberately a plain-text byte scan here,
 * not a `pdfium`/`@genoffice/pdf2docx` re-open the way this round's own
 * unit-test file does — Playwright's own TS loader has no alias for this
 * repo's `@genoffice/*` vendor packages the way `vitest.config.ts`/
 * `tsconfig.main.json` do, confirmed by trying the pdfium-based check here
 * first and hitting a real `Cannot find module '@genoffice/zip-gate'`
 * resolution error; no existing e2e spec in this suite imports a
 * `@genoffice/*` package directly either, for the same reason. The plain-
 * text scan is a real, independent check of the saved bytes either way:
 * PDFium's own `FPDF_SaveAsCopy` writes a freshly-created annotation's
 * dictionary in plain, human-readable PDF syntax for a simple
 * uncompressed-object-stream fixture like this one, confirmed by inspecting
 * a real saved file from this round's own disposable verification script
 * before writing this.)
 *
 * Fixture is a hand-built, byte-offset-exact single-page PDF 1.4, same
 * construction style every other PDF e2e spec in this suite already uses.
 * No prior file under this name exists (confirmed via `Glob` before
 * writing), so this is net-new, not an edit to any existing spec.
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

function buildOnePagePdf(text: string): Buffer {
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
  push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  offsets[3] = offset;
  push('3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 5 0 R >> >> /MediaBox [0 0 612 792] /Contents 4 0 R >>\nendobj\n');
  offsets[4] = offset;
  const stream = `BT /F1 36 Tf 80 650 Td (${text}) Tj ET`;
  push(`4 0 obj\n<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream\nendobj\n`);
  offsets[5] = offset;
  push('5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
  const xrefOffset = offset;
  const pad10 = (n: number): string => String(n).padStart(10, '0');
  let xref = 'xref\n0 6\n0000000000 65535 f \n';
  for (let i = 1; i <= 5; i++) xref += `${pad10(offsets[i] ?? 0)} 00000 n \n`;
  push(xref);
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);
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

test('PDF: a real mouse-drag text selection shows the highlight button, and clicking it saves a real on-disk annotation (item 4)', async () => {
  const dbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-e2e-pdf-highlight-db-'));
  const dbPath = path.join(dbDir, 'mazentas.db');
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-e2e-pdf-highlight-work-'));
  const pdfPath = path.join(workDir, 'ghi-chu.pdf');
  fs.writeFileSync(pdfPath, buildOnePagePdf('Hello World'));
  const { gateway, app } = await launchAgainstDb(dbPath);
  try {
    const page = await app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    await loginAsSeedAccount(page);
    await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();
    seedDefaultFolder(dbPath, workDir);
    await page.locator('.mz-seg button', { hasText: 'Thư mục' }).click();
    await page.locator('.mz-ft-tree').getByText('ghi-chu.pdf').click();
    await expect(page.locator('.mz-ed-pdf-page-img').first()).toBeVisible({ timeout: 15000 });

    const chars = page.locator('.mz-ed-pdf-textlayer-char');
    await expect(chars.first()).toBeAttached({ timeout: 15000 });
    const charCount = await chars.count();
    expect(charCount).toBeGreaterThanOrEqual(5); // "Hello" at least

    // A real mouse-drag selection across the first 5 characters ("Hello"),
    // the same interaction shape a real boss selecting text with the mouse
    // uses — not a synthetic/programmatic selection.
    const firstBox = await chars.nth(0).boundingBox();
    const fifthBox = await chars.nth(4).boundingBox();
    if (!firstBox || !fifthBox) throw new Error('text-layer character boxes not available');
    await page.mouse.move(firstBox.x + 1, firstBox.y + firstBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(fifthBox.x + fifthBox.width - 1, fifthBox.y + fifthBox.height / 2, { steps: 5 });
    await page.mouse.up();

    const toolbarBtn = page.locator('.mz-ed-pdf-sel-toolbar-btn');
    await expect(toolbarBtn).toBeVisible({ timeout: 5000 });
    await expect(toolbarBtn).toHaveText('Đánh dấu');

    await toolbarBtn.click();
    // Commits (toolbar dismisses) and no error surface appears.
    await expect(page.locator('.mz-ed-pdf-sel-toolbar')).toHaveCount(0, { timeout: 5000 });
    await expect(page.locator('.mz-ed-pdf-sel-error')).toHaveCount(0);

    // Give the main process's write + the page's own forced re-fetch a
    // moment, then close the app before reading the file back — same
    // "real on-disk bytes, not a live in-memory assumption" discipline this
    // suite's own Excel/PowerPoint e2e specs already use.
    await page.waitForTimeout(500);
  } finally {
    await app.close().catch(() => undefined);
    await gateway.close().catch(() => undefined);
  }

  // Real proof: re-read the SAVED file bytes fresh, independent of the app
  // process. A real `FPDF_ANNOT_HIGHLIGHT` annotation's own dictionary
  // carries `/Subtype/Highlight` (PDFium's own writer omits the space
  // between key and name token — confirmed against this test's own real
  // saved bytes, not assumed) and a real `/QuadPoints` array in plain PDF
  // syntax for this kind of simple, uncompressed fixture — see this file's
  // own doc comment above for why this is a plain byte scan rather than a
  // `pdfium` re-open.
  const savedText = fs.readFileSync(pdfPath).toString('latin1');
  expect(savedText).toContain('/Subtype/Highlight');
  expect(savedText).toContain('/QuadPoints');
  expect(savedText).toContain('/AP<</N '); // a real generated appearance stream, not just object-graph metadata

  fs.rmSync(dbDir, { recursive: true, force: true });
  fs.rmSync(workDir, { recursive: true, force: true });
});
