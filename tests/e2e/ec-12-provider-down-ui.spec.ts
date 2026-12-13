import { test, expect, type Page } from '@playwright/test';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';
import { loginAsSeedAccount } from './helpers/login';
import { openDatabase } from '../../src/main/db/client';
import { message, staff } from '../../src/db/schema';
import { TeamService, MAZEN_STAFF_ID } from '../../src/main/services/team-service';

/**
 * EC-12 ("Hãng của nhân viên lỗi," docs/test-plan/TEST_CASES.md,
 * docs/IMPLEMENTATION_PLAN.md's gated-cycle Round 3) — the real two-choice
 * UI card ("Đợi {provider} chạy lại" / "Tạm đổi hãng khác"), end to end.
 * `tests/unit/ec-12-provider-down.spec.ts` (Peter, Round 3) already proves
 * `AgentRuntime`/`TeamService.switchToBackupProvider()` directly; this file
 * is net-new coverage of the thing that wasn't exercised anywhere yet — the
 * actual rendered card and the two buttons' click behavior in `ChatScreen`.
 *
 * There is no real way to make the mock Gateway emit a `provider_down`
 * error through the live `/llm/stream` route without a code change
 * (`mock-llm-routes.ts`'s own `simulate_error` field is a documented
 * test-only hook, but nothing in `deputy.ts`/`staff.ts`/`client.ts` ever
 * sets it on a real request today — confirmed by grepping `src/` before
 * writing this file). So, same technique `tests/e2e/ec-02-logout-running
 * -task.spec.ts` already established for a different edge case, this opens
 * the exact same sqlite file `launchApp()` pointed the running app at
 * (`MAZENTAS_DB_PATH`) directly from the test process, after logging in,
 * to insert the `choice` message row `AgentRuntime.handleBossMessage` would
 * have posted — this tests the UI's own rendering/click behavior against a
 * real message row the real app reads back, not a mocked component prop.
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

function insertProviderDownChoice(
  dbPath: string,
  channelId: string,
  opts: { id: string; staffId: string; provider: string; hasBackupProvider: boolean; text: string },
): void {
  const opened = openDatabase(dbPath);
  opened.db
    .insert(message)
    .values({
      id: opts.id,
      channelId,
      author: 'system',
      kind: 'choice',
      bodyJson: JSON.stringify({
        choiceKind: 'provider_down',
        text: opts.text,
        staffId: opts.staffId,
        provider: opts.provider,
        hasBackupProvider: opts.hasBackupProvider,
      }),
      createdAt: Date.now(),
    })
    .run();
  opened.sqlite.close();
}

test('Mazen provider-down card offers both choices ("Đợi CL chạy lại" and "Tạm đổi hãng khác"), and "Đợi" just hides the actions without changing anything', async () => {
  const opened = openDatabase(launched.dbPath);
  const teamChannelId = new TeamService(opened.db).getTeamChannelId();
  opened.sqlite.close();

  insertProviderDownChoice(launched.dbPath, teamChannelId, {
    id: 'ec12-ui-wait',
    staffId: MAZEN_STAFF_ID,
    provider: 'CL',
    hasBackupProvider: true,
    text: 'Mazen tạm dừng do lỗi kết nối.',
  });

  await page.locator('.mz-chl', { hasText: 'Cả đội' }).click();

  await expect(page.getByRole('button', { name: 'Đợi CL chạy lại' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tạm đổi hãng khác' })).toBeVisible();

  await page.getByRole('button', { name: 'Đợi CL chạy lại' }).click();

  // Resolved: both action buttons gone, replaced by the waiting note; no
  // provider switch happened (confirmed below from the real DB row, not
  // just the UI's own claim).
  await expect(page.getByRole('button', { name: 'Đợi CL chạy lại' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Tạm đổi hãng khác' })).toHaveCount(0);
  await expect(page.getByText('Đang đợi CL chạy lại.')).toBeVisible();

  const reopened = openDatabase(launched.dbPath);
  const mazenRow = new TeamService(reopened.db).getById(MAZEN_STAFF_ID);
  reopened.sqlite.close();
  expect(mazenRow?.provider).toBe('CL');
});

test('"Tạm đổi hãng khác" actually switches Mazen\'s provider and posts a system confirmation — never automatic', async () => {
  const opened = openDatabase(launched.dbPath);
  const teamChannelId = new TeamService(opened.db).getTeamChannelId();
  opened.sqlite.close();

  insertProviderDownChoice(launched.dbPath, teamChannelId, {
    id: 'ec12-ui-switch',
    staffId: MAZEN_STAFF_ID,
    provider: 'CL',
    hasBackupProvider: true,
    text: 'Mazen tạm dừng do lỗi kết nối.',
  });

  await page.locator('.mz-chl', { hasText: 'Cả đội' }).click();
  await expect(page.getByRole('button', { name: 'Tạm đổi hãng khác' })).toBeVisible();

  // Never switched before the boss explicitly clicks — confirmed from the
  // real row, before the click.
  const before = openDatabase(launched.dbPath);
  expect(new TeamService(before.db).getById(MAZEN_STAFF_ID)?.provider).toBe('CL');
  before.sqlite.close();

  await page.getByRole('button', { name: 'Tạm đổi hãng khác' }).click();

  await expect(page.locator('.mz-sysline', { hasText: 'Đã chuyển Mazen sang hãng khác (OA · Sol) tạm thời.' })).toBeVisible();

  const after = openDatabase(launched.dbPath);
  const mazenRow = new TeamService(after.db).getById(MAZEN_STAFF_ID);
  after.sqlite.close();
  expect(mazenRow?.provider).toBe('OA');
  expect(mazenRow?.tier).toBe('Sol');
});

test('an ordinary staff with no declared backup provider never shows "Tạm đổi hãng khác" — "Không bao giờ tự đổi"', async () => {
  const opened = openDatabase(launched.dbPath);
  const THU_STAFF_ID = 'ec12-ui-thu';
  opened.db
    .insert(staff)
    .values({
      id: THU_STAFF_ID,
      displayName: 'Thu UI',
      role: 'Kế toán thuế',
      isDeputy: false,
      provider: 'CL',
      tier: 'Sonnet',
      monthlyLimitMicro: 5_000_000,
      status: 'active',
    })
    .run();
  const teamService = new TeamService(opened.db);
  const dmChannelId = teamService.getOrCreateDmChannel(THU_STAFF_ID);
  opened.sqlite.close();

  insertProviderDownChoice(launched.dbPath, dmChannelId, {
    id: 'ec12-ui-no-backup',
    staffId: THU_STAFF_ID,
    provider: 'CL',
    hasBackupProvider: false,
    text: 'Thu UI tạm dừng do lỗi kết nối.',
  });

  // Send a trivial team message first so the sidebar's own `refreshToken`
  // bumps and its roster re-fetch picks up the staff row inserted above
  // (the sidebar only re-fetches on that bump, not on a timer — see
  // `WorkspaceScreen.tsx`'s own doc comment on `refreshToken`).
  await page.locator('.mz-chl', { hasText: 'Cả đội' }).click();
  await page.getByPlaceholder('Nhắn cả đội, gõ @ để gọi một người…').fill('xin chào');
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();

  await page.locator('.mz-seg button', { hasText: 'Đội' }).click();
  await page.locator('.mz-chl', { hasText: 'Thu UI' }).click();

  await expect(page.getByRole('button', { name: 'Đợi CL chạy lại' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tạm đổi hãng khác' })).toHaveCount(0);
});
