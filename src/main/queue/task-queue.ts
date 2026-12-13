import { FileLock } from './file-lock';
import { getLogger } from '../logger';

const logger = getLogger('task-queue');

export interface QueuedTaskSpec {
  taskId: string;
  /** `null` — the task touches no tracked file (e.g. a pure read/ask-boss
   * step), so it never contends with anything else via `FileLock`. */
  fileId: string | null;
  run: () => Promise<void>;
}

/**
 * Phase 4 — `queue/TaskQueue` (SPEC.md §3's "TaskQueue xếp hàng, FileLock
 * khoá file mỗi task cần", TC-UNIT-018). Serializes tasks that target the
 * **same** `fileId` strictly in enqueue order; tasks on different files (or
 * with no file at all) run concurrently — `enqueue()` never awaits another
 * task's own completion before *starting* a task that doesn't share its
 * file lock, only before that task is allowed to actually touch the file.
 *
 * This is intentionally a thin wrapper around `FileLock`, not a second
 * independent queue data structure — `FileLock.acquire()` already *is* the
 * per-file FIFO; `TaskQueue`'s only job is to run `spec.run()` once that
 * acquire resolves and to guarantee `release()` always happens (success or
 * throw), so one task's failure can never leave a file locked forever
 * (EC-34's "giữ quá 10 phút" prompt is `FileLock.checkStalled()`'s job, not
 * this class's).
 */
export class TaskQueue {
  constructor(private readonly fileLock: FileLock) {}

  /** Returns a promise that resolves once `spec.run()` itself has finished
   * (not just been scheduled) — callers that need "fire and forget" should
   * not await this themselves (see `AgentRuntime`'s own use of
   * `queueMicrotask`/`setImmediate` around task dispatch). */
  async enqueue(spec: QueuedTaskSpec): Promise<void> {
    if (spec.fileId === null) {
      logger.info('taskQueue.run.noFile');
      await spec.run();
      return;
    }
    await this.fileLock.acquire(spec.fileId, spec.taskId);
    logger.info('taskQueue.run.locked');
    try {
      await spec.run();
    } finally {
      this.fileLock.release(spec.fileId, spec.taskId);
      logger.info('taskQueue.run.released');
    }
  }
}
