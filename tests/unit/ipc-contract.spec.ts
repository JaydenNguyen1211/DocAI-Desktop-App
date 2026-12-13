import { describe, expect, it, vi } from 'vitest';
import { IPC, allIpcChannels } from '../../src/shared/ipc-channels';
import { registerAppIpc } from '../../src/main/ipc/app';

describe('ipc-channels', () => {
  it('every channel name is a non-empty string constant with no duplicates', () => {
    const channels = allIpcChannels();
    expect(channels.length).toBeGreaterThan(0);
    for (const channel of channels) {
      expect(typeof channel).toBe('string');
      expect(channel.length).toBeGreaterThan(0);
    }
    expect(new Set(channels).size).toBe(channels.length);
  });

  it('declares the app namespace Phase 1 implements', () => {
    expect(IPC.app.getVersion).toBe('app:getVersion');
    expect(IPC.app.ping).toBe('app:ping');
  });
});

describe('registerAppIpc', () => {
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

  it('rejects a call whose senderFrame is not the main window', async () => {
    const fakeMainFrame = { id: 'main-frame' };
    const fakeMainWindow = { webContents: { mainFrame: fakeMainFrame } };
    const ipcMain = makeFakeIpcMain();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test double, not a real Electron type
    registerAppIpc(ipcMain as any, fakeMainWindow as any);

    const rogueEvent = { senderFrame: { id: 'rogue-frame' } };
    const result = await ipcMain.invoke(IPC.app.ping, rogueEvent);
    expect(result).toEqual({ ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } });
  });

  it('replies to a call from the main window frame', async () => {
    const fakeMainFrame = { id: 'main-frame' };
    const fakeMainWindow = { webContents: { mainFrame: fakeMainFrame } };
    const ipcMain = makeFakeIpcMain();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test double, not a real Electron type
    registerAppIpc(ipcMain as any, fakeMainWindow as any);

    const legitEvent = { senderFrame: fakeMainFrame };
    const result = await ipcMain.invoke(IPC.app.ping, legitEvent);
    expect(result).toEqual({ ok: true, data: 'pong' });
  });
});
