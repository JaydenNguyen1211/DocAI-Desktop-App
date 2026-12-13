import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AuthLayout } from './AuthLayout';
import { AuthField } from './AuthField';
import { authErrorMessage } from './error-message';
import { isValidCode } from './validation';
import { useAuthStore } from '../../store/auth-store';
import { t } from '../../locales';

/** Resend cooldown shown in design frame 1.8 ("Gửi lại sau 0:48") — purely
 * a renderer-side countdown (docs/IMPLEMENTATION_PLAN.md Phase 2 section:
 * the mock Gateway doesn't rate-limit this endpoint itself, EC-25 is about
 * the UI showing a countdown, not server-side throttling). */
const RESEND_COOLDOWN_SECONDS = 60;

function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Design frame 1.8 — "Quên mật khẩu · nhập mã" (EC-25). */
export function ForgotCodeScreen(): ReactNode {
  const pendingEmail = useAuthStore((s) => s.pendingEmail);
  const setView = useAuthStore((s) => s.setView);
  const setVerifiedResetCode = useAuthStore((s) => s.setVerifiedResetCode);

  const [code, setCode] = useState('');
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(RESEND_COOLDOWN_SECONDS);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    timerRef.current = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  async function submit(): Promise<void> {
    setAlert(null);
    if (!pendingEmail) return;
    if (!isValidCode(code)) {
      setAlert(t('auth.errors.codeRequired'));
      return;
    }
    setBusy(true);
    const result = await window.mazentas.auth.forgotPasswordVerify(pendingEmail, code.trim());
    setBusy(false);
    if (!result.ok) {
      setAlert(authErrorMessage(result.error));
      return;
    }
    setVerifiedResetCode(code.trim());
    setView('forgot-reset', pendingEmail);
  }

  async function resend(): Promise<void> {
    if (!pendingEmail || secondsLeft > 0) return;
    await window.mazentas.auth.forgotPasswordRequest(pendingEmail);
    setSecondsLeft(RESEND_COOLDOWN_SECONDS);
  }

  return (
    <AuthLayout>
      <h1>{t('auth.forgotCode.heading')}</h1>
      <div className="sub">
        {pendingEmail ? `Nếu ${pendingEmail} có tài khoản, mã 6 số đã được gửi tới đó. Mã hiệu lực 10 phút.` : null}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
      >
        <AuthField
          label={t('auth.forgotCode.codeLabel')}
          value={code}
          onChange={setCode}
          inputClassName="auth-code-input"
          maxLength={6}
          autoComplete="one-time-code"
        />
        {alert ? <div className="auth-alert">{alert}</div> : null}
        <button type="submit" className="auth-submit" disabled={busy}>
          {busy ? t('auth.forgotCode.submitting') : t('auth.forgotCode.submit')}
        </button>
        <div className="auth-foot">
          {t('auth.forgotCode.resendHint')}{' '}
          {secondsLeft > 0 ? (
            <span>
              {t('auth.forgotCode.resendCountdownPrefix')}
              {formatCountdown(secondsLeft)}
            </span>
          ) : (
            <button type="button" className="auth-link" onClick={() => void resend()}>
              {t('auth.forgotCode.resendAction')}
            </button>
          )}
        </div>
      </form>
    </AuthLayout>
  );
}
