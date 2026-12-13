import type { BrowserWindow, IpcMain, IpcMainInvokeEvent } from 'electron';
import { z } from 'zod';
import { IPC } from '@shared/ipc-channels';
import type { IpcResult, TaskSummary } from '@shared/types';
import type { TaskService } from '../services/task-service';
import { getLogger } from '../logger';
import { isFromMainWindow } from './guard';

const logger = getLogger('ipc.task');

const taskIdArgsSchema = z.tuple([z.string().trim().min(1).max(200)]);
const emptyArgsSchema = z.tuple([]);

/** Phase 4 — design frame E7's "Duyệt" button + the renderer's live-status
 * refresh (see `src/shared/types.ts`'s `ReviewTaskEntry` doc comment).
 * "Yêu cầu sửa" has no handler here on purpose — it is pure client-side
 * navigation (open the assignee's DM, prefill the composer), never an IPC
 * call, per TC-FLOW-011/E13's "sếp vẫn là người gửi". */
export function registerTaskIpc(ipcMain: IpcMain, mainWindow: BrowserWindow, taskService: TaskService): void {
  const guard = (event: IpcMainInvokeEvent): boolean => isFromMainWindow(event, mainWindow);

  ipcMain.handle(IPC.task.get, (event, ...rawArgs): IpcResult<TaskSummary | null> => {
    const parsed = taskIdArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.task.get.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    return { ok: true, data: taskService.get(...parsed.data) };
  });

  ipcMain.handle(IPC.task.approve, (event, ...rawArgs): IpcResult<TaskSummary> => {
    const parsed = taskIdArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.task.approve.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      return { ok: true, data: taskService.approve(...parsed.data) };
    } catch (err) {
      return { ok: false, error: { code: 'unknown', message: err instanceof Error ? err.message : 'Có lỗi xảy ra.' } };
    }
  });

  // EC-02 — see `TaskService.countActive()`'s own doc comment for why this
  // exists and what it counts.
  ipcMain.handle(IPC.task.countActive, (event, ...rawArgs): IpcResult<number> => {
    const parsed = emptyArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.task.countActive.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    return { ok: true, data: taskService.countActive() };
  });
}
