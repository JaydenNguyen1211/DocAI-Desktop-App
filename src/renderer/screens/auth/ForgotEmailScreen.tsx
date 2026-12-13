import { useState, type ReactNode } from 'react';
import { AuthLayout } from './AuthLayout';
import { AuthField } from './AuthField';
import { isValidEmail } from './validation';
import { useAuthStore } from '../../store/auth-store';
import { t } from '../../locales';

/**
 * Design frame 1.7 — "Quên mật khẩu · nhập email" (EC-26). The request
 * always resolves the same way whether or not `email` has an account
 * (`AuthService.forgotPasswordRequest`'s own doc comment has the full
 * rationale) — this screen moves to the code step unconditionally on a
 * successful call, never branching on "email exists" vs. not.
 */
export function ForgotEmailScreen(): ReactNode {
  const setView = useAuthStore((s) => s.setView);

  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(): Promise<void> {
    setFieldError(null);
    if (!isValidEmail(email)) {
      setFieldError(t('auth.errors.invalidEmail'));
      return;
    }
    setBusy(true);
    await window.mazentas.auth.forgotPasswordRequest(email.trim());
    setBusy(false);
    // EC-26: neutral regardless of the Gateway's internal outcome — always
    // proceed to the code-entry step.
    setView('forgot-code', email.trim());
  }

  return (
    <AuthLayout>
      <h1>{t('auth.forgotEmail.heading')}</h1>
      <div className="sub">{t('auth.forgotEmail.sub')}</div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
      >
        <AuthField
          label={t('auth.fields.emailLabel')}
          type="email"
          value={email}
          onChange={setEmail}
          placeholder={t('auth.fields.emailPlaceholder')}
          autoComplete="username"
          error={fieldError ?? undefined}
        />
        <button type="submit" className="auth-submit" disabled={busy}>
          {busy ? t('auth.forgotEmail.submitting') : t('auth.forgotEmail.submit')}
        </button>
        <div className="auth-foot">
          {t('auth.forgotEmail.rememberHint')}{' '}
          <button type="button" className="auth-link" onClick={() => setView('login')}>
            {t('auth.forgotEmail.rememberAction')}
          </button>
        </div>
      </form>
    </AuthLayout>
  );
}
