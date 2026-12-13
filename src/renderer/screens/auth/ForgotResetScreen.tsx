import { useState, type ReactNode } from 'react';
import { AuthLayout } from './AuthLayout';
import { AuthField } from './AuthField';
import { authErrorMessage } from './error-message';
import { isValidPassword } from './validation';
import { useAuthStore } from '../../store/auth-store';
import { t } from '../../locales';

/** Design frame 1.9 — "Quên mật khẩu · đặt mật khẩu mới". On success, the
 * design's own note says "xong về 1.1" (back to login) — this screen does
 * not auto-log-in with the new password, matching that. */
export function ForgotResetScreen(): ReactNode {
  const pendingEmail = useAuthStore((s) => s.pendingEmail);
  const verifiedResetCode = useAuthStore((s) => s.verifiedResetCode);
  const setView = useAuthStore((s) => s.setView);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(): Promise<void> {
    setFieldError(null);
    setAlert(null);
    if (!isValidPassword(newPassword)) {
      setFieldError(t('auth.errors.passwordTooShort'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setFieldError(t('auth.errors.passwordMismatch'));
      return;
    }
    if (!pendingEmail || !verifiedResetCode) return;
    setBusy(true);
    // `verifiedResetCode` is the same 6-digit code `ForgotCodeScreen`'s
    // `forgotPasswordVerify` call already confirmed — the mock Gateway's
    // `/auth/forgot-password/reset` re-checks `pending.verified` server-side
    // too, so this isn't "trust the renderer", just avoiding asking the
    // boss to re-type a code he already entered once.
    const result = await window.mazentas.auth.forgotPasswordReset(pendingEmail, verifiedResetCode, newPassword);
    setBusy(false);
    if (!result.ok) {
      setAlert(authErrorMessage(result.error));
      return;
    }
    setView('login');
  }

  return (
    <AuthLayout>
      <h1>{t('auth.forgotReset.heading')}</h1>
      <div className="sub">{t('auth.forgotReset.sub')}</div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
      >
        <AuthField
          label={t('auth.forgotReset.newPasswordLabel')}
          type="password"
          value={newPassword}
          onChange={setNewPassword}
          autoComplete="new-password"
          error={fieldError ?? undefined}
        />
        <AuthField
          label={t('auth.forgotReset.confirmPasswordLabel')}
          type="password"
          value={confirmPassword}
          onChange={setConfirmPassword}
          autoComplete="new-password"
        />
        <div style={{ fontSize: 11.5, color: 'var(--text-500)', lineHeight: 1.45 }}>{t('auth.forgotReset.hint')}</div>
        {alert ? <div className="auth-alert">{alert}</div> : null}
        <button type="submit" className="auth-submit" disabled={busy}>
          {busy ? t('auth.forgotReset.submitting') : t('auth.forgotReset.submit')}
        </button>
      </form>
    </AuthLayout>
  );
}
