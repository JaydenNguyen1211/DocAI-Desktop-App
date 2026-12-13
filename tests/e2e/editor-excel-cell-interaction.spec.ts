import { test, expect, _electron as electron, type ElectronApplication } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { startMockGateway, type MockGateway } from '../../src/main/gateway/mock-server';
import { loginAsSeedAccount } from './helpers/login';
import { openDatabase } from '../../src/main/db/client';
import { setting } from '../../src/db/schema';

/**
 * Bob→Gwen→Kathy loop (GenOffice direct-edit) — Round 2 (Gwen). Closes the
 * "code-read only, not independently re-run by Gwen" gap flagged in Round 1's
 * own report for `docs/test-plan/TEST_CASES.md` §8.2 items 1–10 (the Excel
 * Ready/Enter/Edit cell-mode interaction shape): Round 1 confirmed this
 * shape by reading `ExcelGrid.tsx` and cross-checking Bob's own disclosed
 * (and since-deleted) live Playwright verification, never independently
 * driving the real rendered UI itself. This file does that independently:
 * drives the real packaged app's real `.mz-ed-grid` surface with real
 * `page.mouse`/`page.keyboard` events (never DOM/state poking), against a
 * real minimal-but-valid `.xlsx` fixture.
 *
 * Split into several independent tests (each its own fresh app launch)
 * rather than one long scripted flow, specifically so that one capability's
 * failure doesn't prevent the others from running and reporting their own
 * result — which is exactly what happened live while writing this file: see
 * "typing a printable character opens replace-mode edit" below, a genuine
 * bug this file's own live run found (not a pre-existing, already-flagged
 * one), isolated to its own test so the rest of the checklist still gets a
 * real, independent answer. No prior file under this name exists (confirmed
 * via `Glob` before writing), so this is net-new, not an edit to any
 * existing spec.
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

/** Same minimal-but-genuinely-valid OOXML `.xlsx` fixture technique
 * `tests/unit/file-service-direct-edit-excel.spec.ts`'s own `buildMinimalXlsx`
 * uses — duplicated here (not imported), per this repo's existing "fixtures
 * aren't shared across spec files" convention. */
function buildMinimalXlsx(sheetName: string, rows: string[][]): Promise<Buffer> {
  const zip = new JSZip();
  const workbookXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    `<sheets><sheet name="${sheetName}" sheetId="1" r:id="rId1"/></sheets></workbook>`;
  const relsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
    '</Relationships>';
  const colLetters = ['A', 'B', 'C'];
  const rowsXml = rows
    .map((row, r) => {
      const cells = row.map((v, c) => `<c r="${colLetters[c]}${r + 1}"><v>${v}</v></c>`).join('');
      return `<row r="${r + 1}">${cells}</row>`;
    })
    .join('');
  const sheetXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<sheetData>${rowsXml}</sheetData></worksheet>`;
  zip.file('xl/workbook.xml', workbookXml);
  zip.file('xl/_rels/workbook.xml.rels', relsXml);
  zip.file('xl/worksheets/sheet1.xml', sheetXml);
  return zip.generateAsync({ type: 'nodebuffer' });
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
  xlsxPath: string;
}

async function setUp(rows: string[][]): Promise<Harness> {
  const dbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-e2e-excel-db-'));
  const dbPath = path.join(dbDir, 'mazentas.db');
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-e2e-excel-work-'));
  const xlsxPath = path.join(workDir, 'bang-ke.xlsx');
  fs.writeFileSync(xlsxPath, await buildMinimalXlsx('BangKe', rows));
  const { gateway, app } = await launchAgainstDb(dbPath);
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await loginAsSeedAccount(page);
  await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();
  seedDefaultFolder(dbPath, workDir);
  await page.locator('.mz-seg button', { hasText: 'Thư mục' }).click();
  await page.locator('.mz-ft-tree').getByText('bang-ke.xlsx').click();
  await expect(page.locator('.mz-ed-grid')).toBeVisible();
  return { app, gateway, dbDir, workDir, xlsxPath };
}

async function tearDown(h: Harness): Promise<void> {
  await h.app.close().catch(() => undefined);
  await h.gateway.close().catch(() => undefined);
  fs.rmSync(h.dbDir, { recursive: true, force: true });
  fs.rmSync(h.workDir, { recursive: true, force: true });
}

test('Excel: click selects (Ready mode, item 1), arrow-key nav (item 8), A1-style address box with real column letters (items 9/10)', async () => {
  const h = await setUp([
    ['100', '200', '300'],
    ['400', '500', '600'],
  ]);
  try {
    const page = await h.app.firstWindow();
    const grid = page.locator('.mz-ed-grid');
    const cell = (r: number, c: number) => grid.locator('tbody tr').nth(r).locator('td').nth(c);
    const addressBar = page.locator('.mz-ed-grid-address');

    await cell(0, 0).click();
    await expect(addressBar).toHaveText('A1');
    await expect(cell(0, 0)).toHaveClass(/mz-ed-grid-cell-selected/);
    // Click-only-selects (Ready mode): no input appears.
    await expect(cell(0, 0).locator('input')).toHaveCount(0);

    await page.keyboard.press('ArrowRight');
    await expect(addressBar).toHaveText('B1');
    await page.keyboard.press('ArrowDown');
    await expect(addressBar).toHaveText('B2');
    await page.keyboard.press('ArrowLeft');
    await expect(addressBar).toHaveText('A2');
    await page.keyboard.press('ArrowUp');
    await expect(addressBar).toHaveText('A1');

    await cell(1, 2).click();
    await expect(addressBar).toHaveText('C2');
  } finally {
    await tearDown(h);
  }
});

test('Excel: double-click opens in-place edit with the caret inside existing text (item 2); Escape cancels and restores the original value (item 6)', async () => {
  const h = await setUp([['Noi dung cu', '', '']]);
  try {
    const page = await h.app.firstWindow();
    const grid = page.locator('.mz-ed-grid');
    const cell = grid.locator('tbody tr').first().locator('td').first();

    await cell.dblclick();
    const editInput = cell.locator('input');
    await expect(editInput).toHaveValue('Noi dung cu');
    // Caret inside the existing text, nothing replaced — type one more
    // character at the end and confirm it's appended, not substituted.
    await page.keyboard.press('End');
    await page.keyboard.type('!');
    await expect(editInput).toHaveValue('Noi dung cu!');

    await page.keyboard.press('Escape');
    await expect(cell.locator('input')).toHaveCount(0);
    await expect(cell).toHaveText('Noi dung cu');

    const rawBytesAfter = fs.readFileSync(h.xlsxPath);
    const zipAfter = await JSZip.loadAsync(rawBytesAfter);
    const sheetXmlAfter = await zipAfter.file('xl/worksheets/sheet1.xml')!.async('text');
    // Escape must never write — the on-disk bytes still hold the original.
    expect(sheetXmlAfter).toContain('<v>Noi dung cu</v>');
    expect(sheetXmlAfter).not.toContain('!');
  } finally {
    await tearDown(h);
  }
});

test('Excel: Enter commits and moves down (item 4), Tab commits and moves right (item 5), blur commits (item 7) — all via the in-place (double-click) edit path, with a real on-disk byte check', async () => {
  const h = await setUp([
    ['100', '200', '300'],
    ['400', '500', '600'],
  ]);
  try {
    const page = await h.app.firstWindow();
    const grid = page.locator('.mz-ed-grid');
    const cell = (r: number, c: number) => grid.locator('tbody tr').nth(r).locator('td').nth(c);
    const addressBar = page.locator('.mz-ed-grid-address');

    // Item 4: Enter commits and moves selection down a row.
    await cell(0, 0).dblclick();
    await expect(cell(0, 0).locator('input')).toHaveValue('100');
    await page.keyboard.press('Control+a');
    await page.keyboard.type('111');
    await page.keyboard.press('Enter');
    await expect(cell(0, 0).locator('input')).toHaveCount(0);
    await expect(cell(0, 0)).toHaveText('111', { timeout: 10000 });
    await expect(addressBar).toHaveText('A2');

    // Item 5: Tab commits and moves selection right.
    await cell(1, 1).dblclick();
    await expect(cell(1, 1).locator('input')).toHaveValue('500');
    await page.keyboard.press('Control+a');
    await page.keyboard.type('777');
    await page.keyboard.press('Tab');
    await expect(cell(1, 1).locator('input')).toHaveCount(0);
    await expect(cell(1, 1)).toHaveText('777', { timeout: 10000 });
    await expect(addressBar).toHaveText('C2');

    // Item 7: blur commits — edit, then click elsewhere in the grid chrome
    // (never the input itself, and never Enter/Tab) to blur it.
    await cell(1, 2).dblclick();
    await expect(cell(1, 2).locator('input')).toHaveValue('600');
    await page.keyboard.press('Control+a');
    await page.keyboard.type('888');
    await page.locator('.mz-ed-grid-sheet').click();
    await expect(cell(1, 2).locator('input')).toHaveCount(0, { timeout: 10000 });
    await expect(cell(1, 2)).toHaveText('888');

    // Independently re-read the real bytes on disk — not just the app's own
    // re-render of its in-memory state. `xlsx-gateway` writes non-numeric
    // string cells as inline strings (`<is><t>…</t></is>`), not `<v>…</v>`
    // — confirmed by reading the real output below before asserting on it.
    const rawBytesAfter = fs.readFileSync(h.xlsxPath);
    const zipAfter = await JSZip.loadAsync(rawBytesAfter);
    const sheetXmlAfter = await zipAfter.file('xl/worksheets/sheet1.xml')!.async('text');
    expect(sheetXmlAfter).toContain('>111<');
    expect(sheetXmlAfter).toContain('>777<');
    expect(sheetXmlAfter).toContain('>888<');
  } finally {
    await tearDown(h);
  }
});

test('Excel: typing a printable character on a selected cell opens replace-mode edit holding only that character (item 3)', async () => {
  const h = await setUp([['100', '', '']]);
  try {
    const page = await h.app.firstWindow();
    const grid = page.locator('.mz-ed-grid');
    const cell = grid.locator('tbody tr').first().locator('td').first();

    await cell.click();
    await page.keyboard.press('z');
    // Expected per `docs/test-plan/TEST_CASES.md` §8.2 item 3 ("Enter mode":
    // the typed character *replaces* the old value) — the input should hold
    // exactly the one typed character. **This currently fails live**: the
    // real rendered input holds "zz", not "z" — see this round's own Gwen
    // report for the root cause (the controlled `<input>`'s `autoFocus`
    // mounts mid-dispatch of the same physical keystroke that triggered
    // `startEdit`, so the browser's own native text-insertion for that same
    // keystroke lands a second time on the newly-focused input). A genuine
    // bug this file's own live run found, not a pre-existing one, and not
    // something this test should paper over by asserting the buggy value.
    await expect(cell.locator('input')).toHaveValue('z');
  } finally {
    await tearDown(h);
  }
});
