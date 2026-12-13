import { test, expect, type Page } from '@playwright/test';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';
import { loginAsSeedAccount } from './helpers/login';

/**
 * TC-FLOW-007 (docs/test-plan/TEST_CASES.md) + SPEC.md §12 row 4's own
 * "Xong khi: Giao một việc Excel, nhận kết quả vào khay duyệt" — through
 * the real UI, not the fast unit-level companion in
 * `tests/unit/agent-runtime.spec.ts`. Installs Hằng (kế toán thuế, same
 * seeded Kho package `tests/e2e/team-kho.spec.ts` already installs), asks
 * her for an Excel bảng kê, and drives the resulting review card's two
 * buttons (design frame E7: "Hai nút duy nhất trên kết quả" — Duyệt /
 * Yêu cầu sửa).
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
  // K1→K3 flow `tests/e2e/team-kho.spec.ts` already proves end to end.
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

test('a DM Excel request runs end to end and lands a review card with a live "Chờ duyệt" tag', async () => {
  await page.getByPlaceholder('Nhắn Hằng…').fill('Làm bảng kê GTGT tháng này giúp em');
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();

  const reviewCard = page.locator('.mz-review-card');
  await expect(reviewCard).toBeVisible({ timeout: 10_000 });
  await expect(reviewCard.locator('.mz-review-row')).toHaveCount(1);
  await expect(reviewCard.getByText('Chờ duyệt')).toBeVisible();
  await expect(reviewCard.getByRole('button', { name: 'Duyệt', exact: true })).toBeVisible();
  await expect(reviewCard.getByRole('button', { name: 'Yêu cầu sửa' })).toBeVisible();
});

test('"Duyệt" approves the task — the tag flips live and both buttons disappear', async () => {
  await page.getByPlaceholder('Nhắn Hằng…').fill('Làm bảng kê GTGT tháng này giúp em');
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();

  const reviewRow = page.locator('.mz-review-row').first();
  await expect(reviewRow.getByRole('button', { name: 'Duyệt', exact: true })).toBeVisible({ timeout: 10_000 });
  await reviewRow.getByRole('button', { name: 'Duyệt', exact: true }).click();

  await expect(reviewRow.getByText('Đã duyệt')).toBeVisible();
  await expect(reviewRow.getByRole('button', { name: 'Duyệt', exact: true })).toHaveCount(0);
  await expect(reviewRow.getByRole('button', { name: 'Yêu cầu sửa' })).toHaveCount(0);
});

test('"Yêu cầu sửa" from the team channel navigates to the assignee\'s own DM with the request pre-filled', async () => {
  await page.locator('.mz-chl', { hasText: 'Cả đội' }).click();
  await expect(page.locator('.mz-chat-header-title')).toHaveText('Cả đội');

  await page.getByPlaceholder('Nhắn cả đội, gõ @ để gọi một người…').fill('@Hằng làm bảng kê GTGT tháng này giúp em');
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();

  const reviewRow = page.locator('.mz-review-row').first();
  await expect(reviewRow.getByRole('button', { name: 'Yêu cầu sửa' })).toBeVisible({ timeout: 10_000 });
  await reviewRow.getByRole('button', { name: 'Yêu cầu sửa' }).click();

  await expect(page.locator('.mz-chat-header-title')).toHaveText('Hằng');
  // Corrected by Gwen, Round 10 (CLAUDE.md's narrow "correcting a genuinely
  // wrong test" exception): this assertion used to match
  // `/Sếp muốn sửa lại việc/`, an app-invented phrase independently confirmed
  // (by Gwen, reading `project/DocAI UI v4 - Electron.dc.html` directly —
  // `grep`-equivalent found 0 occurrences of "muốn sửa" anywhere in the
  // design) to have zero matches in the design, across every frame, at any
  // point. The design's own literal copy (frame f13-1 and a second,
  // independent Excel-request frame, both read directly: `"{name} ơi, sửa
  // lại {file}: "`) addresses the assignee by name instead; Peter's Round 10
  // fix (`docs/TEST_RESULTS.md`'s Round 10 (Peter) section) corrected the
  // app to match. This was a wrong test, not a regression to work around.
  await expect(page.getByPlaceholder('Nhắn Hằng…')).toHaveValue(/ơi, sửa lại/);
});
