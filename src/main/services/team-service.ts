import crypto from 'node:crypto';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { and, eq, isNull } from 'drizzle-orm';
import { staff, channel, notebook, usage, message } from '../../db/schema';
import type * as schema from '../../db/schema';
import type { NotebookEntryDto, Provider, StaffProfile, StaffStatus, StaffSummary } from '@shared/types';
import { getLogger } from '../logger';

const logger = getLogger('team');

/** `staff.id` for the deputy — fixed so `ensureSeedData()` is idempotent
 * across restarts without needing a separate "has this ever run" flag. */
export const MAZEN_STAFF_ID = 'mazen';
export const TEAM_CHANNEL_ID = 'team-ca-doi';

function monthStartMs(now: number): number {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}

type StaffRow = typeof staff.$inferSelect;

function toSummary(row: StaffRow): StaffSummary {
  return {
    id: row.id,
    displayName: row.displayName,
    role: row.role,
    isDeputy: row.isDeputy,
    provider: row.provider as Provider,
    tier: row.tier,
    teacherName: row.teacherName ?? null,
    monthlyLimitMicro: row.monthlyLimitMicro ?? null,
    khoPackageId: row.khoPackageId ?? null,
    status: row.status as StaffStatus,
  };
}

/**
 * Phase 3 — Đội nhân viên (SPEC.md §12 row 3, design frames Đội S1/S3).
 * Backs the `staff`/`channel`/`notebook`/`usage` tables (§5) that already
 * existed from Phase 1's whole-schema migration — no schema change needed
 * this phase, only the service layer reading/writing them for the first
 * time.
 *
 * No prior `docai/`/`electron/` code modeled a multi-staff roster at all
 * (the old app was single-assistant) — this is fresh work, not a port; see
 * docs/IMPLEMENTATION_PLAN.md's Phase 3 reuse notes for the full statement
 * of what was deliberately not carried over (old Sidebar's 2-mode
 * Chat/Thư mục shape, no Đội mode, no multi-staff concept at all).
 */
export class TeamService {
  constructor(private readonly db: BetterSQLite3Database<typeof schema>) {}

  /**
   * Design frame S1: "Phó nhóm có sẵn" — Mazen (the deputy) exists in every
   * account without a hire step, plus the one "Cả đội" team channel
   * (§5 `channel.staff_id IS NULL` for the team kind). Idempotent: safe to
   * call on every app start.
   */
  ensureSeedData(): void {
    const existingMazen = this.db.select().from(staff).where(eq(staff.id, MAZEN_STAFF_ID)).get();
    if (!existingMazen) {
      this.db
        .insert(staff)
        .values({
          id: MAZEN_STAFF_ID,
          displayName: 'Mazen',
          role: 'Phó nhóm',
          isDeputy: true,
          // §7: "Mazen là agent điều phối, chạy trên CL · Opus, có hai hãng
          // dự phòng là OA · Sol và DS · Pro" — `backupProviders` records
          // that pair; Phase 4's AgentRuntime is what actually fails over to
          // them (EC-46), Phase 3 only needs the profile fact to exist.
          provider: 'CL',
          tier: 'Opus',
          backupProviders: JSON.stringify([
            { provider: 'OA', tier: 'Sol' },
            { provider: 'DS', tier: 'Pro' },
          ]),
          status: 'active',
        })
        .run();
      logger.info('team.seed.mazenCreated');
    }

    const existingTeamChannel = this.db.select().from(channel).where(eq(channel.id, TEAM_CHANNEL_ID)).get();
    if (!existingTeamChannel) {
      this.db.insert(channel).values({ id: TEAM_CHANNEL_ID, kind: 'team', staffId: null }).run();
      logger.info('team.seed.teamChannelCreated');
    }

    // Every staff row (Mazen included) always has a DM channel — the
    // sidebar's "Tin nhắn riêng" list (design S1) shows one per staff, never
    // a "channel missing" gap.
    const allStaff = this.db.select().from(staff).all();
    for (const row of allStaff) {
      this.getOrCreateDmChannel(row.id);
    }
  }

  list(): StaffSummary[] {
    return this.db.select().from(staff).all().map(toSummary);
  }

  getById(staffId: string): StaffSummary | null {
    const row = this.db.select().from(staff).where(eq(staff.id, staffId)).get();
    return row ? toSummary(row) : null;
  }

  getProfile(staffId: string): StaffProfile | null {
    const row = this.db.select().from(staff).where(eq(staff.id, staffId)).get();
    if (!row) return null;

    const since = monthStartMs(Date.now());
    const usageRows = this.db.select().from(usage).where(eq(usage.staffId, staffId)).all();
    const usageThisMonthMicro = usageRows.filter((u) => u.at >= since).reduce((sum, u) => sum + u.costMicro, 0);

    const notebookRows = this.db.select().from(notebook).where(eq(notebook.staffId, staffId)).all();
    const notebookDtos: NotebookEntryDto[] = notebookRows.map((n) => ({ id: n.id, text: n.text, createdAt: n.createdAt }));

    return { staff: toSummary(row), usageThisMonthMicro, notebook: notebookDtos };
  }

  /** One DM channel per staff (`channel.kind = 'dm'`), created lazily so
   * `ensureSeedData()`/`KhoService.install()` never have to special-case
   * "does this staff already have one". */
  getOrCreateDmChannel(staffId: string): string {
    const existing = this.db
      .select()
      .from(channel)
      .where(and(eq(channel.kind, 'dm'), eq(channel.staffId, staffId)))
      .get();
    if (existing) return existing.id;

    const id = crypto.randomUUID();
    this.db.insert(channel).values({ id, kind: 'dm', staffId }).run();
    return id;
  }

  getTeamChannelId(): string {
    const existing = this.db.select().from(channel).where(and(eq(channel.kind, 'team'), isNull(channel.staffId))).get();
    if (existing) return existing.id;
    // Defensive — `ensureSeedData()` always creates this before any caller
    // reaches here in practice, but a direct `getTeamChannelId()` call (e.g.
    // from a test that skips seeding) should still not throw.
    this.db.insert(channel).values({ id: TEAM_CHANNEL_ID, kind: 'team', staffId: null }).run();
    return TEAM_CHANNEL_ID;
  }

  /** EC-12 — whether `staffId`'s `backup_providers` column has at least one
   * entry. Today that's only ever true for Mazen's seed row (two backups);
   * ordinary Kho-installed staff have none, so the boss is never offered a
   * fake "switch hãng" choice that has no real backup behind it. */
  hasBackupProvider(staffId: string): boolean {
    return this.readBackupProviders(staffId).length > 0;
  }

  private readBackupProviders(staffId: string): Array<{ provider: Provider; tier: string }> {
    const row = this.db.select().from(staff).where(eq(staff.id, staffId)).get();
    if (!row?.backupProviders) return [];
    try {
      const parsed = JSON.parse(row.backupProviders) as Array<{ provider: Provider; tier: string }>;
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  /**
   * EC-12 / EC-46 — "tạm làm bằng hãng khác... Không bao giờ tự đổi": only
   * ever called from an explicit boss click (the `choice` card's button),
   * never automatically. Switches `staffId` to the first declared backup
   * and records a `system_notice` in `channelId` (the same channel the
   * provider-down choice itself appeared in) so the switch is visible in
   * the transcript, same convention `KhoService.install()` already uses for
   * "the app itself did something" lines. Returns `null` (no-op) when the
   * staff has no backup provider recorded.
   */
  switchToBackupProvider(staffId: string, channelId: string): { provider: Provider; tier: string } | null {
    const backups = this.readBackupProviders(staffId);
    const next = backups[0];
    if (!next) return null;

    const row = this.db.select().from(staff).where(eq(staff.id, staffId)).get();
    if (!row) return null;

    this.db.update(staff).set({ provider: next.provider, tier: next.tier }).where(eq(staff.id, staffId)).run();

    this.db
      .insert(message)
      .values({
        id: crypto.randomUUID(),
        channelId,
        author: 'system',
        kind: 'system_notice',
        bodyJson: JSON.stringify({ text: `Đã chuyển ${row.displayName} sang hãng khác (${next.provider} · ${next.tier}) tạm thời.` }),
        createdAt: Date.now(),
      })
      .run();

    logger.info('team.switchBackupProvider.ok');
    return next;
  }
}
