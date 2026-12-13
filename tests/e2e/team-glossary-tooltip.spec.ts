import { test, expect, type Page } from '@playwright/test';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';
import { loginAsSeedAccount } from './helpers/login';

/**
 * TC-FLOW-013 (docs/test-plan/TEST_CASES.md) — Đội S6 "Bảng dịch khái niệm":
 * every workplace-jargon term shown in the staff profile panel (frame S3)
 * carries a "Thật ra là gì?" tooltip trigger, and the popover only appears
 * on click (design frame S6's own rule: "Cột giữa chỉ xuất hiện khi người
 * dùng bấm... không nằm trên nút hay tiêu đề" — never shown inline).
 *
 * `tests/e2e/team-kho.spec.ts` (TC-FLOW-012/013's originally-named file)
 * covers the K1→K2→K3 install flow but never actually exercises
 * `GlossaryTooltip`/`StaffProfilePanel` — this is a genuine coverage gap
 * found by Gwen (Round 4), filled as a new sibling file per the hard "new
 * test files only" rule rather than editing `team-kho.spec.ts`.
 */
let launched: LaunchedApp;
let page: Page;

test.beforeEach(async () => {
  launched = await launchApp();
  page = await launched.app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await loginAsSeedAccount(page);
  await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();

  // Install "Hằng" (has both a teacherName and a monthly limit set on
  // install, per KhoService — richer profile panel than the always-seeded
  // Mazen, who has neither) and land in her DM via the install toast.
  await page.locator('.mz-seg button', { hasText: 'Đội' }).click();
  await page.locator('.mz-sidebar-explore-kho').click();
  await page.locator('.mz-kho-card-name', { hasText: 'Hằng' }).click();
  await page.getByRole('button', { name: 'Cài vào đội' }).click();
  await page.locator('.mz-kho-dlg').getByRole('button', { name: 'Cài', exact: true }).click();
  await page.locator('.mz-toast').getByRole('button', { name: /^Nhắn/ }).click();
  await expect(page.locator('.mz-profile-panel')).toBeVisible();
});

test.afterEach(async () => {
  await closeLaunchedApp(launched);
});

test('every jargon row in the staff profile panel has a "Thật ra là gì?" tooltip trigger', async () => {
  const panel = page.locator('.mz-profile-panel');
  // Design S3's 4 jargon rows this profile renders for an installed Kho
  // staff with a teacher + a monthly limit: Trường, Thầy chuyên môn, Lương,
  // Hạn mức — plus the Sổ tay heading. None left unexplained.
  const triggers = panel.getByRole('button', { name: 'Thật ra là gì?' });
  await expect(triggers).toHaveCount(5);
});

test('tooltip popover is closed by default and only appears after clicking the trigger, never inline', async () => {
  const panel = page.locator('.mz-profile-panel');
  const popover = panel.locator('.mz-glossary-popover');
  await expect(popover).toHaveCount(0);

  const firstTrigger = panel.getByRole('button', { name: 'Thật ra là gì?' }).first();
  await firstTrigger.click();
  await expect(panel.locator('.mz-glossary-popover')).toHaveCount(1);
});

test('"Trường" tooltip shows the real term and its technical meaning, matching vi.json\'s glossary table', async () => {
  const panel = page.locator('.mz-profile-panel');
  const row = panel.locator('.mz-profile-row', { hasText: 'Trường' }).first();
  await row.getByRole('button', { name: 'Thật ra là gì?' }).click();

  const popover = row.locator('.mz-glossary-popover');
  await expect(popover).toContainText('Nhà cung cấp mô hình');
  await expect(popover).toContainText('Claude, OpenAI, DeepSeek, GLM, Grok');
});

test('clicking the trigger again closes the popover (toggle, not a second popover stacking)', async () => {
  const panel = page.locator('.mz-profile-panel');
  const firstTrigger = panel.getByRole('button', { name: 'Thật ra là gì?' }).first();

  await firstTrigger.click();
  await expect(panel.locator('.mz-glossary-popover')).toHaveCount(1);

  await firstTrigger.click();
  await expect(panel.locator('.mz-glossary-popover')).toHaveCount(0);
});
