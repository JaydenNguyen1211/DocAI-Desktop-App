import { test, expect, type Page } from '@playwright/test';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';
import { loginAsSeedAccount } from './helpers/login';

/**
 * TC-EC-09-11 (docs/test-plan/TEST_CASES.md) — `@` mentioning someone not in
 * the team (EC-09) or that otherwise matches no one (EC-11): Mazen suggests
 * Kho packages instead of silently no-opping, and installing straight from
 * the suggestion card lands the boss in that staff's new DM.
 */
let launched: LaunchedApp;
let page: Page;

test.beforeEach(async () => {
  launched = await launchApp();
  page = await launched.app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await loginAsSeedAccount(page);
  await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();
  await page.locator('.mz-chl', { hasText: 'Cả đội' }).click();
  await expect(page.locator('.mz-chat-header-title')).toHaveText('Cả đội');
});

test.afterEach(async () => {
  await closeLaunchedApp(launched);
});

test('@-mentioning someone not in the team gets a Kho suggestion card, and "Cài" installs + opens their DM', async () => {
  await page.getByPlaceholder('Nhắn cả đội, gõ @ để gọi một người…').fill('@KeToanVien làm bảng kê GTGT giúp em');
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();

  const suggestionCard = page.locator('.mz-kho-suggestion-card', { hasText: 'Hằng' });
  await expect(suggestionCard).toBeVisible();
  await suggestionCard.getByRole('button', { name: 'Cài', exact: true }).click();

  await expect(page.locator('.mz-chat-header-title')).toHaveText('Hằng');
});
