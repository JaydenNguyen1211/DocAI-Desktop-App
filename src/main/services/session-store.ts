import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { eq } from 'drizzle-orm';
import { setting } from '../../db/schema';
import type * as schema from '../../db/schema';

/**
 * Persists the session token (and the `AuthSession` fields needed to
 * restore the UI without another round-trip) across app restarts.
 * docs/SPEC.md §10: "Token phiên lưu bằng safeStorage." — the token itself
 * is always encrypted before it touches disk; only the encrypted bytes
 * (base64-wrapped, since `setting.value` is a text column) are stored, in
 * the existing `setting` table rather than a new file, so Phase 1's schema
 * doesn't need a migration bump for this.
 */
export interface StoredSession {
  sessionToken: string;
  email: string;
  displayName: string;
}

export interface SessionStore {
  save(session: StoredSession): void;
  load(): StoredSession | null;
  clear(): void;
}

const SESSION_SETTING_KEY = 'auth.session';

/** Minimal shape of Electron's `safeStorage` this module needs — injected
 * rather than imported directly from `electron` so `createSqliteSessionStore`
 * stays testable with a fake under Vitest (where `electron` resolves to a
 * path string, not an object, outside a real Electron process). */
export interface SafeStorageLike {
  isEncryptionAvailable(): boolean;
  encryptString(plainText: string): Buffer;
  decryptString(encrypted: Buffer): string;
}

export function createSqliteSessionStore(
  db: BetterSQLite3Database<typeof schema>,
  safeStorage: SafeStorageLike,
): SessionStore {
  return {
    save(session) {
      if (!safeStorage.isEncryptionAvailable()) {
        // No OS-level encryption available (e.g. some Linux CI images) —
        // per §10's intent we still never write the token in plaintext;
        // refusing to persist is safer than a silent plaintext fallback.
        return;
      }
      const encrypted = safeStorage.encryptString(JSON.stringify(session));
      const value = encrypted.toString('base64');
      db.insert(setting)
        .values({ key: SESSION_SETTING_KEY, value })
        .onConflictDoUpdate({ target: setting.key, set: { value } })
        .run();
    },
    load() {
      const row = db.select().from(setting).where(eq(setting.key, SESSION_SETTING_KEY)).get();
      if (!row?.value) return null;
      if (!safeStorage.isEncryptionAvailable()) return null;
      try {
        const decrypted = safeStorage.decryptString(Buffer.from(row.value, 'base64'));
        return JSON.parse(decrypted) as StoredSession;
      } catch {
        return null;
      }
    },
    clear() {
      db.delete(setting).where(eq(setting.key, SESSION_SETTING_KEY)).run();
    },
  };
}

/** In-memory session store for tests — same contract, no Electron/SQLite
 * dependency. */
export function createInMemorySessionStore(): SessionStore {
  let current: StoredSession | null = null;
  return {
    save(session) {
      current = session;
    },
    load() {
      return current;
    },
    clear() {
      current = null;
    },
  };
}
