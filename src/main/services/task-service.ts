import crypto from 'node:crypto';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { eq } from 'drizzle-orm';
import { changeSet, file, fileVersion, task, taskInput } from '../../db/schema';
import type * as schema from '../../db/schema';
import type { TaskStatus, TaskSummary } from '@shared/types';
import { getLogger } from '../logger';

const logger = getLogger('task');

type TaskRow = typeof task.$inferSelect;

function parseNote(checkpointJson: string | null): string | null {
  if (!checkpointJson) return null;
  try {
    const parsed = JSON.parse(checkpointJson) as { note?: unknown };
    return typeof parsed.note === 'string' ? parsed.note : null;
  } catch {
    return null;
  }
}

function toSummary(row: TaskRow): TaskSummary {
  return {
    id: row.id,
    parentTaskId: row.parentTaskId ?? null,
    assigneeStaffId: row.assigneeStaffId ?? null,
    status: row.status as TaskStatus,
    costMicro: row.costMicro,
    createdAt: row.createdAt,
    note: parseNote(row.checkpointJson ?? null),
  };
}

/**
 * Phase 4 — the `task`/`task_input`/`change_set`/`file_version` side of
 * design frames E7/E8 (SPEC.md §6, §9 general rule 3). `AgentRuntime`/
 * `deputy.ts`/`staff.ts` write `task` rows directly (they own the task
 * lifecycle's `queued → running → needs_review/done/stopped` transitions);
 * this service owns the one boss-facing mutation design frame E7 exposes —
 * "Duyệt" — plus the read path the renderer uses to show *live* status over
 * a `review_card` message's immutable snapshot (see
 * `src/shared/types.ts`'s `ReviewTaskEntry` doc comment for why that split
 * exists).
 *
 * Scope boundary, stated explicitly (not a spec/design conflict, a
 * deliberate phase split already visible in `docs/test-plan/TEST_CASES.md`
 * marking TC-FLOW-007 "Phase 4/5"): `approve()` only ever mutates this
 * phase's own bookkeeping rows (`change_set.status`, `file_version`,
 * `task.status`) — it never touches `node:fs`. Making the file's actual
 * bytes on disk match what was approved is Phase 5 (restarted)'s
 * `FileService.acceptChangeSet()`, wired to its own, separately-triggered
 * IPC channel (`ipc/file.ts`'s `file.acceptChange`, called directly by the
 * editor's own pending-changes panel — see `EditorScreen.tsx`), not routed
 * through this method.
 *
 * **Deliberately decoupled from `FileService`, stated explicitly (a
 * revert from an earlier, broken attempt at this round to wire
 * `FileService` in here as an optional 2nd constructor param):** that
 * attempt made `approve()` conditionally `async` (only on the
 * `FileService`-wired branch), which is impossible to express without a
 * `TaskSummary | Promise<TaskSummary>` return type — and a union return
 * type breaks every existing Phase 4 call site's plain, synchronous
 * `taskService.approve(id).status` access (`ipc/task.ts`,
 * `tests/unit/agent-runtime.spec.ts`, neither of which this round may
 * edit — the test is an **existing** file, not a wrong one Gwen's own
 * narrow exception would cover). Keeping `approve()` exactly as Phase 4
 * shipped it (pure bookkeeping, always synchronous) and leaving the real
 * byte-level "Duyệt" action to `file.acceptChange`'s own already-correct
 * async path is the smaller, safer fix — not a capability loss: every
 * design frame's own per-change "Duyệt" affordance (`EditorScreen`'s
 * pending-changes panel) already calls `file.acceptChange` directly, never
 * `task.approve`.
 */
export class TaskService {
  constructor(private readonly db: BetterSQLite3Database<typeof schema>) {}

  get(taskId: string): TaskSummary | null {
    const row = this.db.select().from(task).where(eq(task.id, taskId)).get();
    return row ? toSummary(row) : null;
  }

  /** Design frame E7's "Duyệt" button. Throws (caller/IPC layer maps to an
   * `IpcResult` error) rather than silently no-opping on an already-decided
   * task, so a double-click can't double-write a `file_version`. See this
   * class's own doc comment for why this stays bookkeeping-only and
   * synchronous rather than delegating to `FileService`. */
  approve(taskId: string): TaskSummary {
    const row = this.db.select().from(task).where(eq(task.id, taskId)).get();
    if (!row) throw new Error('task not found');
    if (row.status !== 'needs_review') throw new Error(`task is not awaiting review (status=${row.status})`);

    const pendingChangeSets = this.db.select().from(changeSet).where(eq(changeSet.taskId, taskId)).all();
    const now = Date.now();
    for (const cs of pendingChangeSets) {
      if (cs.status !== 'pending') continue;
      this.db.update(changeSet).set({ status: 'accepted' }).where(eq(changeSet.id, cs.id)).run();

      const fileRow = this.db.select().from(file).where(eq(file.id, cs.fileId)).get();
      if (fileRow) {
        this.db
          .insert(fileVersion)
          .values({ id: crypto.randomUUID(), fileId: fileRow.id, createdAt: now, author: 'boss', pathSnapshot: fileRow.path, approvedTaskId: taskId })
          .run();
      }
    }

    this.db.update(task).set({ status: 'approved' }).where(eq(task.id, taskId)).run();
    logger.info('task.approve.ok');
    const updated = this.get(taskId);
    if (!updated) throw new Error('task disappeared immediately after approve');
    return updated;
  }

  /** Used by `AgentRuntime`/`deputy.ts` to resolve which files a task is
   * allowed to touch (§7: "kiểm tra quyền ở main process") — the one place
   * `task_input` rows are read back out, not just written. */
  grantedFileIdsFor(taskId: string): Set<string> {
    const rows = this.db.select().from(taskInput).where(eq(taskInput.taskId, taskId)).all();
    return new Set(rows.map((r) => r.fileId));
  }

  /** EC-02 ("Đăng xuất khi việc đang chạy") — `LogoutConfirmDialog`'s
   * `runningTaskCount` prop has existed since Phase 2 with a doc comment
   * saying "Phase 4 only has to pass a real count in"; Phase 4 built
   * `TaskQueue`/`AgentRuntime` but never wired that count, so the dialog has
   * stayed permanently stuck on its Phase-2 always-0 branch. "In flight"
   * means any status the design's own E7/E8 table treats as not yet
   * concluded — `queued`/`running`/`waiting_file` — not `needs_review`
   * (already surfaced to the boss for "Duyệt", not blocked on the agent
   * itself) nor any terminal status. */
  countActive(): number {
    const rows = this.db.select().from(task).all();
    return rows.filter((r) => r.status === 'queued' || r.status === 'running' || r.status === 'waiting_file').length;
  }
}
