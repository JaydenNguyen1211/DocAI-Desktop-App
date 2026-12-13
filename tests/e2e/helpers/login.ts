import type { Page } from '@playwright/test';

/**
 * Shared login step for Phase 3 e2e specs — every one of them needs to be
 * authenticated before reaching the chat/team/Kho screens, same seeded
 * account Phase 2's specs already use (`mock-auth-routes.ts`'s
 * `sep@congty.vn` / `12345678`). Factored out as a new helper file (not an
 * edit to `launch-app.ts`) per the "new test files only" rule.
 */
export async function loginAsSeedAccount(page: Page): Promise<void> {
  await page.getByLabel('Email').fill('sep@congty.vn');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('12345678');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
}
