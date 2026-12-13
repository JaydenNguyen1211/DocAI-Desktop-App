import { test, expect, type Page } from '@playwright/test';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';
import { loginAsSeedAccount } from './helpers/login';

/**
 * TC-FLOW-006 (docs/test-plan/TEST_CASES.md) — design frame E5's 3-mode
 * sidebar switch (Chat/Thư mục/Đội). Per
 * docs/IMPLEMENTATION_PLAN.md's Phase 3 design-fidelity notes, switching
 * modes only changes the left rail's own list — the main pane keeps
 * whatever it was already showing.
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

test('switching sidebar mode changes the rail content but never the main pane', async () => {
  // Chat mode (default): channel/DM rail.
  await expect(page.locator('.mz-side-lbl', { hasText: 'Kênh' })).toBeVisible();
  await expect(page.locator('.mz-side-lbl', { hasText: 'Tin nhắn riêng' })).toBeVisible();

  // Đội mode: staff roster + "Khám phá Kho".
  await page.locator('.mz-seg button', { hasText: 'Đội' }).click();
  await expect(page.locator('.mz-sidebar-explore-kho')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();

  // Thư mục mode: Gwen's Phase 5 (restarted) Round 1 official run — this
  // assertion is stale *again*, for the third time on this exact test (see
  // docs/TEST_RESULTS.md's "Phase 5 (restarted) — Round 1 (Gwen)" section
  // for the full history: Phase 1-4 placeholder → discarded Round 1-2's
  // `FolderTree` → reverted back to the placeholder → now this restart's
  // real, genoffice-engine-backed `FolderTree`, which is genuinely in place
  // this time and not getting discarded again). `FolderTree.tsx` never
  // renders `.mz-sidebar-placeholder-title` — with no working folder chosen
  // (this test's own fixture never seeds `settings.defaultFolder`), it shows
  // its own real empty state (`.mz-ft-empty-title`, "Chưa chọn thư mục").
  // Confirmed by reading `FolderTree.tsx`/`ipc/folder.ts` directly (a `null`
  // `defaultFolder` is `ok:true, data:null`, not an error) and by
  // reproducing the stale failure first, not guessed. Narrow, deliberate
  // exception to "new files only" for a genuinely wrong/stale existing
  // assertion, per Gwen's own standing rule — same exception already used
  // twice before on this exact line.
  await page.locator('.mz-seg button', { hasText: 'Thư mục' }).click();
  await expect(page.locator('.mz-ft-empty-title')).toBeVisible();
  await expect(page.getByText('Chưa chọn thư mục')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();

  // Back to Chat mode.
  await page.locator('.mz-seg button', { hasText: 'Chat' }).click();
  await expect(page.locator('.mz-side-lbl', { hasText: 'Kênh' })).toBeVisible();
});
