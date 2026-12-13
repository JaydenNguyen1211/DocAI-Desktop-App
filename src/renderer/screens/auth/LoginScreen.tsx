import { useState, type ReactNode } from 'react';
import { AuthLayout } from './AuthLayout';
import { AuthField } from './AuthField';
import { authErrorMessage } from './error-message';
import { isValidEmail } from './validation';
import { useAuthStore } from '../../store/auth-store';
import { t } from '../../locales';

/** Design frames 1.1 (happy path) and 1.4 (wrong email/password, with the
 * remaining-attempts count and lockout copy the mock Gateway's
 * `mock-auth-routes.ts` actually computes). */
export function LoginScreen(): ReactNode {
  const setView = useAuthStore((s) => s.setView);
  const setSession = useAuthStore((s) => s.setSession);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(): Promise<void> {
    setFieldError(null);
    setAlert(null);
    if (!isValidEmail(email)) {
      setFieldError(t('auth.errors.invalidEmail'));
      return;
    }
    if (password.length === 0) {
      setFieldError(t('auth.errors.passwordTooShort'));
      return;
    }
    setBusy(true);
    const result = await window.mazentas.auth.login(email.trim(), password);
    setBusy(false);
    if (!result.ok) {
      setAlert(authErrorMessage(result.error));
      return;
    }
    setSession(result.data);
  }

  return (
    <AuthLayout>
      <h1>{t('auth.login.heading')}</h1>
      <div className="sub">{t('auth.login.sub')}</div>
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
        />
        <AuthField
          label={t('auth.fields.passwordLabel')}
          type="password"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
          error={fieldError ?? undefined}
        />
        {alert ? <div className="auth-alert">{alert}</div> : null}
        <button type="submit" className="auth-submit" disabled={busy}>
          {busy ? t('auth.login.submitting') : t('auth.login.submit')}
        </button>
        <div className="auth-foot">
          <button type="button" className="auth-link" onClick={() => setView('forgot-email')}>
            {t('auth.login.forgotLink')}
          </button>
        </div>
        <div className="auth-foot">
          {t('auth.login.switchHint')}{' '}
          <button type="button" className="auth-link" onClick={() => setView('signup')}>
            {t('auth.login.switchAction')}
          </button>
        </div>
      </form>
    </AuthLayout>
  );
}
