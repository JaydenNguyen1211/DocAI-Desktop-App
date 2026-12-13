import { test, expect, type Page } from '@playwright/test';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';
import { loginAsSeedAccount } from './helpers/login';
import { openDatabase } from '../../src/main/db/client';
import { task } from '../../src/db/schema';

/**
 * Peter → Gwen → Kathy gated UI-fidelity cycle, Round 3 — Kathy's Round 2
 * rescore report, item 4 (DM/channel composer's attach button) and item 9
 * (logout dialog's button count). No existing e2e spec asserted either of
 * these two shapes before this round (confirmed by reading
 * `tests/e2e/chat-attach.spec.ts`, `tests/e2e/home-newtab.spec.ts`, and
 * `tests/e2e/ec-02-logout-running-task.spec.ts` directly — all three leave
 * both gaps unexercised), so this is net-new coverage in a new file, not an
 * edit to any of them.
 */
let launched: LaunchedApp;
let page: Page;

test.beforeEach(async () => {
  launched = await launchApp();
  page = await launched.app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await loginAsSeedAccount(page);
  await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();
});

test.afterEach(async () => {
  await closeLaunchedApp(launched);
});

test('Home composer attach button is icon-only, matching the shared AttachButton markup', async () => {
  const attachBtn = page.getByRole('button', { name: 'Đính kèm' });
  await expect(attachBtn).toBeVisible();
  await expect(attachBtn).toBeDisabled();
  // Icon-only: no visible text node inside the button (the accessible name
  // comes from aria-label, not rendered text) — same convention Round 2
  // already proved for `SendButton`.
  await expect(attachBtn.locator('svg')).toBeVisible();
  await expect((await attachBtn.innerText()).trim()).toBe('');
});

test('Team channel\'s DM/channel composer attach button is now icon-only too (was a text "Đính kèm" label)', async () => {
  await page.locator('.mz-chl', { hasText: 'Cả đội' }).click();
  await expect(page.locator('.mz-chat-header-title')).toHaveText('Cả đội');

  const attachBtn = page.getByRole('button', { name: 'Đính kèm' });
  await expect(attachBtn).toBeVisible();
  await expect(attachBtn).toBeDisabled();
  await expect(attachBtn.locator('svg')).toBeVisible();
  await expect((await attachBtn.innerText()).trim()).toBe('');
});

test('logout dialog with a running task shows exactly the design\'s 2 real buttons, plus a plain-text Huỷ link (not a 3rd button)', async () => {
  const opened = openDatabase(launched.dbPath);
  opened.db
    .insert(task)
    .values({ id: 'round3-logout-task', parentTaskId: null, assigneeStaffId: null, status: 'running', stepIndex: 0, costMicro: 0, createdAt: Date.now() })
    .run();
  opened.sqlite.close();

  await page.getByRole('button', { name: 'Cài đặt' }).click();
  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Còn 1 việc đang chạy · dừng không?' })).toBeVisible();

  // Exactly 2 buttons in the actions row — no 3rd "Huỷ" button alongside them.
  const actionButtons = dialog.locator('.settings-dlg-actions').getByRole('button');
  await expect(actionButtons).toHaveCount(2);
  await expect(dialog.locator('.settings-dlg-actions').getByRole('button', { name: 'Huỷ' })).toHaveCount(0);

  // The footnote's plain-text-styled "Huỷ" link still works and closes the dialog.
  const footnoteCancel = dialog.locator('.settings-link-btn', { hasText: 'Huỷ' });
  await expect(footnoteCancel).toBeVisible();
  await footnoteCancel.click();
  await expect(dialog).not.toBeVisible();
});
