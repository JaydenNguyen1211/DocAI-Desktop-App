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
 * Phase 5 (restarted) Round 4 — Gwen's own net-new e2e coverage, closing the
 * one gap Peter's Round 4 handoff explicitly disclosed: the real
 * `contentEditable` direct-edit surface
 * (`EditorScreen.tsx`'s `.mz-ed-doc-editable`), the real Bold ribbon command,
 * and the real `file.save`/Ctrl+S round trip had only ever been proven by
 * Peter's own ad-hoc, deleted, never-committed manual verification script —
 * zero automated coverage drove the real rendered UI. No prior file under
 * this name exists (confirmed via `Glob` before writing), so this is net-new,
 * not an edit to any existing spec.
 *
 * Mirrors the rigor of Peter's own manual script (per the round's handoff):
 * types real text via real `page.keyboard` events (never DOM/innerHTML
 * poking), clicks the real Bold ribbon button (never calling
 * `execCommand` from the test itself), saves via the real Ctrl+S shortcut,
 * closes the app, and **relaunches as a brand-new Electron process** against
 * the same real db/file on disk — proving the edit and formatting survive a
 * genuine close/reopen cycle, not an in-memory illusion limited to one
 * session. `launchApp()`/`closeLaunchedApp()` (`./helpers/launch-app.ts`)
 * aren't reused here because `closeLaunchedApp` deletes its own temp db
 * directory on close, which this test specifically needs to survive across
 * two separate launches — so this file drives `_electron.launch()` directly
 * instead, same technique that helper itself uses internally.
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
 * `tests/unit/file-service-direct-edit.spec.ts` / `tests/e2e/folder-tree-editor.spec.ts`
 * already verified against the real `docx-engine` — duplicated here (not
 * imported), per the existing "fixtures aren't shared across spec files"
 * convention in this repo. */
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

test('typing real text, toggling real Bold via the ribbon, and saving via Ctrl+S survives a brand-new relaunch, bytes and all', async () => {
  const dbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-e2e-direct-edit-db-'));
  const dbPath = path.join(dbDir, 'mazentas.db');
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-e2e-direct-edit-work-'));
  const docxPath = path.join(workDir, 'hop-dong.docx');
  fs.writeFileSync(docxPath, await buildMinimalDocx(['Noi dung cu']));

  let launched = await launchAgainstDb(dbPath);
  try {
    let page = await launched.app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    await loginAsSeedAccount(page);
    await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();

    seedDefaultFolder(dbPath, workDir);

    await page.locator('.mz-seg button', { hasText: 'Thư mục' }).click();
    await page.locator('.mz-ft-tree').getByText('hop-dong.docx').click();

    const editable = page.locator('.mz-ed-doc-editable');
    await expect(editable).toContainText('Noi dung cu');
    // No unsaved indicator and no toolbar-disabled surprise before any edit.
    await expect(page.locator('.mz-ed-dirty-dot')).toHaveCount(0);
    await expect(page.locator('.mz-ed-toolbar-bold')).toBeEnabled();

    // Real keyboard events only — never DOM/innerHTML poking.
    await editable.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.type('Da sua truc tiep boi sep');
    await expect(editable).toHaveText('Da sua truc tiep boi sep');
    await expect(page.locator('.mz-ed-dirty-dot')).toBeVisible();

    // Select the typed text and click the real Bold ribbon button — never
    // `execCommand` called directly from the test.
    await page.keyboard.press('Control+A');
    await page.locator('.mz-ed-toolbar-bold').click();
    await expect(editable.locator('b, strong')).toHaveText('Da sua truc tiep boi sep');

    // Save via the real Ctrl+S shortcut wired on the editable surface
    // itself, not a programmatic IPC call from the test.
    await page.keyboard.press('Control+s');
    await expect(page.locator('.mz-ed-dirty-dot')).toHaveCount(0);
    await expect(page.locator('.mz-ed-save-error')).toHaveCount(0);

    await launched.app.close();
    await launched.gateway.close();

    // Relaunch as a brand-new process against the same real db/file on disk
    // — the previous `launched` handle is now closed, this is genuinely a
    // fresh Electron process, not the same session continuing in memory.
    launched = await launchAgainstDb(dbPath);
    page = await launched.app.firstWindow();
    await page.waitForLoadState('domcontentloaded');

    // The persisted, safeStorage-encrypted session (same db) auto-restores
    // on this second launch — no login screen this time. Check for it
    // rather than assuming, in case that behavior ever changes.
    const emailField = page.getByLabel('Email');
    if (await emailField.isVisible({ timeout: 2000 }).catch(() => false)) {
      await loginAsSeedAccount(page);
    }
    await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();

    await page.locator('.mz-seg button', { hasText: 'Thư mục' }).click();
    await page.locator('.mz-ft-tree').getByText('hop-dong.docx').click();

    const reopened = page.locator('.mz-ed-doc-editable');
    await expect(reopened).toHaveText('Da sua truc tiep boi sep');
    await expect(reopened.locator('b, strong')).toHaveText('Da sua truc tiep boi sep');
    // The original text is genuinely gone, not merely appended alongside.
    await expect(reopened).not.toContainText('Noi dung cu');

    // Independently re-read the real bytes on disk too — not just the
    // app's own re-render of its in-memory state.
    const rawBytesAfter = fs.readFileSync(docxPath);
    const zipAfter = await JSZip.loadAsync(rawBytesAfter);
    const xml = await zipAfter.file('word/document.xml')!.async('text');
    expect(xml).toContain('<w:b/>');
    expect(xml).toContain('Da sua truc tiep boi sep');
    expect(xml).not.toContain('Noi dung cu');
  } finally {
    await launched.app.close().catch(() => undefined);
    await launched.gateway.close().catch(() => undefined);
    fs.rmSync(dbDir, { recursive: true, force: true });
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});
