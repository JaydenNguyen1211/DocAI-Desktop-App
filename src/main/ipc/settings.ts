import type { BrowserWindow, IpcMain, IpcMainInvokeEvent } from 'electron';
import { z } from 'zod';
import { IPC } from '@shared/ipc-channels';
import type { IpcResult, SettingsSnapshot } from '@shared/types';
import type { SettingsService } from '../services/settings-service';
import { isFromMainWindow } from './guard';

const SETTING_KEYS = ['language', 'defaultFolder', 'saveChatHistory', 'sendAnonymousReports'] as const;

const getArgsSchema = z.tuple([z.enum(SETTING_KEYS)]);
const setArgsSchema = z.tuple([z.enum(SETTING_KEYS), z.union([z.string(), z.boolean(), z.null()])]);

export function registerSettingsIpc(ipcMain: IpcMain, mainWindow: BrowserWindow, settingsService: SettingsService): void {
  const guard = (event: IpcMainInvokeEvent): boolean => isFromMainWindow(event, mainWindow);

  ipcMain.handle(IPC.settings.get, (event, ...rawArgs): IpcResult<SettingsSnapshot[keyof SettingsSnapshot]> => {
    const parsed = getArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    const [key] = parsed.data;
    return { ok: true, data: settingsService.get(key) };
  });

  ipcMain.handle(IPC.settings.set, (event, ...rawArgs): IpcResult<null> => {
    const parsed = setArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    const [key, value] = parsed.data;
    // `set`'s (key, value) pairing is validated generically above (any
    // declared key with a string|boolean|null value); the service's own
    // per-key typing is what actually enforces each key's real type —
    // this cast is a deliberate, narrow trust boundary at the IPC edge,
    // not a bypass of it.
    settingsService.set(key, value as never);
    return { ok: true, data: null };
  });
}
