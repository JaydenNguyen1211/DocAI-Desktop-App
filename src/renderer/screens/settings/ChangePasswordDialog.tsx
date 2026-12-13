import { useState, type ReactNode } from 'react';
import { AuthField } from '../auth/AuthField';
import { authErrorMessage } from '../auth/error-message';
import { isValidPassword } from '../auth/validation';
import { t } from '../../locales';

export interface ChangePasswordDialogProps {
  onClose: () => void;
  /** Lets the boss jump to the forgot-password flow if he can't remember
   * the current password at all (design 12.3's "Quên mật khẩu hiện tại?"
   * link, pointing at frame 1.7). */
  onForgotPassword: () => void;
}

/**
 * Design frame 12.3 — "Đổi mật khẩu khi đã đăng nhập" (EC-23: always
 * requires the current password). `AuthService.changePassword` re-checks
 * the old password in the main process too — this dialog's own client-side
 * check is a UX nicety, not the actual security boundary.
 */
export function ChangePasswordDialog({ onClose, onForgotPassword }: ChangePasswordDialogProps): ReactNode {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(): Promise<void> {
    setFieldError(null);
    setAlert(null);
    if (currentPassword.length === 0) {
      setFieldError(t('auth.errors.wrong_old_password'));
      return;
    }
    if (!isValidPassword(newPassword)) {
      setFieldError(t('auth.errors.passwordTooShort'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setFieldError(t('auth.errors.passwordMismatch'));
      return;
    }
    setBusy(true);
    const result = await window.mazentas.auth.changePassword(currentPassword, newPassword);
    setBusy(false);
    if (!result.ok) {
      setAlert(authErrorMessage(result.error));
      return;
    }
    onClose();
  }

  return (
    <div className="settings-scrim" role="dialog" aria-modal="true">
      <div className="settings-dlg">
        <h4>{t('settings.changePassword.title')}</h4>
        <AuthField
          label={t('settings.changePassword.currentLabel')}
          type="password"
          value={currentPassword}
          onChange={setCurrentPassword}
          autoComplete="current-password"
          error={fieldError ?? undefined}
        />
        <AuthField
          label={t('settings.changePassword.newLabel')}
          type="password"
          value={newPassword}
          onChange={setNewPassword}
          autoComplete="new-password"
        />
        <AuthField
          label={t('settings.changePassword.confirmLabel')}
          type="password"
          value={confirmPassword}
          onChange={setConfirmPassword}
          autoComplete="new-password"
        />
        {alert ? <div className="auth-alert">{alert}</div> : null}
        <div style={{ fontSize: 11.5, color: 'var(--text-500)', lineHeight: 1.45 }}>
          {t('settings.changePassword.hint')}{' '}
          <button type="button" className="auth-link" onClick={onForgotPassword}>
            {t('settings.changePassword.forgotLink')}
          </button>
        </div>
        <div className="settings-dlg-actions">
          <button type="button" className="settings-btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="button" className="auth-submit" style={{ padding: '0 16px' }} disabled={busy} onClick={() => void save()}>
            {busy ? t('settings.changePassword.saving') : t('settings.changePassword.save')}
          </button>
        </div>
      </div>
    </div>
  );
}
