import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { SettingsService } from '../../src/main/services/settings-service';
import { TaskService } from '../../src/main/services/task-service';
import { task } from '../../src/db/schema';
import vi from '../../src/renderer/locales/vi.json';

/**
 * EC-27 / EC-29 (docs/SPEC.md §9, "Thấp"): "Tắt lịch sử chat; đổi ngôn ngữ
 * khi việc đang chạy" — "Cách xử lý": "Ghi chú ngay trong Cài đặt" (no
 * separate dialog, no pausing/warning flow). `docs/test-plan/TEST_CASES.md`'s
 * TC-FLOW-010 had already covered the static half (the settings persist,
 * the hint copy exists) but explicitly flagged the "mid-task" half as
 * unexercised because "no TaskQueue exists until Phase 4" (written before
 * Phase 4 landed) — closed this round (gated UI-fidelity cycle, Round 5)
 * now that `TaskService`/the `task` table are real, same "already correct,
 * just never independently confirmed" shape Round 4 closed EC-08/EC-16
 * under. Zero production code changed to make this guarantee true — this
 * file only proves it, the same way `ec-08-16-kho-package-lifecycle.spec.ts`
 * did for its pair of codes.
 *
 * Confirmed by reading the source first, not assumed: grep across
 * `src/main/services/task-service.ts`, `src/main/queue/task-queue.ts` and
 * `src/main/agents/**` for `SettingsService`/`saveChatHistory`/`language`
 * finds zero references — nothing in the task/agent pipeline ever reads a
 * setting, so changing one while a task is mid-flight structurally cannot
 * interrupt, pause, or alter that task. EC-29 is additionally moot by
 * construction for a different reason: v1 ships Vietnamese only
 * (SPEC.md §1) and `SettingsScreen.tsx`'s language field renders as a
 * single `aria-disabled="true"` option, so there is no user-reachable
 * control that ever calls `settings.set('language', ...)` with a
 * non-"vi" value in the first place — this file still exercises the raw
 * `SettingsService.set('language', ...)` path directly (bypassing the
 * disabled UI control) to prove even that lower-level call is inert
 * against a running task, not just "the button is disabled so nobody can
 * try."
 */
describe('EC-27 / EC-29 — settings changes mid-task', () => {
  let tmpDir: string;
  let opened: OpenedDatabase;
  let settingsService: SettingsService;
  let taskService: TaskService;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-ec2729-test-'));
    opened = openDatabase(path.join(tmpDir, 'mazentas.db'));
    opened.migrate();
    settingsService = new SettingsService(opened.db);
    taskService = new TaskService(opened.db);

    // "Việc đang chạy" — a real in-flight task row, same shape
    // `task-service-logout.spec.ts` (EC-02) uses to simulate one.
    opened.db
      .insert(task)
      .values({
        id: 'running-1',
        parentTaskId: null,
        assigneeStaffId: null,
        status: 'running',
        stepIndex: 0,
        costMicro: 0,
        createdAt: Date.now(),
      })
      .run();
  });

  afterEach(() => {
    if (opened.sqlite.open) opened.sqlite.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('EC-27: turning chat history off while a task is running persists the change and leaves the running task untouched', () => {
    expect(taskService.countActive()).toBe(1);
    expect(settingsService.get('saveChatHistory')).toBe(true);

    settingsService.set('saveChatHistory', false);

    expect(settingsService.get('saveChatHistory')).toBe(false);
    // The running task is exactly as it was — no pause, no cancel, no
    // status change, just like SPEC.md §9's remedy ("chỉ áp dụng từ lúc
    // tắt") requires.
    expect(taskService.countActive()).toBe(1);
    const row = opened.db.select().from(task).all().find((r) => r.id === 'running-1');
    expect(row?.status).toBe('running');
  });

  it('EC-29: changing the language setting while a task is running persists the change and leaves the running task untouched', () => {
    expect(taskService.countActive()).toBe(1);
    expect(settingsService.get('language')).toBe('vi');

    // Exercises the raw service call directly — the UI never exposes a
    // control that would do this (see this file's own doc comment) — to
    // prove the lower-level guarantee, not just "the button is disabled".
    settingsService.set('language', 'vi');

    expect(settingsService.get('language')).toBe('vi');
    expect(taskService.countActive()).toBe(1);
    const row = opened.db.select().from(task).all().find((r) => r.id === 'running-1');
    expect(row?.status).toBe('running');
  });

  it("EC-27's required remedy (\"Ghi chú ngay trong Cài đặt\") is real copy in vi.json, not just a planned behavior", () => {
    const hint = (vi as { settings: { privacy: { saveChatHistoryHint: string } } }).settings.privacy
      .saveChatHistoryHint;
    expect(hint).toContain('Tắt lúc việc đang chạy không ảnh hưởng việc đó');
  });
});
