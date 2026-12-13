import { test, expect, type Page } from '@playwright/test';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';
import { loginAsSeedAccount } from './helpers/login';

/**
 * TC-FLOW-012/013 (docs/test-plan/TEST_CASES.md) — Kho K1 → K2 → K3 (design
 * `Mazentas - Kho nhân viên.dc.html`): browse, search, open a detail page,
 * confirm-install with a custom "Tên trong đội", then land in that staff's
 * new DM via the install toast's "Nhắn {name}" link. Phase 3's own "Xong
 * khi" (SPEC.md §12 row 3): "Cài được nhân viên từ Kho giả và chat với họ."
 */
let launched: LaunchedApp;
let page: Page;

test.beforeEach(async () => {
  launched = await launchApp();
  page = await launched.app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await loginAsSeedAccount(page);
  await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();
  await page.locator('.mz-seg button', { hasText: 'Đội' }).click();
  await page.locator('.mz-sidebar-explore-kho').click();
  await expect(page.getByRole('heading', { name: 'Kho nhân viên' })).toBeVisible();
});

test.afterEach(async () => {
  await closeLaunchedApp(launched);
});

test('search narrows the catalog to a matching package', async () => {
  await page.getByPlaceholder('Tìm nhân viên: kế toán thuế, soạn hợp đồng, viết bài quảng cáo…').fill('kế toán thuế');
  await expect(page.locator('.mz-kho-card-name', { hasText: 'Hằng' })).toBeVisible();
  await expect(page.locator('.mz-kho-card-name', { hasText: 'Minh' })).toHaveCount(0);
});

test('K1 → K2 → K3: install with a custom name, then chat with the new staff from the toast', async () => {
  await page.locator('.mz-kho-card-name', { hasText: 'Hằng' }).click();

  // K2 — detail page.
  await expect(page.locator('.mz-kho-detail-name', { hasText: 'Hằng' })).toBeVisible();
  await page.getByRole('button', { name: 'Cài vào đội' }).click();

  // K3 — confirm dialog with an editable "Tên trong đội" field.
  const dialog = page.locator('.mz-kho-dlg');
  await expect(dialog.locator('h4')).toContainText('Cài Hằng vào đội?');
  const nameField = page.getByLabel('Tên trong đội');
  await expect(nameField).toHaveValue('Hằng');
  await nameField.fill('Kế toán Hằng');
  await dialog.getByRole('button', { name: 'Cài', exact: true }).click();

  // Install toast, then "Nhắn {name}" navigates to the new DM.
  const toast = page.locator('.mz-toast');
  await expect(toast).toContainText('Kế toán Hằng đã vào đội');
  await toast.getByRole('button', { name: /^Nhắn/ }).click();

  await expect(page.locator('.mz-chat-header-title')).toHaveText('Kế toán Hằng');
});

test('EC-17 — installing an already-in-team package shows "Đã trong đội · Mở chat" instead of a duplicate install', async () => {
  await page.locator('.mz-kho-card-name', { hasText: 'Minh' }).click();
  await page.getByRole('button', { name: 'Cài vào đội' }).click();
  await page.locator('.mz-kho-dlg').getByRole('button', { name: 'Cài', exact: true }).click();
  await page.locator('.mz-toast').getByRole('button', { name: /^Nhắn/ }).click();

  // Back into Kho via the sidebar, same package should now read "Đã trong đội".
  await page.locator('.mz-seg button', { hasText: 'Đội' }).click();
  await page.locator('.mz-sidebar-explore-kho').click();
  await expect(page.locator('.mz-kho-card', { hasText: 'Minh' }).getByText('Đã trong đội')).toBeVisible();
  await expect(page.locator('.mz-kho-card', { hasText: 'Minh' }).getByRole('button', { name: 'Mở chat' })).toBeVisible();
});
