import { useState, type ReactNode } from 'react';
import type { KhoPackageSummary } from '@shared/types';
import { t } from '../../locales';
import { KhoScreen } from './KhoScreen';
import { KhoDetailScreen } from './KhoDetailScreen';
import { KhoInstallDialog } from './KhoInstallDialog';
import './kho.css';

export interface KhoFlowProps {
  onBack: () => void;
  onOpenChat: (staffId: string) => void;
}

type View = { screen: 'list' } | { screen: 'detail'; packageId: string };

/**
 * Orchestrates Kho K1 → K2 → K3 (design frame S1's flowrow) as one
 * main-content view, reached from the Đội sidebar mode's "Khám phá Kho"
 * button — see docs/IMPLEMENTATION_PLAN.md's Phase 3 design-fidelity notes
 * for why Kho is not a 4th sidebar mode.
 */
export function KhoFlow({ onBack, onOpenChat }: KhoFlowProps): ReactNode {
  const [view, setView] = useState<View>({ screen: 'list' });
  const [installTarget, setInstallTarget] = useState<KhoPackageSummary | null>(null);
  const [toast, setToast] = useState<{ staffId: string; displayName: string } | null>(null);

  function handleInstalled(staffId: string, displayName: string): void {
    setInstallTarget(null);
    setToast({ staffId, displayName });
  }

  return (
    <div className="mz-kho-flow">
      {view.screen === 'list' ? (
        <KhoScreen onBack={onBack} onSelect={(pkg) => setView({ screen: 'detail', packageId: pkg.id })} onOpenChat={onOpenChat} />
      ) : (
        <KhoDetailScreen
          packageId={view.packageId}
          onBack={() => setView({ screen: 'list' })}
          onInstallClick={(pkg) => setInstallTarget(pkg)}
          onOpenChat={onOpenChat}
        />
      )}

      {installTarget ? (
        <KhoInstallDialog pkg={installTarget} onCancel={() => setInstallTarget(null)} onInstalled={handleInstalled} />
      ) : null}

      {toast ? (
        <div className="mz-toast">
          <span>{t('kho.toastInstalled', { name: toast.displayName })}</span>
          <button
            type="button"
            onClick={() => {
              onOpenChat(toast.staffId);
              setToast(null);
            }}
          >
            {t('kho.toastChat', { name: toast.displayName })}
          </button>
        </div>
      ) : null}
    </div>
  );
}
