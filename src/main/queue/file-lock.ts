import { getLogger } from '../logger';

const logger = getLogger('file-lock');

/** §9 general rule 4: "Mỗi file một người giữ. Người sau xếp hàng. Giữ quá
 * 10 phút thì Mazen báo sếp và đề xuất nhả, không tự nhả." */
export const STALE_LOCK_MS = 10 * 60 * 1000;

interface Waiter {
  taskId: string;
  resolve: () => void;
}

interface LockState {
  holderTaskId: string;
  since: number;
  queue: Waiter[];
}

export interface StaleLock {
  fileId: string;
  taskId: string;
  heldMs: number;
}

/**
 * Phase 4 — `queue/FileLock` (SPEC.md §4, §9 general rule 4, EC-10/EC-34).
 * One lock per `file.id`; `TaskQueue` acquires before a task touches a file
 * and releases once that task's run finishes (success or stop) — never
 * auto-released on its own, per the general rule's "không tự nhả": the
 * 10-minute mark only ever produces a `StaleLock` entry for the caller
 * (`AgentRuntime`) to turn into a boss-facing "đề xuất nhả" prompt.
 *
 * `now` is an injectable clock (defaults to `Date.now`) specifically so
 * TC-UNIT-019's "simulate holding past 10 minutes" step doesn't need a real
 * 10-minute `setTimeout` in a unit test.
 */
export class FileLock {
  private readonly locks = new Map<string, LockState>();

  constructor(private readonly now: () => number = Date.now) {}

  /** Resolves once `taskId` holds the lock for `fileId` — immediately if
   * free, otherwise after every earlier-queued waiter has released it (strict
   * FIFO, per TC-UNIT-018/019's "B never jumps the queue"). */
  acquire(fileId: string, taskId: string): Promise<void> {
    const existing = this.locks.get(fileId);
    if (!existing) {
      this.locks.set(fileId, { holderTaskId: taskId, since: this.now(), queue: [] });
      logger.info('fileLock.acquire.immediate');
      return Promise.resolve();
    }
    if (existing.holderTaskId === taskId) return Promise.resolve();
    return new Promise<void>((resolve) => {
      existing.queue.push({ taskId, resolve });
      logger.info('fileLock.acquire.queued');
    });
  }

  release(fileId: string, taskId: string): void {
    const existing = this.locks.get(fileId);
    if (!existing || existing.holderTaskId !== taskId) return;
    const next = existing.queue.shift();
    if (!next) {
      this.locks.delete(fileId);
      logger.info('fileLock.release.empty');
      return;
    }
    existing.holderTaskId = next.taskId;
    existing.since = this.now();
    logger.info('fileLock.release.promoted');
    next.resolve();
  }

  queueLength(fileId: string): number {
    return this.locks.get(fileId)?.queue.length ?? 0;
  }

  holder(fileId: string): string | null {
    return this.locks.get(fileId)?.holderTaskId ?? null;
  }

  /** Never releases anything itself — only reports locks held past
   * {@link STALE_LOCK_MS} so the caller can surface Mazen's "đề xuất nhả"
   * prompt (EC-34). */
  checkStalled(thresholdMs: number = STALE_LOCK_MS): StaleLock[] {
    const nowMs = this.now();
    const stale: StaleLock[] = [];
    for (const [fileId, lock] of this.locks) {
      const heldMs = nowMs - lock.since;
      if (heldMs >= thresholdMs) stale.push({ fileId, taskId: lock.holderTaskId, heldMs });
    }
    return stale;
  }
}
