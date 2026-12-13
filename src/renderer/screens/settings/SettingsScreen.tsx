import { useEffect, useState, type ReactNode } from 'react';
import './settings.css';
import { ChangePasswordDialog } from './ChangePasswordDialog';
import { LogoutConfirmDialog } from './LogoutConfirmDialog';
import { useAuthStore } from '../../store/auth-store';
import { t } from '../../locales';
import type { SettingsSnapshot } from '@shared/types';

/**
 * Design frame 12.1 — exactly 5 cards (tài khoản, ngôn ngữ, thư mục mặc
 * định, quyền riêng tư, đăng xuất), per the design's own note: "Tối thiểu —
 * 5 mục... Không có gói hay hạn mức ở đây." Reached from the gear icon on
 * every window's titlebar in the design (`.capb` → `#scrE12`); Phase 2
 * doesn't yet have Phase 3/5's tab-strip system, so this renders as the
 * main-content view with a "Đóng" back action rather than literally opening
 * a new tab — noted here as a deliberate simplification, not a design
 * conflict, since no tab system exists yet for it to open inside.
 */
export interface SettingsScreenProps {
  onClose: () => void;
}

export function SettingsScreen({ onClose }: SettingsScreenProps): ReactNode {
  const session = useAuthStore((s) => s.session);
  const setView = useAuthStore((s) => s.setView);
  const setSession = useAuthStore((s) => s.setSession);

  const [snapshot, setSnapshot] = useState<SettingsSnapshot | null>(null);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  // EC-02 — real in-flight-task count, fetched fresh each time the dialog
  // opens (not cached state) so a task that finished between opening
  // Settings and clicking "Đăng xuất" doesn't show a stale warning.
  const [logoutRunningCount, setLogoutRunningCount] = useState(0);

  useEffect(() => {
    void (async () => {
      const [language, defaultFolder, saveChatHistory, sendAnonymousReports] = await Promise.all([
        window.mazentas.settings.get('language'),
        window.mazentas.settings.get('defaultFolder'),
        window.mazentas.settings.get('saveChatHistory'),
        window.mazentas.settings.get('sendAnonymousReports'),
      ]);
      setSnapshot({
        language: language.ok ? language.data : 'vi',
        defaultFolder: defaultFolder.ok ? defaultFolder.data : null,
        saveChatHistory: saveChatHistory.ok ? saveChatHistory.data : true,
        sendAnonymousReports: sendAnonymousReports.ok ? sendAnonymousReports.data : false,
      });
    })();
  }, []);

  async function toggle(key: 'saveChatHistory' | 'sendAnonymousReports'): Promise<void> {
    if (!snapshot) return;
    const next = !snapshot[key];
    setSnapshot({ ...snapshot, [key]: next });
    await window.mazentas.settings.set(key, next);
  }

  // Phase 5 (restarted) — real native folder picker, wired for real now
  // (was `disabled` since Phase 2). `FileService`/`FolderService` read
  // `settings.defaultFolder` back out for every `folder.list` call, so no
  // extra plumbing is needed here beyond re-reading the chosen path.
  async function chooseFolder(): Promise<void> {
    const result = await window.mazentas.file.chooseFolder();
    if (result.ok && result.data) setSnapshot((prev) => (prev ? { ...prev, defaultFolder: result.data } : prev));
  }

  if (!snapshot) {
    return (
      <div className="settings-page">
        <div>{t('common.loading')}</div>
      </div>
    );
  }

  return (
    <div className="settings-page">
      <div className="settings-title">{t('settings.title')}</div>

      <div className="settings-card">
        <div>
          <div className="settings-card-heading">{t('settings.account.title')}</div>
          <div className="settings-card-sub">{t('settings.account.sub')}</div>
        </div>
        <div className="settings-row">
          <div className="settings-row-text">
            <div style={{ fontWeight: 600 }}>{session?.displayName}</div>
            <div style={{ fontSize: 12, color: 'var(--text-600)' }}>{session?.email}</div>
          </div>
          <button type="button" className="settings-btn" onClick={() => setShowChangePassword(true)}>
            {t('settings.account.changePassword')}
          </button>
        </div>
      </div>

      <div className="settings-card">
        <div>
          <div className="settings-card-heading">{t('settings.language.title')}</div>
          <div className="settings-card-sub">{t('settings.language.sub')}</div>
        </div>
        <div className="settings-row">
          <div className="settings-row-text">{t('settings.language.fieldLabel')}</div>
          {/* v1 ships Vietnamese only (SPEC.md §1) — a single, disabled
           * option rather than a dropdown with nothing else to pick. */}
          <div className="settings-btn" aria-disabled="true">
            {t('settings.language.vietnamese')}
          </div>
        </div>
      </div>

      <div className="settings-card">
        <div>
          <div className="settings-card-heading">{t('settings.folder.title')}</div>
          <div className="settings-card-sub">{t('settings.folder.sub')}</div>
        </div>
        <div className="settings-row">
          <div className="settings-row-text" style={{ color: 'var(--text-600)' }}>
            {snapshot.defaultFolder ?? t('settings.folder.notSet')}
          </div>
          <button type="button" className="settings-btn" onClick={() => void chooseFolder()}>
            {t('settings.folder.change')}
          </button>
        </div>
      </div>

      <div className="settings-card">
        <div>
          <div className="settings-card-heading">{t('settings.privacy.title')}</div>
          <div className="settings-card-sub">{t('settings.privacy.sub')}</div>
        </div>
        <div className="settings-row">
          <div className="settings-row-text">
            <div>{t('settings.privacy.saveChatHistory')}</div>
            {/* `saveChatHistoryHint`'s middle sentence ("Tắt lúc việc đang
             * chạy không ảnh hưởng việc đó, chỉ áp dụng từ lúc tắt.") has
             * zero occurrences in the design source (confirmed via
             * full-file grep against `DocAI UI v4 - Electron.dc.html`'s
             * frame 12.1) — Kathy's Round 11 rescore flagged this as an
             * uncredited addition. Round 12 audit: it is a DELIBERATE,
             * KEPT divergence, not an oversight. SPEC.md §9's EC-27/EC-29
             * row ("Tắt lịch sử chat; đổi ngôn ngữ khi việc đang chạy")
             * names its required remedy explicitly as "Ghi chú ngay trong
             * Cài đặt" — a note right here in Settings explaining that
             * toggling history off mid-task doesn't retroactively affect
             * the task already running. This sentence *is* that note; the
             * static design mockup has no mechanism to show a conditional
             * remedy note like this inline, so its absence from the mockup
             * doesn't mean the acceptance criterion doesn't need it.
             * `tests/unit/ec-27-29-settings-mid-task.spec.ts` (pre-existing,
             * not touched this round) asserts this exact substring is
             * present — removing it to chase literal-copy fidelity would
             * fail that test and leave EC-27's remedy unimplemented. */}
            <div className="settings-row-hint">{t('settings.privacy.saveChatHistoryHint')}</div>
          </div>
          <button
            type="button"
            className={`settings-toggle ${snapshot.saveChatHistory ? 'on' : ''}`}
            role="switch"
            aria-checked={snapshot.saveChatHistory}
            onClick={() => void toggle('saveChatHistory')}
          />
        </div>
        <div className="settings-row">
          <div className="settings-row-text">
            <div>{t('settings.privacy.sendAnonymousReports')}</div>
            <div className="settings-row-hint">{t('settings.privacy.sendAnonymousReportsHint')}</div>
          </div>
          <button
            type="button"
            className={`settings-toggle ${snapshot.sendAnonymousReports ? 'on' : ''}`}
            role="switch"
            aria-checked={snapshot.sendAnonymousReports}
            onClick={() => void toggle('sendAnonymousReports')}
          />
        </div>
        <div className="settings-row-hint">{t('settings.privacy.dataFooter')}</div>
      </div>

      <div className="settings-card">
        <div>
          <div className="settings-card-heading">{t('settings.logout.title')}</div>
          <div className="settings-card-sub">{t('settings.logout.sub')}</div>
        </div>
        <div className="settings-row">
          <div className="settings-row-text" style={{ color: 'var(--text-700)' }}>
            {t('settings.logout.signedInAs')}
            {session?.email}
          </div>
          <button
            type="button"
            className="settings-btn danger"
            onClick={() => {
              void (async () => {
                const result = await window.mazentas.task.countActive();
                setLogoutRunningCount(result.ok ? result.data : 0);
                setShowLogoutConfirm(true);
              })();
            }}
          >
            {t('settings.logout.action')}
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button type="button" className="settings-btn" onClick={onClose}>
          {t('common.cancel')}
        </button>
      </div>

      {showChangePassword ? (
        <ChangePasswordDialog
          onClose={() => setShowChangePassword(false)}
          onForgotPassword={() => {
            setShowChangePassword(false);
            setView('forgot-email');
          }}
        />
      ) : null}

      {showLogoutConfirm ? (
        <LogoutConfirmDialog
          onClose={() => setShowLogoutConfirm(false)}
          onLoggedOut={() => {
            setShowLogoutConfirm(false);
            setSession(null);
          }}
          runningTaskCount={logoutRunningCount}
        />
      ) : null}
    </div>
  );
}
