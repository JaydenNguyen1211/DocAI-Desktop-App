import { useState, type ReactNode } from 'react';
import { AuthLayout } from './AuthLayout';
import { AuthField } from './AuthField';
import { authErrorMessage } from './error-message';
import { isValidEmail, isValidPassword } from './validation';
import { useAuthStore } from '../../store/auth-store';
import { t } from '../../locales';

/** Design frames 1.2 (happy path) and 1.5 (email already registered). */
export function SignupScreen(): ReactNode {
  const setView = useAuthStore((s) => s.setView);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(): Promise<void> {
    setFieldError(null);
    setAlert(null);
    if (name.trim().length === 0) {
      setFieldError(t('auth.errors.nameRequired'));
      return;
    }
    if (!isValidEmail(email)) {
      setFieldError(t('auth.errors.invalidEmail'));
      return;
    }
    if (!isValidPassword(password)) {
      setFieldError(t('auth.errors.passwordTooShort'));
      return;
    }
    setBusy(true);
    const result = await window.mazentas.auth.signup(email.trim(), password, name.trim());
    setBusy(false);
    if (!result.ok) {
      setAlert(authErrorMessage(result.error));
      return;
    }
    setView('activate', result.data.email);
  }

  return (
    <AuthLayout>
      <h1>{t('auth.signup.heading')}</h1>
      <div className="sub">{t('auth.signup.sub')}</div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
      >
        <AuthField
          label={t('auth.signup.nameLabel')}
          value={name}
          onChange={setName}
          placeholder={t('auth.signup.namePlaceholder')}
          autoComplete="name"
        />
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
          placeholder={t('auth.fields.passwordPlaceholder')}
          autoComplete="new-password"
          error={fieldError ?? undefined}
        />
        {alert ? <div className="auth-alert">{alert}</div> : null}
        <button type="submit" className="auth-submit" disabled={busy}>
          {busy ? t('auth.signup.submitting') : t('auth.signup.submit')}
        </button>
        <div className="auth-foot">
          {t('auth.signup.switchHint')}{' '}
          <button type="button" className="auth-link" onClick={() => setView('login')}>
            {t('auth.signup.switchAction')}
          </button>
        </div>
      </form>
    </AuthLayout>
  );
}
