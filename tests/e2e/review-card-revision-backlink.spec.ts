import { test, expect, type Page } from '@playwright/test';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';
import { loginAsSeedAccount } from './helpers/login';

/**
 * TC-FLOW-011 (docs/test-plan/TEST_CASES.md), Round 11 of the gated
 * Peter→Gwen→Kathy UI-fidelity cycle — Kathy's Round 10 rescore's one
 * remaining named E13 gap: design frame f13-1's `"Mở từ 'Yêu cầu sửa'" ·
 * <a href="#scrE7">E7 Kết quả tổng hợp</a>` back-link
 * (`project/DocAI UI v4 - Electron.dc.html`, confirmed directly: `id="scrE7"`
 * / `<h2 id="hE7">Kết quả tổng hợp</h2>` at line ~516 is the "Cả đội"
 * team-channel screen where the AI posts its `review_card` — not a
 * separate route this app would need to build).
 *
 * This app has no in-document anchor to jump to (it's a real SPA, not
 * static HTML), so the "link" is `ChatScreen.onNavigateToMessage`: switch
 * to the origin channel (a no-op if already there) and scroll to/highlight
 * the origin message. Both shapes that `review-card.spec.ts` already
 * exercises for "Yêu cầu sửa" itself are covered here too, since they
 * produce two different origin-channel relationships for the back-link:
 * - cross-channel: requested from the "Cả đội" team channel, landing in
 *   the assignee's own DM — the back-link must switch channels.
 * - same-channel: requested from inside the assignee's own DM directly —
 *   the back-link's origin channel is already the active one, no switch
 *   needed, only the scroll/highlight.
 *
 * New file per the project's "never edit an existing test file" rule.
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
  await page.locator('.mz-kho-card-name', { hasText: 'Hằng' }).click();
  await page.getByRole('button', { name: 'Cài vào đội' }).click();
  await page.locator('.mz-kho-dlg').getByRole('button', { name: 'Cài', exact: true }).click();
  await page.locator('.mz-toast').getByRole('button', { name: /^Nhắn/ }).click();
  await expect(page.locator('.mz-chat-header-title')).toHaveText('Hằng');
});

test.afterEach(async () => {
  await closeLaunchedApp(launched);
});

test('cross-channel: the back-link returns from the assignee\'s DM to the "Cả đội" team channel and highlights the origin review card', async () => {
  await page.locator('.mz-chl', { hasText: 'Cả đội' }).click();
  await expect(page.locator('.mz-chat-header-title')).toHaveText('Cả đội');

  await page.getByPlaceholder('Nhắn cả đội, gõ @ để gọi một người…').fill('@Hằng làm bảng kê GTGT tháng này giúp em');
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();

  const reviewRow = page.locator('.mz-review-row').first();
  await expect(reviewRow.getByRole('button', { name: 'Yêu cầu sửa' })).toBeVisible({ timeout: 10_000 });
  await reviewRow.getByRole('button', { name: 'Yêu cầu sửa' }).click();

  await expect(page.locator('.mz-chat-header-title')).toHaveText('Hằng');
  const backLink = page.getByRole('button', { name: 'E7 Kết quả tổng hợp' });
  await expect(backLink).toBeVisible();

  await backLink.click();

  // The back-link genuinely switched channels — not just a visual no-op —
  // confirmed via the chat header, the same signal `review-card.spec.ts`'s
  // own cross-channel assertion (line ~76) already relies on.
  await expect(page.locator('.mz-chat-header-title')).toHaveText('Cả đội');
  const originMessage = page.locator('.mz-cm').filter({ has: page.locator('.mz-review-card') });
  await expect(originMessage).toHaveClass(/mz-msg-highlight/);
});

test('same-channel: requesting a revision from inside the assignee\'s own DM gives a back-link that highlights the review card without switching channels', async () => {
  await page.getByPlaceholder('Nhắn Hằng…').fill('Làm bảng kê GTGT tháng này giúp em');
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();

  const reviewRow = page.locator('.mz-review-row').first();
  await expect(reviewRow.getByRole('button', { name: 'Yêu cầu sửa' })).toBeVisible({ timeout: 10_000 });
  await reviewRow.getByRole('button', { name: 'Yêu cầu sửa' }).click();

  await expect(page.locator('.mz-chat-header-title')).toHaveText('Hằng');
  const backLink = page.getByRole('button', { name: 'E7 Kết quả tổng hợp' });
  await expect(backLink).toBeVisible();

  await backLink.click();

  // Still the same DM — the origin channel already was the active one.
  await expect(page.locator('.mz-chat-header-title')).toHaveText('Hằng');
  const originMessage = page.locator('.mz-cm').filter({ has: page.locator('.mz-review-card') });
  await expect(originMessage).toHaveClass(/mz-msg-highlight/);
});
