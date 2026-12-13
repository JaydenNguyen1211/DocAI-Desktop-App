import crypto from 'node:crypto';
import path from 'node:path';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { eq } from 'drizzle-orm';
import { changeSet, file, folder, notebook } from '../../db/schema';
import type * as schema from '../../db/schema';
import { getLogger } from '../logger';

const logger = getLogger('agent-tools');

/** §7's tool table, verbatim. `ask_boss`/`remember` are handled by
 * `AgentRuntime` directly (they post/insert chat-visible side effects the
 * tool layer alone can't own), everything else is dispatched here. */
export type ToolName = 'read_file' | 'search_docs' | 'propose_edit' | 'create_file' | 'ask_boss' | 'remember';

export interface ToolContext {
  taskId: string;
  staffId: string;
  db: BetterSQLite3Database<typeof schema>;
  /** File ids this task was explicitly granted at planning time
   * (`task_input` rows Mazen wrote before the task was ever marked
   * `queued`) — §7: "kiểm tra quyền ở main process, không tin mô hình". A
   * tool call naming any other file id is rejected here, regardless of what
   * the (mocked) model "asked for" — TC-UNIT-016. */
  grantedFileIds: ReadonlySet<string>;
  /**
   * Phase 5 (restarted) Round 3 — `SettingsService.get('defaultFolder')`'s
   * real, boss-chosen on-disk directory, or `null` if nothing has been
   * chosen yet. `create_file` reads this to decide whether a new task
   * output can be registered under the boss's real `FolderTree` root (where
   * `FolderService.scanDir()` will actually find it once the bytes are
   * written) or must fall back to the old Phase-4-era logical "Documents"
   * placeholder (disclosed, unreachable-by-FolderTree gap — unchanged for a
   * boss who hasn't picked a folder yet, since there is nowhere real to
   * write). Optional so every existing direct caller of `executeTool`
   * (`tests/unit/agent-runtime.spec.ts`'s TC-UNIT-016, which predates this
   * field) keeps compiling and behaving exactly as before — `undefined`
   * here means the same thing as explicit `null`.
   */
  defaultFolderPath?: string | null;
}

export type ToolResult =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; error: { code: string; message: string } };

function denied(code: string): ToolResult {
  logger.warn('agentTools.denied');
  return { ok: false, error: { code, message: 'không có quyền trên file này' } };
}

export function executeTool(name: ToolName, args: Record<string, unknown>, ctx: ToolContext): ToolResult {
  switch (name) {
    case 'read_file': {
      const fileId = String(args.fileId ?? '');
      if (!ctx.grantedFileIds.has(fileId)) return denied('not_granted');
      const row = ctx.db.select().from(file).where(eq(file.id, fileId)).get();
      if (!row) return { ok: false, error: { code: 'not_found', message: 'file không tồn tại' } };
      return { ok: true, data: { fileId: row.id, path: row.path } };
    }

    case 'search_docs': {
      // No `rag_chunk` index is populated yet (Phase 3/5's job per
      // `src/db/schema.ts`'s own comment) — always an empty, well-typed
      // result rather than pretending to search.
      return { ok: true, data: { citations: [] } };
    }

    case 'propose_edit': {
      const fileId = String(args.fileId ?? '');
      if (!ctx.grantedFileIds.has(fileId)) return denied('not_granted');
      const row = ctx.db.select().from(file).where(eq(file.id, fileId)).get();
      if (!row) return { ok: false, error: { code: 'not_found', message: 'file không tồn tại' } };
      const changeSetId = crypto.randomUUID();
      // §9 general rule 3: "File chỉ ghi khi sếp duyệt" — this only ever
      // records a pending change_set; no bytes are touched until
      // `TaskService.approve()` runs (and even then, only this phase's
      // DB-level bookkeeping — see `TaskService`'s own doc comment on why
      // real on-disk writes stay Phase 5's `FileService`).
      ctx.db
        .insert(changeSet)
        .values({
          id: changeSetId,
          taskId: ctx.taskId,
          fileId,
          opsJson: JSON.stringify({ summary: String(args.summary ?? '') }),
          status: 'pending',
        })
        .run();
      logger.info('agentTools.proposeEdit.ok');
      return { ok: true, data: { changeSetId, fileId } };
    }

    case 'create_file': {
      // No pre-grant needed — this is the task's own new output, not an
      // edit to something the boss already owns. Still main-process-only
      // (never trusts the model to have picked a safe path): the real
      // on-disk path, when one exists, is always placed under
      // `ctx.defaultFolderPath` itself, never an arbitrary string from
      // `args` — only `fileName` (sanitized) comes from the model.
      const realRootPath = ctx.defaultFolderPath ?? null;
      const defaultFolder = resolveDefaultFolder(ctx.db, realRootPath);
      const fileName = String(args.fileName ?? 'Tai_lieu.docx').replace(/[\\/]/g, '_');
      const filePath = realRootPath ? path.join(defaultFolder.path, fileName) : `${defaultFolder.path}/${fileName}`;
      const fileId = crypto.randomUUID();
      ctx.db.insert(file).values({ id: fileId, path: filePath, folderId: defaultFolder.id }).run();
      const changeSetId = crypto.randomUUID();
      ctx.db
        .insert(changeSet)
        .values({
          id: changeSetId,
          taskId: ctx.taskId,
          fileId,
          opsJson: JSON.stringify({ summary: String(args.summary ?? ''), createdNew: true }),
          status: 'pending',
        })
        .run();
      logger.info('agentTools.createFile.ok');
      // `needsDiskWrite`/`filePath`/`folderId` let `staff.ts`'s own caller
      // (which alone has `FileService`, kept out of this main-process
      // tool-dispatch layer per this file's existing read_file/propose_edit
      // convention) know whether — and where — to actually materialize real
      // bytes on disk; this function itself only ever touches the DB, same
      // as every other case in this switch, never `node:fs`.
      return { ok: true, data: { fileId, changeSetId, fileName, filePath, folderId: defaultFolder.id, needsDiskWrite: realRootPath !== null } };
    }

    case 'ask_boss':
    case 'remember':
      // Handled by `AgentRuntime` (they need to insert a chat-visible
      // message / notebook entry with an undo affordance respectively, not
      // just a DB row this tool layer alone can produce) — reaching this
      // switch arm means a caller dispatched them here by mistake.
      return { ok: false, error: { code: 'wrong_dispatcher', message: `${name} is handled by AgentRuntime` } };

    default:
      return { ok: false, error: { code: 'unknown_tool', message: `unknown tool ${String(name)}` } };
  }
}

/**
 * Phase 5 (restarted) Round 3 — looks up/creates the `folder` row
 * `create_file` writes its new `file` row under. When `realRootPath` is a
 * real, boss-chosen directory (`settings.defaultFolder`), this matches by
 * exact path — the same idempotent-by-path registration convention
 * `FolderService.registerFolder()`/`list()` already use — so a chat-created
 * file's folder row is the *same* row `FolderTree`'s own `fs.readdirSync`
 * scan already uses or will reuse, not a second, disconnected one. When
 * `realRootPath` is `null` (no working folder chosen yet), falls back to
 * the original Phase-4-era "Documents" logical placeholder, matched by its
 * own literal path rather than by `isDefault` generally — so a `Documents`
 * placeholder row from before a folder was ever chosen can never be
 * mistaken for whatever real folder the boss later chooses (and vice
 * versa), even though neither row clears the other's `isDefault` flag (no
 * other code in this codebase enforces that as a strict singleton either —
 * see `FolderService.list()`'s own `isDefault` update, which has the same
 * property).
 */
function resolveDefaultFolder(db: BetterSQLite3Database<typeof schema>, realRootPath: string | null): { id: string; path: string } {
  const lookupPath = realRootPath ?? 'Documents';
  const existing = db.select().from(folder).where(eq(folder.path, lookupPath)).get();
  if (existing) {
    if (!existing.isDefault) db.update(folder).set({ isDefault: true }).where(eq(folder.id, existing.id)).run();
    return { id: existing.id, path: existing.path };
  }
  const id = crypto.randomUUID();
  db.insert(folder).values({ id, path: lookupPath, isDefault: true }).run();
  return { id, path: lookupPath };
}

/** `remember` tool — §7: "Đề xuất ghi sổ tay; app thông báo kèm Hoàn tác."
 * Exposed separately (not via `executeTool`) since `AgentRuntime` also needs
 * to surface the boss-facing "đã ghi sổ tay · Hoàn tác" notice this
 * produces, which belongs in the chat transcript, not just the DB. */
export function rememberNote(db: BetterSQLite3Database<typeof schema>, staffId: string, text: string, sourceMessageId: string | null): string {
  const id = crypto.randomUUID();
  db.insert(notebook).values({ id, staffId, text, sourceMessageId, createdAt: Date.now() }).run();
  return id;
}

export function forgetNote(db: BetterSQLite3Database<typeof schema>, notebookId: string): void {
  db.delete(notebook).where(eq(notebook.id, notebookId)).run();
}
