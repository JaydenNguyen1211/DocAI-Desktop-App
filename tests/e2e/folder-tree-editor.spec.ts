import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';
import { loginAsSeedAccount } from './helpers/login';
import { openDatabase } from '../../src/main/db/client';
import { setting } from '../../src/db/schema';

/**
 * Phase 5 (restarted), Round 1 — net-new e2e coverage for design frame E10
 * (`FolderTree`) and the Editors screens, through the real rendered UI, not
 * just `tests/unit/file-service-genoffice-engines.spec.ts`'s already-solid
 * main-process-only round trip. Peter's Round 1 handoff explicitly disclosed
 * "no e2e coverage exists for FolderTree/EditorScreen through the real UI"
 * as the round's biggest open risk — this file is Gwen's response to that,
 * not a reaction to a failure. No prior file under this name exists
 * (confirmed via `Glob` before writing), so this is net-new, not an edit.
 *
 * There is no in-app way to drive Electron's native `dialog.showOpenDialog`
 * from Playwright, so — same pattern `tests/e2e/ec-02-logout-running-task.spec.ts`
 * already uses for a different setting — the chosen working folder is seeded
 * directly into the exact sqlite file `launchApp()` already pointed the
 * running app at (`settings.defaultFolder`, the same key/shape
 * `SettingsService` itself reads/writes), via a second, independent
 * connection to the same WAL-mode database. This proves the real
 * `FolderTree`/`EditorScreen` render pipeline (IPC → `FolderService`/
 * `FileService` → real genoffice engines → React) without needing to drive
 * a native OS dialog, which is squarely out of Playwright-for-Electron's
 * reach.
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

/** Same minimal-but-genuinely-valid OOXML fixture technique
 * `tests/unit/file-service-genoffice-engines.spec.ts` already verified
 * against `docx-engine`'s own `resolveMainDocumentPath` — duplicated here
 * (not imported) since test helper files aren't shared across unit/e2e
 * configs in this repo and this is a new file, not an edit to that one. */
function buildMinimalDocx(paragraphs: string[]): Promise<Buffer> {
  const zip = new JSZip();
  const body = paragraphs.map((p) => `<w:p><w:r><w:t xml:space="preserve">${p}</w:t></w:r></w:p>`).join('');
  const documentXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    `<w:body>${body}<w:sectPr/></w:body></w:document>`;
  zip.file('word/document.xml', documentXml);
  return zip.generateAsync({ type: 'nodebuffer' });
}

function buildMinimalXlsx(sheetName: string, cells: { ref: string; value: string }[]): Promise<Buffer> {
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
  const cellXml = cells.map((c) => `<c r="${c.ref}"><v>${c.value}</v></c>`).join('');
  const sheetXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<sheetData><row r="1">${cellXml}</row></sheetData></worksheet>`;
  zip.file('xl/workbook.xml', workbookXml);
  zip.file('xl/_rels/workbook.xml.rels', relsXml);
  zip.file('xl/worksheets/sheet1.xml', sheetXml);
  return zip.generateAsync({ type: 'nodebuffer' });
}

test.beforeEach(async () => {
  launched = await launchApp();
  page = await launched.app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await loginAsSeedAccount(page);
  await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();

  workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-e2e-folder-'));
  seedDefaultFolder(launched.dbPath, workDir);
});

test.afterEach(async () => {
  await closeLaunchedApp(launched);
  fs.rmSync(workDir, { recursive: true, force: true });
});

test('opening the real working folder lists a real .docx, and clicking it opens the real EditorScreen with real paragraph text', async () => {
  fs.writeFileSync(path.join(workDir, 'hop-dong.docx'), await buildMinimalDocx(['Bên A ký hợp đồng', 'Bên B đồng ý']));

  await page.locator('.mz-seg button', { hasText: 'Thư mục' }).click();

  const tree = page.locator('.mz-ft-tree');
  await expect(tree.getByText('hop-dong.docx')).toBeVisible();

  await tree.getByText('hop-dong.docx').click();

  // The Editors 2-column layout (E10/Editors design frames): filename header
  // + real paragraph text parsed by the real `docx-engine`, not a mock.
  await expect(page.locator('.mz-ed-filename')).toHaveText('hop-dong.docx');
  await expect(page.locator('.mz-ed-doc')).toContainText('Bên A ký hợp đồng');
  await expect(page.locator('.mz-ed-doc')).toContainText('Bên B đồng ý');
  // Gwen's own narrow stale-test exception, applied here per Peter's
  // Phase 5 (restarted) Round 3 "Item 1" design-based answer
  // (docs/TEST_RESULTS.md): this assertion originally targeted the old
  // side-panel's empty-state copy (`editor.noPendingChanges`), which Round 2
  // replaced with the current floating-card layout. Round 2's regression
  // report (same file, Gwen's Round 2 section) deliberately left this
  // failing rather than guessing whether "renders nothing" was correct —
  // Peter re-fetched the design artifact's own `Word/01.png`-`04.png` frames
  // fresh this round and confirmed all four show zero pending change-sets
  // with *nothing* rendered below the ribbon, and removed the now-dead
  // `editor.noPendingChanges`/`editor.pendingChangesHeading` vi.json keys
  // outright (confirmed via Grep nothing references either key). With the
  // design call now made on fresh evidence (not a guess), the right
  // assertion for the zero-pending-change-sets case is that the pending-
  // cards area renders nothing at all, matching
  // `EditorScreen.tsx`'s `{pendingChangeSets.length > 0 ? ... : null}`.
  await expect(page.locator('.mz-ed-pending-cards')).toHaveCount(0);

  // Sidebar rail stays on "Thư mục" — opening a file never changes the rail
  // mode (`workspace-store.ts`'s own `activeFileId` doc comment).
  await expect(page.locator('.mz-seg button.on', { hasText: 'Thư mục' })).toBeVisible();
});

test('opening a real .xlsx renders the real grid via xlsx-gateway', async () => {
  fs.writeFileSync(path.join(workDir, 'bang-ke.xlsx'), await buildMinimalXlsx('BangKe', [{ ref: 'A1', value: '100000' }]));

  await page.locator('.mz-seg button', { hasText: 'Thư mục' }).click();
  const tree = page.locator('.mz-ft-tree');
  await expect(tree.getByText('bang-ke.xlsx')).toBeVisible();
  await tree.getByText('bang-ke.xlsx').click();

  await expect(page.locator('.mz-ed-grid-sheet')).toHaveText('BangKe');
  await expect(page.locator('.mz-ed-grid td').first()).toHaveText('100000');
});

test('right-click rename on a real file persists to disk and survives leaving/re-entering Thư mục mode', async () => {
  fs.writeFileSync(path.join(workDir, 'cu.txt'), 'nội dung');

  await page.locator('.mz-seg button', { hasText: 'Thư mục' }).click();
  const tree = page.locator('.mz-ft-tree');
  const row = page.locator('.mz-ft-row.mz-ft-file', { hasText: 'cu.txt' });
  await expect(row).toBeVisible();

  await row.click({ button: 'right' });
  await page.locator('.mz-ft-menu button', { hasText: 'Đổi tên' }).click();
  await page.locator('.mz-ft-input').fill('moi.txt');
  await page.locator('.mz-ft-input').press('Enter');

  await expect(tree.getByText('moi.txt')).toBeVisible();
  await expect(tree.getByText('cu.txt')).not.toBeVisible();
  expect(fs.existsSync(path.join(workDir, 'moi.txt'))).toBe(true);
  expect(fs.existsSync(path.join(workDir, 'cu.txt'))).toBe(false);

  // Leave and come back — `FolderTree` remounts and re-`folder.list()`s from
  // scratch, so this also proves the rename is a real fs rename, not just
  // optimistic client state.
  await page.locator('.mz-seg button', { hasText: 'Đội' }).click();
  await page.locator('.mz-seg button', { hasText: 'Thư mục' }).click();
  await expect(page.locator('.mz-ft-tree').getByText('moi.txt')).toBeVisible();
});

test('EC-19 — creating a file with a name that already exists shows the inline duplicate-name error, not a crash', async () => {
  // Uses a real subfolder (not the root) so the context-menu target can be a
  // concrete, unambiguous `.mz-ft-row.mz-ft-folder` locator rather than a
  // position-based right-click on `.mz-ft-tree`'s own background, which
  // `folder-tree.css`'s `min-height: 24px` makes unreliable to hit precisely
  // once the tree has real content.
  fs.mkdirSync(path.join(workDir, 'Hop_dong'));
  fs.writeFileSync(path.join(workDir, 'Hop_dong', 'trung.txt'), 'x');

  await page.locator('.mz-seg button', { hasText: 'Thư mục' }).click();
  const folderRow = page.locator('.mz-ft-row.mz-ft-folder', { hasText: 'Hop_dong' });
  await expect(folderRow).toBeVisible();
  await folderRow.click(); // expand, so the duplicate file is visible to confirm against below.
  await expect(page.locator('.mz-ft-tree').getByText('trung.txt')).toBeVisible();

  // Gwen's Round 2 fix (narrow stale-test exception, same precedent as
  // `sidebar-modes.spec.ts` in Round 1): Peter's Round 2 handoff disclosed
  // that "File mới trong {folder}" no longer opens the old inline
  // `.mz-ft-input` box for file creation — it now opens frame `#f10-4`'s
  // dedicated "Tạo file mới" modal (`FolderTree.tsx`'s `startCreateFile()`/
  // `newFileDialog` state), confirmed by reading that component directly.
  // Drives the real modal: its name field is `.mz-ft-newfile-input`, and a
  // collision now reports the noun too (EC-19's own dropped-noun fix, same
  // round) — `folder.duplicateName`'s `{kind}` placeholder resolves to
  // `folder.entryKindFile` ("file") here since this dialog only ever
  // creates files, confirmed against `vi.json` directly.
  await folderRow.click({ button: 'right' });
  await page.locator('.mz-ft-menu button', { hasText: /^File mới trong/ }).click();
  await expect(page.locator('.mz-ft-newfile-modal')).toBeVisible();
  await page.locator('.mz-ft-newfile-input').fill('trung.txt');
  await page.locator('.mz-ft-newfile-input').press('Enter');

  await expect(page.locator('.mz-ft-newfile-modal .mz-ft-error')).toContainText('Đã có file "trung.txt" ở đây');
});
