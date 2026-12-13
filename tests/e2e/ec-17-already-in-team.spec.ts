import { test, expect, type Page } from '@playwright/test';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';
import { loginAsSeedAccount } from './helpers/login';

/**
 * TC-EC-17 (docs/test-plan/TEST_CASES.md) — installing a package that is
 * already in the team is a no-op, not a duplicate: the Kho screen shows
 * "Đã trong đội · Mở chat" (see `team-kho.spec.ts`'s own EC-17 case for that
 * entry point), and Mazen's `@mention` Kho-suggestion fallback (EC-09/EC-11)
 * must not keep re-suggesting a package that is already installed.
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

test('once installed via an @-mention suggestion card, the same package is no longer suggested again', async () => {
  await page.locator('.mz-chl', { hasText: 'Cả đội' }).click();

  await page.getByPlaceholder('Nhắn cả đội, gõ @ để gọi một người…').fill('@KeToanVien làm bảng kê GTGT giúp em');
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();
  await page.locator('.mz-kho-suggestion-card', { hasText: 'Hằng' }).getByRole('button', { name: 'Cài', exact: true }).click();
  await expect(page.locator('.mz-chat-header-title')).toHaveText('Hằng');

  // Back to the team channel and ask again — Hằng must not come back as a
  // suggestion now that she's installed.
  await page.locator('.mz-chl', { hasText: 'Cả đội' }).click();
  await page.getByPlaceholder('Nhắn cả đội, gõ @ để gọi một người…').fill('@KeToanVien làm thêm việc khác giúp em');
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();

  const suggestionCards = page.locator('.mz-kho-suggestion-card');
  await expect(suggestionCards.last()).toBeVisible();
  await expect(page.locator('.mz-kho-suggestions').last().getByText('Hằng', { exact: false })).toHaveCount(0);
});
