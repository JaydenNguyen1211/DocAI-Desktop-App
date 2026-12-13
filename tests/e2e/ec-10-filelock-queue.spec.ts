import { test, expect, type Page } from '@playwright/test';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';
import { loginAsSeedAccount } from './helpers/login';

/**
 * TC-EC-10 (docs/test-plan/TEST_CASES.md) — "Hai nhân viên cùng một file":
 * SPEC.md §3's TaskQueue/FileLock must serialize them, never corrupt or
 * deadlock. Phase 4 has no attach-picker yet (TC-FLOW-005 deferral,
 * `agents/deputy.ts`'s own doc comment on `resolveExistingFileTarget`), so
 * this drives contention the one way the real chat UI can: one team message
 * that `@mentions` two installed staff and names a file an *earlier*
 * message already created — `deputy.ts` resolves the same existing file id
 * for both children of that single message, and `AgentRuntime` enqueues
 * both nearly simultaneously, which is exactly the contention case.
 */
let launched: LaunchedApp;
let page: Page;

test.beforeEach(async () => {
  launched = await launchApp();
  page = await launched.app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await loginAsSeedAccount(page);
  await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();

  async function install(name: string): Promise<void> {
    await page.locator('.mz-seg button', { hasText: 'Đội' }).click();
    await page.locator('.mz-sidebar-explore-kho').click();
    await page.locator('.mz-kho-card-name', { hasText: name }).click();
    await page.getByRole('button', { name: 'Cài vào đội' }).click();
    await page.locator('.mz-kho-dlg').getByRole('button', { name: 'Cài', exact: true }).click();
    await page.locator('.mz-toast').getByRole('button', { name: /^Nhắn/ }).click();
    await expect(page.locator('.mz-chat-header-title')).toHaveText(name);
  }
  await install('Hằng');
  await install('Minh');

  await page.locator('.mz-chl', { hasText: 'Cả đội' }).click();
  await expect(page.locator('.mz-chat-header-title')).toHaveText('Cả đội');
});

test.afterEach(async () => {
  await closeLaunchedApp(launched);
});

test('two staff assigned the same file in one message are serialized, not corrupted or deadlocked', async () => {
  const composer = page.getByPlaceholder('Nhắn cả đội, gõ @ để gọi một người…');
  const sendButton = page.getByRole('button', { name: 'Gửi', exact: true });

  // Message 1 — creates the file the contention test needs to already
  // exist. Whatever exact name Mazen's mock derives for it is read back
  // from the UI rather than assumed, so this test never depends on the
  // mock's own slugging algorithm. The mention is placed *after* the first
  // few words, and those first few words are deliberately plain ASCII
  // ("Lap bang thu chi…", no diacritics) — `deriveFileName` (mock-llm-
  // routes.ts) slugs its filename from exactly those first three words, and
  // `deputy.ts`'s own `FILE_TOKEN_RE` (`[\w-]+\.ext`) only matches ASCII
  // word characters, so message 2 below can re-embed that exact filename
  // token and still have it recognized as the same existing file.
  await composer.fill('Lap bang thu chi thang nay @Hằng');
  await sendButton.click();

  const firstCard = page.locator('.mz-review-card').first();
  await expect(firstCard.locator('.mz-review-row')).toHaveCount(1, { timeout: 10_000 });
  const fileName = (await firstCard.locator('.mz-review-row-title').first().textContent())?.trim();
  expect(fileName).toBeTruthy();

  // Message 2 — both Hằng and Minh, naming that same file. One plan, two
  // children, both resolving to the same existing file id.
  await composer.fill(`@Hằng và @Minh cùng xử lý ${fileName} giúp em`);
  await sendButton.click();

  const secondCard = page.locator('.mz-review-card').nth(1);
  await expect(secondCard.locator('.mz-review-row')).toHaveCount(2, { timeout: 10_000 });

  const rows = secondCard.locator('.mz-review-row');
  for (let i = 0; i < 2; i++) {
    await expect(rows.nth(i).locator('.mz-review-row-title')).toHaveText(fileName!);
    await expect(rows.nth(i).getByText('Chờ duyệt')).toBeVisible();
  }

  // Both are independently approvable — no shared-file corruption left
  // either row stuck or blocked on the other.
  await rows.nth(0).getByRole('button', { name: 'Duyệt', exact: true }).click();
  await expect(rows.nth(0).getByText('Đã duyệt')).toBeVisible();
  await rows.nth(1).getByRole('button', { name: 'Duyệt', exact: true }).click();
  await expect(rows.nth(1).getByText('Đã duyệt')).toBeVisible();
});
