import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { eq } from 'drizzle-orm';
import { task } from '../../db/schema';
import type * as schema from '../../db/schema';
import { getLogger } from '../logger';

const logger = getLogger('crash-recovery');

export interface StoppedTask {
  taskId: string;
  checkpointJson: string | null;
}

/**
 * Phase 4 reserves this file per SPEC.md §4's `queue/crash-recovery.ts`
 * (Phase 1's own cross-phase-dependency note: "crash-recovery, per EC-33" —
 * Phase 4/7). Only the **mechanism** is built now — find any `task` row
 * still `running` at startup (impossible unless the previous process died
 * mid-task, since a clean shutdown always transitions through `stopped`/
 * `done`/`needs_review` first) and park it as `stopped` without discarding
 * its `checkpoint_json`, per §9 general rule 2 ("Không mất phần đã làm").
 *
 * The **full** EC-33 behavior — actually asking the boss "chạy tiếp từ
 * checkpoint?" in the UI, and TC-UNIT-031's own dedicated test — is Phase
 * 7's gate (`docs/test-plan/TEST_CASES.md`'s own Phase-7 section lists
 * TC-UNIT-031, not Phase 4). This function is deliberately just the
 * data-safety half Phase 7 will build its prompt on top of, called once
 * from `src/main/index.ts` right after `opened.migrate()` — not itself a
 * Phase-4-gated test, and not given its own spec file this phase so Phase 7
 * doesn't inherit a false "already proven" assumption the way earlier
 * phases flagged for EC-27/EC-29/EC-37.
 */
export function recoverFromCrash(db: BetterSQLite3Database<typeof schema>): StoppedTask[] {
  const running = db.select().from(task).where(eq(task.status, 'running')).all();
  const recovered: StoppedTask[] = [];
  for (const row of running) {
    db.update(task).set({ status: 'stopped' }).where(eq(task.id, row.id)).run();
    recovered.push({ taskId: row.id, checkpointJson: row.checkpointJson ?? null });
  }
  if (recovered.length > 0) logger.info('crashRecovery.parked', { count: recovered.length });
  return recovered;
}
