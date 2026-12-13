import { test, expect, type Page } from '@playwright/test';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';
import { loginAsSeedAccount } from './helpers/login';

/**
 * TC-FLOW-011 (docs/test-plan/TEST_CASES.md) — design frame f13-1
 * (`project/DocAI UI v4 - Electron.dc.html`), re-confirmed Round 10 against
 * Kathy's Round 9 rescore of this exact screen: the "Yêu cầu sửa" prefill
 * sentence is the design's own literal `"{name} ơi, sửa lại {file}: "` —
 * addressed to the assignee by name, not the app-invented "Sếp muốn sửa lại
 * việc…" framing `tests/e2e/review-card.spec.ts`'s own (pre-existing,
 * untouched-by-this-round) last test still locks in.
 *
 * New file per the project's "never edit an existing test file" rule — this
 * one specifically supersedes that single assertion's intent rather than
 * editing it; it is Gwen's call (per CLAUDE.md's narrow "correcting a
 * genuinely wrong test" exception), not this round's, whether
 * `review-card.spec.ts`'s own regex gets corrected to match.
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

test('"Yêu cầu sửa" prefills the design\'s literal "{name} ơi, sửa lại {file}: " sentence, addressed to the assignee by name', async () => {
  await page.getByPlaceholder('Nhắn Hằng…').fill('Làm bảng kê GTGT tháng này giúp em');
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();

  const reviewRow = page.locator('.mz-review-row').first();
  await expect(reviewRow.getByRole('button', { name: 'Yêu cầu sửa' })).toBeVisible({ timeout: 10_000 });
  const fileNameInRow = await reviewRow.locator('.mz-review-file-name').textContent();
  expect(fileNameInRow).toBeTruthy();

  await reviewRow.getByRole('button', { name: 'Yêu cầu sửa' }).click();
  await expect(page.locator('.mz-chat-header-title')).toHaveText('Hằng');

  // The design's exact literal frame (`project/DocAI UI v4 -
  // Electron.dc.html`'s f13-1: "Minh ơi, sửa lại <b>CongVan_GiaiTrinh.docx</b>:
  // "), with the trailing colon+space the cursor sits after — "Hằng" is this
  // DM's own assignee, matching `.mz-chat-header-title` above.
  await expect(page.getByPlaceholder('Nhắn Hằng…')).toHaveValue(`Hằng ơi, sửa lại ${fileNameInRow as string}: `);
});

test('the composer ctx chip shows the file-type icon badge for a real touched file', async () => {
  await page.getByPlaceholder('Nhắn Hằng…').fill('Làm bảng kê GTGT tháng này giúp em');
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();

  const reviewRow = page.locator('.mz-review-row').first();
  await expect(reviewRow.getByRole('button', { name: 'Yêu cầu sửa' })).toBeVisible({ timeout: 10_000 });
  await reviewRow.getByRole('button', { name: 'Yêu cầu sửa' }).click();

  const icon = page.locator('.mz-composer-ctx .mz-composer-ctx-icon');
  await expect(icon).toBeVisible();
  // The Excel request's own file extension maps to the "X" letter, same map
  // `ReviewCard`'s own file-chip row already renders for the same file —
  // confirmed structurally against that row's own icon, not a hardcoded
  // literal in case the generated file ever gets a different extension.
  const rowIconLetter = await reviewRow.locator('.mz-review-file-icon').textContent();
  await expect(icon).toHaveText(rowIconLetter as string);
});

test('the "Mở từ \'Yêu cầu sửa\'" banner renders as the first item in the thread', async () => {
  await page.getByPlaceholder('Nhắn Hằng…').fill('Làm bảng kê GTGT tháng này giúp em');
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();

  const reviewRow = page.locator('.mz-review-row').first();
  await expect(reviewRow.getByRole('button', { name: 'Yêu cầu sửa' })).toBeVisible({ timeout: 10_000 });
  await reviewRow.getByRole('button', { name: 'Yêu cầu sửa' }).click();

  const firstThreadItem = page.locator('.mz-msgs > *').first();
  await expect(firstThreadItem).toHaveClass(/mz-sysline/);
  await expect(firstThreadItem).toContainText('Mở từ "Yêu cầu sửa"');
});
