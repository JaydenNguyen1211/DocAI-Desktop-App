import { t } from '../../locales';

/**
 * Round 12 fix (Kathy's Round 11 process recommendation: re-audit flat
 * items with byte-level rigor turned up this one unprompted, on Auth E1).
 * Every `GatewayAuthError` (`auth-client.ts`/`mock-auth-routes.ts`) already
 * carries a full, vetted, already-Vietnamese `message` — and for
 * `invalid_credentials` specifically, that message is *dynamic*: design
 * frame 1.4 shows the literal sentence "Email hoặc mật khẩu chưa đúng. Còn
 * 4 lần thử trước khi tạm khoá 15 phút." (confirmed byte-for-byte against
 * `DocAI UI v4 - Electron.dc.html`), and `mock-auth-routes.ts` computes that
 * exact remaining-attempts count per login attempt. The old version of this
 * function unconditionally preferred a parallel *static* translation in
 * `vi.json`'s `auth.errors.*` whenever one existed for the code — which
 * existed for `invalid_credentials`, so the dynamic attempt-count sentence
 * was silently discarded every single time, never once reaching the screen
 * despite the design calling for it. The same static-override bug also
 * collapsed `account_locked`'s two context-specific server messages ("Tài
 * khoản tạm khoá 15 phút do nhập sai nhiều lần." on first lockout vs. "Đã
 * khoá 15 phút, vui lòng thử lại sau." on a login attempt against an
 * already-locked account) into always showing the second one.
 *
 * Fix: trust the server's own message directly for every code it mints.
 * `unknown` is the one exception kept — its `message` can be an arbitrary
 * raw JS exception string (see `ipc/auth.ts`'s `toIpcError()`), not a vetted
 * Gateway-authored sentence, so it alone still falls back to `vi.json`'s
 * generic "Có lỗi xảy ra."
 *
 * Confirmed non-breaking against every existing auth/settings e2e spec:
 * `tests/e2e/auth-login-signup.spec.ts`/`ec-23-change-password.spec.ts` only
 * assert a `toContainText` substring of the sentence's *first* part (which
 * is unchanged), not the full string; `tests/unit/auth-service.spec.ts`
 * asserts error `code`, never `message`.
 */
export function authErrorMessage(error: { code: string; message: string }): string {
  if (error.code === 'unknown') return t('auth.errors.unknown');
  return error.message;
}
