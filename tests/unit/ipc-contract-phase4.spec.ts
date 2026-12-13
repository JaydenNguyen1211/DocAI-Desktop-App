import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { IPC } from '../../src/shared/ipc-channels';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { TaskService } from '../../src/main/services/task-service';
import { registerTaskIpc } from '../../src/main/ipc/task';
import { staff, task } from '../../src/db/schema';

/**
 * TC-SEC-004 extended to Phase 4's one new handler module
 * (`registerTaskIpc`) — same zod-schema + `isFromMainWindow` guard pattern
 * already proven for Phases 1–3's handlers in `tests/unit/ipc-contract*.spec.ts`
 * (none of which this file touches, per the "never edit an existing spec
 * file" rule).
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

describe('Phase 4 IPC handlers (TC-SEC-004)', () => {
  let tmpDir: string;
  let opened: OpenedDatabase;
  let taskService: TaskService;
  let ipcMain: ReturnType<typeof makeFakeIpcMain>;
  let needsReviewTaskId: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-ipc-phase4-test-'));
    opened = openDatabase(path.join(tmpDir, 'mazentas.db'));
    opened.migrate();
    opened.db.insert(staff).values({ id: 'thu', displayName: 'Thu', role: 'Kế toán thuế', isDeputy: false, provider: 'CL', tier: 'Sonnet', status: 'active' }).run();
    needsReviewTaskId = 'task-needs-review';
    opened.db
      .insert(task)
      .values({ id: needsReviewTaskId, parentTaskId: null, assigneeStaffId: 'thu', status: 'needs_review', stepIndex: 0, costMicro: 100, createdAt: Date.now() })
      .run();

    taskService = new TaskService(opened.db);
    ipcMain = makeFakeIpcMain();
    registerTaskIpc(ipcMain as never, fakeMainWindow, taskService);
  });

  afterEach(() => {
    if (opened.sqlite.open) opened.sqlite.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe('task.get', () => {
    it('rejects a malformed (empty) task id before TaskService.get is called', async () => {
      const spy = vi.spyOn(taskService, 'get');
      const result = await ipcMain.invoke(IPC.task.get, legitEvent, '');
      expect(result).toEqual({ ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } });
      expect(spy).not.toHaveBeenCalled();
    });

    it('rejects a well-formed call whose senderFrame is not the main window', async () => {
      const spy = vi.spyOn(taskService, 'get');
      const result = await ipcMain.invoke(IPC.task.get, rogueEvent, needsReviewTaskId);
      expect(result).toEqual({ ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } });
      expect(spy).not.toHaveBeenCalled();
    });

    it('accepts a well-formed call from the main window frame', async () => {
      const result = await ipcMain.invoke(IPC.task.get, legitEvent, needsReviewTaskId);
      expect(result.ok).toBe(true);
      expect(result.data.status).toBe('needs_review');
    });

    it('returns ok:true with null data for an unknown task id, never an error', async () => {
      const result = await ipcMain.invoke(IPC.task.get, legitEvent, 'does-not-exist');
      expect(result).toEqual({ ok: true, data: null });
    });
  });

  describe('task.approve', () => {
    it('rejects a malformed (empty) task id before TaskService.approve is called', async () => {
      const spy = vi.spyOn(taskService, 'approve');
      const result = await ipcMain.invoke(IPC.task.approve, legitEvent, '');
      expect(result).toEqual({ ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } });
      expect(spy).not.toHaveBeenCalled();
    });

    it('rejects a well-formed call whose senderFrame is not the main window', async () => {
      const spy = vi.spyOn(taskService, 'approve');
      const result = await ipcMain.invoke(IPC.task.approve, rogueEvent, needsReviewTaskId);
      expect(result).toEqual({ ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } });
      expect(spy).not.toHaveBeenCalled();
    });

    it('accepts a well-formed call and approves the task', async () => {
      const result = await ipcMain.invoke(IPC.task.approve, legitEvent, needsReviewTaskId);
      expect(result.ok).toBe(true);
      expect(result.data.status).toBe('approved');
    });

    it('surfaces a typed error (not a thrown exception) for a task that is not awaiting review', async () => {
      const result = await ipcMain.invoke(IPC.task.approve, legitEvent, needsReviewTaskId);
      expect(result.ok).toBe(true);
      const second = await ipcMain.invoke(IPC.task.approve, legitEvent, needsReviewTaskId);
      expect(second.ok).toBe(false);
    });
  });
});
