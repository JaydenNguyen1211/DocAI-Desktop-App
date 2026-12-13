import { test, expect, type Page } from '@playwright/test';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';

/**
 * TC-FLOW-010 (docs/test-plan/TEST_CASES.md) — design frame 12.1: every
 * field's copy comes from `vi.json`, and the privacy toggles actually
 * persist (round-trip through `SettingsService`/the `setting` table, not
 * just local component state).
 */
let launched: LaunchedApp;
let page: Page;

test.beforeEach(async () => {
  launched = await launchApp();
  page = await launched.app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await page.getByLabel('Email').fill('sep@congty.vn');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('12345678');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();
  await page.getByRole('button', { name: 'Cài đặt' }).click();
});

test.afterEach(async () => {
  await closeLaunchedApp(launched);
});

test('every E12 12.1 card renders with vi.json copy: tài khoản, ngôn ngữ, thư mục, quyền riêng tư, đăng xuất', async () => {
  await expect(page.getByText('Tài khoản', { exact: true })).toBeVisible();
  await expect(page.getByText('Nguyễn Huy')).toBeVisible();
  await expect(page.getByText('sep@congty.vn').first()).toBeVisible();

  await expect(page.getByText('Ngôn ngữ', { exact: true })).toBeVisible();
  await expect(page.getByText('Tiếng Việt')).toBeVisible();

  await expect(page.getByText('Thư mục làm việc mặc định')).toBeVisible();
  await expect(page.getByText('Chưa chọn thư mục')).toBeVisible();

  await expect(page.getByText('Quyền riêng tư & dữ liệu')).toBeVisible();
  await expect(page.getByText('Lưu lịch sử chat trên máy này')).toBeVisible();
  await expect(page.getByText('Gửi báo lỗi ẩn danh')).toBeVisible();

  await expect(page.getByText('Đăng xuất', { exact: true }).first()).toBeVisible();
});

test('privacy toggles persist across closing and reopening Settings', async () => {
  const historyToggle = page.getByRole('switch').first();
  await historyToggle.click(); // saveChatHistory: true -> false

  await page.getByRole('button', { name: 'Huỷ' }).click();
  await page.getByRole('button', { name: 'Cài đặt' }).click();

  await expect(page.getByRole('switch').first()).toHaveAttribute('aria-checked', 'false');
});
