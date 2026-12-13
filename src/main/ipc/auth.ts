import type { BrowserWindow, IpcMain, IpcMainInvokeEvent } from 'electron';
import { z } from 'zod';
import { IPC } from '@shared/ipc-channels';
import type { AuthSession, IpcResult } from '@shared/types';
import { AuthService, GatewayAuthError } from '../services/auth-service';
import { getLogger } from '../logger';
import { isFromMainWindow } from './guard';

const logger = getLogger('ipc.auth');

const emailSchema = z.string().trim().min(1).max(320);
const passwordSchema = z.string().min(1).max(200);
const codeSchema = z.string().trim().length(6);

const loginArgsSchema = z.tuple([emailSchema, passwordSchema]);
const signupArgsSchema = z.tuple([emailSchema, passwordSchema, z.string().trim().min(1).max(200)]);
const activateArgsSchema = z.tuple([emailSchema, codeSchema]);
const resendArgsSchema = z.tuple([emailSchema]);
const forgotRequestArgsSchema = z.tuple([emailSchema]);
const forgotVerifyArgsSchema = z.tuple([emailSchema, codeSchema]);
const forgotResetArgsSchema = z.tuple([emailSchema, codeSchema, passwordSchema]);
const changePasswordArgsSchema = z.tuple([passwordSchema, passwordSchema]);
const emptyArgsSchema = z.tuple([]);

/** Every handler maps a `GatewayAuthError` to the same `{code, message}`
 * shape `IpcResult`'s error branch expects — the renderer's `auth.*` copy
 * (vi.json) keys off `code`, never parses `message` text. */
function toIpcError(err: unknown): { code: string; message: string } {
  if (err instanceof GatewayAuthError) return { code: err.code, message: err.message };
  return { code: 'unknown', message: err instanceof Error ? err.message : 'Có lỗi xảy ra.' };
}

export function registerAuthIpc(ipcMain: IpcMain, mainWindow: BrowserWindow, authService: AuthService): void {
  const guard = (event: IpcMainInvokeEvent): boolean => isFromMainWindow(event, mainWindow);

  ipcMain.handle(IPC.auth.login, async (event, ...rawArgs): Promise<IpcResult<AuthSession>> => {
    const parsed = loginArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.auth.login.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      const session = await authService.login(...parsed.data);
      return { ok: true, data: session };
    } catch (err) {
      return { ok: false, error: toIpcError(err) };
    }
  });

  ipcMain.handle(IPC.auth.signup, async (event, ...rawArgs): Promise<IpcResult<{ pendingActivation: true; email: string }>> => {
    const parsed = signupArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.auth.signup.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      const result = await authService.signup(...parsed.data);
      return { ok: true, data: result };
    } catch (err) {
      return { ok: false, error: toIpcError(err) };
    }
  });

  ipcMain.handle(IPC.auth.resendActivation, async (event, ...rawArgs): Promise<IpcResult<null>> => {
    const parsed = resendArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      await authService.resendActivation(...parsed.data);
      return { ok: true, data: null };
    } catch (err) {
      return { ok: false, error: toIpcError(err) };
    }
  });

  ipcMain.handle(IPC.auth.activate, async (event, ...rawArgs): Promise<IpcResult<AuthSession>> => {
    const parsed = activateArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      const session = await authService.activate(...parsed.data);
      return { ok: true, data: session };
    } catch (err) {
      return { ok: false, error: toIpcError(err) };
    }
  });

  ipcMain.handle(IPC.auth.forgotPasswordRequest, async (event, ...rawArgs): Promise<IpcResult<null>> => {
    const parsed = forgotRequestArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    // EC-26: resolves identically whether or not the email has an account
    // — no branch here on `authService.forgotPasswordRequest`'s outcome.
    await authService.forgotPasswordRequest(...parsed.data);
    return { ok: true, data: null };
  });

  ipcMain.handle(IPC.auth.forgotPasswordVerify, async (event, ...rawArgs): Promise<IpcResult<null>> => {
    const parsed = forgotVerifyArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      await authService.forgotPasswordVerify(...parsed.data);
      return { ok: true, data: null };
    } catch (err) {
      return { ok: false, error: toIpcError(err) };
    }
  });

  ipcMain.handle(IPC.auth.forgotPasswordReset, async (event, ...rawArgs): Promise<IpcResult<null>> => {
    const parsed = forgotResetArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      await authService.forgotPasswordReset(...parsed.data);
      return { ok: true, data: null };
    } catch (err) {
      return { ok: false, error: toIpcError(err) };
    }
  });

  ipcMain.handle(IPC.auth.changePassword, async (event, ...rawArgs): Promise<IpcResult<null>> => {
    const parsed = changePasswordArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      await authService.changePassword(...parsed.data);
      return { ok: true, data: null };
    } catch (err) {
      return { ok: false, error: toIpcError(err) };
    }
  });

  ipcMain.handle(IPC.auth.logout, async (event, ...rawArgs): Promise<IpcResult<null>> => {
    const parsed = emptyArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    await authService.logout();
    return { ok: true, data: null };
  });

  ipcMain.handle(IPC.auth.getSession, (event, ...rawArgs): IpcResult<AuthSession | null> => {
    const parsed = emptyArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    return { ok: true, data: authService.getSession() };
  });
}
