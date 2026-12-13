import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { eq } from 'drizzle-orm';
import { setting } from '../../db/schema';
import type * as schema from '../../db/schema';
import { getLogger } from '../logger';

const logger = getLogger('wallet');

const BALANCE_KEY = 'wallet.balanceMicro';

/** A new account's starting balance — large enough that the design's own
 * demo tasks (E7's ~$0,01–$0,37 rows) never trip EC-05 by accident in normal
 * use, small enough that a deliberately expensive task in a test still can. */
const DEFAULT_STARTING_BALANCE_MICRO = 20_000_000; // $20

/**
 * Phase 4's minimal wallet stand-in — exists only to satisfy TC-UNIT-021 /
 * EC-05's **pre-assignment** half ("việc mới vượt số dư thì chưa bắt đầu"),
 * which Gwen's catalog gates on Phase 4 (`docs/test-plan/TEST_CASES.md`'s
 * own Phase-4 gate list includes TC-UNIT-021). This is deliberately a small
 * subset of SPEC.md §8's full wallet rules, not the real `WalletService`
 * Phase 6 owns:
 *
 * - No Gateway-synced balance — §5 is explicit that "Số dư ví và bảng giá
 *   gốc nằm trên Gateway; SQLite chỉ lưu bản sao để hiển thị," but the
 *   Gateway's own `/wallet` route is still a Phase 1 501 stub (Phase 6's job
 *   to fill in per `docs/IMPLEMENTATION_PLAN.md`'s cross-phase deps) — so
 *   this reads/writes the local `setting` row directly, as a placeholder
 *   "offline copy" with no remote half yet.
 * - No monthly `monthly_limit_micro` enforcement (EC-14), no price-refresh
 *   cadence (EC-15), no top-up flow (EC-18), no two-machine sharing (EC-41).
 *   All four stay Phase 6's `tests/unit/wallet-service.spec.ts` (TC-UNIT-
 *   027–030) — this file does not pre-empt that work, only the one check
 *   `AgentRuntime` cannot defer.
 *
 * Phase 6 should extend/replace this file's balance storage with the real
 * Gateway-synced one rather than re-deriving `AgentRuntime`'s call site —
 * `deputy.ts` only ever calls `getBalanceMicro()`/`debit()`, so Phase 6 can
 * swap the implementation behind those two methods.
 */
export class WalletService {
  constructor(private readonly db: BetterSQLite3Database<typeof schema>) {}

  getBalanceMicro(): number {
    const row = this.db.select().from(setting).where(eq(setting.key, BALANCE_KEY)).get();
    if (!row || row.value === null) {
      this.db.insert(setting).values({ key: BALANCE_KEY, value: String(DEFAULT_STARTING_BALANCE_MICRO) }).run();
      return DEFAULT_STARTING_BALANCE_MICRO;
    }
    return Number(row.value);
  }

  /** Never lets the balance go negative — §8: "không cho âm. Không có khoản
   * dự phòng." Returns the balance actually debited (may be less than
   * `amountMicro` if that would have gone negative — EC-31's "dừng tất cả"
   * mid-task case is `AgentRuntime`'s job to react to, this method only
   * guarantees the invariant). */
  debit(amountMicro: number): number {
    const current = this.getBalanceMicro();
    const actual = Math.min(amountMicro, current);
    const next = current - actual;
    this.db.update(setting).set({ value: String(next) }).where(eq(setting.key, BALANCE_KEY)).run();
    logger.info('wallet.debit.ok');
    return actual;
  }
}
