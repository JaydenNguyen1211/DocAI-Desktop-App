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
 * Bob→Gwen→Kathy loop (GenOffice direct-edit) — Round 6. Drives the real
 * bulleted/numbered-list ribbon buttons and the real Word comments panel
 * (`CommentsPanel` in `EditorScreen.tsx`, backed by genoffice `docx-engine`'s
 * own real `word/comments.xml` model) end to end against the real rendered
 * UI — not just `file-service-direct-edit-word-lists-comments.spec.ts`'s
 * own unit-level coverage of `FileService.saveDocument()`'s list/comment
 * XML alone. Both capabilities are proven across a genuine close/reopen
 * relaunch, byte-level, same rigor `editor-direct-edit-save.spec.ts` already
 * established for Bold/Ctrl+S. No prior file under this name exists
 * (confirmed via `Glob` before writing), so this is net-new, not an edit to
 * any existing spec.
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

/** Same minimal-but-genuinely-valid OOXML fixture technique
 * `tests/e2e/editor-direct-edit-save.spec.ts` already verified against the
 * real `docx-engine` — duplicated here (not imported), per this repo's
 * existing "fixtures aren't shared across spec files" convention. */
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

function seedDefaultFolder(dbPath: string, folderPath: string): void {
  const opened = openDatabase(dbPath);
  opened.db
    .insert(setting)
    .values({ key: 'settings.defaultFolder', value: JSON.stringify(folderPath) })
    .onConflictDoUpdate({ target: setting.key, set: { value: JSON.stringify(folderPath) } })
    .run();
  opened.sqlite.close();
}

test('Word: the real bullet-list ribbon button wraps the paragraph in a genuine <w:numPr>, surviving a brand-new relaunch', async () => {
  const dbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-e2e-word-list-db-'));
  const dbPath = path.join(dbDir, 'mazentas.db');
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-e2e-word-list-work-'));
  const docxPath = path.join(workDir, 'danh-sach.docx');
  fs.writeFileSync(docxPath, await buildMinimalDocx(['Muc mot']));

  let launched = await launchAgainstDb(dbPath);
  try {
    let page = await launched.app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    await loginAsSeedAccount(page);
    await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();
    seedDefaultFolder(dbPath, workDir);

    await page.locator('.mz-seg button', { hasText: 'Thư mục' }).click();
    await page.locator('.mz-ft-tree').getByText('danh-sach.docx').click();

    const editable = page.locator('.mz-ed-doc-editable');
    await expect(editable).toContainText('Muc mot');

    // Real click on the ribbon's bullet-list button — never execCommand
    // called directly from the test.
    await editable.click();
    await page.locator('.mz-ed-toolbar-btn[title]', { hasText: '•' }).click();
    await expect(editable.locator('ul li')).toHaveText('Muc mot');

    await page.keyboard.press('Control+s');
    await expect(page.locator('.mz-ed-dirty-dot')).toHaveCount(0);
    await expect(page.locator('.mz-ed-save-error')).toHaveCount(0);

    await launched.app.close();
    await launched.gateway.close();

    launched = await launchAgainstDb(dbPath);
    page = await launched.app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    const emailField = page.getByLabel('Email');
    if (await emailField.isVisible({ timeout: 2000 }).catch(() => false)) {
      await loginAsSeedAccount(page);
    }
    await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();
    await page.locator('.mz-seg button', { hasText: 'Thư mục' }).click();
    await page.locator('.mz-ft-tree').getByText('danh-sach.docx').click();

    const reopened = page.locator('.mz-ed-doc-editable');
    await expect(reopened.locator('ul li')).toHaveText('Muc mot');

    const rawBytesAfter = fs.readFileSync(docxPath);
    const zipAfter = await JSZip.loadAsync(rawBytesAfter);
    const xml = await zipAfter.file('word/document.xml')!.async('text');
    expect(xml).toContain('<w:numPr>');
    expect(xml).toContain('Muc mot');
  } finally {
    await launched.app.close().catch(() => undefined);
    await launched.gateway.close().catch(() => undefined);
    fs.rmSync(dbDir, { recursive: true, force: true });
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});

test('Word: adding a real comment through the comments panel writes genuine word/comments.xml and survives a relaunch', async () => {
  const dbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-e2e-word-comment-db-'));
  const dbPath = path.join(dbDir, 'mazentas.db');
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-e2e-word-comment-work-'));
  const docxPath = path.join(workDir, 'ghi-chu.docx');
  fs.writeFileSync(docxPath, await buildMinimalDocx(['Doan van can gop y']));

  let launched = await launchAgainstDb(dbPath);
  try {
    let page = await launched.app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    await loginAsSeedAccount(page);
    await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();
    seedDefaultFolder(dbPath, workDir);

    await page.locator('.mz-seg button', { hasText: 'Thư mục' }).click();
    await page.locator('.mz-ft-tree').getByText('ghi-chu.docx').click();

    const editable = page.locator('.mz-ed-doc-editable');
    await expect(editable).toContainText('Doan van can gop y');

    // Put the caret inside the paragraph so the panel's own
    // "which paragraph is the caret in" tracking has a real target, then
    // open the real "Ghi chú" ribbon button (never a direct IPC call).
    await editable.click();
    await page.locator('.mz-ed-toolbar-group-btn', { hasText: 'Ghi chú' }).click();

    const panel = page.locator('.mz-ed-comments-panel');
    await expect(panel).toBeVisible();
    await expect(panel.locator('.mz-ed-comments-empty')).toBeVisible();

    const input = panel.locator('.mz-ed-comments-add-input');
    await expect(input).toBeEnabled();
    await input.fill('Can kiem tra lai so lieu');
    await panel.locator('.mz-btn-pri').click();

    await expect(panel.locator('.mz-ed-comment-item')).toHaveCount(1);
    await expect(panel.locator('.mz-ed-comment-text')).toHaveText('Can kiem tra lai so lieu');
    // Saving a comment clears the unsaved-edit indicator (it went through
    // the same real `saveDocument` write `handleSave` itself uses).
    await expect(page.locator('.mz-ed-dirty-dot')).toHaveCount(0);

    await launched.app.close();
    await launched.gateway.close();

    launched = await launchAgainstDb(dbPath);
    page = await launched.app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    const emailField = page.getByLabel('Email');
    if (await emailField.isVisible({ timeout: 2000 }).catch(() => false)) {
      await loginAsSeedAccount(page);
    }
    await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();
    await page.locator('.mz-seg button', { hasText: 'Thư mục' }).click();
    await page.locator('.mz-ft-tree').getByText('ghi-chu.docx').click();

    await page.locator('.mz-ed-toolbar-group-btn', { hasText: 'Ghi chú' }).click();
    const reopenedPanel = page.locator('.mz-ed-comments-panel');
    await expect(reopenedPanel.locator('.mz-ed-comment-item')).toHaveCount(1);
    await expect(reopenedPanel.locator('.mz-ed-comment-text')).toHaveText('Can kiem tra lai so lieu');

    const rawBytesAfter = fs.readFileSync(docxPath);
    const zipAfter = await JSZip.loadAsync(rawBytesAfter);
    expect(zipAfter.file('word/comments.xml')).not.toBeNull();
    const commentsXml = await zipAfter.file('word/comments.xml')!.async('text');
    expect(commentsXml).toContain('Can kiem tra lai so lieu');
    const documentXml = await zipAfter.file('word/document.xml')!.async('text');
    expect(documentXml).toContain('<w:commentReference');
  } finally {
    await launched.app.close().catch(() => undefined);
    await launched.gateway.close().catch(() => undefined);
    fs.rmSync(dbDir, { recursive: true, force: true });
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});
