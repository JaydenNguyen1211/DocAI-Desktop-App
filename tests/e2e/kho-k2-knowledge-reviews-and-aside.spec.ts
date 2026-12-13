import { test, expect, type Page } from '@playwright/test';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';
import { loginAsSeedAccount } from './helpers/login';

/**
 * Round 16 of the gated UI-fidelity cycle — the last round (hard cap).
 * Closes the K2 content gap Round 15 disclosed but did not fix, and
 * Round 15 (Kathy)'s rescore widened from 2 elements to 4 after her own
 * independent re-read of the design source and the live app
 * (docs/TEST_RESULTS.md — Round 15 (Kathy) — rescore, item 14):
 *
 * 1. The "Hằng biết gì?" card's real 3-bullet narrative list (was degraded
 *    to a 1-line description + 2 tag badges).
 * 2. The full "Đánh giá" reviews card (was entirely absent).
 * 3. The aside's "Đổi trường được không?" section (was entirely absent).
 * 4. The aside's "Nhân viên cùng nhà phát triển" section (was entirely
 *    absent).
 *
 * Every string asserted below was confirmed verbatim against the design
 * source (`project/Mazentas - Kho nhân viên.dc.html`'s K2 frame) before
 * writing this test, same discipline Round 15's own new spec used.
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
  await page.locator('.mz-kho-card-name', { hasText: 'Hằng' }).click();
  await expect(page.locator('.mz-kho-detail-name', { hasText: 'Hằng' })).toBeVisible();
});

test.afterEach(async () => {
  await closeLaunchedApp(launched);
});

test('K2 detail for Hằng: "Hằng biết gì?" renders the real 3-bullet list, not the old 1-line description', async () => {
  const bullets = page.locator('.mz-kho-knowledge-bullet');
  await expect(bullets).toHaveCount(3);

  await expect(bullets.nth(0)).toContainText('Tài liệu dạy sẵn (42 tài liệu):');
  await expect(bullets.nth(0)).toContainText('Luật Thuế GTGT, Thông tư 80/2021');
  await expect(bullets.nth(1)).toContainText('Huấn luyện chuyên sâu:');
  await expect(bullets.nth(1)).toContainText('20.000 bảng kê');
  await expect(bullets.nth(2)).toContainText('Kiểm tra trước khi lên kho:');
  await expect(bullets.nth(2)).toContainText('92/100 bài thi nghiệp vụ');

  // The old degraded fallback (bare description + tag pair) is gone for
  // this package now that the real bullet list exists.
  await expect(page.locator('.mz-kho-detail-main')).not.toContainText('Bảng kê, tờ khai GTGT, đối chiếu MST.');
});

test('K2 detail for Hằng: full "Đánh giá" reviews card with both review rows', async () => {
  const reviewsCard = page.locator('.mz-kho-detail-main .mz-kho-detail-card', { has: page.locator('.mz-kho-review-header') });
  await expect(reviewsCard.locator('.mz-kho-review-header')).toContainText('4,8 trên 5 · 412 đánh giá');

  const rows = reviewsCard.locator('.mz-kho-review-row');
  await expect(rows).toHaveCount(2);

  await expect(rows.nth(0)).toContainText('Chị Mai');
  await expect(rows.nth(0)).toContainText('hộ kinh doanh');
  await expect(rows.nth(0)).toContainText('2 ngày trước');
  await expect(rows.nth(0)).toContainText('Lập bảng kê nhanh, còn chỉ ra hoá đơn thiếu MST mà mình bỏ sót.');

  await expect(rows.nth(1)).toContainText('Anh Tuấn');
  await expect(rows.nth(1)).toContainText('kế toán dịch vụ');
  await expect(rows.nth(1)).toContainText('1 tuần trước');
  await expect(rows.nth(1)).toContainText('Trích dẫn thông tư rất tiện. Mong có thêm mẫu quyết toán TNCN.');
});

test('K2 detail for Hằng: aside has "Đổi trường được không?" and "Nhân viên cùng nhà phát triển" sections', async () => {
  const headings = await page.locator('.mz-kho-detail-aside .mz-kho-aside-heading').allTextContents();
  expect(headings).toEqual(['Dữ liệu đi đâu', 'Đổi trường được không?', 'Nhân viên cùng nhà phát triển']);

  const fieldSwapCard = page.locator('.mz-kho-detail-aside .mz-kho-detail-card', { hasText: 'Claude · Sonnet' });
  await expect(fieldSwapCard).toContainText('Phần tài liệu dạy sẵn dùng được với mọi trường.');
  await expect(fieldSwapCard).toContainText('Claude · Sonnet');

  const relatedRows = page.locator('.mz-kho-related-row');
  await expect(relatedRows).toHaveCount(2);
  await expect(relatedRows.nth(0)).toContainText('Quang');
  await expect(relatedRows.nth(0)).toContainText('Quyết toán TNCN');
  await expect(relatedRows.nth(0)).toContainText('4,7');
  await expect(relatedRows.nth(1)).toContainText('Vy');
  await expect(relatedRows.nth(1)).toContainText('Hoá đơn điện tử');
  await expect(relatedRows.nth(1)).toContainText('4,6');
});

test('K2 detail for a package without the Hằng-only content: no bullet list, reviews card, or new aside sections', async () => {
  await page.getByRole('button', { name: 'Quay lại' }).click();
  await page.locator('.mz-kho-card-name', { hasText: 'Minh' }).click();
  await expect(page.locator('.mz-kho-detail-name', { hasText: 'Minh' })).toBeVisible();

  await expect(page.locator('.mz-kho-knowledge-bullet')).toHaveCount(0);
  await expect(page.locator('.mz-kho-review-row')).toHaveCount(0);
  await expect(page.locator('.mz-kho-related-row')).toHaveCount(0);

  const headings = await page.locator('.mz-kho-detail-aside .mz-kho-aside-heading').allTextContents();
  expect(headings).toEqual(['Dữ liệu đi đâu']);

  // Falls back to the pre-Round-16 description+tag rendering, unchanged.
  await expect(page.locator('.mz-kho-detail-main')).toContainText('Hợp đồng, công văn, biên bản.');
});
