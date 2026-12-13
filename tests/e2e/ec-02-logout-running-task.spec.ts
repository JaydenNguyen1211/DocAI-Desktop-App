import { test, expect, type Page } from '@playwright/test';
import { eq } from 'drizzle-orm';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';
import { loginAsSeedAccount } from './helpers/login';
import { openDatabase } from '../../src/main/db/client';
import { task } from '../../src/db/schema';

/**
 * EC-02 (docs/test-plan/TEST_CASES.md, SPEC.md §9, design frame 12.2),
 * "Đăng xuất khi việc đang chạy" — closed this round by Peter
 * (`TaskService.countActive()` + `LogoutConfirmDialog`'s real
 * `waitThenLogout()` path; see docs/IMPLEMENTATION_PLAN.md's gated-cycle
 * Round 2 notes). No existing e2e spec touched this flow before this file
 * (confirmed by grepping `tests/e2e/` for "logoutConfirm"/"countActive"
 * before writing it) — net-new coverage, not an edit to anything.
 *
 * There is no in-app way to make a real `task` row reach `running` status
 * without a live LLM/AgentRuntime round-trip (out of scope for an e2e check
 * of this one dialog's branching). Instead this opens the exact same sqlite
 * file `launchApp()` already pointed the running app at — `MAZENTAS_DB_PATH`
 * — directly from the test process via `openDatabase()` (the same helper
 * `tests/unit/*.spec.ts` uses, WAL mode, safe for a second concurrent
 * connection) to insert/mutate a `task` row the running app's own
 * `TaskService.countActive()` then reads back for real.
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

function insertRunningTask(dbPath: string, id: string): void {
  const opened = openDatabase(dbPath);
  opened.db
    .insert(task)
    .values({ id, parentTaskId: null, assigneeStaffId: null, status: 'running', stepIndex: 0, costMicro: 0, createdAt: Date.now() })
    .run();
  opened.sqlite.close();
}

function markTaskDone(dbPath: string, id: string): void {
  const opened = openDatabase(dbPath);
  opened.db.update(task).set({ status: 'done' }).where(eq(task.id, id)).run();
  opened.sqlite.close();
}

test('"Dừng và đăng xuất" logs out immediately even with a task still running', async () => {
  insertRunningTask(launched.dbPath, 'ec02-stop-task');

  await page.getByRole('button', { name: 'Cài đặt' }).click();
  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Còn 1 việc đang chạy · dừng không?' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Dừng và đăng xuất' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Không dừng, đợi xong' })).toBeVisible();

  await dialog.getByRole('button', { name: 'Dừng và đăng xuất' }).click();
  await expect(page.getByRole('heading', { name: 'Đăng nhập' })).toBeVisible();
});

test('"Không dừng, đợi xong" stays signed in and waits for the task to finish before logging out', async () => {
  insertRunningTask(launched.dbPath, 'ec02-wait-task');

  await page.getByRole('button', { name: 'Cài đặt' }).click();
  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();

  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Không dừng, đợi xong' }).click();

  // Still signed in — waiting copy shown, no logout yet.
  await expect(dialog.getByText('Đang đợi 1 việc xong rồi mới đăng xuất.', { exact: false })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).not.toBeVisible();

  // Simulate the task finishing; the dialog polls every 2s.
  markTaskDone(launched.dbPath, 'ec02-wait-task');
  await expect(page.getByRole('heading', { name: 'Đăng nhập' })).toBeVisible({ timeout: 10_000 });
});
