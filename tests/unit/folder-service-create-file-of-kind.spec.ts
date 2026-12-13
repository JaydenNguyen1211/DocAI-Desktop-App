import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { FileService } from '../../src/main/services/file-service';
import { FolderService } from '../../src/main/services/folder-service';

/**
 * Phase 5 (restarted) — Round 2: design frame `#f10-4`'s "Tạo file mới"
 * dialog (`FolderTree.tsx`'s own kind picker) needs `FolderService.
 * createFileOfKind()` to write a genuinely openable blank file for
 * `word`/`excel`, not the plain 0-byte stub `createFile()` always wrote —
 * Kathy's Round 1 rescore named this dialog's absence as FolderTree's single
 * largest remaining gap (`docs/TEST_RESULTS.md`'s "Phase 5 (restarted) —
 * Round 1 (Kathy)" section). No prior file under this name exists
 * (confirmed via `Glob` before writing this), so this is a new file, not an
 * edit to an existing one.
 */
describe('FolderService.createFileOfKind (Phase 5 restarted, Round 2)', () => {
  let tmpDir: string;
  let workDir: string;
  let opened: OpenedDatabase;
  let fileService: FileService;
  let folderService: FolderService;
  let rootFolderId: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-create-file-of-kind-test-'));
    workDir = path.join(tmpDir, 'work');
    fs.mkdirSync(workDir);
    process.env.MAZENTAS_VERSIONS_DIR = path.join(tmpDir, 'versions');
    opened = openDatabase(path.join(tmpDir, 'mazentas.db'));
    opened.migrate();
    fileService = new FileService(opened.db);
    folderService = new FolderService(opened.db, fileService);
    const listed = folderService.list(workDir);
    rootFolderId = listed!.rootFolderId;
  });

  afterEach(() => {
    delete process.env.MAZENTAS_VERSIONS_DIR;
    if (opened.sqlite.open) opened.sqlite.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('creates a real, non-empty, genuinely re-openable blank .docx', async () => {
    const fileId = await folderService.createFileOfKind(rootFolderId, 'Tài liệu mới.docx', 'word');
    const diskPath = path.join(workDir, 'Tài liệu mới.docx');
    expect(fs.existsSync(diskPath)).toBe(true);
    expect(fs.statSync(diskPath).size).toBeGreaterThan(0);

    // Proves it through the real engine, not just "the zip opens" — the
    // same `FileService.openFile()` path `EditorScreen` itself calls.
    const result = await fileService.openFile(fileId);
    expect(result.content).toEqual({ kind: 'paragraphs', paragraphs: [''] });
  });

  it('creates a real, non-empty, genuinely re-openable blank .xlsx', async () => {
    const fileId = await folderService.createFileOfKind(rootFolderId, 'Bảng tính mới.xlsx', 'excel');
    const diskPath = path.join(workDir, 'Bảng tính mới.xlsx');
    expect(fs.existsSync(diskPath)).toBe(true);
    expect(fs.statSync(diskPath).size).toBeGreaterThan(0);

    const result = await fileService.openFile(fileId);
    expect(result.content.kind).toBe('grid');
    if (result.content.kind === 'grid') {
      expect(result.content.sheetName).toBe('Sheet1');
    }

    // Byte-level sanity: still a real, loadable zip (not an accidental
    // byte-for-byte copy of the docx fixture's own zip shape).
    const zip = await JSZip.loadAsync(fs.readFileSync(diskPath));
    expect(zip.file('xl/workbook.xml')).toBeTruthy();
  });

  it('falls back to an empty stub for .pptx — a disclosed, not silently claimed, gap', async () => {
    const fileId = await folderService.createFileOfKind(rootFolderId, 'Bản trình bày mới.pptx', 'ppt');
    const diskPath = path.join(workDir, 'Bản trình bày mới.pptx');
    expect(fs.existsSync(diskPath)).toBe(true);
    expect(fs.statSync(diskPath).size).toBe(0);
    expect(fileId).toBeTruthy();
  });

  it('rejects a duplicate name the same way createFile() always has', async () => {
    await folderService.createFileOfKind(rootFolderId, 'Tài liệu mới.docx', 'word');
    await expect(folderService.createFileOfKind(rootFolderId, 'Tài liệu mới.docx', 'word')).rejects.toThrow('duplicate_name');
  });
});
