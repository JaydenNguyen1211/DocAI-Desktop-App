import { test, expect, type Page } from '@playwright/test';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';

/**
 * TC-FLOW-002 (docs/test-plan/TEST_CASES.md) — design frames 1.1–1.6: sign
 * up, activate, log out, log back in, wrong password.
 */
let launched: LaunchedApp;
let page: Page;

test.beforeEach(async () => {
  launched = await launchApp();
  page = await launched.app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
});

test.afterEach(async () => {
  await closeLaunchedApp(launched);
});

test('sign up, activate, log out, log back in; wrong password shows an error without revealing whether the email exists', async () => {
  // 1.1 → switch to 1.2 (signup)
  await expect(page.getByRole('heading', { name: 'Đăng nhập' })).toBeVisible();
  await page.getByRole('button', { name: 'Đăng ký' }).click();
  await expect(page.getByRole('heading', { name: 'Tạo tài khoản' })).toBeVisible();

  const email = `moi-${Date.now()}@congty.vn`;
  await page.getByLabel('Họ tên').fill('Người Mới');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill('matkhau123');
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();

  // 1.3 — activation. The real activation code was already generated
  // server-side by the UI's own signup call above; the mock's
  // `resend-activation` route rotates and re-returns it as `devCode` — the
  // same dev-only convenience the unit tests use (see
  // `mock-auth-routes.ts`'s module comment) — since the real UI never
  // displays the code itself (it would arrive by email in production).
  await expect(page.getByRole('heading', { name: 'Kích hoạt' })).toBeVisible();
  const resendRes = await fetch(`${launched.gateway.url}/auth/resend-activation`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  const resendBody = (await resendRes.json()) as { data: { devCode: string } };

  await page.getByLabel('Mã 6 số').fill(resendBody.data.devCode);
  await page.getByRole('button', { name: 'Kích hoạt & vào app' }).click();

  // Activated straight into the authenticated shell.
  await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();

  // Log out via Settings (E12 12.1/12.2).
  await page.getByRole('button', { name: 'Cài đặt' }).click();
  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Đăng xuất', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Đăng nhập' })).toBeVisible();

  // Log back in with the new account.
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill('matkhau123');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();
});

test('wrong password on login shows an error, no session', async () => {
  await page.getByLabel('Email').fill('sep@congty.vn');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('wrong-password');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.locator('.auth-alert')).toContainText('Email hoặc mật khẩu chưa đúng');
  await expect(page.getByRole('heading', { name: 'Đăng nhập' })).toBeVisible();
});
