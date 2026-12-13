import crypto from 'node:crypto';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { eq } from 'drizzle-orm';
import { staff, message } from '../../db/schema';
import type * as schema from '../../db/schema';
import type { KhoInstallResult, KhoPackageSummary, Provider } from '@shared/types';
import { khoClient, GatewayKhoError, type KhoClient } from '../gateway/kho-client';
import { TeamService, TEAM_CHANNEL_ID } from './team-service';
import { getLogger } from '../logger';

const logger = getLogger('kho');

export { GatewayKhoError };

/** Design frame S1's chat flow shows Mazen installing with a default "hạn
 * mức $5/tháng" ("quyền mặc định: đọc, sửa cần duyệt, tạo file · hạn mức
 * $5/tháng") — used as every newly-installed staff's starting
 * `monthlyLimitMicro` until the boss says otherwise via chat (§7: "mọi thao
 * tác còn lại nhắn bằng chat", not a settings screen). */
const DEFAULT_MONTHLY_LIMIT_MICRO = 5_000_000;

/**
 * Phase 3 — Kho nhân viên (SPEC.md §12 row 3's "Xong khi: Cài được nhân
 * viên từ Kho giả"). Talks to the (mock) Gateway's `/kho` routes for catalog
 * data, then does the actually-local work of installing: create a `staff`
 * row + its DM channel + a `system_notice` announcement in the team
 * channel, exactly the design's S1 chat flow ("Thu đã vào đội · quyền mặc
 * định...").
 *
 * No prior `docai/`/`electron/` code has any concept of an installable
 * agent marketplace (the old app shipped one fixed assistant) — fresh work,
 * not a port.
 */
export class KhoService {
  private readonly gateway: KhoClient;

  constructor(
    gatewayBaseUrl: string,
    private readonly db: BetterSQLite3Database<typeof schema>,
    private readonly teamService: TeamService,
  ) {
    this.gateway = khoClient(gatewayBaseUrl);
  }

  private installedStaffIdFor(khoPackageId: string): string | null {
    const existing = this.db.select().from(staff).where(eq(staff.khoPackageId, khoPackageId)).get();
    return existing?.id ?? null;
  }

  async list(): Promise<KhoPackageSummary[]> {
    const catalog = await this.gateway.list();
    return catalog.map((entry) => ({ ...entry, alreadyInstalledStaffId: this.installedStaffIdFor(entry.id) }));
  }

  async detail(packageId: string): Promise<KhoPackageSummary | null> {
    try {
      const entry = await this.gateway.detail(packageId);
      return { ...entry, alreadyInstalledStaffId: this.installedStaffIdFor(entry.id) };
    } catch (err) {
      if (err instanceof GatewayKhoError && err.code === 'not_found') return null;
      throw err;
    }
  }

  /**
   * EC-17 ("Cài người đã có trong đội"): short-circuits to the existing
   * `staff` row instead of creating a duplicate — the design's "Đã trong
   * đội · Mở chat" chip is this method's `alreadyInstalled: true` result,
   * surfaced by the renderer without a second confirm dialog.
   */
  async install(packageId: string, customName?: string): Promise<KhoInstallResult> {
    const existingId = this.installedStaffIdFor(packageId);
    if (existingId) {
      const existing = this.teamService.getById(existingId);
      if (existing) {
        logger.info('kho.install.alreadyInstalled');
        return { staff: existing, alreadyInstalled: true };
      }
    }

    const pkg = await this.gateway.detail(packageId);
    const id = crypto.randomUUID();
    const displayName = customName?.trim() || pkg.displayName;
    this.db
      .insert(staff)
      .values({
        id,
        displayName,
        role: pkg.role,
        isDeputy: false,
        provider: pkg.provider as Provider,
        tier: pkg.tier,
        teacherName: pkg.teacherName,
        khoPackageId: pkg.id,
        packageVersion: '1',
        monthlyLimitMicro: DEFAULT_MONTHLY_LIMIT_MICRO,
        status: 'active',
      })
      .run();

    this.teamService.getOrCreateDmChannel(id);

    // Design S1: the team channel gets a `system_notice` line, not a
    // message authored by Mazen or by the boss — SPEC.md §9's 5th general
    // rule ("Thông báo đúng người nói... sự cố của app hoặc của Mazen thì
    // app đăng system_notice") extends naturally to "the app itself finished
    // an install", not something either party "said".
    this.db
      .insert(message)
      .values({
        id: crypto.randomUUID(),
        channelId: TEAM_CHANNEL_ID,
        author: 'system',
        kind: 'system_notice',
        bodyJson: JSON.stringify({
          text: `${displayName} đã vào đội · quyền mặc định: đọc, sửa cần duyệt, tạo file · hạn mức $5/tháng`,
        }),
        createdAt: Date.now(),
      })
      .run();

    logger.info('kho.install.ok');
    const created = this.teamService.getById(id);
    if (!created) throw new Error('staff row disappeared immediately after insert');
    return { staff: created, alreadyInstalled: false };
  }
}
