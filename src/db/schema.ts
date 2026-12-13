import { sqliteTable, text, integer, blob } from 'drizzle-orm/sqlite-core';

/**
 * Full Drizzle schema for every table in docs/SPEC.md §5. Defined whole now
 * (rather than growing it phase-by-phase) because it's pure data-shape work
 * with no service-layer dependency — every later phase's migration is just
 * additive on top of this one. No existing `docai/`/`electron/` code
 * persists via SQLite (the old app used `config.json`, see
 * `docai/account/config.py`), so none of this is a port — it's genuinely
 * new work, per docs/IMPLEMENTATION_PLAN.md §1b.
 *
 * Money is stored as integer micro-USD (1 USD = 1_000_000) per §5, never as
 * a float, to avoid rounding drift.
 */

export const staff = sqliteTable('staff', {
  id: text('id').primaryKey(),
  displayName: text('display_name').notNull(),
  role: text('role').notNull(),
  isDeputy: integer('is_deputy', { mode: 'boolean' }).notNull().default(false),
  provider: text('provider').notNull(), // CL/OA/DS/GL/GK
  tier: text('tier').notNull(),
  backupProviders: text('backup_providers'), // JSON array
  khoPackageId: text('kho_package_id'),
  packageVersion: text('package_version'),
  teacherName: text('teacher_name'),
  monthlyLimitMicro: integer('monthly_limit_micro'),
  status: text('status').notNull().default('active'), // active/paused/stopped
});

export const channel = sqliteTable('channel', {
  id: text('id').primaryKey(),
  kind: text('kind').notNull(), // team/dm
  staffId: text('staff_id').references(() => staff.id), // null for kênh Cả đội
});

export const message = sqliteTable('message', {
  id: text('id').primaryKey(),
  channelId: text('channel_id').notNull().references(() => channel.id),
  author: text('author').notNull(), // boss/staff_id/system
  kind: text('kind').notNull(), // text/task_card/review_card/system_notice/choice
  bodyJson: text('body_json').notNull(),
  createdAt: integer('created_at').notNull(),
});

export const systemNotice = sqliteTable('system_notice', {
  id: text('id').primaryKey(),
  kind: text('kind').notNull(),
  bodyJson: text('body_json').notNull(),
  createdAt: integer('created_at').notNull(),
});

export const task = sqliteTable('task', {
  id: text('id').primaryKey(),
  parentTaskId: text('parent_task_id'),
  assigneeStaffId: text('assignee_staff_id').references(() => staff.id),
  status: text('status').notNull(), // queued/running/waiting_file/stopped/done/needs_review/approved/rejected
  stepIndex: integer('step_index').notNull().default(0),
  checkpointJson: text('checkpoint_json'),
  costMicro: integer('cost_micro').notNull().default(0),
  machineId: text('machine_id'),
  createdAt: integer('created_at').notNull(),
});

export const taskInput = sqliteTable('task_input', {
  id: text('id').primaryKey(),
  taskId: text('task_id').notNull().references(() => task.id),
  fileId: text('file_id').notNull().references(() => file.id),
  mode: text('mode').notNull(), // read/write
});

export const folder = sqliteTable('folder', {
  id: text('id').primaryKey(),
  path: text('path').notNull(),
  isDefault: integer('is_default', { mode: 'boolean' }).notNull().default(false),
});

export const file = sqliteTable('file', {
  id: text('id').primaryKey(),
  path: text('path').notNull(),
  folderId: text('folder_id').references(() => folder.id),
  hash: text('hash'),
  mtime: integer('mtime'),
  lockedByTaskId: text('locked_by_task_id'),
});

export const fileVersion = sqliteTable('file_version', {
  id: text('id').primaryKey(),
  fileId: text('file_id').notNull().references(() => file.id),
  createdAt: integer('created_at').notNull(),
  author: text('author').notNull(), // boss/staff_id/old
  pathSnapshot: text('path_snapshot').notNull(),
  approvedTaskId: text('approved_task_id'),
});

export const changeSet = sqliteTable('change_set', {
  id: text('id').primaryKey(),
  taskId: text('task_id').notNull().references(() => task.id),
  fileId: text('file_id').notNull().references(() => file.id),
  opsJson: text('ops_json').notNull(),
  status: text('status').notNull().default('pending'), // pending/accepted/rejected
});

export const revisionRound = sqliteTable('revision_round', {
  id: text('id').primaryKey(),
  taskId: text('task_id').notNull().references(() => task.id),
  round: integer('round').notNull(),
  note: text('note'),
});

export const usage = sqliteTable('usage', {
  id: text('id').primaryKey(),
  taskId: text('task_id').notNull().references(() => task.id),
  staffId: text('staff_id').notNull().references(() => staff.id),
  provider: text('provider').notNull(),
  tier: text('tier').notNull(),
  tokensIn: integer('tokens_in').notNull(),
  tokensOut: integer('tokens_out').notNull(),
  costMicro: integer('cost_micro').notNull(),
  at: integer('at').notNull(),
});

export const notebook = sqliteTable('notebook', {
  id: text('id').primaryKey(),
  staffId: text('staff_id').notNull().references(() => staff.id),
  text: text('text').notNull(),
  sourceMessageId: text('source_message_id').references(() => message.id),
  createdAt: integer('created_at').notNull(),
});

/**
 * `rag_chunk.embedding` — docs/SPEC.md §5/§2 call for `sqlite-vec` (a
 * virtual table) to back this column for vector search. Drizzle's
 * sqlite-core has no first-class `sqlite-vec` column type, so the
 * `embedding` column here stores the serialized vector (blob) for ordinary
 * row access; the actual `vec0` virtual table + index is created by raw SQL
 * in the migration (see `src/db/migrations/`) and kept in sync by whichever
 * phase first writes `rag_chunk` rows (Phase 3/5's Kho/RAG work) — Phase 1
 * only needs the table shape to exist, not a working index yet.
 */
export const ragChunk = sqliteTable('rag_chunk', {
  id: text('id').primaryKey(),
  khoPackageId: text('kho_package_id').notNull(),
  text: text('text').notNull(),
  embedding: blob('embedding', { mode: 'buffer' }),
});

export const setting = sqliteTable('setting', {
  key: text('key').primaryKey(),
  value: text('value'),
});
