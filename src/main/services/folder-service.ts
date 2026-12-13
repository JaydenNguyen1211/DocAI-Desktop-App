import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { eq } from 'drizzle-orm';
import { folder } from '../../db/schema';
import type * as schema from '../../db/schema';
import type { FileKind, FolderListResult, FolderNode } from '@shared/types';
import { fileKindForName } from '@shared/file-kind';
import { FileService, assertSafeSegmentName } from './file-service';
import { getLogger } from '../logger';

const logger = getLogger('folder');

/**
 * Phase 5 (restarted) — the real, fs-backed working-folder tree (design
 * frame E10, `FolderTree`). The `folder` table (§5) has no parent/name
 * columns, only `path`/`is_default` — the actual hierarchy comes from a
 * fresh recursive `fs` scan every `list()` call, not a maintained DB tree;
 * `folder`/`file` rows are an id registry over real paths, not the
 * structure itself. Idempotent across re-scans: an already-registered path
 * keeps its id.
 */
export class FolderService {
  constructor(
    private readonly db: BetterSQLite3Database<typeof schema>,
    private readonly fileService: FileService,
  ) {}

  private registerFolder(absolutePath: string): string {
    const existing = this.db.select().from(folder).where(eq(folder.path, absolutePath)).get();
    if (existing) return existing.id;
    const id = crypto.randomUUID();
    this.db.insert(folder).values({ id, path: absolutePath, isDefault: false }).run();
    return id;
  }

  private scanDir(absolutePath: string, rootPath: string): FolderNode[] {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(absolutePath, { withFileTypes: true });
    } catch (err) {
      logger.warn('folder.scan.failed', { message: err instanceof Error ? err.message : String(err) });
      return [];
    }
    const nodes: FolderNode[] = [];
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(absolutePath, entry.name);
      const relativePath = path.relative(rootPath, full);
      if (entry.isDirectory()) {
        const id = this.registerFolder(full);
        nodes.push({ type: 'folder', id, name: entry.name, relativePath, children: this.scanDir(full, rootPath) });
      } else if (entry.isFile()) {
        const id = this.fileService.registerFile(this.registerFolder(absolutePath), full);
        nodes.push({ type: 'file', id, name: entry.name, relativePath, fileKind: fileKindForName(entry.name) });
      }
    }
    return nodes;
  }

  /** `rootPath` comes from `SettingsService.get('defaultFolder')` — `null`
   * there means no working folder has been chosen yet, which `ipc/folder.ts`
   * surfaces as `null` data here too (not an error — `FolderTree` shows its
   * own "chưa chọn thư mục" empty state for that). */
  list(rootPath: string): FolderListResult | null {
    if (!fs.existsSync(rootPath)) throw new Error('folder_missing');
    const rootFolderId = this.registerFolder(rootPath);
    this.db.update(folder).set({ isDefault: true }).where(eq(folder.id, rootFolderId)).run();
    const nodes = this.scanDir(rootPath, rootPath);
    return { rootPath, rootFolderId, nodes };
  }

  rename(folderId: string, newName: string): void {
    assertSafeSegmentName(newName);
    const row = this.db.select().from(folder).where(eq(folder.id, folderId)).get();
    if (!row) throw new Error('folder not found');
    const dir = path.dirname(row.path);
    const newPath = path.join(dir, newName);
    if (fs.existsSync(newPath)) throw new Error('duplicate_name');
    fs.renameSync(row.path, newPath);
    this.cascadePathRename(row.path, newPath);
  }

  /** Every registered descendant `folder`/`file` row stores a full absolute
   * path (no parent-id linkage to rewrite) — renaming/moving a directory on
   * disk means every row whose path started with the old prefix needs the
   * same prefix swap, done here in one pass per rename. */
  private cascadePathRename(oldPrefix: string, newPrefix: string): void {
    this.db.update(folder).set({ path: newPrefix }).where(eq(folder.path, oldPrefix)).run();
    const allFolders = this.db.select().from(folder).all();
    for (const f of allFolders) {
      if (f.path.startsWith(oldPrefix + path.sep)) {
        this.db.update(folder).set({ path: newPrefix + f.path.slice(oldPrefix.length) }).where(eq(folder.id, f.id)).run();
      }
    }
    // Files are rewritten by `FileService` directly via its own table — this
    // service reaches in via a tiny bridge method rather than duplicating
    // the file table's own query here.
    this.fileService.cascadePathPrefixRename(oldPrefix, newPrefix);
  }

  createChild(parentFolderId: string, name: string): string {
    assertSafeSegmentName(name);
    const parent = this.db.select().from(folder).where(eq(folder.id, parentFolderId)).get();
    if (!parent) throw new Error('parent folder not found');
    const newPath = path.join(parent.path, name);
    if (fs.existsSync(newPath)) throw new Error('duplicate_name');
    fs.mkdirSync(newPath);
    return this.registerFolder(newPath);
  }

  createFile(parentFolderId: string, name: string): string {
    assertSafeSegmentName(name);
    const parent = this.db.select().from(folder).where(eq(folder.id, parentFolderId)).get();
    if (!parent) throw new Error('parent folder not found');
    const newPath = path.join(parent.path, name);
    if (fs.existsSync(newPath)) throw new Error('duplicate_name');
    fs.writeFileSync(newPath, '');
    return this.fileService.registerFile(parentFolderId, newPath);
  }

  /** Design frame `#f10-4`'s "Tạo file mới" dialog — `FolderTree`'s own
   * right-click "File mới trong {folder}" now opens this, not the plain
   * inline name box `createFile()` above still serves for anything else.
   * Writes `FileService.blankBufferForKind()`'s real, genuinely openable
   * blank content when the kind supports it (`word`/`excel`); falls back
   * to the same empty-buffer behavior `createFile()` always had for `ppt`
   * (disclosed gap, see that method's own doc comment) or anything else. */
  async createFileOfKind(parentFolderId: string, name: string, kind: FileKind): Promise<string> {
    assertSafeSegmentName(name);
    const parent = this.db.select().from(folder).where(eq(folder.id, parentFolderId)).get();
    if (!parent) throw new Error('parent folder not found');
    const newPath = path.join(parent.path, name);
    if (fs.existsSync(newPath)) throw new Error('duplicate_name');
    const blank = await this.fileService.blankBufferForKind(kind);
    fs.writeFileSync(newPath, blank ?? Buffer.alloc(0));
    return this.fileService.registerFile(parentFolderId, newPath);
  }

  /** Cascades through every registered file under the folder (via
   * `FileService.deleteFile`, so bookkeeping cleanup is identical to an
   * ordinary single-file delete), every descendant folder row, then removes
   * the directory from disk in one recursive sweep — covers any on-disk
   * entry never registered as a `file`/`folder` row too. */
  deleteFolder(folderId: string): void {
    const row = this.db.select().from(folder).where(eq(folder.id, folderId)).get();
    if (!row) return;
    const allFolders = this.db.select().from(folder).all();
    const descendantFolderIds = allFolders.filter((f) => f.path === row.path || f.path.startsWith(row.path + path.sep)).map((f) => f.id);
    for (const descendantId of descendantFolderIds) {
      this.fileService.deleteFilesUnderFolder(descendantId);
      this.db.delete(folder).where(eq(folder.id, descendantId)).run();
    }
    try {
      fs.rmSync(row.path, { recursive: true, force: true });
    } catch (err) {
      logger.warn('folder.delete.failed', { message: err instanceof Error ? err.message : String(err) });
    }
  }
}

export { assertSafeSegmentName };
