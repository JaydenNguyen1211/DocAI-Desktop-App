import { test, expect, type Page } from '@playwright/test';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';
import { loginAsSeedAccount } from './helpers/login';

/**
 * TC-EC-28 (docs/SPEC.md §9) — "Duyệt dở rồi đóng tab" (Thấp): approve some
 * of the pending review items, close the surface that showed them, then
 * reopen it — the required remedy is "Mở lại hiện các chỗ chưa duyệt" (what
 * was never approved must still show as pending; what was approved must not
 * silently revert).
 *
 * Peter, gated UI-fidelity cycle Round 6 — a new EC code closed via the same
 * "prove it, don't build it" pattern Round 4 (EC-08/16) and Round 5
 * (EC-27/29) used: zero production code changed to make this guarantee
 * true, because `ChatScreen.tsx`'s own `reload()` effect already re-fetches
 * every `review_card` message's *live* task status from the real
 * `task.get` IPC call every time `channelId` changes (see `ReviewCard.tsx`'s
 * and `ChatScreen.tsx`'s own doc comments, confirmed by reading both before
 * writing this test) — never a frozen snapshot carried in component state.
 *
 * Honest scope caveat, stated explicitly rather than overclaiming: v1 has no
 * literal multi-document "tab" to close yet (that's Phase 5's Editors) — the
 * one review surface that exists today is the chat/DM's own `ReviewCard`.
 * "Closing a tab" is exercised here as "navigate away from this channel" (a
 * real action the shipped sidebar supports) and "reopening" as "navigate
 * back to it" — the closest faithful analog to EC-28's own remedy text that
 * the currently-built UI actually has. Whoever builds Phase 5's real editor
 * tabs should re-verify this EC against that surface too, not assume this
 * test alone covers it forever.
 */
let launched: LaunchedApp;
let page: Page;

test.beforeEach(async () => {
  launched = await launchApp();
  page = await launched.app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await loginAsSeedAccount(page);
  await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();

  // Install Hằng from Kho, land in her DM via the install toast — same
  // K1→K3 flow `tests/e2e/team-kho.spec.ts`/`review-card.spec.ts` already
  // prove end to end.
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

test('an approved task stays "Đã duyệt" and a still-pending task stays "Chờ duyệt" after leaving and reopening the channel', async () => {
  // First request → approve it.
  await page.getByPlaceholder('Nhắn Hằng…').fill('Làm bảng kê GTGT tháng này giúp em');
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();
  const firstRow = page.locator('.mz-review-row').first();
  await expect(firstRow.getByRole('button', { name: 'Duyệt', exact: true })).toBeVisible({ timeout: 10_000 });
  await firstRow.getByRole('button', { name: 'Duyệt', exact: true }).click();
  await expect(firstRow.getByText('Đã duyệt')).toBeVisible();

  // Second request → leave it pending.
  await page.getByPlaceholder('Nhắn Hằng…').fill('Làm thêm một bảng kê khác giúp em');
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();
  const secondRow = page.locator('.mz-review-row').nth(1);
  await expect(secondRow.getByRole('button', { name: 'Duyệt', exact: true })).toBeVisible({ timeout: 10_000 });
  await expect(secondRow.getByText('Chờ duyệt')).toBeVisible();

  // "Close the tab": leave the DM entirely for the team channel.
  await page.locator('.mz-chl', { hasText: 'Cả đội' }).click();
  await expect(page.locator('.mz-chat-header-title')).toHaveText('Cả đội');

  // "Reopen it": come back to Hằng's DM. Scoped to the `.mz-chl-tt` title
  // specifically (not a bare `hasText: 'Hằng'` on the whole row) because
  // the team channel's own `.mz-chl-ss` subtitle now reads "Hằng đã vào
  // đội · ..." after this test's `beforeEach` install — a plain `hasText`
  // match on the whole `.mz-chl` row would be ambiguous between that row
  // and Hằng's own DM row. No `exact` option here: `Locator()`'s own
  // constructor-options type only accepts `has`/`hasNot`/`hasNotText`/
  // `hasText` (not `exact` — that belongs to `getByText`/`getByRole`-style
  // locators), and it isn't needed anyway — `.mz-chl-tt` for a DM row
  // renders exactly `s.displayName` (`Sidebar.tsx`), i.e. its own text
  // content *is* "Hằng" verbatim, not a superstring, so a substring
  // `hasText` match on this specific node carries no ambiguity risk.
  await page.locator('.mz-chl').filter({ has: page.locator('.mz-chl-tt', { hasText: 'Hằng' }) }).click();
  await expect(page.locator('.mz-chat-header-title')).toHaveText('Hằng');

  // The approved task did not silently revert; the pending one did not
  // silently vanish or get auto-approved — both read back from the real
  // task table, not a stale in-memory snapshot.
  const reopenedFirstRow = page.locator('.mz-review-row').first();
  const reopenedSecondRow = page.locator('.mz-review-row').nth(1);
  await expect(reopenedFirstRow.getByText('Đã duyệt')).toBeVisible();
  await expect(reopenedFirstRow.getByRole('button', { name: 'Duyệt', exact: true })).toHaveCount(0);
  await expect(reopenedSecondRow.getByText('Chờ duyệt')).toBeVisible();
  await expect(reopenedSecondRow.getByRole('button', { name: 'Duyệt', exact: true })).toBeVisible();
});
