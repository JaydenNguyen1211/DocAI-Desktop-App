import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { FileService } from '../../src/main/services/file-service';
import { task, staff } from '../../src/db/schema';

/**
 * Phase 5 (restarted) — Round 2: `ChangeSetDto` grew `createdAt`/`staffName`/
 * `staffProvider` this round so the Editors screen's floating review card
 * (`Word/05.png`/`06.png`) can show "Minh · vừa xong" instead of an anonymous
 * side-panel list (Kathy's Round 1 rescore flagged the persistent
 * `.mz-ed-changes` list as the screen's single largest remaining gap — see
 * `docs/TEST_RESULTS.md`'s "Phase 5 (restarted) — Round 1 (Kathy)" section).
 * This file proves `FileService.openFile()`'s own `task`/`staff` LEFT JOIN
 * actually populates those fields end to end against a real sqlite DB — not
 * just that the type compiles. No prior file under this name exists
 * (confirmed via `Glob` before writing this), so this is a new file, not an
 * edit to an existing one.
 */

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

describe('FileService — pending change_set staff/time metadata (Phase 5 restarted, Round 2)', () => {
  let tmpDir: string;
  let workDir: string;
  let opened: OpenedDatabase;
  let fileService: FileService;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-pending-meta-test-'));
    workDir = path.join(tmpDir, 'work');
    fs.mkdirSync(workDir);
    process.env.MAZENTAS_VERSIONS_DIR = path.join(tmpDir, 'versions');
    opened = openDatabase(path.join(tmpDir, 'mazentas.db'));
    opened.migrate();
    fileService = new FileService(opened.db);
  });

  afterEach(() => {
    delete process.env.MAZENTAS_VERSIONS_DIR;
    if (opened.sqlite.open) opened.sqlite.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  function seedTask(id: string, assigneeStaffId: string | null, createdAt: number): void {
    opened.db.insert(task).values({ id, parentTaskId: null, assigneeStaffId, status: 'needs_review', stepIndex: 0, costMicro: 0, createdAt }).run();
  }

  function seedStaff(id: string, displayName: string, provider: string): void {
    opened.db.insert(staff).values({ id, displayName, role: 'Soạn thảo văn bản', isDeputy: false, provider, tier: 'basic', status: 'active' }).run();
  }

  it('fills staffName/staffProvider/createdAt from the proposing task/staff when an assignee exists', async () => {
    const docxPath = path.join(workDir, 'hop-dong.docx');
    fs.writeFileSync(docxPath, await buildMinimalDocx(['Người sử dụng lao động có quyền điều hành']));
    const fileId = fileService.registerFile(null, docxPath);

    seedStaff('staff-minh', 'Minh', 'CL');
    const taskCreatedAt = Date.now() - 5_000;
    seedTask('task-1', 'staff-minh', taskCreatedAt);

    fileService.proposeChange('task-1', fileId, [{ type: 'delete', paragraph: 0 }], 'Thay 1 chỗ "Người sử dụng lao động" → "Bên A"');

    const result = await fileService.openFile(fileId);
    expect(result.pendingChangeSets).toHaveLength(1);
    const cs = result.pendingChangeSets[0]!;
    expect(cs.staffName).toBe('Minh');
    expect(cs.staffProvider).toBe('CL');
    expect(cs.createdAt).toBe(taskCreatedAt);
    expect(cs.summary).toBe('Thay 1 chỗ "Người sử dụng lao động" → "Bên A"');
  });

  it('leaves staffName/staffProvider null (never throws) for a deputy-run task with no human assignee', async () => {
    const docxPath = path.join(workDir, 'hop-dong-2.docx');
    fs.writeFileSync(docxPath, await buildMinimalDocx(['Điều khoản chung']));
    const fileId = fileService.registerFile(null, docxPath);

    const taskCreatedAt = Date.now();
    seedTask('task-2', null, taskCreatedAt);
    fileService.proposeChange('task-2', fileId, [{ type: 'delete', paragraph: 0 }], 'Xoá điều khoản');

    const result = await fileService.openFile(fileId);
    expect(result.pendingChangeSets).toHaveLength(1);
    const cs = result.pendingChangeSets[0]!;
    expect(cs.staffName).toBeNull();
    expect(cs.staffProvider).toBeNull();
    expect(cs.createdAt).toBe(taskCreatedAt);
  });

  it('proposeChange()/acceptChangeSet()/rejectChangeSet()\'s own narrower selects leave the new fields null, by design', async () => {
    const docxPath = path.join(workDir, 'hop-dong-3.docx');
    fs.writeFileSync(docxPath, await buildMinimalDocx(['Một đoạn văn']));
    const fileId = fileService.registerFile(null, docxPath);
    seedStaff('staff-lan', 'Lan', 'OA');
    seedTask('task-3', 'staff-lan', Date.now());

    const proposed = fileService.proposeChange('task-3', fileId, [{ type: 'delete', paragraph: 0 }], 'Xoá đoạn');
    expect(proposed.staffName).toBeNull();
    expect(proposed.staffProvider).toBeNull();
    expect(proposed.createdAt).toBeNull();

    const accepted = await fileService.acceptChangeSet(proposed.id);
    expect(accepted.staffName).toBeNull();
    expect(accepted.createdAt).toBeNull();
  });
});
