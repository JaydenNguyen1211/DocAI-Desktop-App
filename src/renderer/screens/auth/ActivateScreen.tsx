import { useState, type ReactNode } from 'react';
import { AuthLayout } from './AuthLayout';
import { AuthField } from './AuthField';
import { authErrorMessage } from './error-message';
import { isValidCode } from './validation';
import { useAuthStore } from '../../store/auth-store';
import { t } from '../../locales';

/** Design frames 1.3 (happy path, with the "Mazen có sẵn" notice) and 1.6
 * (code wrong/expired). */
export function ActivateScreen(): ReactNode {
  const pendingEmail = useAuthStore((s) => s.pendingEmail);
  const setSession = useAuthStore((s) => s.setSession);

  const [code, setCode] = useState('');
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resent, setResent] = useState(false);

  async function submit(): Promise<void> {
    setAlert(null);
    if (!pendingEmail) return;
    if (!isValidCode(code)) {
      setAlert(t('auth.errors.codeRequired'));
      return;
    }
    setBusy(true);
    const result = await window.mazentas.auth.activate(pendingEmail, code.trim());
    setBusy(false);
    if (!result.ok) {
      setAlert(authErrorMessage(result.error));
      return;
    }
    setSession(result.data);
  }

  async function resend(): Promise<void> {
    if (!pendingEmail) return;
    const result = await window.mazentas.auth.resendActivation(pendingEmail);
    if (result.ok) setResent(true);
  }

  return (
    <AuthLayout>
      <h1>{t('auth.activate.heading')}</h1>
      <div className="sub">{t('auth.activate.sub')}</div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
      >
        <AuthField
          label={t('auth.activate.codeLabel')}
          value={code}
          onChange={setCode}
          inputClassName="auth-code-input"
          maxLength={6}
          autoComplete="one-time-code"
        />
        {alert ? <div className="auth-alert">{alert}</div> : null}
        <div className="auth-notice">
          <div>
            <b>Mazen · Phó nhóm</b> — {t('auth.activate.mazenNotice')}
          </div>
          <div>{t('auth.activate.mazenHint')}</div>
        </div>
        <button type="submit" className="auth-submit" disabled={busy}>
          {busy ? t('auth.activate.submitting') : t('auth.activate.submit')}
        </button>
        <div className="auth-foot">
          {t('auth.activate.resendHint')}{' '}
          <button type="button" className="auth-link" onClick={() => void resend()}>
            {t('auth.activate.resendAction')}
          </button>
          {resent ? <span> · {t('auth.activate.resendSentHint')}</span> : null}
        </div>
      </form>
    </AuthLayout>
  );
}
