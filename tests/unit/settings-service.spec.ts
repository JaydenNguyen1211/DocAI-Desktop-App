import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { SettingsService } from '../../src/main/services/settings-service';

/**
 * TC-UNIT-011 (docs/test-plan/TEST_CASES.md) — settings round-trip through
 * a real SQLite `setting` table (not a mock), matching E12 12.1's five
 * fields minus the two `AuthService` owns (account, logout).
 */
describe('SettingsService', () => {
  let tmpDir: string;
  let dbPath: string;
  let opened: OpenedDatabase;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-settings-test-'));
    dbPath = path.join(tmpDir, 'mazentas.db');
    opened = openDatabase(dbPath);
    opened.migrate();
  });

  afterEach(() => {
    if (opened.sqlite.open) opened.sqlite.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('returns sensible defaults before anything is written', () => {
    const service = new SettingsService(opened.db);
    expect(service.getAll()).toEqual({
      language: 'vi',
      defaultFolder: null,
      saveChatHistory: true,
      sendAnonymousReports: false,
    });
  });

  it('round-trips every key across a fresh openDatabase() on the same path', () => {
    const service = new SettingsService(opened.db);
    service.set('language', 'vi');
    service.set('defaultFolder', 'D:\\CongTy\\KeToan_2026');
    service.set('saveChatHistory', false);
    service.set('sendAnonymousReports', true);
    opened.sqlite.close();

    const reopened = openDatabase(dbPath);
    const reopenedService = new SettingsService(reopened.db);
    expect(reopenedService.getAll()).toEqual({
      language: 'vi',
      defaultFolder: 'D:\\CongTy\\KeToan_2026',
      saveChatHistory: false,
      sendAnonymousReports: true,
    });
    reopened.sqlite.close();
  });

  it('updating one key does not disturb the others', () => {
    const service = new SettingsService(opened.db);
    service.set('saveChatHistory', false);
    service.set('sendAnonymousReports', true);
    service.set('saveChatHistory', true);
    expect(service.getAll()).toMatchObject({ saveChatHistory: true, sendAnonymousReports: true });
  });
});
