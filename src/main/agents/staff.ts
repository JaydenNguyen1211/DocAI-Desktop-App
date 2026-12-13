import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { eq } from 'drizzle-orm';
import { task, usage } from '../../db/schema';
import type * as schema from '../../db/schema';
import type { GatewayErrorCode, StaffSummary, TaskStatus } from '@shared/types';
import type { GatewayClient } from '../gateway/client';
import type { LlmStreamEvent } from '../gateway/llm-types';
import type { FileService } from '../services/file-service';
import { fileKindForName } from '@shared/file-kind';
import { executeTool, type ToolName } from './tools';
import { buildStaffSystemPrompt, buildTaskUserMessage } from './prompts/staff';
import { getLogger } from '../logger';

const logger = getLogger('staff-run');

/** §7's tool table, sent verbatim in every `/llm/stream` request's `tools`
 * field — `ask_boss`/`remember` are listed here too (the Gateway contract
 * doesn't distinguish "tools AgentRuntime handles itself" from "tools
 * `tools.ts` dispatches"; that split is this codebase's own internal
 * routing, not something the model-facing tool list should reveal). */
const TOOL_NAMES: ToolName[] = ['read_file', 'search_docs', 'propose_edit', 'create_file', 'ask_boss', 'remember'];

export interface FileContext {
  fileId: string;
  fileName: string;
}

export interface StaffRunResult {
  taskId: string;
  finalStatus: TaskStatus;
  resultNote: string;
  fileId: string | null;
  fileName: string | null;
  costMicro: number;
  errorCode: GatewayErrorCode | null;
}

/**
 * Phase 4 — the staff half of §7's "AgentRuntime chạy vòng lặp gọi công cụ:
 * gọi mô hình, thực thi công cụ, trả kết quả, lặp lại." Phase 4's loop is a
 * single `/llm/stream` call per task (the mock Gateway's own script, per
 * `mock-llm-routes.ts`, always resolves in one pass) rather than a
 * multi-round loop — SPEC.md doesn't require more than one round to satisfy
 * this phase's own "Xong khi: giao một việc Excel, nhận kết quả vào khay
 * duyệt," and a real multi-round loop against a real model is meaningless
 * to build against a scripted mock anyway. `grantedFileIds` is mutated
 * in-place when a tool call creates a brand-new file, so a later
 * `propose_edit` *within the same run* (not modeled by the current mock
 * script, but kept correct for whenever a future round needs it) would
 * still be permitted against the file this same task just created.
 */
export async function runStaffTask(params: {
  taskId: string;
  staff: StaffSummary;
  taskTitle: string;
  fileContext: FileContext | null;
  grantedFileIds: Set<string>;
  gateway: GatewayClient;
  db: BetterSQLite3Database<typeof schema>;
  /** Real-folder plumbing for `create_file` (Phase 5 Round 3's
   * chat→real-folder integration fix) — both optional so every pre-existing
   * caller/test (`tests/unit/agent-runtime.spec.ts`, which predates this
   * fix) keeps compiling and behaving exactly as before: `undefined`/`null`
   * here means `create_file` stays logical-placeholder-only, same as every
   * round before this one. */
  fileService?: FileService | null;
  defaultFolderPath?: string | null;
}): Promise<StaffRunResult> {
  const { taskId, staff, taskTitle, fileContext, grantedFileIds, gateway, db, fileService, defaultFolderPath } = params;
  db.update(task).set({ status: 'running' }).where(eq(task.id, taskId)).run();
  logger.info('staffRun.start');

  let resultFileId: string | null = fileContext?.fileId ?? null;
  let resultFileName: string | null = fileContext?.fileName ?? null;
  let wroteFile = false;
  let narration = '';
  let errorCode: GatewayErrorCode | null = null;
  let costMicro = 0;
  let tokensIn = 0;
  let tokensOut = 0;
  // Phase 5 Round 3 — `create_file`'s real disk write (when a real working
  // folder exists) is genuinely async (`FileService.blankBufferForKind()`
  // builds a real zip), but `onEvent` itself must stay a plain synchronous
  // callback (the Gateway client's own `streamLlm` contract — see
  // `gateway/client.ts`'s doc comment — calls it from a `'data'` handler it
  // never awaits). Rather than changing that contract, every write this run
  // kicks off is tracked here and awaited together once the stream itself
  // ends, before this function returns — so a boss who immediately opens
  // the new file from `FolderTree` always finds real bytes already on disk,
  // never a race against a write still in flight.
  const pendingWrites: Promise<void>[] = [];

  const onEvent = (event: LlmStreamEvent): void => {
    if (event.type === 'delta') {
      narration += event.text;
    } else if (event.type === 'tool_call') {
      if (event.name === 'ask_boss' || event.name === 'remember') return; // AgentRuntime's own dispatch, not modeled by the current mock script
      const result = executeTool(event.name as ToolName, event.args, { taskId, staffId: staff.id, db, grantedFileIds, defaultFolderPath });
      if (result.ok && (event.name === 'create_file' || event.name === 'propose_edit')) {
        wroteFile = true;
        const data = result.data;
        if (typeof data.fileId === 'string') {
          resultFileId = data.fileId;
          grantedFileIds.add(data.fileId);
        }
        if (typeof data.fileName === 'string') resultFileName = data.fileName;
        if (event.name === 'create_file' && data.needsDiskWrite === true && typeof data.filePath === 'string' && typeof data.folderId === 'string' && fileService) {
          pendingWrites.push(materializeCreatedFile(fileService, data.filePath, data.folderId));
        }
      }
    } else if (event.type === 'usage') {
      tokensIn = event.tokens_in;
      tokensOut = event.tokens_out;
      costMicro = event.cost_micro;
    } else if (event.type === 'error') {
      errorCode = event.code;
    }
  };

  await gateway.streamLlm(
    {
      staff_id: staff.id,
      provider: staff.provider,
      tier: staff.tier,
      messages: [
        { role: 'system', content: buildStaffSystemPrompt(staff) },
        { role: 'user', content: buildTaskUserMessage(taskTitle, fileContext) },
      ],
      tools: TOOL_NAMES,
      task_id: taskId,
    },
    onEvent,
  );

  // See `pendingWrites`' own doc comment above — every real disk write a
  // `create_file` tool call kicked off during the stream must finish before
  // this run is considered done.
  if (pendingWrites.length > 0) await Promise.all(pendingWrites);

  if (costMicro > 0) {
    db.insert(usage)
      .values({ id: crypto.randomUUID(), taskId, staffId: staff.id, provider: staff.provider, tier: staff.tier, tokensIn, tokensOut, costMicro, at: Date.now() })
      .run();
  }

  // §7 "Hãng của nhân viên lỗi": the staff self-reports a stop, the task
  // keeps whatever it had (checkpoint), never silently retried/discarded
  // (§9 general rule 2).
  if (errorCode) {
    const note = 'Em bị lỗi kết nối tới hãng, tạm dừng việc này ạ.';
    db.update(task)
      .set({ status: 'stopped', checkpointJson: JSON.stringify({ note }) })
      .where(eq(task.id, taskId))
      .run();
    logger.warn('staffRun.providerError');
    return { taskId, finalStatus: 'stopped', resultNote: note, fileId: resultFileId, fileName: resultFileName, costMicro, errorCode };
  }

  const finalStatus: TaskStatus = wroteFile ? 'needs_review' : 'done';
  const note = wroteFile ? `Xong · ${resultFileName ?? 'tài liệu'} chờ sếp duyệt.` : narration || 'Xong.';
  db.update(task)
    .set({ status: finalStatus, costMicro, checkpointJson: JSON.stringify({ note }) })
    .where(eq(task.id, taskId))
    .run();
  logger.info('staffRun.finished');

  return { taskId, finalStatus, resultNote: note, fileId: resultFileId, fileName: resultFileName, costMicro, errorCode: null };
}

/**
 * Phase 5 Round 3 — the real half of `create_file`'s disk write
 * `tools.ts` itself deliberately never performs (that module only ever
 * touches the DB, see its own doc comment on the `create_file` case).
 * Writes the same genuinely-openable blank buffer
 * `FolderService.createFileOfKind()` already writes for a boss-initiated
 * "Tạo file mới" — reusing `FileService.blankBufferForKind()` rather than a
 * second, divergent implementation — then re-registers the path so the
 * `file` row `tools.ts` already inserted picks up the real hash/mtime
 * `FolderService.scanDir()` would otherwise compute on its own next pass
 * (`FileService.registerFile()` matches by path, so this updates the
 * existing row in place rather than creating a duplicate). `ppt`/anything
 * else falls back to the same empty-buffer stub every kind had before this
 * round (unchanged, disclosed gap — see `blankBufferForKind()`'s own doc
 * comment for why `ppt` isn't covered yet).
 */
async function materializeCreatedFile(fileService: FileService, filePath: string, folderId: string): Promise<void> {
  const kind = fileKindForName(path.basename(filePath));
  const blank = fileService.blankBufferForKind(kind);
  const buf = blank ? await blank : Buffer.alloc(0);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buf);
  fileService.registerFile(folderId, filePath);
}
