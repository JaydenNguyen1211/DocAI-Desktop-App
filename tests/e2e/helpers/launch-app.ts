import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron, type ElectronApplication } from '@playwright/test';
import { startMockGateway, type MockGateway } from '../../../src/main/gateway/mock-server';

/**
 * Shared launch helper for every Phase 2 auth/settings e2e spec.
 *
 * Without an explicit `MAZENTAS_DB_PATH`, every launched instance opens the
 * **same real** `%APPDATA%/Mazentas/mazentas.db` (`src/main/db/client.ts`'s
 * `defaultDbPath()`) — including the persisted session row
 * `session-store.ts` writes on login. Found by this round's own e2e sanity
 * run: a session saved by one test's login auto-restored on the *next*
 * test's launch (since `AuthService`'s constructor loads any persisted
 * session), so the next test's login screen never appeared and its first
 * `getByLabel('Email')` call just timed out. Each test gets its own fresh
 * temp DB file here specifically to avoid that cross-test leakage —
 * `tests/unit/*` already does the equivalent with `fs.mkdtempSync` for the
 * same reason.
 */
export interface LaunchedApp {
  gateway: MockGateway;
  app: ElectronApplication;
  dbPath: string;
  dbDir: string;
}

export async function launchApp(): Promise<LaunchedApp> {
  const gateway = await startMockGateway();
  const dbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-e2e-db-'));
  const dbPath = path.join(dbDir, 'mazentas.db');

  const app = await electron.launch({
    args: [path.join(__dirname, '..', '..', '..', '.vite', 'build', 'main.cjs')],
    env: { ...process.env, NODE_ENV: 'test', MAZENTAS_GATEWAY_URL: gateway.url, MAZENTAS_DB_PATH: dbPath },
  });

  return { gateway, app, dbPath, dbDir };
}

export async function closeLaunchedApp(launched: LaunchedApp): Promise<void> {
  await launched.app.close();
  await launched.gateway.close();
  fs.rmSync(launched.dbDir, { recursive: true, force: true });
}
