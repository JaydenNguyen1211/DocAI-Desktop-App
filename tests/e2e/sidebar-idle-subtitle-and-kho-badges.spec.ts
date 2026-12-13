import { test, expect, type Page } from '@playwright/test';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';
import { loginAsSeedAccount } from './helpers/login';

/**
 * Round 12 (Peter) — Kathy's Round 11 rescore (docs/TEST_RESULTS.md) found
 * two concrete, previously-uncaught fidelity gaps on top of carried-forward
 * "nothing to fix" audits:
 *
 * 1. Sidebar's idle-DM subtitle (Chat mode) showed a generic "Rảnh"
 *    placeholder for every idle DM — design frame E5 shows "Sẵn sàng" only
 *    for Mazen's own DM (52 occurrences in the design source, always paired
 *    with "Mazen · Phó nhóm") and each hired staff's own job role otherwise
 *    (e.g. "Kế toán thuế VN", confirmed directly in the design markup for
 *    Hằng's own package).
 * 2. Kho K1's 6 category-filter chips rendered as plain text pills — the
 *    design's own `.cat span` badge (36×36, colored per category, holding
 *    an inline SVG) was missing entirely.
 *
 * New file, not an edit to any existing spec, per this project's "new test
 * files only" rule — `tests/e2e/team-kho.spec.ts`/`tests/e2e/sidebar-*`
 * (none currently exists under that second name) are untouched.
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

test("Sidebar Chat mode: Mazen's idle DM reads \"Sẵn sàng\", not a generic placeholder", async () => {
  // Chat mode is the default sidebar mode on first render — no extra click
  // needed, matching `workspace-store.ts`'s initial `sidebarMode: 'chat'`.
  const mazenRow = page.locator('.mz-chl', { has: page.locator('.mz-chl-tt', { hasText: 'Mazen' }) });
  await expect(mazenRow.locator('.mz-chl-ss')).toHaveText('Sẵn sàng');
});

test('Sidebar Chat mode: a freshly-installed, idle staff DM falls back to their own job role, not "Rảnh"', async () => {
  await page.locator('.mz-seg button', { hasText: 'Đội' }).click();
  await page.locator('.mz-sidebar-explore-kho').click();
  await expect(page.getByRole('heading', { name: 'Kho nhân viên' })).toBeVisible();

  await page.locator('.mz-kho-card-name', { hasText: 'Hằng' }).click();
  await page.getByRole('button', { name: 'Cài vào đội' }).click();
  await page.locator('.mz-kho-dlg').getByRole('button', { name: 'Cài', exact: true }).click();
  await page.locator('.mz-toast').getByRole('button', { name: /^Nhắn/ }).click();

  // Back to Chat mode to read the freshly-installed DM's own idle subtitle
  // — no message has been sent in this channel yet, so it's still idle.
  await page.locator('.mz-seg button', { hasText: 'Chat' }).click();
  const hangRow = page.locator('.mz-chl', { has: page.locator('.mz-chl-tt', { hasText: 'Hằng' }) });
  await expect(hangRow.locator('.mz-chl-ss')).toHaveText('Kế toán thuế VN');
  await expect(hangRow.locator('.mz-chl-ss')).not.toHaveText('Rảnh');
});

test('Kho K1: all 6 category chips carry a colored icon badge, and "Tất cả" still clears the filter', async () => {
  await page.locator('.mz-seg button', { hasText: 'Đội' }).click();
  await page.locator('.mz-sidebar-explore-kho').click();
  await expect(page.getByRole('heading', { name: 'Kho nhân viên' })).toBeVisible();

  const chips = page.locator('.mz-kho-category');
  await expect(chips).toHaveCount(7); // "Tất cả" + 6 real categories.

  // Every one of the 6 real category chips (everything but "Tất cả") now
  // renders the design's colored badge span, not a text-only pill.
  const realChips = chips.filter({ hasNot: page.getByText('Tất cả', { exact: true }) });
  await expect(realChips).toHaveCount(6);
  const badgeCount = await realChips.locator('.mz-kho-category-badge').count();
  expect(badgeCount).toBe(6);

  // Filtering still works, and "Tất cả" still clears it.
  await page.locator('.mz-kho-category', { hasText: 'Kế toán' }).click();
  await expect(page.locator('.mz-kho-card-name', { hasText: 'Minh' })).toHaveCount(0);
  await page.locator('.mz-kho-category', { hasText: 'Tất cả' }).click();
  await expect(page.locator('.mz-kho-card-name', { hasText: 'Minh' })).toBeVisible();
});
