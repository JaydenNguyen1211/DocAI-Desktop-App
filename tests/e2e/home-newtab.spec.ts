import { test, expect, type Page } from '@playwright/test';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';
import { loginAsSeedAccount } from './helpers/login';

/**
 * TC-FLOW-004 (docs/test-plan/TEST_CASES.md) — design frames E2/E3: the home
 * screen's starter chips only prefill the composer (mandatory UI rule,
 * SPEC.md §6: chips never auto-send), and sending turns into the "Cả đội"
 * team-channel conversation.
 *
 * Corrected again this round (gated UI-fidelity cycle, Round 5), under
 * Gwen's own narrow "correct a genuinely wrong existing test" exception —
 * not a new file. Round 5 (Peter) changed `home.composerPlaceholder` in
 * `vi.json` from "Nhắn cả đội, gõ @ để gọi một người…" to the design's
 * literal "Nhắn yêu cầu…" (confirmed live in `src/renderer/locales/vi.json`
 * and `HomeScreen.tsx` reading that exact key); this is Home's own composer
 * (not the Team-channel composer `chat.composerPlaceholderTeam`, which is
 * untouched and still reads the old string), so the selector below is
 * updated to match. Independently verified the other 6 files Peter named as
 * containing the same old literal string (`chat-attach.spec.ts`,
 * `ec-09-11-mention-fallback.spec.ts`, `ec-10-filelock-queue.spec.ts`,
 * `ec-12-provider-down-ui.spec.ts`, `ec-17-already-in-team.spec.ts`,
 * `review-card.spec.ts`) all click into the "Cả đội" team channel first and
 * so are reading `chat.composerPlaceholderTeam`, a separate untouched key —
 * they need no change.
 *
 * Previously corrected (gated UI-fidelity cycle, Round 2), under the same
 * exception — not a new file, per the coordinator's explicit instruction
 * for that case:
 * Peter's gap #2 fix (docs/IMPLEMENTATION_PLAN.md's Round 2 notes) replaced
 * Home's 3 old starter chips with the design's verbatim 3 ("Tóm tắt hợp đồng
 * dài"/"Hoá đơn → bảng kê Excel"/"Dịch tài liệu Anh–Việt") and removed the
 * "Khám phá Kho nhân viên" chip entirely — the design's own hero markup
 * never had a Kho-explore chip (confirmed by Peter's grep, not re-disputed
 * here). The old test 1 below used the now-renamed first chip's old text;
 * fixed to one of the 3 real chips. The old test 2 asserted a capability
 * ("Khám phá Kho" reachable from Home) that is now correctly gone, not a
 * stale string — rather than rewriting it to assert something Home never
 * claims to do, it is removed outright. The equivalent behavior (clicking
 * the Đội sidebar's own "Khám phá Kho" button opens the Kho screen) is
 * already fully exercised, every run, by `tests/e2e/team-kho.spec.ts`'s own
 * `beforeEach` (switches to Đội mode, clicks `.mz-sidebar-explore-kho`,
 * asserts the "Kho nhân viên" heading) — so no new file is needed to cover
 * it; adding one would just duplicate existing coverage.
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

test('starter chip prefills the composer without sending; Gửi then opens the team channel', async () => {
  const composer = page.getByPlaceholder('Nhắn yêu cầu…');
  await expect(composer).toHaveValue('');

  await page.getByRole('button', { name: 'Tóm tắt hợp đồng dài' }).click();
  await expect(composer).toHaveValue(/Tóm tắt hợp đồng dài/);

  // Mandatory UI rule: the chip must not have sent anything by itself — the
  // home heading (and composer) must still be showing, not a chat screen.
  await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();

  await page.getByRole('button', { name: 'Gửi', exact: true }).click();

  // Now in the "Cả đội" team channel, with the boss's own message visible.
  await expect(page.locator('.mz-chat-header-title')).toHaveText('Cả đội');
  await expect(page.locator('.mz-bub').first()).toContainText('Tóm tắt hợp đồng dài');
});
