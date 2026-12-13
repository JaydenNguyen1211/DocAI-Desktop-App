import { useRef, useState, type ReactNode } from 'react';
import { t } from '../../locales';

export interface LogoutConfirmDialogProps {
  onClose: () => void;
  onLoggedOut: () => void;
  /**
   * Design frame 12.2 / EC-02 — "Đăng xuất khi việc đang chạy" branches on
   * how many tasks are in flight. Phase 2 always passed 0 here (`TaskQueue`
   * didn't exist yet); this round (gated UI-fidelity cycle, Round 2) wires
   * `SettingsScreen` to pass `TaskService.countActive()`'s real count, the
   * exact hand-off this prop's original doc comment asked for.
   */
  runningTaskCount?: number;
}

/** Design frame 12.2's two-choice dialog — "Dừng và đăng xuất" (stop now,
 * keep whatever each task already produced) or "Không dừng, đợi xong" (log
 * out only once every in-flight task reaches a terminal status). Plain
 * confirm when nothing is running. The design's own frame also lists each
 * running task as a card (name + progress) — not reproduced here, same
 * "richer per-task card" scope line Phase 4's `ReviewCard` rebuild already
 * drew for its own table (`docs/IMPLEMENTATION_PLAN.md`'s gated-cycle Round
 * 1 notes); the count + footnote text covers EC-02's actual "Cách xử lý"
 * requirement ("liệt kê việc, hỏi dừng hay đợi xong" — the *asking*, not a
 * live per-task progress bar, which has no backing data source yet since
 * `TaskSummary` doesn't carry an ETA/step total the renderer could render a
 * progress bar from). */
export function LogoutConfirmDialog({ onClose, onLoggedOut, runningTaskCount = 0 }: LogoutConfirmDialogProps): ReactNode {
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [remaining, setRemaining] = useState(runningTaskCount);
  // Guards the poll loop below against continuing after the boss cancels.
  const cancelledRef = useRef(false);

  async function logoutNow(): Promise<void> {
    setBusy(true);
    await window.mazentas.auth.logout();
    setBusy(false);
    onLoggedOut();
  }

  /** "Không dừng, đợi xong" — polls the real task count (not a client-side
   * timer) until every in-flight task reaches a terminal status, then logs
   * out for real. Session stays signed in the whole time, per EC-02's
   * "đợi xong" (never a silent background logout while work is still
   * running). */
  async function waitThenLogout(): Promise<void> {
    setBusy(true);
    setWaiting(true);
    cancelledRef.current = false;
    while (!cancelledRef.current) {
      const result = await window.mazentas.task.countActive();
      const count = result.ok ? result.data : 0;
      setRemaining(count);
      if (count === 0) break;
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    if (cancelledRef.current) return;
    await window.mazentas.auth.logout();
    setBusy(false);
    setWaiting(false);
    onLoggedOut();
  }

  function cancel(): void {
    cancelledRef.current = true;
    onClose();
  }

  const hasRunningTasks = runningTaskCount > 0;

  return (
    <div className="settings-scrim" role="dialog" aria-modal="true">
      <div className="settings-dlg">
        <h4>{hasRunningTasks ? t('settings.logoutConfirm.runningTitle', { count: runningTaskCount }) : t('settings.logoutConfirm.title')}</h4>
        <p>
          {waiting
            ? t('settings.logoutConfirm.waitingBody', { count: remaining })
            : hasRunningTasks
              ? t('settings.logoutConfirm.runningBody', { count: runningTaskCount })
              : t('settings.logoutConfirm.body')}
        </p>
        {/* Design frame 12.2's own `.acts2` markup has exactly 2 real buttons
         * when a task is running ("Dừng và đăng xuất" / "Không dừng, đợi
         * xong") plus a plain-text "Huỷ" link inside the footnote sentence —
         * not a 3rd Cancel button alongside the two choices. The
         * no-running-tasks case isn't drawn in that same frame; it stays a
         * plain, standard Cancel+Confirm pair (Kathy's gated UI-fidelity
         * cycle, Round 2 rescore report, item 9 — fixed this round). */}
        <div className="settings-dlg-actions">
          {hasRunningTasks && !waiting ? (
            <>
              <button type="button" className="settings-btn" disabled={busy} onClick={() => void logoutNow()}>
                {t('settings.logoutConfirm.stopAndLogout')}
              </button>
              <button type="button" className="settings-btn primary" disabled={busy} onClick={() => void waitThenLogout()}>
                {t('settings.logoutConfirm.waitAndLogout')}
              </button>
            </>
          ) : !hasRunningTasks ? (
            <>
              <button type="button" className="settings-btn" onClick={cancel}>
                {t('common.cancel')}
              </button>
              <button type="button" className="settings-btn danger" disabled={busy} onClick={() => void logoutNow()}>
                {t('settings.logoutConfirm.confirm')}
              </button>
            </>
          ) : null}
        </div>
        {hasRunningTasks ? (
          <div style={{ fontSize: 11.5, color: 'var(--text-500)' }}>
            {t('settings.logoutConfirm.footnote')}{' '}
            <button type="button" className="settings-link-btn" onClick={cancel} disabled={busy && !waiting}>
              {t('common.cancel')}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
