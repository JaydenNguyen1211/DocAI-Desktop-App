import path from 'node:path';
import { app, BrowserWindow, ipcMain, safeStorage, session } from 'electron';
import { createSecureWindowOptions, resolvePreloadPath } from './security/window-config';
import { applyContentSecurityPolicy } from './security/csp';
import { installNavigationGuard } from './security/navigation-guard';
import { registerAppIpc } from './ipc/app';
import { registerAuthIpc } from './ipc/auth';
import { registerSettingsIpc } from './ipc/settings';
import { registerTeamIpc } from './ipc/team';
import { registerKhoIpc } from './ipc/kho';
import { registerChatIpc } from './ipc/chat';
import { registerTaskIpc } from './ipc/task';
import { registerFileIpc } from './ipc/file';
import { registerFolderIpc } from './ipc/folder';
import { openDatabase, type OpenedDatabase } from './db/client';
import { startMockGateway, type MockGateway } from './gateway/mock-server';
import { gatewayClient } from './gateway/client';
import { AuthService } from './services/auth-service';
import { SettingsService } from './services/settings-service';
import { TeamService } from './services/team-service';
import { KhoService } from './services/kho-service';
import { ChatService } from './services/chat-service';
import { WalletService } from './services/wallet-service';
import { TaskService } from './services/task-service';
import { FileService } from './services/file-service';
import { FolderService } from './services/folder-service';
import { createSqliteSessionStore } from './services/session-store';
import { AgentRuntime } from './agents/agent-runtime';
import { recoverFromCrash } from './queue/crash-recovery';
import { IPC } from '@shared/ipc-channels';
import { getLogger } from './logger';

// Vite's Forge plugin injects these two globals at build time, pointing at
// the renderer dev server (dev) or the built `index.html` (packaged).
declare const MAIN_WINDOW_VITE_DEV_SERVER_URL: string | undefined;
declare const MAIN_WINDOW_VITE_NAME: string;

const logger = getLogger('main');

let mainWindow: BrowserWindow | null = null;
let mockGateway: MockGateway | null = null;
let opened: OpenedDatabase | null = null;
let authService: AuthService | null = null;
let settingsService: SettingsService | null = null;
let teamService: TeamService | null = null;
let khoService: KhoService | null = null;
let chatService: ChatService | null = null;
let taskService: TaskService | null = null;
let fileService: FileService | null = null;
let folderService: FolderService | null = null;

// Allow-listed external origins per docs/SPEC.md §10 ("link ngoài chỉ mở
// bằng shell.openExternal với danh sách domain cho phép"). Phase 6's "Nạp
// tiền ↗" button adds the real top-up origin; Phase 1 reserves the list.
const ALLOWED_EXTERNAL_ORIGINS: string[] = [];

function gatewayOrigin(): string {
  if (mockGateway) return mockGateway.url;
  return process.env.MAZENTAS_GATEWAY_URL ?? 'https://gateway.mazentas.ai';
}

async function createWindow(): Promise<void> {
  logger.info('main.createWindow');
  const preloadPath = resolvePreloadPath();
  mainWindow = new BrowserWindow(createSecureWindowOptions(preloadPath));

  installNavigationGuard(mainWindow, ALLOWED_EXTERNAL_ORIGINS);
  registerAppIpc(ipcMain, mainWindow);
  if (authService) registerAuthIpc(ipcMain, mainWindow, authService);
  if (settingsService) registerSettingsIpc(ipcMain, mainWindow, settingsService);
  if (teamService) registerTeamIpc(ipcMain, mainWindow, teamService);
  if (khoService) registerKhoIpc(ipcMain, mainWindow, khoService);
  if (chatService) registerChatIpc(ipcMain, mainWindow, chatService);
  if (taskService) registerTaskIpc(ipcMain, mainWindow, taskService);
  if (fileService && settingsService) registerFileIpc(ipcMain, mainWindow, fileService, settingsService);
  if (folderService && settingsService) registerFolderIpc(ipcMain, mainWindow, folderService, settingsService);

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    await mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    // `__dirname` here is always `.vite/build` (see
    // `src/main/db/client.ts`'s comment on why `app.getAppPath()` is *not*
    // used for this: Electron resolves it relative to how the process was
    // launched, not to a fixed app root, which broke when launched with a
    // bare script path). `.vite/renderer/<name>/index.html` is a sibling of
    // `.vite/build` under `.vite/`, both in dev and packaged.
    await mainWindow.loadFile(path.join(__dirname, '..', 'renderer', MAIN_WINDOW_VITE_NAME, 'index.html'));
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  logger.info('main.ready');

  // `MAZENTAS_GATEWAY_URL`, if already set, points at a mock Gateway an
  // e2e test started itself (so the test can read the mock's dev-only
  // `devCode` fields directly via HTTP — see
  // `tests/e2e/auth-login-signup.spec.ts` — the real `/auth/*` UI never
  // displays that code, matching a real email-sent flow). Only start our
  // own otherwise, same as before.
  if (process.env.NODE_ENV !== 'production' && !process.env.MAZENTAS_GATEWAY_URL) {
    mockGateway = await startMockGateway();
    process.env.MAZENTAS_GATEWAY_URL = mockGateway.url;
    logger.info('main.mockGateway.started');
  }

  applyContentSecurityPolicy(session.defaultSession, gatewayOrigin());

  opened = openDatabase();
  opened.migrate();
  // §9 general rule 2 / EC-33's data-safety half (Phase 7 owns the full
  // "ask the boss to resume" UX — see `crash-recovery.ts`'s own doc
  // comment): park anything still `running` from a previous process that
  // never shut down cleanly, without discarding its checkpoint.
  recoverFromCrash(opened.db);

  const sessionStore = createSqliteSessionStore(opened.db, safeStorage);
  authService = new AuthService(gatewayOrigin(), sessionStore);
  settingsService = new SettingsService(opened.db);

  teamService = new TeamService(opened.db);
  teamService.ensureSeedData();
  khoService = new KhoService(gatewayOrigin(), opened.db, teamService);
  const walletService = new WalletService(opened.db);
  taskService = new TaskService(opened.db);
  fileService = new FileService(opened.db);
  folderService = new FolderService(opened.db, fileService);
  const agentRuntime = new AgentRuntime(
    opened.db,
    teamService,
    walletService,
    gatewayClient(gatewayOrigin()),
    (msg) => {
      mainWindow?.webContents.send(IPC.chat.onMessage, msg);
    },
    fileService,
    settingsService,
  );
  chatService = new ChatService(opened.db, teamService, khoService, agentRuntime);

  await createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) void createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  if (mockGateway) void mockGateway.close();
});
