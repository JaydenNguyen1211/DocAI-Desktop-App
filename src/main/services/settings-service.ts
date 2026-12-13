import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { eq } from 'drizzle-orm';
import { setting } from '../../db/schema';
import type * as schema from '../../db/schema';
import type { SettingKey, SettingsSnapshot } from '@shared/types';

/**
 * Phase 2 — Cài đặt (E12 12.1). Backs the `setting` table (SPEC.md §5) with
 * exactly the five fields E12's design shows: tài khoản (handled by
 * `AuthService`, not here), ngôn ngữ, thư mục mặc định, quyền riêng tư (2
 * toggles), đăng xuất (also `AuthService`). No plan/quota keys — E12's own
 * design note is explicit: "Không có gói hay hạn mức ở đây."
 */
const KEY_PREFIX = 'settings.';

const DEFAULTS: SettingsSnapshot = {
  language: 'vi',
  defaultFolder: null,
  saveChatHistory: true,
  sendAnonymousReports: false,
};

function serialize(value: string | boolean | null): string {
  return JSON.stringify(value);
}

function deserialize<T>(raw: string | undefined, fallback: T): T {
  if (raw === undefined) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export class SettingsService {
  constructor(private readonly db: BetterSQLite3Database<typeof schema>) {}

  get<K extends SettingKey>(key: K): SettingsSnapshot[K] {
    const row = this.db.select().from(setting).where(eq(setting.key, `${KEY_PREFIX}${key}`)).get();
    return deserialize(row?.value ?? undefined, DEFAULTS[key]);
  }

  set<K extends SettingKey>(key: K, value: SettingsSnapshot[K]): void {
    const dbKey = `${KEY_PREFIX}${key}`;
    const dbValue = serialize(value);
    this.db
      .insert(setting)
      .values({ key: dbKey, value: dbValue })
      .onConflictDoUpdate({ target: setting.key, set: { value: dbValue } })
      .run();
  }

  getAll(): SettingsSnapshot {
    return {
      language: this.get('language'),
      defaultFolder: this.get('defaultFolder'),
      saveChatHistory: this.get('saveChatHistory'),
      sendAnonymousReports: this.get('sendAnonymousReports'),
    };
  }
}
