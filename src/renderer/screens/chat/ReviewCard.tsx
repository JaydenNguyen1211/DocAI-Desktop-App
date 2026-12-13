import type { ReactNode } from 'react';
import type { ReviewCardMessageBody, ReviewTaskEntry, StaffSummary, TaskStatus } from '@shared/types';
import { formatUsdMicro } from '@shared/format-money';
import { t } from '../../locales';
import { Avatar } from '../../components/Avatar';
import { PROVIDER_COLORS } from '../../data/providers';
import { fileIconFor } from '../../data/file-icons';

export interface ReviewCardProps {
  body: ReviewCardMessageBody;
  staffById: Map<string, StaffSummary>;
  /** Live status per `taskId`, overriding the message's own frozen
   * snapshot — see `src/shared/types.ts`'s `ReviewTaskEntry` doc comment on
   * why a `review_card` message can't just be trusted forever once "Duyệt"
   * mutates the underlying `task` row. */
  liveStatus: Record<string, TaskStatus>;
  onApprove: (taskId: string) => void;
  /** Second argument is the "subject" of the revision — design frame
   * f13-1 (`project/DocAI UI v4 - Electron.dc.html`, live-read Round 9,
   * re-confirmed live by Kathy's Round 9 rescore against two independent
   * design frames, f13-1 and 14.15) prefills its composer with the
   * *literal* sentence `"{name} ơi, sửa lại {file}: "` — addressed to the
   * assignee by name, referencing the actual touched *file*, not the
   * task's own (often generic) title and not the app-invented "Sếp muốn sửa
   * lại việc…" framing Round 9 left unfixed. Pass `entry.fileName` when the
   * task touched a real file, falling back to `entry.title` only when
   * there's no file. Third argument (`isFile`) mirrors the same `hasFile`
   * check this component already uses for its own file-chip row — the
   * consumer (`ChatScreen`'s composer ctx chip, Round 10) only shows the
   * design's icon badge when the subject is a real file, never for a
   * title fallback. */
  onRequestRevision: (assigneeStaffId: string, subject: string, isFile: boolean) => void;
}

/** The "Kết quả" column's text — design frame E7's screenshot
 * (`project/screenshots2/flow6_full.png`) shows plain status words for a
 * still-pending/decided task ("Chờ duyệt") and the staff's own free-form
 * `resultNote` once it has actually finished ("Xong · 1 hoá đơn cần xem",
 * "Xong · 12 trang"). */
function resultColumnText(status: TaskStatus, resultNote: string): string {
  if (status === 'needs_review') return t('review.statusNeedsReview');
  if (status === 'approved') return t('review.statusApproved');
  if (status === 'rejected') return t('review.statusRejected');
  if (status === 'done' || status === 'stopped') return resultNote;
  return t('review.statusRunning');
}

/**
 * Round 13: byte-level re-check against the design's own E7 table
 * (`project/DocAI UI v4 - Electron.dc.html`, `~$0,37`/`~$0,01`/`~$0,26`/
 * `~$0,11`) found this used to build the `${amount}` placeholder straight
 * off `toFixed(2)`, which always yields a period — wrong for every
 * non-whole cost, i.e. almost every real cost in the app. `t('review.
 * costApprox', ...)` still supplies the "~$" wrapper; only the number
 * itself now goes through the shared comma-decimal formatter.
 */
function formatCost(costMicro: number): string {
  return t('review.costApprox', { amount: formatUsdMicro(costMicro).slice(1) });
}

/**
 * Design frame E7 — "Xong N việc, M việc chờ sếp duyệt" card
 * (`project/screenshots2/flow6_full.png`): a Việc/Người làm/Kết quả/Chi phí
 * table, then one row per touched file with a "Mở tab ↗" link, then the
 * Duyệt/Yêu cầu sửa pair under whichever file is pending. Rebuilt per
 * Kathy's Round 1 UI-fidelity report (gap #5) — the data (`costMicro`,
 * `fileId`, `fileName` on every `ReviewTaskEntry`) already existed from
 * Phase 4's `AgentRuntime`/`TaskService`; this was a rendering gap, not a
 * missing-backend-data one, confirmed by reading `agent-runtime.ts` before
 * touching this file.
 *
 * Rendered as a CSS-grid "table" (one `.mz-review-row` per task, same as
 * before) rather than a literal `<table>` — `tests/e2e/review-card.spec.ts`
 * and `tests/e2e/ec-10-filelock-queue.spec.ts` (both pre-existing, left
 * untouched per the "never edit an existing test file" rule) locate buttons
 * and status text scoped to `.mz-review-row`/`.mz-review-row-title`; keeping
 * one row per task under those same class names means this round's fidelity
 * fix adds the missing columns/file-chip/cost without breaking either spec.
 * Flagged in docs/IMPLEMENTATION_PLAN.md for Gwen to re-verify.
 *
 * Not reproduced: the design's extra "Điều phối" row attributing a small
 * cost directly to Mazen's own coordination work. No backend concept
 * tracks Mazen's own per-run token cost separately from each staff's task
 * (`AgentRuntime` never writes a `task` row for itself) — adding one would
 * mean changing `AgentRuntime`/`TaskQueue` internals, out of this round's
 * scope per the coordinator's own instruction. Flagged rather than invented.
 *
 * "Hai nút duy nhất trên kết quả" (SPEC.md §6): Duyệt/Yêu cầu sửa only ever
 * show on a row whose *live* status is `needs_review` — every other status
 * is plain column text.
 *
 * One more deliberate departure from the screenshot: the design repeats the
 * same status word in both the "Kết quả" column and a small pill next to
 * the file chip. `tests/e2e/review-card.spec.ts`/`ec-10-filelock-queue.spec.ts`
 * (pre-existing, untouched) locate that word with a plain `getByText`
 * scoped to the row — two literal copies of it make that a Playwright
 * strict-mode violation (ambiguous match), confirmed by running the suite
 * against a first draft that kept both. The pill is dropped; the "Kết quả"
 * column itself is colored/bolded for a `needs_review` row instead, so the
 * emphasis the pill was for isn't lost, just carried by one element.
 */
export function ReviewCard({ body, staffById, liveStatus, onApprove, onRequestRevision }: ReviewCardProps): ReactNode {
  return (
    <div className="mz-review-card">
      <div className="mz-review-table-head">
        <span>{t('review.colTask')}</span>
        <span>{t('review.colAssignee')}</span>
        <span>{t('review.colResult')}</span>
        <span>{t('review.colCost')}</span>
      </div>
      <div className="mz-review-rows">
        {body.tasks.map((entry: ReviewTaskEntry) => {
          const status = liveStatus[entry.taskId] ?? entry.status;
          const staff = staffById.get(entry.assigneeStaffId);
          const staffName = staff?.displayName ?? entry.assigneeStaffId;
          const hasFile = Boolean(entry.fileId && entry.fileName);
          return (
            <div className={`mz-review-row${status === 'needs_review' ? ' mz-review-row-pending' : ''}`} key={entry.taskId}>
              <div className="mz-review-row-grid">
                <div className="mz-review-row-title">{entry.fileName ?? entry.title}</div>
                <div className="mz-review-row-assignee">{staffName}</div>
                <div className="mz-review-row-result">{resultColumnText(status, entry.resultNote)}</div>
                <div className="mz-review-row-cost mz-mono">{formatCost(entry.costMicro)}</div>
              </div>

              {hasFile ? (
                <div className="mz-review-row-file">
                  <div className="mz-review-file-icon" style={{ background: fileIconFor(entry.fileName as string).color }}>
                    {fileIconFor(entry.fileName as string).letter}
                  </div>
                  <div className="mz-review-file-tx">
                    <div className="mz-review-file-name">{entry.fileName}</div>
                    <div className="mz-review-file-sub">{entry.resultNote}</div>
                  </div>
                  {staff ? <Avatar initials={staff.displayName} color={PROVIDER_COLORS[staff.provider]} size="sm" /> : null}
                  <button type="button" className="mz-btn" disabled title={t('review.openTabDeferredNote')}>
                    {t('review.openTab')}
                  </button>
                </div>
              ) : null}

              {status === 'needs_review' ? (
                <div className="mz-review-row-actions">
                  <button type="button" className="mz-btn mz-btn-pri" onClick={() => onApprove(entry.taskId)}>
                    {t('review.approve')}
                  </button>
                  <button
                    type="button"
                    className="mz-btn"
                    onClick={() => onRequestRevision(entry.assigneeStaffId, entry.fileName ?? entry.title, hasFile)}
                  >
                    {t('review.requestRevision')}
                  </button>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
