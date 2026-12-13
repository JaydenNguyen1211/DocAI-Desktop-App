import type { BrowserWindow, IpcMain, IpcMainInvokeEvent } from 'electron';
import { z } from 'zod';
import { IPC } from '@shared/ipc-channels';
import type { FileKind, FolderListResult, IpcResult } from '@shared/types';
import type { FolderService } from '../services/folder-service';
import type { SettingsService } from '../services/settings-service';
import { getLogger } from '../logger';
import { isFromMainWindow } from './guard';

const logger = getLogger('ipc.folder');

const emptyArgsSchema = z.tuple([]);
const renameArgsSchema = z.tuple([z.string().trim().min(1).max(200), z.string().trim().min(1).max(255)]);
const createArgsSchema = z.tuple([z.string().trim().min(1).max(200), z.string().trim().min(1).max(255)]);
const createOfKindArgsSchema = z.tuple([
  z.string().trim().min(1).max(200),
  z.string().trim().min(1).max(255),
  z.enum(['word', 'excel', 'ppt', 'pdf', 'image', 'other']),
]);
const folderIdArgsSchema = z.tuple([z.string().trim().min(1).max(200)]);

/**
 * Phase 5 (restarted) — `FolderTree`'s real reads/writes against the boss's
 * chosen working folder (`SettingsService.get('defaultFolder')`). `list`
 * returning `null` (no folder chosen yet) is a normal, successful `ok:true`
 * result, not an error — `FolderTree` renders its own empty state for that,
 * same convention `kho.ts` already uses for "nothing installed yet".
 */
export function registerFolderIpc(ipcMain: IpcMain, mainWindow: BrowserWindow, folderService: FolderService, settingsService: SettingsService): void {
  const guard = (event: IpcMainInvokeEvent): boolean => isFromMainWindow(event, mainWindow);

  ipcMain.handle(IPC.folder.list, (event, ...rawArgs): IpcResult<FolderListResult | null> => {
    const parsed = emptyArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.folder.list.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    const rootPath = settingsService.get('defaultFolder');
    if (!rootPath) return { ok: true, data: null };
    try {
      return { ok: true, data: folderService.list(rootPath) };
    } catch (err) {
      return { ok: false, error: { code: 'unknown', message: err instanceof Error ? err.message : 'Có lỗi xảy ra.' } };
    }
  });

  ipcMain.handle(IPC.folder.rename, (event, ...rawArgs): IpcResult<null> => {
    const parsed = renameArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.folder.rename.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      folderService.rename(...parsed.data);
      return { ok: true, data: null };
    } catch (err) {
      return { ok: false, error: { code: 'unknown', message: err instanceof Error ? err.message : 'Có lỗi xảy ra.' } };
    }
  });

  ipcMain.handle(IPC.folder.createChild, (event, ...rawArgs): IpcResult<string> => {
    const parsed = createArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.folder.createChild.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      return { ok: true, data: folderService.createChild(...parsed.data) };
    } catch (err) {
      return { ok: false, error: { code: 'unknown', message: err instanceof Error ? err.message : 'Có lỗi xảy ra.' } };
    }
  });

  ipcMain.handle(IPC.folder.createFile, (event, ...rawArgs): IpcResult<string> => {
    const parsed = createArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.folder.createFile.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      return { ok: true, data: folderService.createFile(...parsed.data) };
    } catch (err) {
      return { ok: false, error: { code: 'unknown', message: err instanceof Error ? err.message : 'Có lỗi xảy ra.' } };
    }
  });

  ipcMain.handle(IPC.folder.createFileOfKind, async (event, ...rawArgs): Promise<IpcResult<string>> => {
    const parsed = createOfKindArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.folder.createFileOfKind.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      const [parentFolderId, name, kind] = parsed.data;
      return { ok: true, data: await folderService.createFileOfKind(parentFolderId, name, kind as FileKind) };
    } catch (err) {
      return { ok: false, error: { code: 'unknown', message: err instanceof Error ? err.message : 'Có lỗi xảy ra.' } };
    }
  });

  ipcMain.handle(IPC.folder.deleteFolder, (event, ...rawArgs): IpcResult<null> => {
    const parsed = folderIdArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.folder.deleteFolder.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      folderService.deleteFolder(...parsed.data);
      return { ok: true, data: null };
    } catch (err) {
      return { ok: false, error: { code: 'unknown', message: err instanceof Error ? err.message : 'Có lỗi xảy ra.' } };
    }
  });
}
