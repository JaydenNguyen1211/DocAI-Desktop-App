import { test, expect, type Page } from '@playwright/test';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';

/**
 * Round 12 (Peter) — process-recommendation audit of Auth E1 (not one of
 * Kathy's 3 named items, found unprompted while re-checking the screen
 * byte-for-byte against the design source per Kathy's Round 11
 * recommendation). Design frame 1.4 shows the literal sentence "Email
 * hoặc mật khẩu chưa đúng. Còn 4 lần thử trước khi tạm khoá 15 phút."
 * (confirmed directly in `DocAI UI v4 - Electron.dc.html`) — the mock
 * Gateway (`mock-auth-routes.ts`) already computes that exact dynamic
 * remaining-attempts sentence, but `error-message.ts`'s old
 * `authErrorMessage()` unconditionally preferred a parallel *static*
 * `vi.json` translation whenever one existed for the error code, silently
 * discarding the dynamic count every time. New file, not an edit to
 * `tests/e2e/auth-login-signup.spec.ts` (which already covers the
 * generic "wrong password shows an error" case without asserting the
 * attempt-count text), per the hard "new test files only" rule.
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

test('first wrong-password attempt shows the design\'s exact remaining-attempts sentence, not a generic one', async () => {
  await page.getByLabel('Email').fill('sep@congty.vn');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('wrong-password');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.locator('.auth-alert')).toHaveText('Email hoặc mật khẩu chưa đúng. Còn 4 lần thử trước khi tạm khoá 15 phút.');
});

test('the 5th wrong-password attempt locks the account with its own distinct message', async () => {
  await page.getByLabel('Email').fill('sep@congty.vn');
  for (let i = 0; i < 5; i += 1) {
    await page.getByLabel('Mật khẩu', { exact: true }).fill('wrong-password');
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await expect(page.locator('.auth-alert')).toBeVisible();
  }
  await expect(page.locator('.auth-alert')).toHaveText('Đã khoá 15 phút, vui lòng thử lại sau.');
});
