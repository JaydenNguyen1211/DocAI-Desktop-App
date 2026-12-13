import { test, expect, type Page } from '@playwright/test';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';

/**
 * TC-EC-23 (docs/test-plan/TEST_CASES.md) — design frame 12.3: changing the
 * password while already logged in always requires the current password.
 */
let launched: LaunchedApp;
let page: Page;

test.beforeEach(async () => {
  launched = await launchApp();
  page = await launched.app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await page.getByLabel('Email').fill('sep@congty.vn');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('12345678');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();
  await page.getByRole('button', { name: 'Cài đặt' }).click();
  await page.getByRole('button', { name: 'Đổi mật khẩu' }).click();
  await expect(page.getByRole('heading', { name: 'Đổi mật khẩu' })).toBeVisible();
});

test.afterEach(async () => {
  await closeLaunchedApp(launched);
});

test('rejects the wrong current password and does not change anything', async () => {
  await page.getByLabel('Mật khẩu hiện tại').fill('mat-khau-sai');
  // "Mật khẩu mới" is a substring of "Nhập lại mật khẩu mới" — `exact: true`
  // avoids a strict-mode ambiguity between the two fields.
  await page.getByLabel('Mật khẩu mới', { exact: true }).fill('matkhaumoi123');
  await page.getByLabel('Nhập lại mật khẩu mới').fill('matkhaumoi123');
  await page.getByRole('button', { name: 'Lưu mật khẩu' }).click();
  await expect(page.locator('.auth-alert')).toContainText('Mật khẩu hiện tại chưa đúng');

  // Old password still works — nothing changed server-side.
  const res = await fetch(`${launched.gateway.url}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'sep@congty.vn', password: '12345678' }),
  });
  expect(res.status).toBe(200);
});

test('succeeds with the correct current password', async () => {
  await page.getByLabel('Mật khẩu hiện tại').fill('12345678');
  await page.getByLabel('Mật khẩu mới', { exact: true }).fill('matkhaumoi123');
  await page.getByLabel('Nhập lại mật khẩu mới').fill('matkhaumoi123');
  await page.getByRole('button', { name: 'Lưu mật khẩu' }).click();

  // Dialog closes on success.
  await expect(page.getByRole('heading', { name: 'Đổi mật khẩu' })).toHaveCount(0);

  const res = await fetch(`${launched.gateway.url}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'sep@congty.vn', password: 'matkhaumoi123' }),
  });
  expect(res.status).toBe(200);
});
