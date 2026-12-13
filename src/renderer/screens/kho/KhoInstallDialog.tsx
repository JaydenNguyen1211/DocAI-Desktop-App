import { useState, type ReactNode } from 'react';
import type { KhoPackageSummary } from '@shared/types';
import { t } from '../../locales';
import './kho.css';

export interface KhoInstallDialogProps {
  pkg: KhoPackageSummary;
  onCancel: () => void;
  onInstalled: (staffId: string, displayName: string) => void;
}

/** Design frame Kho K3 — confirm dialog with an editable "Tên trong đội"
 * field, per the design's own note ("Đổi sau bằng chat" — the field is a
 * one-time starting value, not a settings screen). */
export function KhoInstallDialog({ pkg, onCancel, onInstalled }: KhoInstallDialogProps): ReactNode {
  const [name, setName] = useState(pkg.displayName);
  const [installing, setInstalling] = useState(false);

  async function confirm(): Promise<void> {
    setInstalling(true);
    try {
      const result = await window.mazentas.kho.install(pkg.id, name.trim() || pkg.displayName);
      if (result.ok) onInstalled(result.data.staff.id, result.data.staff.displayName);
    } finally {
      setInstalling(false);
    }
  }

  return (
    <div className="mz-kho-scrim">
      <div className="mz-kho-dlg">
        <h4>{t('kho.confirmHeading', { name: pkg.displayName })}</h4>
        <div className="mz-fld">
          <label htmlFor="kho-install-name">{t('kho.confirmNameLabel')}</label>
          <input id="kho-install-name" className="mz-inp" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="mz-kho-dlg-actions">
          <button type="button" className="mz-btn" onClick={onCancel} disabled={installing}>
            {t('kho.confirmCancel')}
          </button>
          <button type="button" className="mz-btn mz-btn-pri" onClick={() => void confirm()} disabled={installing}>
            {t('kho.confirmInstall')}
          </button>
        </div>
      </div>
    </div>
  );
}
