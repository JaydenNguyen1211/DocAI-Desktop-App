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
 * Bob→Gwen→Kathy loop (GenOffice direct-edit) — Round 3, checklist items 13
 * (formula bar) and 14 (multi-cell range selection) for Excel. Drives the
 * real packaged app's real `.mz-ed-grid` surface with real `page.mouse`/
 * `page.keyboard` events (never DOM/state poking) — same technique
 * `tests/e2e/editor-excel-cell-interaction.spec.ts` already uses, this is a
 * new, separate file (confirmed via `Glob` before writing) covering the two
 * capabilities that file's own name/scope doesn't.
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

/** Same hand-built-minimal-but-valid-OOXML technique the sibling e2e/unit
 * Excel specs already use, extended with a real `<f>` formula element —
 * duplicated rather than imported, per this repo's "fixtures aren't shared
 * across spec files" convention. */
function buildXlsxWithFormula(sheetName: string, cells: { ref: string; value: string; formula?: string }[]): Promise<Buffer> {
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
  const byRow = new Map<number, string[]>();
  for (const c of cells) {
    const rowNum = Number(/\d+$/.exec(c.ref)?.[0] ?? '1');
    const xml = c.formula !== undefined ? `<c r="${c.ref}"><f>${c.formula}</f><v>${c.value}</v></c>` : `<c r="${c.ref}"><v>${c.value}</v></c>`;
    const list = byRow.get(rowNum) ?? [];
    list.push(xml);
    byRow.set(rowNum, list);
  }
  const rowsXml = [...byRow.entries()]
    .sort(([a], [b]) => a - b)
    .map(([rowNum, cellXmls]) => `<row r="${rowNum}">${cellXmls.join('')}</row>`)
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

async function setUp(cells: { ref: string; value: string; formula?: string }[]): Promise<Harness> {
  const dbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-e2e-excel-formula-db-'));
  const dbPath = path.join(dbDir, 'mazentas.db');
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-e2e-excel-formula-work-'));
  const xlsxPath = path.join(workDir, 'bang-ke.xlsx');
  fs.writeFileSync(xlsxPath, await buildXlsxWithFormula('BangKe', cells));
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

test('Excel: formula bar shows the real formula (not the cached value) for a formula cell, and plain value for a non-formula cell (item 13)', async () => {
  const h = await setUp([
    { ref: 'A1', value: '100' },
    { ref: 'A2', value: '200' },
    { ref: 'A3', value: '300', formula: 'SUM(A1:A2)' },
  ]);
  try {
    const page = await h.app.firstWindow();
    const grid = page.locator('.mz-ed-grid');
    const cell = (r: number, c: number) => grid.locator('tbody tr').nth(r).locator('td').nth(c);
    const formulaBar = page.locator('.mz-ed-grid-formula-input');

    // Plain value cell: formula bar mirrors the value.
    await cell(0, 0).click();
    await expect(formulaBar).toHaveValue('100');

    // Formula cell: the grid cell itself still shows the cached value...
    await expect(cell(2, 0)).toHaveText('300');
    // ...but the formula bar shows the real formula text instead.
    await cell(2, 0).click();
    await expect(formulaBar).toHaveValue('=SUM(A1:A2)');
  } finally {
    await tearDown(h);
  }
});

test('Excel: typing in the formula bar edits the selected cell and commits on Enter, with a real on-disk byte check (item 13)', async () => {
  const h = await setUp([{ ref: 'A1', value: '100' }]);
  try {
    const page = await h.app.firstWindow();
    const grid = page.locator('.mz-ed-grid');
    const cell = grid.locator('tbody tr').first().locator('td').first();
    const formulaBar = page.locator('.mz-ed-grid-formula-input');

    await cell.click();
    await formulaBar.click();
    await expect(formulaBar).toHaveValue('100');
    await page.keyboard.press('Control+a');
    await page.keyboard.type('555');
    await page.keyboard.press('Enter');

    await expect(cell).toHaveText('555', { timeout: 10000 });

    const rawBytesAfter = fs.readFileSync(h.xlsxPath);
    const zipAfter = await JSZip.loadAsync(rawBytesAfter);
    const sheetXmlAfter = await zipAfter.file('xl/worksheets/sheet1.xml')!.async('text');
    expect(sheetXmlAfter).toContain('>555<');
  } finally {
    await tearDown(h);
  }
});

test('Excel: shift+click extends a multi-cell range, and the address bar shows a real A1:C2-style range label (item 14)', async () => {
  const h = await setUp([
    { ref: 'A1', value: '1' },
    { ref: 'B1', value: '2' },
    { ref: 'C1', value: '3' },
    { ref: 'A2', value: '4' },
    { ref: 'B2', value: '5' },
    { ref: 'C2', value: '6' },
  ]);
  try {
    const page = await h.app.firstWindow();
    const grid = page.locator('.mz-ed-grid');
    const cell = (r: number, c: number) => grid.locator('tbody tr').nth(r).locator('td').nth(c);
    const addressBar = page.locator('.mz-ed-grid-address');

    await cell(0, 0).click();
    await expect(addressBar).toHaveText('A1');

    await cell(1, 2).click({ modifiers: ['Shift'] });
    await expect(addressBar).toHaveText('A1:C2');

    // Every cell inside the rectangle (including the far corner) carries
    // the real range-highlight class; a cell outside it does not.
    await expect(cell(1, 2)).toHaveClass(/mz-ed-grid-cell-ranged/);
    await expect(cell(0, 1)).toHaveClass(/mz-ed-grid-cell-ranged/);

    // A plain click (no shift) collapses the range back to a single cell.
    await cell(0, 0).click();
    await expect(addressBar).toHaveText('A1');
    await expect(cell(1, 2)).not.toHaveClass(/mz-ed-grid-cell-ranged/);
  } finally {
    await tearDown(h);
  }
});

test('Excel: shift+ArrowRight/ArrowDown extend the range from the keyboard, matching the mouse path (item 14)', async () => {
  const h = await setUp([
    { ref: 'A1', value: '1' },
    { ref: 'B1', value: '2' },
    { ref: 'A2', value: '3' },
    { ref: 'B2', value: '4' },
  ]);
  try {
    const page = await h.app.firstWindow();
    const grid = page.locator('.mz-ed-grid');
    const cell = (r: number, c: number) => grid.locator('tbody tr').nth(r).locator('td').nth(c);
    const addressBar = page.locator('.mz-ed-grid-address');

    await cell(0, 0).click();
    await page.keyboard.press('Shift+ArrowRight');
    await expect(addressBar).toHaveText('A1:B1');
    await page.keyboard.press('Shift+ArrowDown');
    await expect(addressBar).toHaveText('A1:B2');

    // Plain (non-shift) ArrowDown collapses the range and moves the anchor
    // (A1) down by one row — not the far corner of the range.
    await page.keyboard.press('ArrowDown');
    await expect(addressBar).toHaveText('A2');
  } finally {
    await tearDown(h);
  }
});
