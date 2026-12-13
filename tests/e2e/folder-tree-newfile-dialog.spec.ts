import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';
import { loginAsSeedAccount } from './helpers/login';
import { openDatabase } from '../../src/main/db/client';
import { setting } from '../../src/db/schema';

/**
 * Phase 5 (restarted), Round 2 — net-new e2e coverage for design frame
 * `#f10-4`'s "Tạo file mới" dialog (`FolderTree.tsx`'s `newFileDialog`
 * state + `FolderService.createFileOfKind()`), Gwen's Round 2 own `item 5`
 * ask. Drives the real right-click → dialog → create flow end to end,
 * through the real IPC, real `jszip`-built OOXML, and the real genoffice
 * read engines — not a mock. Confirms Peter's own disclosed claims
 * (`.docx`/`.xlsx` are genuinely openable; `.pptx` is a disclosed 0-byte
 * stub, not silently claimed otherwise) through the UI, not just
 * `tests/unit/folder-service-create-file-of-kind.spec.ts`'s already-solid
 * main-process-only coverage of the same service method.
 */
let launched: LaunchedApp;
let page: Page;
let workDir: string;

function seedDefaultFolder(dbPath: string, folderPath: string): void {
  const opened = openDatabase(dbPath);
  opened.db
    .insert(setting)
    .values({ key: 'settings.defaultFolder', value: JSON.stringify(folderPath) })
    .onConflictDoUpdate({ target: setting.key, set: { value: JSON.stringify(folderPath) } })
    .run();
  opened.sqlite.close();
}

test.beforeEach(async () => {
  launched = await launchApp();
  page = await launched.app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await loginAsSeedAccount(page);
  await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();

  workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-e2e-newfile-'));
  seedDefaultFolder(launched.dbPath, workDir);

  await page.locator('.mz-seg button', { hasText: 'Thư mục' }).click();
  // Right-click the tree's own root background (no subfolder needed here —
  // unlike the EC-19 duplicate-name test, this round-trip only needs *a*
  // valid parent target, and the empty root tree is reliably hit at this
  // point since `folder-tree.css`'s `min-height` sizing issue that other
  // tests route around only bites once the tree already has rows).
  await page.locator('.mz-ft-tree').click({ button: 'right' });
  await page.locator('.mz-ft-menu button', { hasText: /^File mới trong/ }).click();
  await expect(page.locator('.mz-ft-newfile-modal')).toBeVisible();
});

test.afterEach(async () => {
  await closeLaunchedApp(launched);
  fs.rmSync(workDir, { recursive: true, force: true });
});

test('creating a blank Word file writes a genuinely openable .docx (default kind, default name)', async () => {
  // Word is the dialog's own default kind — no tile click needed.
  await expect(page.locator('.mz-ft-newfile-input')).toHaveValue('Tài liệu mới.docx');
  await page.getByRole('button', { name: 'Tạo file', exact: true }).click();

  await expect(page.locator('.mz-ft-newfile-modal')).not.toBeVisible();
  await expect(page.locator('.mz-ed-filename')).toHaveText('Tài liệu mới.docx');
  // Real `docx-engine` parse succeeded — rendered as the real paragraph
  // view, never the unsupported/corrupt fallback a 0-byte stub would hit.
  await expect(page.locator('.mz-ed-doc')).toBeVisible();
  await expect(page.locator('.mz-ed-unsupported')).toHaveCount(0);

  expect(fs.existsSync(path.join(workDir, 'Tài liệu mới.docx'))).toBe(true);
  expect(fs.statSync(path.join(workDir, 'Tài liệu mới.docx')).size).toBeGreaterThan(0);
});

test('switching the kind tile to Excel updates the default name and writes a genuinely openable .xlsx', async () => {
  await page.locator('.mz-ft-newfile-kind').filter({ has: page.locator('[data-doctype="excel"]') }).click();
  await expect(page.locator('.mz-ft-newfile-input')).toHaveValue('Bảng tính mới.xlsx');
  await page.getByRole('button', { name: 'Tạo file', exact: true }).click();

  await expect(page.locator('.mz-ed-filename')).toHaveText('Bảng tính mới.xlsx');
  // Real `xlsx-gateway` read succeeded — the real grid view, with the real
  // "Sheet1" sheet name `blankOfficeBuffer()` wrote.
  await expect(page.locator('.mz-ed-grid-sheet')).toHaveText('Sheet1');
  await expect(page.locator('.mz-ed-unsupported')).toHaveCount(0);

  expect(fs.statSync(path.join(workDir, 'Bảng tính mới.xlsx')).size).toBeGreaterThan(0);
});

test('switching the kind tile to PowerPoint writes the disclosed 0-byte stub, not a crash or a silently-corrupt file', async () => {
  await page.locator('.mz-ft-newfile-kind').filter({ has: page.locator('[data-doctype="ppt"]') }).click();
  await expect(page.locator('.mz-ft-newfile-input')).toHaveValue('Bản trình bày mới.pptx');
  await page.getByRole('button', { name: 'Tạo file', exact: true }).click();

  await expect(page.locator('.mz-ed-filename')).toHaveText('Bản trình bày mới.pptx');
  // Disclosed gap, confirmed through the real UI: `pptx-engine`'s own
  // `openPptx()` can't parse a 0-byte buffer, `readContent()`'s own
  // try/catch turns that into the ordinary unsupported-preview state —
  // never an unhandled render crash.
  await expect(page.locator('.mz-ed-unsupported')).toBeVisible();
  await expect(page.locator('.mz-ed-unsupported')).toHaveText('Chưa xem trước được định dạng này.');

  expect(fs.existsSync(path.join(workDir, 'Bản trình bày mới.pptx'))).toBe(true);
  expect(fs.statSync(path.join(workDir, 'Bản trình bày mới.pptx')).size).toBe(0);
});

test('Huỷ discards the dialog without creating anything on disk', async () => {
  await page.locator('.mz-ft-newfile-input').fill('se-khong-ton-tai.docx');
  await page.getByRole('button', { name: 'Huỷ', exact: true }).click();
  await expect(page.locator('.mz-ft-newfile-modal')).not.toBeVisible();
  expect(fs.existsSync(path.join(workDir, 'se-khong-ton-tai.docx'))).toBe(false);
});
