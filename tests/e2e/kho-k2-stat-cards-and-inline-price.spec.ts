import { test, expect, type Page } from '@playwright/test';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';
import { loginAsSeedAccount } from './helpers/login';

/**
 * Round 15 of the gated UI-fidelity cycle (docs/TEST_RESULTS.md — Round 14
 * (Kathy)'s rescore, item 14's K2 stat-card structural gap). Design source
 * `Mazentas - Kho nhân viên.dc.html`'s K2 frame: a 4-card stat row
 * (`Đánh giá`/`Lượt cài`/`Cập nhật`/`Điểm kiểm tra`) with the package price
 * rendered as inline text next to the "Cài vào đội" button, never as its
 * own 5th card. No prior e2e spec asserted this live at the DOM level
 * (Round 14 (Gwen)'s report flagged the gap: only unit-level
 * `formatVndFromUsdMicro` coverage existed for the Kho price string).
 *
 * Also covers Round 14 (Kathy)'s incidental rating-comma finding
 * (`formatRating`): the design's own K1/K2 rating figures use a comma
 * decimal separator ("4,8"), never a period.
 */
let launched: LaunchedApp;
let page: Page;

test.beforeEach(async () => {
  launched = await launchApp();
  page = await launched.app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await loginAsSeedAccount(page);
  await page.locator('.mz-seg button', { hasText: 'Đội' }).click();
  await page.locator('.mz-sidebar-explore-kho').click();
  await expect(page.getByRole('heading', { name: 'Kho nhân viên' })).toBeVisible();
});

test.afterEach(async () => {
  await closeLaunchedApp(launched);
});

test('K1 catalog card footer: VND price with "đ" suffix, comma-decimal rating, never a "$" figure', async () => {
  const hangCard = page.locator('.mz-kho-card', { hasText: 'Hằng' });
  await expect(hangCard.locator('.mz-kho-card-price')).toHaveText('99.000đ');
  await expect(hangCard.locator('.mz-kho-card-footer')).toContainText('4,8');
  await expect(hangCard.locator('.mz-kho-card-footer')).not.toContainText('4.8');
  await expect(hangCard.locator('.mz-kho-card-footer')).not.toContainText('$');

  const minhCard = page.locator('.mz-kho-card', { hasText: 'Minh' });
  await expect(minhCard.locator('.mz-kho-card-price')).toHaveText('Miễn phí');
});

test('K2 detail: exactly 4 stat cards (Đánh giá/Lượt cài/Cập nhật/Điểm kiểm tra), no standalone price card', async () => {
  await page.locator('.mz-kho-card-name', { hasText: 'Hằng' }).click();
  await expect(page.locator('.mz-kho-detail-name', { hasText: 'Hằng' })).toBeVisible();

  const statCards = page.locator('.mz-kho-detail-stats .mz-kho-stat-card');
  await expect(statCards).toHaveCount(4);

  const labels = await statCards.locator('.mz-kho-stat-label').allTextContents();
  expect(labels).toEqual(['Đánh giá', 'Lượt cài', 'Cập nhật', 'Điểm kiểm tra']);

  // "Đánh giá" card: star + comma-decimal rating + review count, matching
  // the design's own "★ 4,8 · 412" literal (verified against the saved
  // design source before this round's fix).
  await expect(statCards.nth(0).locator('.mz-kho-stat')).toHaveText('★ 4,8 · 412');
  await expect(statCards.nth(1).locator('.mz-kho-stat')).toHaveText('3.200');
  await expect(statCards.nth(2).locator('.mz-kho-stat')).toHaveText('28/11/2026');
  await expect(statCards.nth(3).locator('.mz-kho-stat')).toHaveText('92/100');

  // No label anywhere in the stat row reads "Miễn phí" — the old,
  // self-contradicting hardcoded price-card heading Kathy's Round 14
  // rescore flagged (a "Miễn phí" label sitting on top of a real,
  // non-zero price value) is gone, not just relabeled.
  //
  // Gwen's Round 15 fix: `expect(locator).not.toContainText(str)` requires
  // the locator to resolve to exactly one element (Playwright strict mode)
  // — against a 4-element locator it throws "strict mode violation" rather
  // than checking each element, which is a test-authoring bug, not an app
  // defect (the 4 exact-text assertions above already prove none of the
  // 4 cards' real text is "Miễn phí"). `allTextContents()` + a plain JS
  // check is the correct multi-element-safe equivalent.
  const statTexts = await statCards.allTextContents();
  expect(statTexts.some((text) => text.includes('Miễn phí'))).toBe(false);
});

test('K2 detail: price moved to inline text next to the install button, not a card', async () => {
  await page.locator('.mz-kho-card-name', { hasText: 'Hằng' }).click();

  const priceInline = page.locator('.mz-kho-detail-price-inline');
  await expect(priceInline).toContainText('Bộ chuyên môn 99.000đ/tháng');
  await expect(priceInline).toContainText('lương $2 đọc · $10 viết / 1 triệu token');

  // Sits in the same column as the install button, not inside the stat row.
  await expect(page.locator('.mz-kho-detail-install-col').getByRole('button', { name: 'Cài vào đội' })).toBeVisible();
  await expect(page.locator('.mz-kho-detail-stats')).not.toContainText('99.000đ');
});

test('K2 detail for a free package: install-column text reads "Miễn phí", no "Bộ chuyên môn" fee line', async () => {
  await page.locator('.mz-kho-card-name', { hasText: 'Minh' }).click();
  await expect(page.locator('.mz-kho-detail-name', { hasText: 'Minh' })).toBeVisible();

  const priceInline = page.locator('.mz-kho-detail-price-inline');
  await expect(priceInline).toHaveText('Miễn phí');
  await expect(priceInline).not.toContainText('Bộ chuyên môn');
});
