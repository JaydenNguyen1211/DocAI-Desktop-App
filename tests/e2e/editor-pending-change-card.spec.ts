import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { launchApp, closeLaunchedApp, type LaunchedApp } from './helpers/launch-app';
import { loginAsSeedAccount } from './helpers/login';
import { openDatabase } from '../../src/main/db/client';
import { setting, file as fileTable, staff, task, changeSet } from '../../src/db/schema';

/**
 * Phase 5 (restarted), Round 2 — net-new e2e coverage for this round's
 * biggest new UI surface: `PendingChangeCard` + the chat-docked bulk-approve
 * bar (`EditorScreen.tsx`), which replaced the old `.mz-ed-changes`
 * side-panel entirely. Gwen's Round 2 own `item 5` ask.
 *
 * **Important, disclosed scope note (found while writing this file, not
 * assumed going in):** there is currently no real end-to-end path from a
 * chat-driven agent task to this card. `agents/tools.ts`'s `propose_edit`/
 * `create_file` tool calls insert real `change_set` rows, but `create_file`
 * always writes `file.path` as a logical `"Documents/<name>"` string under
 * a placeholder `folder` row (`ensureDefaultFolder()`, Phase 4-era, never
 * updated for Phase 5) — not a real path under the boss's actual chosen
 * working folder (`settings.defaultFolder`). `FolderTree`'s own listing is a
 * pure `fs.readdirSync` scan of that real chosen folder
 * (`FolderService.scanDir()`), so a chat-created file's row can never
 * surface there, and `EditorScreen` is only reachable by clicking a file in
 * `FolderTree` (confirmed by `Grep`: no other call site renders
 * `EditorScreen` or has any "open this file" affordance from a review
 * card). **This means `PendingChangeCard`/the bulk bar are currently
 * unreachable through any real user flow in the shipped app, not merely
 * untested** — a real integration gap, not just a coverage gap. Flagged to
 * Peter in Gwen's Round 2 report rather than silently worked around.
 *
 * Given that, this file proves the *rendering and accept/reject/bulk-action
 * wiring* of the new UI against a real `change_set`/`task`/`staff` row set,
 * using the same direct-sqlite-seeding technique
 * `tests/e2e/folder-tree-editor.spec.ts`/`ec-02-logout-running-task.spec.ts`
 * already established for a setting this app's own UI can't drive through
 * Playwright (there, a native OS dialog; here, the missing chat→real-folder
 * bridge) — it does NOT claim to exercise the real chat/task pipeline that
 * would create these rows in production, and says so again at the point of
 * use below.
 */
let launched: LaunchedApp;
let page: Page;
let workDir: string;

function buildMinimalDocx(paragraphs: string[]): Promise<Buffer> {
  const zip = new JSZip();
  const body = paragraphs.map((p) => `<w:p><w:r><w:t xml:space="preserve">${p}</w:t></w:r></w:p>`).join('');
  const documentXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    `<w:body>${body}<w:sectPr/></w:body></w:document>`;
  zip.file('word/document.xml', documentXml);
  return zip.generateAsync({ type: 'nodebuffer' });
}

/** Seeds `settings.defaultFolder` plus a `staff`/`task`/`change_set` row set
 * against a `file` row whose `path` already matches exactly what
 * `FolderService.scanDir()` will compute for the real on-disk file
 * (`path.join(workDir, fileName)`) — so when the running app's own
 * `FolderTree` scans the folder and calls `registerFile()`, it dedupes onto
 * this exact pre-seeded `fileId` (see `registerFile()`'s own
 * find-by-path-first logic) instead of minting a fresh one Gwen can't
 * predict. */
function seedPendingChangeFixture(
  dbPath: string,
  args: { folderPath: string; absoluteFilePath: string; fileId: string; staffId: string; staffName: string; provider: string; taskId: string; changeSetId: string; createdAt: number; summary: string },
): void {
  const opened = openDatabase(dbPath);
  opened.db
    .insert(setting)
    .values({ key: 'settings.defaultFolder', value: JSON.stringify(args.folderPath) })
    .onConflictDoUpdate({ target: setting.key, set: { value: JSON.stringify(args.folderPath) } })
    .run();
  opened.db.insert(fileTable).values({ id: args.fileId, path: args.absoluteFilePath, folderId: null, hash: null, mtime: null }).run();
  opened.db
    .insert(staff)
    .values({ id: args.staffId, displayName: args.staffName, role: 'Nhân viên', isDeputy: false, provider: args.provider, tier: 'default' })
    .run();
  opened.db
    .insert(task)
    .values({ id: args.taskId, assigneeStaffId: args.staffId, status: 'needs_review', costMicro: 0, createdAt: args.createdAt })
    .run();
  opened.db
    .insert(changeSet)
    .values({
      id: args.changeSetId,
      taskId: args.taskId,
      fileId: args.fileId,
      opsJson: JSON.stringify({ summary: args.summary, ops: [{ type: 'insert', afterParagraph: -1, text: 'Dòng mới do AI đề xuất' }] }),
      status: 'pending',
    })
    .run();
  opened.sqlite.close();
}

test.beforeEach(async () => {
  launched = await launchApp();
  page = await launched.app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await loginAsSeedAccount(page);
  await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();
  workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-e2e-pending-'));
});

test.afterEach(async () => {
  await closeLaunchedApp(launched);
  fs.rmSync(workDir, { recursive: true, force: true });
});

test('a real pending change_set renders as a floating PendingChangeCard with real staff/time/summary, and Duyệt clears it via the real IPC', async () => {
  const fileName = 'de-xuat.docx';
  const absolutePath = path.join(workDir, fileName);
  fs.writeFileSync(absolutePath, await buildMinimalDocx(['Đoạn gốc']));

  seedPendingChangeFixture(launched.dbPath, {
    folderPath: workDir,
    absoluteFilePath: absolutePath,
    fileId: 'fx-file-1',
    staffId: 'fx-staff-1',
    staffName: 'Lan',
    provider: 'OA',
    taskId: 'fx-task-1',
    changeSetId: 'fx-cs-1',
    createdAt: Date.now() - 2 * 60_000, // 2 minutes ago
    summary: 'Thêm dòng giới thiệu',
  });

  await page.locator('.mz-seg button', { hasText: 'Thư mục' }).click();
  const tree = page.locator('.mz-ft-tree');
  await expect(tree.getByText(fileName)).toBeVisible();
  await tree.getByText(fileName).click();

  await expect(page.locator('.mz-ed-filename')).toHaveText(fileName);

  // The real floating card, not the old side-panel list.
  const card = page.locator('.mz-ed-pending-card');
  await expect(card).toHaveCount(1);
  await expect(card.locator('.mz-ed-pending-card-name')).toHaveText('Lan');
  await expect(card.locator('.mz-ed-pending-card-time')).toHaveText('2 phút trước');
  await expect(card.locator('.mz-ed-pending-card-summary')).toHaveText('Thêm dòng giới thiệu');

  // The chat-docked bulk bar (1 change_set, 1 op).
  await expect(page.locator('.mz-ed-bulk-bar')).toContainText('1 thay đổi');

  // Real "Duyệt" — goes through the real `file.acceptChange` IPC
  // (`FileService.acceptChangeSet()`), not an optimistic client-only update:
  // confirmed by the card disappearing *and* the bulk bar disappearing with
  // it (both come from the same server round trip's fresh `pendingChangeSets`,
  // reloaded via `load()`).
  await card.getByRole('button', { name: 'Duyệt', exact: true }).click();
  await expect(page.locator('.mz-ed-pending-card')).toHaveCount(0);
  await expect(page.locator('.mz-ed-bulk-bar')).not.toBeVisible();

  // And the accept really did write real bytes — the inserted paragraph is
  // now part of the real document content, not just bookkeeping.
  await expect(page.locator('.mz-ed-doc')).toContainText('Dòng mới do AI đề xuất');
});

test('two pending change_sets show a combined op count, and "Duyệt tất cả" clears both through the real IPC, not just the client state', async () => {
  const fileName = 'hop-dong-2.docx';
  const absolutePath = path.join(workDir, fileName);
  fs.writeFileSync(absolutePath, await buildMinimalDocx(['Đoạn gốc 1', 'Đoạn gốc 2']));

  seedPendingChangeFixture(launched.dbPath, {
    folderPath: workDir,
    absoluteFilePath: absolutePath,
    fileId: 'fx-file-2',
    staffId: 'fx-staff-2',
    staffName: 'Minh',
    provider: 'DS',
    taskId: 'fx-task-2',
    changeSetId: 'fx-cs-2',
    createdAt: Date.now() - 30_000, // under a minute
    summary: 'Sửa đoạn 1',
  });

  // A second, independent change_set against the same file (a boss can have
  // more than one proposal pending at once, per `paragraphBlocks()`'s own
  // doc comment) — seeded with a direct second insert, reusing the same
  // open-app's sqlite file.
  const opened = openDatabase(launched.dbPath);
  opened.db
    .insert(task)
    .values({ id: 'fx-task-3', assigneeStaffId: 'fx-staff-2', status: 'needs_review', costMicro: 0, createdAt: Date.now() })
    .run();
  opened.db
    .insert(changeSet)
    .values({
      id: 'fx-cs-3',
      taskId: 'fx-task-3',
      fileId: 'fx-file-2',
      opsJson: JSON.stringify({
        summary: 'Sửa đoạn 2',
        ops: [
          { type: 'insert', afterParagraph: 0, text: 'Chèn thêm' },
          { type: 'delete', paragraph: 1 },
        ],
      }),
      status: 'pending',
    })
    .run();
  opened.sqlite.close();

  await page.locator('.mz-seg button', { hasText: 'Thư mục' }).click();
  const tree = page.locator('.mz-ft-tree');
  await expect(tree.getByText(fileName)).toBeVisible();
  await tree.getByText(fileName).click();

  await expect(page.locator('.mz-ed-pending-card')).toHaveCount(2);
  // 1 op (first change_set) + 2 ops (second change_set) = 3.
  await expect(page.locator('.mz-ed-bulk-bar')).toContainText('3 thay đổi');

  await page.locator('.mz-ed-bulk-bar').getByRole('button', { name: 'Duyệt tất cả' }).click();
  await expect(page.locator('.mz-ed-pending-card')).toHaveCount(0);
  await expect(page.locator('.mz-ed-bulk-bar')).not.toBeVisible();
});

test('a deputy-run change_set (no human staff assignee) falls back to "Mazen", never a blank name', async () => {
  const fileName = 'deputy-doc.docx';
  const absolutePath = path.join(workDir, fileName);
  fs.writeFileSync(absolutePath, await buildMinimalDocx(['Nội dung']));

  const opened = openDatabase(launched.dbPath);
  opened.db
    .insert(setting)
    .values({ key: 'settings.defaultFolder', value: JSON.stringify(workDir) })
    .onConflictDoUpdate({ target: setting.key, set: { value: JSON.stringify(workDir) } })
    .run();
  opened.db.insert(fileTable).values({ id: 'fx-file-4', path: absolutePath, folderId: null, hash: null, mtime: null }).run();
  // Task with no `assigneeStaffId` at all — the real "deputy ran this
  // itself" shape `FileService.openFile()`'s doc comment describes.
  opened.db.insert(task).values({ id: 'fx-task-4', assigneeStaffId: null, status: 'needs_review', costMicro: 0, createdAt: Date.now() }).run();
  opened.db
    .insert(changeSet)
    .values({
      id: 'fx-cs-4',
      taskId: 'fx-task-4',
      fileId: 'fx-file-4',
      opsJson: JSON.stringify({ summary: 'Mazen tự xử lý', ops: [{ type: 'insert', afterParagraph: -1, text: 'x' }] }),
      status: 'pending',
    })
    .run();
  opened.sqlite.close();

  await page.locator('.mz-seg button', { hasText: 'Thư mục' }).click();
  const tree = page.locator('.mz-ft-tree');
  await expect(tree.getByText(fileName)).toBeVisible();
  await tree.getByText(fileName).click();

  const card = page.locator('.mz-ed-pending-card');
  await expect(card).toHaveCount(1);
  await expect(card.locator('.mz-ed-pending-card-name')).toHaveText('Mazen');
  // No crash, no blank relative-time string either — `createdAt` is real
  // here (the task row's own), just the staff identity that's null.
  await expect(card.locator('.mz-ed-pending-card-time')).toHaveText('vừa xong');
});
