import type { BrowserWindow, IpcMain, IpcMainInvokeEvent } from 'electron';
import { z } from 'zod';
import { IPC } from '@shared/ipc-channels';
import type { IpcResult, KhoInstallResult, KhoPackageSummary } from '@shared/types';
import { KhoService, GatewayKhoError } from '../services/kho-service';
import { getLogger } from '../logger';
import { isFromMainWindow } from './guard';

const logger = getLogger('ipc.kho');

const emptyArgsSchema = z.tuple([]);
const packageIdArgsSchema = z.tuple([z.string().trim().min(1).max(200)]);
const installArgsSchema = z.tuple([z.string().trim().min(1).max(200), z.string().trim().max(200).optional()]);

function toIpcError(err: unknown): { code: string; message: string } {
  if (err instanceof GatewayKhoError) return { code: err.code, message: err.message };
  return { code: 'unknown', message: err instanceof Error ? err.message : 'Có lỗi xảy ra.' };
}

/** Phase 3 — Kho K1–K3 (SPEC.md §6, §12 row 3). */
export function registerKhoIpc(ipcMain: IpcMain, mainWindow: BrowserWindow, khoService: KhoService): void {
  const guard = (event: IpcMainInvokeEvent): boolean => isFromMainWindow(event, mainWindow);

  ipcMain.handle(IPC.kho.list, async (event, ...rawArgs): Promise<IpcResult<KhoPackageSummary[]>> => {
    const parsed = emptyArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.kho.list.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      return { ok: true, data: await khoService.list() };
    } catch (err) {
      return { ok: false, error: toIpcError(err) };
    }
  });

  ipcMain.handle(IPC.kho.getDetail, async (event, ...rawArgs): Promise<IpcResult<KhoPackageSummary | null>> => {
    const parsed = packageIdArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.kho.getDetail.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      return { ok: true, data: await khoService.detail(...parsed.data) };
    } catch (err) {
      return { ok: false, error: toIpcError(err) };
    }
  });

  ipcMain.handle(IPC.kho.install, async (event, ...rawArgs): Promise<IpcResult<KhoInstallResult>> => {
    const parsed = installArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.kho.install.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      const [packageId, customName] = parsed.data;
      return { ok: true, data: await khoService.install(packageId, customName) };
    } catch (err) {
      return { ok: false, error: toIpcError(err) };
    }
  });
}
