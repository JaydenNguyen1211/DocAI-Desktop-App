import { test, expect, type Page } from '@playwright/test';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';
import { loginAsSeedAccount } from './helpers/login';

/**
 * TC-FLOW-016/017 (docs/test-plan/TEST_CASES.md) — mandatory UI rules
 * (SPEC.md §6): a suggestion chip only appends to the composer, never
 * auto-sends, and every AI message's avatar always carries an explicit "AI"
 * label, never just the boss's own avatar shape. Scoped to the chat
 * composer's own `@`-mention suggestion chips here — the file-attach button
 * opening an editor tab is explicitly deferred to Phase 5 (no editor exists
 * yet), asserted below only as "present but disabled," not exercised.
 */
let launched: LaunchedApp;
let page: Page;

test.beforeEach(async () => {
  launched = await launchApp();
  page = await launched.app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await loginAsSeedAccount(page);
  await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();
  await page.locator('.mz-chl', { hasText: 'Cả đội' }).click();
  await expect(page.locator('.mz-chat-header-title')).toHaveText('Cả đội');
});

test.afterEach(async () => {
  await closeLaunchedApp(launched);
});

test('the file-attach button is reserved but disabled (deferred to Phase 5)', async () => {
  await expect(page.getByRole('button', { name: 'Đính kèm' })).toBeDisabled();
});

test('"@" mention suggestion chip only appends to the composer, never auto-sends', async () => {
  const composer = page.getByPlaceholder('Nhắn cả đội, gõ @ để gọi một người…');
  await composer.fill('@Ma');

  const suggestion = page.locator('.mz-mention-suggest button', { hasText: 'Mazen' });
  await expect(suggestion).toBeVisible();
  await suggestion.click();

  await expect(composer).toHaveValue('@Mazen ');
  // Mandatory rule: clicking the suggestion must not have sent anything —
  // no message bubble should exist yet.
  await expect(page.locator('.mz-bub')).toHaveCount(0);

  await composer.fill('@Mazen giúp em việc này');
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();
  await expect(page.locator('.mz-bub').first()).toContainText('@Mazen giúp em việc này');
});

test('AI replies are always labeled "AI"; the boss\'s own message never is', async () => {
  await page.getByPlaceholder('Nhắn cả đội, gõ @ để gọi một người…').fill('@Mazen giúp em xem báo cáo');
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();

  // Boss's own bubble (right-aligned, `.mz-cm-me`) must not carry the AI badge.
  await expect(page.locator('.mz-cm-me .mz-avatar-ai-badge')).toHaveCount(0);

  // Mazen's synthesized reply must carry the explicit "AI" badge.
  const reply = page.locator('.mz-cm:not(.mz-cm-me)').last();
  await expect(reply.locator('.mz-avatar-ai-badge')).toHaveText('AI');
});
