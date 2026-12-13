import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { IPC } from '../../src/shared/ipc-channels';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { startMockGateway, type MockGateway } from '../../src/main/gateway/mock-server';
import { TeamService, MAZEN_STAFF_ID } from '../../src/main/services/team-service';
import { KhoService } from '../../src/main/services/kho-service';
import { ChatService } from '../../src/main/services/chat-service';
import { registerTeamIpc } from '../../src/main/ipc/team';
import { registerKhoIpc } from '../../src/main/ipc/kho';
import { registerChatIpc } from '../../src/main/ipc/chat';

/**
 * TC-SEC-004 extended to Phase 3's three new handler modules
 * (`registerTeamIpc`/`registerKhoIpc`/`registerChatIpc`) — same zod-schema +
 * `isFromMainWindow` guard pattern already proven for Phase 1/2's handlers in
 * `tests/unit/ipc-contract.spec.ts`/`ipc-contract-phase2.spec.ts` (both left
 * untouched by this file, per the "never edit an existing spec file" rule).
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

describe('Phase 3 IPC handlers (TC-SEC-004)', () => {
  let tmpDir: string;
  let opened: OpenedDatabase;
  let gateway: MockGateway;
  let teamService: TeamService;
  let khoService: KhoService;
  let chatService: ChatService;
  let ipcMain: ReturnType<typeof makeFakeIpcMain>;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-ipc-phase3-test-'));
    opened = openDatabase(path.join(tmpDir, 'mazentas.db'));
    opened.migrate();
    gateway = await startMockGateway();
    teamService = new TeamService(opened.db);
    teamService.ensureSeedData();
    khoService = new KhoService(gateway.url, opened.db, teamService);
    chatService = new ChatService(opened.db, teamService, khoService);

    ipcMain = makeFakeIpcMain();
    registerTeamIpc(ipcMain as never, fakeMainWindow, teamService);
    registerKhoIpc(ipcMain as never, fakeMainWindow, khoService);
    registerChatIpc(ipcMain as never, fakeMainWindow, chatService);
  });

  afterEach(async () => {
    await gateway.close();
    if (opened.sqlite.open) opened.sqlite.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe('team.getProfile', () => {
    it('rejects a malformed (empty) staff id before TeamService.getProfile is called', async () => {
      const spy = vi.spyOn(teamService, 'getProfile');
      const result = await ipcMain.invoke(IPC.team.getProfile, legitEvent, '');
      expect(result).toEqual({ ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } });
      expect(spy).not.toHaveBeenCalled();
    });

    it('rejects a well-formed call whose senderFrame is not the main window', async () => {
      const spy = vi.spyOn(teamService, 'getProfile');
      const result = await ipcMain.invoke(IPC.team.getProfile, rogueEvent, MAZEN_STAFF_ID);
      expect(result).toEqual({ ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } });
      expect(spy).not.toHaveBeenCalled();
    });

    it('accepts a well-formed call from the main window frame', async () => {
      const result = await ipcMain.invoke(IPC.team.getProfile, legitEvent, MAZEN_STAFF_ID);
      expect(result.ok).toBe(true);
      expect(result.data.staff.id).toBe(MAZEN_STAFF_ID);
    });
  });

  describe('kho.install', () => {
    it('rejects an empty packageId before KhoService.install is called', async () => {
      const spy = vi.spyOn(khoService, 'install');
      const result = await ipcMain.invoke(IPC.kho.install, legitEvent, '');
      expect(result).toEqual({ ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } });
      expect(spy).not.toHaveBeenCalled();
    });

    it('rejects a well-formed call whose senderFrame is not the main window', async () => {
      const spy = vi.spyOn(khoService, 'install');
      const result = await ipcMain.invoke(IPC.kho.install, rogueEvent, 'ke-toan-thue-vn');
      expect(result).toEqual({ ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } });
      expect(spy).not.toHaveBeenCalled();
    });

    it('accepts a well-formed call and returns the installed staff', async () => {
      const result = await ipcMain.invoke(IPC.kho.install, legitEvent, 'ke-toan-thue-vn');
      expect(result.ok).toBe(true);
      expect(result.data.staff.displayName).toBe('Hằng');
    });
  });

  describe('chat.send', () => {
    it('rejects a call with only one argument (wrong arity) before ChatService.send is called', async () => {
      const spy = vi.spyOn(chatService, 'send');
      const channels = chatService.listChannels();
      const result = await ipcMain.invoke(IPC.chat.send, legitEvent, channels[0]?.id);
      expect(result).toEqual({ ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } });
      expect(spy).not.toHaveBeenCalled();
    });

    it('rejects a well-formed call whose senderFrame is not the main window', async () => {
      const spy = vi.spyOn(chatService, 'send');
      const channels = chatService.listChannels();
      const result = await ipcMain.invoke(IPC.chat.send, rogueEvent, channels[0]?.id, 'Chào cả đội');
      expect(result).toEqual({ ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } });
      expect(spy).not.toHaveBeenCalled();
    });

    it('accepts a well-formed call from the main window frame', async () => {
      const channels = chatService.listChannels();
      const result = await ipcMain.invoke(IPC.chat.send, legitEvent, channels[0]?.id, 'Chào cả đội');
      expect(result.ok).toBe(true);
      expect(result.data.message.body.text).toBe('Chào cả đội');
    });
  });
});
