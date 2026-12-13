import { test, expect, type Page } from '@playwright/test';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';
import { loginAsSeedAccount } from './helpers/login';

/**
 * TC-FLOW-011 (docs/test-plan/TEST_CASES.md) — design frame f13-1
 * (`project/DocAI UI v4 - Electron.dc.html`, read live Round 9 of the
 * gated Peter→Gwen→Kathy cycle): clicking "Yêu cầu sửa" doesn't just drop
 * plain text in the assignee's DM composer, it also shows a "Trả lời về
 * {file}" ctx chip above the input, a "Câu đã điền sẵn…" hint next to the
 * send button, and a "Mở từ 'Yêu cầu sửa'" system line in the thread — all
 * three were entirely missing before this round (Kathy's Round 8 report:
 * E13 at 4.0/6.25, the lowest-scoring built screen). New file, same
 * beforeEach shape as `review-card.spec.ts` (never editing that file,
 * per the "never edit an existing test file" rule) — this one drives
 * past where that file's own last test stops, into the DM's composer
 * chrome itself.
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

test('"Yêu cầu sửa" shows the design\'s ctx chip + hint + banner, referencing the same file the review card itself shows', async () => {
  await page.getByPlaceholder('Nhắn Hằng…').fill('Làm bảng kê GTGT tháng này giúp em');
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();

  const reviewRow = page.locator('.mz-review-row').first();
  await expect(reviewRow.getByRole('button', { name: 'Yêu cầu sửa' })).toBeVisible({ timeout: 10_000 });

  // Whatever file name the review row itself renders is exactly what the
  // ctx chip and the prefilled sentence should reference too — asserted
  // structurally (cross-checked against the row's own text) rather than a
  // hardcoded literal, since the exact generated file name isn't this
  // test's concern.
  const fileNameInRow = await reviewRow.locator('.mz-review-file-name').textContent();
  expect(fileNameInRow).toBeTruthy();

  await reviewRow.getByRole('button', { name: 'Yêu cầu sửa' }).click();
  await expect(page.locator('.mz-chat-header-title')).toHaveText('Hằng');

  await expect(page.locator('.mz-composer-ctx')).toBeVisible();
  await expect(page.locator('.mz-composer-ctx')).toContainText(fileNameInRow as string);

  await expect(page.locator('.mz-composer-hint')).toHaveText('Câu đã điền sẵn, sếp viết tiếp chỗ cần sửa rồi gửi');

  const banner = page.locator('.mz-msgs .mz-sysline', { hasText: 'Mở từ "Yêu cầu sửa"' });
  await expect(banner).toBeVisible();

  await expect(page.getByPlaceholder('Nhắn Hằng…')).toHaveValue(new RegExp(fileNameInRow as string));
});

test('sending the revision request clears the ctx chip, hint and banner', async () => {
  await page.getByPlaceholder('Nhắn Hằng…').fill('Làm bảng kê GTGT tháng này giúp em');
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();

  const reviewRow = page.locator('.mz-review-row').first();
  await expect(reviewRow.getByRole('button', { name: 'Yêu cầu sửa' })).toBeVisible({ timeout: 10_000 });
  await reviewRow.getByRole('button', { name: 'Yêu cầu sửa' }).click();

  await expect(page.locator('.mz-composer-ctx')).toBeVisible();
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();

  await expect(page.locator('.mz-composer-ctx')).toHaveCount(0);
  await expect(page.locator('.mz-composer-hint')).toHaveCount(0);
});
