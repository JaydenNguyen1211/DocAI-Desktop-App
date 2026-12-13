import { app, type BrowserWindow, type IpcMain } from 'electron';
import { z } from 'zod';
import { IPC } from '@shared/ipc-channels';
import type { AppInfo, IpcResult } from '@shared/types';
import { getLogger } from '../logger';
import { isFromMainWindow } from './guard';

const logger = getLogger('ipc.app');

const emptyArgsSchema = z.tuple([]);

export function registerAppIpc(ipcMain: IpcMain, mainWindow: BrowserWindow): void {
  ipcMain.handle(IPC.app.getVersion, (event, ...rawArgs): IpcResult<AppInfo> => {
    const parsed = emptyArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !isFromMainWindow(event, mainWindow)) {
      logger.warn('ipc.app.getVersion.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    return { ok: true, data: { name: app.getName(), version: app.getVersion() } };
  });

  ipcMain.handle(IPC.app.ping, (event, ...rawArgs): IpcResult<'pong'> => {
    const parsed = emptyArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !isFromMainWindow(event, mainWindow)) {
      logger.warn('ipc.app.ping.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    return { ok: true, data: 'pong' };
  });
}
