import crypto from 'node:crypto';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { file, task, taskInput } from '../../db/schema';
import type * as schema from '../../db/schema';
import type { StaffSummary } from '@shared/types';
import { calculateCostMicro, estimateTokensForText } from '@shared/prices';
import { parseMentionTokens } from './mention-parser';
import { MAZEN_STAFF_ID } from '../services/team-service';
import type { WalletService } from '../services/wallet-service';
import { getLogger } from '../logger';

const logger = getLogger('deputy');

export interface ResolvedFileTarget {
  fileId: string | null;
  fileName: string | null;
  isNew: boolean;
}

export interface PlannedAssignment {
  taskId: string;
  assigneeStaffId: string;
  title: string;
  estimatedCostMicro: number;
  file: ResolvedFileTarget;
}

export type PlanResult =
  | { kind: 'assigned'; parentTaskId: string | null; assignments: PlannedAssignment[] }
  | { kind: 'insufficient_funds'; estimatedCostMicro: number; balanceMicro: number }
  | { kind: 'no_assignee' };

export interface PlanInput {
  channelKind: 'team' | 'dm';
  dmStaffId: string | null;
  text: string;
  roster: StaffSummary[];
}

const FILE_TOKEN_RE = /[\w-]+\.(xlsx|docx|pptx|pdf|png|jpg)/i;

/** Looks for an explicit filename the boss already named in `text` and
 * matches it against an existing `file` row's basename — the one way
 * Phase 4 (no FileService/attach picker yet, per `docs/test-plan/
 * TEST_CASES.md`'s TC-FLOW-005 deferral note) can let two separate
 * messages refer to the *same* tracked file, which is what makes EC-10's
 * "hai nhân viên cùng một file" scenario possible to drive through the
 * real chat UI at all this phase. No match (either no filename token, or
 * the named file doesn't exist yet) just means "new file" — `staff.ts`'s
 * `create_file` tool call is what actually creates it, during the run, not
 * this planning step (so a never-executed plan never litters the `file`
 * table). */
function resolveExistingFileTarget(text: string, db: BetterSQLite3Database<typeof schema>): ResolvedFileTarget {
  const token = FILE_TOKEN_RE.exec(text)?.[0] ?? null;
  if (!token) return { fileId: null, fileName: null, isNew: true };

  const rows = db.select().from(file).all();
  const match = rows.find((row) => row.path.toLowerCase().endsWith(`/${token.toLowerCase()}`) || row.path.toLowerCase() === token.toLowerCase());
  if (match) return { fileId: match.id, fileName: token, isNew: false };
  return { fileId: null, fileName: token, isNew: true };
}

function resolveAssigneeIds(input: PlanInput): string[] {
  if (input.channelKind === 'dm') return input.dmStaffId ? [input.dmStaffId] : [];

  const rosterByName = new Map(input.roster.map((s) => [s.displayName.toLowerCase(), s.id]));
  const tokens = parseMentionTokens(input.text);
  const ids = tokens.map((t) => rosterByName.get(t.toLowerCase())).filter((id): id is string => Boolean(id));
  return [...new Set(ids)];
}

/**
 * Phase 4 — Mazen's own planning step (SPEC.md §7 points 1–3, TC-UNIT-017/
 * TC-UNIT-021). Pure read-then-write: every cost is estimated and the
 * wallet checked **before** a single `task` row is inserted — an
 * insufficient balance means `planTasks` returns `insufficient_funds`
 * having written nothing at all, not a task that gets created and then
 * cancelled (matches EC-05's "Mazen không giao, báo sếp" — the task must
 * never have existed to begin with).
 */
export function planTasks(input: PlanInput, db: BetterSQLite3Database<typeof schema>, wallet: WalletService): PlanResult {
  const assigneeIds = resolveAssigneeIds(input);
  if (assigneeIds.length === 0) return { kind: 'no_assignee' };

  const staffById = new Map(input.roster.map((s) => [s.id, s]));
  const estimates = assigneeIds.map((staffId) => {
    const staff = staffById.get(staffId) as StaffSummary;
    const { tokensIn, tokensOut } = estimateTokensForText(input.text);
    const estimatedCostMicro = calculateCostMicro(tokensIn, tokensOut, staff.provider, staff.tier);
    return { staff, estimatedCostMicro, fileTarget: resolveExistingFileTarget(input.text, db) };
  });

  const totalCostMicro = estimates.reduce((sum, e) => sum + e.estimatedCostMicro, 0);
  const balanceMicro = wallet.getBalanceMicro();
  if (totalCostMicro > balanceMicro) {
    logger.info('deputy.plan.insufficientFunds');
    return { kind: 'insufficient_funds', estimatedCostMicro: totalCostMicro, balanceMicro };
  }

  const now = Date.now();
  let parentTaskId: string | null = null;
  if (estimates.length > 1) {
    parentTaskId = crypto.randomUUID();
    db.insert(task)
      .values({
        id: parentTaskId,
        parentTaskId: null,
        assigneeStaffId: MAZEN_STAFF_ID,
        status: 'done',
        stepIndex: 0,
        costMicro: 0,
        createdAt: now,
      })
      .run();
  }

  const assignments: PlannedAssignment[] = estimates.map((e, i) => {
    const taskId = crypto.randomUUID();
    db.insert(task)
      .values({
        id: taskId,
        parentTaskId,
        assigneeStaffId: e.staff.id,
        status: 'queued',
        stepIndex: parentTaskId ? i + 1 : 0,
        costMicro: e.estimatedCostMicro,
        createdAt: now,
      })
      .run();

    if (e.fileTarget.fileId) {
      db.insert(taskInput).values({ id: crypto.randomUUID(), taskId, fileId: e.fileTarget.fileId, mode: 'write' }).run();
    }

    return {
      taskId,
      assigneeStaffId: e.staff.id,
      title: input.text.slice(0, 120),
      estimatedCostMicro: e.estimatedCostMicro,
      file: e.fileTarget,
    };
  });

  logger.info('deputy.plan.assigned');
  return { kind: 'assigned', parentTaskId, assignments };
}
