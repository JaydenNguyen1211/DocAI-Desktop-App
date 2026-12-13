import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { getLogger } from '../logger';
import * as schema from '../../db/schema';

const logger = getLogger('db');

/**
 * docs/SPEC.md §5: "Mọi dữ liệu nằm trong một file SQLite ở
 * `%APPDATA%/Mazentas/mazentas.db`" — note this is a *different* folder name
 * than `electron/main/constants.js`'s `STAGING_DIR_NAME = 'MazentasAIWorkspace'`
 * (also hardcoded in `docai/app/constants.py`). Per docs/IMPLEMENTATION_PLAN.md
 * §1b, spec wins outright here: the DB opens under `Mazentas`, not the old
 * `MazentasAIWorkspace` folder. `MAZENTAS_DB_PATH` overrides this for tests.
 */
const APP_DIR_NAME = 'Mazentas';

export function defaultDbPath(): string {
  if (process.env.MAZENTAS_DB_PATH) return process.env.MAZENTAS_DB_PATH;
  const base = process.env.APPDATA ?? os.homedir();
  return path.join(base, APP_DIR_NAME, 'mazentas.db');
}

/**
 * Resolving the migrations folder via a fixed `__dirname`-relative traversal
 * broke once Vite bundles `src/main/index.ts` into a single
 * `.vite/build/main.cjs`: every module's `__dirname` collapses to
 * `.vite/build` (one file, not the original `src/main/db/` nesting), so the
 * old `path.join(__dirname, '..', '..', 'db', 'migrations')` pointed at
 * `<repo-root>/db/migrations`, which doesn't exist (Gwen's Round 1 report —
 * `npm run e2e` crashed before any window opened because
 * `openDatabase().migrate()` threw synchronously in `src/main/index.ts`).
 *
 * An `app.getAppPath()`-based fix was tried and rejected: when Electron is
 * launched with a bare script path (`electron .vite/build/main.cjs` — both
 * Playwright's `_electron.launch()` and this file's own manual repro do
 * exactly that), `getAppPath()` returns the *script's own directory*
 * (`.vite/build`), not the project root, since there's no directory-with-
 * package.json argument for Electron to walk up from. That made the bug
 * worse, not better (double-nested `.vite/build/.vite/build/db/migrations`).
 *
 * Fixed instead by trying the **bundled** layout first — `db/migrations`
 * sitting right next to wherever `__dirname` actually is (which is exactly
 * where `vite.main.config.ts`'s `mazentas:copy-migrations` plugin puts it,
 * since it copies into `.vite/build/db/migrations` and the bundled
 * `main.cjs` also lives in `.vite/build`) — and falling back to the
 * **source-tree** layout (`src/main/db/client.ts` → `../../db/migrations`)
 * only if that bundled path doesn't exist, which is the case when Vitest
 * runs this file directly, unbundled. This needs no Electron API at all, so
 * it's correct regardless of how the main process was launched.
 */
function resolveMigrationsFolder(): string {
  if (process.env.MAZENTAS_MIGRATIONS_PATH) return process.env.MAZENTAS_MIGRATIONS_PATH;
  const bundledPath = path.join(__dirname, 'db', 'migrations');
  if (fs.existsSync(bundledPath)) return bundledPath;
  return path.join(__dirname, '..', '..', 'db', 'migrations');
}

export interface OpenedDatabase {
  db: BetterSQLite3Database<typeof schema>;
  sqlite: Database.Database;
  migrate(): void;
}

/**
 * Opens `better-sqlite3` at `dbPath` (defaulting to
 * `%APPDATA%/Mazentas/mazentas.db`), backing the file up to `*.bak` before
 * running pending migrations — docs/SPEC.md §11: "Migration SQLite chạy khi
 * khởi động, sao lưu file DB trước."
 */
export function openDatabase(dbPath: string = defaultDbPath()): OpenedDatabase {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const backupIfExists = (): void => {
    if (!fs.existsSync(dbPath)) return;
    const backupPath = `${dbPath}.bak`;
    try {
      fs.copyFileSync(dbPath, backupPath);
      logger.info('db.backup.ok');
    } catch (err) {
      logger.error('db.backup.failed', { message: err instanceof Error ? err.message : String(err) });
    }
  };

  const sqlite = new Database(dbPath);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');
  const db = drizzle(sqlite, { schema });

  const runMigrations = (): void => {
    backupIfExists();
    migrate(db, { migrationsFolder: resolveMigrationsFolder() });
    logger.info('db.migrate.ok');
  };

  return { db, sqlite, migrate: runMigrations };
}
