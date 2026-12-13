import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { TaskService } from '../../src/main/services/task-service';
import { registerTaskIpc } from '../../src/main/ipc/task';
import { IPC } from '../../src/shared/ipc-channels';
import { task } from '../../src/db/schema';

/**
 * EC-02 (docs/test-plan/TEST_CASES.md, SPEC.md §9) — net-new coverage for
 * `TaskService.countActive()` and its IPC channel (`IPC.task.countActive`),
 * both added this round (gated UI-fidelity cycle, Round 2) to finally wire
 * `LogoutConfirmDialog`'s `runningTaskCount` prop to a real count. Confirmed
 * by grep before writing this file: `tests/unit/ipc-contract-phase4.spec.ts`
 * (Phase 4, predates this round's addition) only exercises `task.get`/
 * `task.approve`, never `task.countActive` — this is a new file, not an
 * edit to that one, per the "never edit an existing test file" rule.
 */

function makeFakeIpcMain() {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  return {
    handle: vi.fn((channel: string, handler: (event: unknown, ...args: unknown[]) => unknown) => {
      handlers.set(channel, handler);
    }),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test double: each call site asserts its own expected shape
    invoke: async (channel: string, event: unknown, ...args: unknown[]): Promise<any> => {
      const handler = handlers.get(channel);
      if (!handler) throw new Error(`no handler registered for ${channel}`);
      return handler(event, ...args);
    },
  };
}

const mainFrame = { id: 'main-frame' };
const legitEvent = { senderFrame: mainFrame };
const rogueEvent = { senderFrame: { id: 'rogue-frame' } };
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- test double, not a real Electron BrowserWindow
const fakeMainWindow = { webContents: { mainFrame } } as any;

describe('TaskService.countActive (EC-02)', () => {
  let tmpDir: string;
  let opened: OpenedDatabase;
  let taskService: TaskService;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-task-logout-test-'));
    opened = openDatabase(path.join(tmpDir, 'mazentas.db'));
    opened.migrate();
    taskService = new TaskService(opened.db);
  });

  afterEach(() => {
    if (opened.sqlite.open) opened.sqlite.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  function addTask(id: string, status: string): void {
    opened.db.insert(task).values({ id, parentTaskId: null, assigneeStaffId: null, status, stepIndex: 0, costMicro: 0, createdAt: Date.now() }).run();
  }

  it('returns 0 when there are no task rows at all', () => {
    expect(taskService.countActive()).toBe(0);
  });

  it('counts queued/running/waiting_file as in-flight', () => {
    addTask('a', 'queued');
    addTask('b', 'running');
    addTask('c', 'waiting_file');
    expect(taskService.countActive()).toBe(3);
  });

  it('excludes needs_review — already boss-facing, not blocked on the agent', () => {
    addTask('a', 'needs_review');
    expect(taskService.countActive()).toBe(0);
  });

  it('excludes every terminal status (done/approved/rejected/stopped)', () => {
    addTask('a', 'done');
    addTask('b', 'approved');
    addTask('c', 'rejected');
    addTask('d', 'stopped');
    expect(taskService.countActive()).toBe(0);
  });

  it('a mix of in-flight and terminal tasks counts only the in-flight ones', () => {
    addTask('a', 'running');
    addTask('b', 'done');
    addTask('c', 'queued');
    addTask('d', 'needs_review');
    expect(taskService.countActive()).toBe(2);
  });
});

describe('IPC task.countActive (TC-SEC-004)', () => {
  let tmpDir: string;
  let opened: OpenedDatabase;
  let taskService: TaskService;
  let ipcMain: ReturnType<typeof makeFakeIpcMain>;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-ipc-task-countactive-test-'));
    opened = openDatabase(path.join(tmpDir, 'mazentas.db'));
    opened.migrate();
    opened.db.insert(task).values({ id: 'running-1', parentTaskId: null, assigneeStaffId: null, status: 'running', stepIndex: 0, costMicro: 0, createdAt: Date.now() }).run();

    taskService = new TaskService(opened.db);
    ipcMain = makeFakeIpcMain();
    registerTaskIpc(ipcMain as never, fakeMainWindow, taskService);
  });

  afterEach(() => {
    if (opened.sqlite.open) opened.sqlite.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('rejects a call carrying any args (the channel takes none) before TaskService.countActive is called', async () => {
    const spy = vi.spyOn(taskService, 'countActive');
    const result = await ipcMain.invoke(IPC.task.countActive, legitEvent, 'unexpected-arg');
    expect(result).toEqual({ ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } });
    expect(spy).not.toHaveBeenCalled();
  });

  it('rejects a well-formed call whose senderFrame is not the main window', async () => {
    const spy = vi.spyOn(taskService, 'countActive');
    const result = await ipcMain.invoke(IPC.task.countActive, rogueEvent);
    expect(result).toEqual({ ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } });
    expect(spy).not.toHaveBeenCalled();
  });

  it('accepts a well-formed call from the main window frame and returns the real count', async () => {
    const result = await ipcMain.invoke(IPC.task.countActive, legitEvent);
    expect(result).toEqual({ ok: true, data: 1 });
  });
});
