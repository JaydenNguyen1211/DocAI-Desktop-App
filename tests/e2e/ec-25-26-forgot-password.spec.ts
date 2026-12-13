import { test, expect, type Page } from '@playwright/test';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';

/**
 * TC-FLOW-003 / TC-EC-25-26 (docs/test-plan/TEST_CASES.md) — design frames
 * 1.7 → 1.8 → 1.9, and the two edge cases SPEC.md §9 groups together:
 * EC-25 (resend code — countdown shown, blocked until it elapses) and
 * EC-26 (email not registered — identical neutral wording either way).
 */
let launched: LaunchedApp;
let page: Page;

test.beforeEach(async () => {
  launched = await launchApp();
  page = await launched.app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await page.getByRole('button', { name: 'Quên mật khẩu?' }).click();
  await expect(page.getByRole('heading', { name: 'Quên mật khẩu' })).toBeVisible();
});

test.afterEach(async () => {
  await closeLaunchedApp(launched);
});

test('EC-26: registered and unregistered email get identical neutral wording and both proceed to the code step', async () => {
  await page.getByLabel('Email').fill('sep@congty.vn');
  await page.getByRole('button', { name: 'Gửi mã' }).click();
  await expect(page.getByRole('heading', { name: 'Nhập mã' })).toBeVisible();
  const registeredSub = await page.locator('.sub').textContent();
  expect(registeredSub).toContain('Nếu sep@congty.vn có tài khoản, mã 6 số đã được gửi tới đó');

  await closeLaunchedApp(launched);

  // Fresh run with an email that has no account.
  launched = await launchApp();
  page = await launched.app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await page.getByRole('button', { name: 'Quên mật khẩu?' }).click();
  await page.getByLabel('Email').fill('khong-ton-tai@congty.vn');
  await page.getByRole('button', { name: 'Gửi mã' }).click();
  await expect(page.getByRole('heading', { name: 'Nhập mã' })).toBeVisible();
  const unregisteredSub = await page.locator('.sub').textContent();
  expect(unregisteredSub).toContain('Nếu khong-ton-tai@congty.vn có tài khoản, mã 6 số đã được gửi tới đó');

  // Same wording pattern for both — never reveals which one actually has
  // an account.
  expect(registeredSub?.replace('sep@congty.vn', 'X')).toBe(unregisteredSub?.replace('khong-ton-tai@congty.vn', 'X'));
});

test('EC-25: resend is shown as a countdown, not an immediately-clickable link', async () => {
  await page.getByLabel('Email').fill('sep@congty.vn');
  await page.getByRole('button', { name: 'Gửi mã' }).click();
  await expect(page.getByRole('heading', { name: 'Nhập mã' })).toBeVisible();

  // Right after arriving, the resend action is a countdown, not a button.
  await expect(page.getByText(/Gửi lại sau \d:\d\d/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Gửi lại' })).toHaveCount(0);
});

test('completes the full 3-step reset and the new password logs in', async () => {
  await page.getByLabel('Email').fill('sep@congty.vn');
  await page.getByRole('button', { name: 'Gửi mã' }).click();

  const res = await fetch(`${launched.gateway.url}/auth/forgot-password/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'sep@congty.vn' }),
  });
  const body = (await res.json()) as { data: { devCode: string } };

  await page.getByLabel('Mã 6 số').fill(body.data.devCode);
  await page.getByRole('button', { name: 'Tiếp tục' }).click();

  await expect(page.getByRole('heading', { name: 'Đặt mật khẩu mới' })).toBeVisible();
  // "Mật khẩu mới" vs. "Nhập lại mật khẩu" — distinct labels on this
  // screen (unlike the Settings change-password dialog's "Nhập lại mật
  // khẩu **mới**"), but `exact: true` kept anyway for consistency.
  await page.getByLabel('Mật khẩu mới', { exact: true }).fill('matkhaumoi123');
  await page.getByLabel('Nhập lại mật khẩu').fill('matkhaumoi123');
  await page.getByRole('button', { name: 'Lưu & về đăng nhập' }).click();

  await expect(page.getByRole('heading', { name: 'Đăng nhập' })).toBeVisible();
  await page.getByLabel('Email').fill('sep@congty.vn');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('matkhaumoi123');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();
});
