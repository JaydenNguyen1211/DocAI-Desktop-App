import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { IPC } from '../../src/shared/ipc-channels';
import { startMockGateway, type MockGateway } from '../../src/main/gateway/mock-server';
import { AuthService } from '../../src/main/services/auth-service';
import { createInMemorySessionStore } from '../../src/main/services/session-store';
import { registerAuthIpc } from '../../src/main/ipc/auth';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { SettingsService } from '../../src/main/services/settings-service';
import { registerSettingsIpc } from '../../src/main/ipc/settings';

/**
 * TC-SEC-004 (docs/test-plan/TEST_CASES.md group 5) — extends the Phase 1
 * pattern already proven for `app.ts` in `tests/unit/ipc-contract.spec.ts`
 * (untouched by this file, per the "never edit an existing spec file" rule)
 * to Phase 2's two new handler modules: `registerAuthIpc` and
 * `registerSettingsIpc`. Asserts, for each: (1) a payload that fails its zod
 * schema is rejected with `bad_request` *before* the underlying service
 * method is ever called, and (2) a call whose `senderFrame` isn't the main
 * window's frame is rejected the same way even when the payload itself is
 * well-formed.
 */

function makeFakeIpcMain() {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  return {
    handle: vi.fn((channel: string, handler: (event: unknown, ...args: unknown[]) => unknown) => {
      handlers.set(channel, handler);
    }),
    invoke: async (channel: string, event: unknown, ...args: unknown[]) => {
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

describe('registerAuthIpc (TC-SEC-004)', () => {
  let gateway: MockGateway;
  let authService: AuthService;
  let ipcMain: ReturnType<typeof makeFakeIpcMain>;

  beforeEach(async () => {
    gateway = await startMockGateway();
    authService = new AuthService(gateway.url, createInMemorySessionStore());
    ipcMain = makeFakeIpcMain();
    registerAuthIpc(ipcMain as never, fakeMainWindow, authService);
  });

  afterEach(async () => {
    await gateway.close();
  });

  it('rejects a malformed login payload before AuthService.login is ever called', async () => {
    const loginSpy = vi.spyOn(authService, 'login');
    // Empty-string email fails `emailSchema`'s `.min(1)`.
    const result = await ipcMain.invoke(IPC.auth.login, legitEvent, '', 'somepassword');
    expect(result).toEqual({ ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } });
    expect(loginSpy).not.toHaveBeenCalled();
  });

  it('rejects a well-formed login payload whose senderFrame is not the main window', async () => {
    const loginSpy = vi.spyOn(authService, 'login');
    const result = await ipcMain.invoke(IPC.auth.login, rogueEvent, 'sep@congty.vn', '12345678');
    expect(result).toEqual({ ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } });
    expect(loginSpy).not.toHaveBeenCalled();
  });

  it('accepts a well-formed login payload from the main window frame', async () => {
    const result = await ipcMain.invoke(IPC.auth.login, legitEvent, 'sep@congty.vn', '12345678');
    expect(result).toEqual({ ok: true, data: { email: 'sep@congty.vn', displayName: 'Nguyễn Huy' } });
  });

  it('rejects a malformed changePassword payload (wrong arity) before the service is called', async () => {
    const changeSpy = vi.spyOn(authService, 'changePassword');
    // changePassword expects exactly 2 string args; only 1 is supplied.
    const result = await ipcMain.invoke(IPC.auth.changePassword, legitEvent, 'onlyOneArg');
    expect(result).toEqual({ ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } });
    expect(changeSpy).not.toHaveBeenCalled();
  });
});

describe('registerSettingsIpc (TC-SEC-004)', () => {
  let tmpDir: string;
  let opened: OpenedDatabase;
  let settingsService: SettingsService;
  let ipcMain: ReturnType<typeof makeFakeIpcMain>;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-ipc-settings-test-'));
    opened = openDatabase(path.join(tmpDir, 'mazentas.db'));
    opened.migrate();
    settingsService = new SettingsService(opened.db);
    ipcMain = makeFakeIpcMain();
    registerSettingsIpc(ipcMain as never, fakeMainWindow, settingsService);
  });

  afterEach(() => {
    if (opened.sqlite.open) opened.sqlite.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('rejects an undeclared setting key before SettingsService.set is ever called', async () => {
    const setSpy = vi.spyOn(settingsService, 'set');
    const result = await ipcMain.invoke(IPC.settings.set, legitEvent, 'notARealSettingKey', true);
    expect(result).toEqual({ ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } });
    expect(setSpy).not.toHaveBeenCalled();
  });

  it('rejects a well-formed settings:set call whose senderFrame is not the main window', async () => {
    const setSpy = vi.spyOn(settingsService, 'set');
    const result = await ipcMain.invoke(IPC.settings.set, rogueEvent, 'saveChatHistory', false);
    expect(result).toEqual({ ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } });
    expect(setSpy).not.toHaveBeenCalled();
  });

  it('accepts a well-formed settings:set call and persists it via settings:get', async () => {
    const setResult = await ipcMain.invoke(IPC.settings.set, legitEvent, 'saveChatHistory', false);
    expect(setResult).toEqual({ ok: true, data: null });

    const getResult = await ipcMain.invoke(IPC.settings.get, legitEvent, 'saveChatHistory');
    expect(getResult).toEqual({ ok: true, data: false });
  });
});
