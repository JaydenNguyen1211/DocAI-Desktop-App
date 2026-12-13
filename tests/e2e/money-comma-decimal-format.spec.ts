import { test, expect, type Page } from '@playwright/test';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';
import { loginAsSeedAccount } from './helpers/login';

/**
 * Round 13 of the gated UI-fidelity cycle. Found by grepping every
 * `$[0-9]+[.,][0-9]+` occurrence across all 3 relevant design sources
 * (`project/DocAI UI v4 - Electron.dc.html`, `project/Mazentas - Đội nhân
 * viên AI.dc.html`): 24+ instances, zero exceptions, every one uses a comma
 * as the decimal separator ("$0,37", "$1,32"), never a period. `ReviewCard
 * .tsx`'s task-cost column and `StaffProfilePanel.tsx`'s "Lương" row both
 * used to build their dollar strings straight off `Number.prototype
 * .toFixed(2)`, which always produces a period — silently wrong for any
 * non-whole dollar figure, not previously flagged by name in any prior
 * round's report. Fixed by routing both through the new shared
 * `src/shared/format-money.ts` helpers; this file is the live, DOM-level
 * proof the fix actually reaches the screen, not just a unit-level check of
 * the helper in isolation.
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

test('ReviewCard\'s "Chi phí" column uses the design\'s comma decimal separator, never a period', async () => {
  // Same install+ask flow as tests/e2e/review-card.spec.ts (Hằng, CL/Sonnet).
  await page.locator('.mz-seg button', { hasText: 'Đội' }).click();
  await page.locator('.mz-sidebar-explore-kho').click();
  await page.locator('.mz-kho-card-name', { hasText: 'Hằng' }).click();
  await page.getByRole('button', { name: 'Cài vào đội' }).click();
  await page.locator('.mz-kho-dlg').getByRole('button', { name: 'Cài', exact: true }).click();
  await page.locator('.mz-toast').getByRole('button', { name: /^Nhắn/ }).click();
  await expect(page.locator('.mz-chat-header-title')).toHaveText('Hằng');

  await page.getByPlaceholder('Nhắn Hằng…').fill('Làm bảng kê GTGT tháng này giúp em');
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();

  const costCell = page.locator('.mz-review-card .mz-review-row-cost').first();
  await expect(costCell).toBeVisible({ timeout: 10_000 });
  const costText = await costCell.textContent();
  // The real cost comes from estimateTokensForText/calculateCostMicro, which
  // never happens to land on a whole dollar for this request — so this is a
  // genuine comma-vs-period check, not a coincidentally-whole number that
  // would pass either way.
  expect(costText).toMatch(/^~\$\d+,\d{2}$/);
  expect(costText).not.toContain('.');
});

test('StaffProfilePanel\'s "Lương" row for a non-whole per-million price (DS/Flash) matches the design\'s comma figures exactly', async () => {
  // Install "Quang" (Quyết toán TNCN, DS/Flash — $0,30 đọc · $1,20 viết
  // /1tr token per src/shared/prices.ts, confirmed character-for-character
  // against project/Mazentas - Đội nhân viên AI.dc.html's own "Miễn phí ·
  // lương $0,30 đọc · $1,20 viết /1tr token" line). Both figures are
  // non-whole dollars, so this is a real test of the comma-decimal path,
  // unlike Hằng's CL/Sonnet $2/$10 round numbers which pass even with the
  // old, buggy period-based formatter.
  await page.locator('.mz-seg button', { hasText: 'Đội' }).click();
  await page.locator('.mz-sidebar-explore-kho').click();
  await page.locator('.mz-kho-card-name', { hasText: 'Quang' }).click();
  await page.getByRole('button', { name: 'Cài vào đội' }).click();
  await page.locator('.mz-kho-dlg').getByRole('button', { name: 'Cài', exact: true }).click();
  await page.locator('.mz-toast').getByRole('button', { name: /^Nhắn/ }).click();

  const panel = page.locator('.mz-profile-panel');
  await expect(panel).toBeVisible();
  const salaryRow = panel.locator('.mz-profile-row', { hasText: 'Lương' });
  await expect(salaryRow.locator('.mz-mono')).toHaveText('$0,30 đọc · $1,20 viết');
  await expect(salaryRow).toContainText('/ 1tr token');
  const salaryText = await salaryRow.textContent();
  expect(salaryText).not.toContain('.');
});
