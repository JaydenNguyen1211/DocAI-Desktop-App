import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase } from '../../src/main/db/client';

const EXPECTED_TABLES = [
  'staff',
  'channel',
  'message',
  'system_notice',
  'task',
  'task_input',
  'file',
  'file_version',
  'change_set',
  'revision_round',
  'usage',
  'notebook',
  'folder',
  'rag_chunk',
  'setting',
];

describe('openDatabase', () => {
  let tmpDir: string;
  let dbPath: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-db-test-'));
    dbPath = path.join(tmpDir, 'mazentas.db');
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('creates every table from schema.ts on a fresh path', () => {
    const { sqlite, migrate } = openDatabase(dbPath);
    migrate();

    const rows = sqlite
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '__drizzle%'")
      .all() as Array<{ name: string }>;
    const names = rows.map((r) => r.name).sort();

    for (const table of EXPECTED_TABLES) {
      expect(names).toContain(table);
    }
    sqlite.close();
  });

  it('re-running migrate() on an already-migrated database is a no-op', () => {
    const first = openDatabase(dbPath);
    first.migrate();
    first.sqlite.close();

    const second = openDatabase(dbPath);
    expect(() => second.migrate()).not.toThrow();
    second.sqlite.close();
  });

  it('backs up the existing DB file before migrating', () => {
    const first = openDatabase(dbPath);
    first.migrate();
    first.sqlite.close();

    expect(fs.existsSync(dbPath)).toBe(true);

    const second = openDatabase(dbPath);
    second.migrate();
    second.sqlite.close();

    expect(fs.existsSync(`${dbPath}.bak`)).toBe(true);
  });
});
