import type { Provider } from './types';

/**
 * Phase 4 — default price table (docs/SPEC.md §8's 12-row table, "giá tra
 * ngày 04/12/2026"). SPEC.md §4/§11 name this file as Phase 6's
 * (`src/shared/prices.ts` is listed as "the §8 default price table" in
 * `docs/IMPLEMENTATION_PLAN.md`'s Phase 1 cross-phase deps, filed under
 * Phase 6). It is written here, one phase early, because Gwen's test catalog
 * (`docs/test-plan/TEST_CASES.md`) explicitly gates **TC-UNIT-020 — cost
 * calculation formula** and **TC-UNIT-021 — pre-assignment wallet check** on
 * Phase 4 (`AgentRuntime` needs to estimate a task's cost before Mazen
 * assigns it, per §7 point 3 — "Ước tính chi phí trước khi giao"), so the
 * static table + formula cannot wait for Phase 6. Phase 6 is still the phase
 * that adds what this file deliberately does NOT do yet: fetching live
 * prices from the Gateway's `/prices` route, the 6h refresh cadence, and the
 * "giá áp dụng từ ngày" effective-date bookkeeping (EC-15) — this file only
 * ever returns the fixed defaults, same as the mock Gateway's `/prices`
 * route stays a 501 stub until Phase 6 fills it in.
 *
 * Money is integer micro-USD throughout (1 USD = 1_000_000), per §5, so
 * `calculateCostMicro` never touches a float.
 */

export interface PriceRow {
  provider: Provider;
  tier: string;
  /** USD per 1,000,000 input tokens, in micro-USD (so the table itself has
   * no fractional values — e.g. §8's "0,10" becomes 100_000). */
  inMicroPerMillion: number;
  outMicroPerMillion: number;
  /** 0–3 skill-rating star count, the design's `.stars` chip next to every
   * `.schip` (`★★<span class="off">★</span>`, aria-label "N trên 3 sao") —
   * see `starsForInPrice`'s own doc comment for how this column's values
   * were derived. */
  stars: number;
}

/**
 * Round 5 of the gated UI-fidelity cycle (docs/IMPLEMENTATION_PLAN.md):
 * Kathy's Round 1–4 reports flagged the design's star skill-rating next to
 * every `.schip` (`project/Mazentas - Đội nhân viên AI.dc.html` frames,
 * e.g. `scrS3`'s own profile panel, and `project/Mazentas - Kho nhân
 * viên.dc.html`'s K1 catalog cards) as entirely unbuilt. The design gives
 * five confirmed (provider, tier) → star data points, read verbatim from
 * the saved design files, not invented:
 *   - CL/Sonnet → 2/3 (in=$2/1M)      - OA/Luna  → 1/3 (in=$0.10/1M)
 *   - CL/Opus   → 3/3 (in=$4/1M)      - DS/Flash → 1/3 (in=$0.30/1M)
 *   - GK/4.7    → 2/3 (in=$2/1M)
 * All five land on one consistent rule — stars track the input-price
 * bucket, not the provider: <$1/1M → 1 star, $1–<$4/1M → 2 stars, ≥$4/1M →
 * 3 stars. The other 7 rows (no design data point exists for them) use the
 * same rule for consistency rather than a new guess per row.
 */
function starsForInPrice(inMicroPerMillion: number): number {
  if (inMicroPerMillion >= 4_000_000) return 3;
  if (inMicroPerMillion >= 1_000_000) return 2;
  return 1;
}

const RAW_PRICE_TABLE: readonly Omit<PriceRow, 'stars'>[] = [
  { provider: 'CL', tier: 'Haiku', inMicroPerMillion: 100_000, outMicroPerMillion: 500_000 },
  { provider: 'CL', tier: 'Sonnet', inMicroPerMillion: 2_000_000, outMicroPerMillion: 10_000_000 },
  { provider: 'CL', tier: 'Opus', inMicroPerMillion: 4_000_000, outMicroPerMillion: 20_000_000 },
  { provider: 'OA', tier: 'Luna', inMicroPerMillion: 100_000, outMicroPerMillion: 500_000 },
  { provider: 'OA', tier: 'Sol', inMicroPerMillion: 2_000_000, outMicroPerMillion: 10_000_000 },
  { provider: 'OA', tier: 'Astra', inMicroPerMillion: 8_000_000, outMicroPerMillion: 40_000_000 },
  { provider: 'DS', tier: 'Flash', inMicroPerMillion: 300_000, outMicroPerMillion: 1_200_000 },
  { provider: 'DS', tier: 'Pro', inMicroPerMillion: 1_320_000, outMicroPerMillion: 3_960_000 },
  { provider: 'GL', tier: 'Flash', inMicroPerMillion: 150_000, outMicroPerMillion: 500_000 },
  { provider: 'GL', tier: '5.4', inMicroPerMillion: 1_400_000, outMicroPerMillion: 4_400_000 },
  { provider: 'GK', tier: '4.3', inMicroPerMillion: 1_250_000, outMicroPerMillion: 2_500_000 },
  { provider: 'GK', tier: '4.7', inMicroPerMillion: 2_000_000, outMicroPerMillion: 6_000_000 },
];

export const DEFAULT_PRICE_TABLE: readonly PriceRow[] = RAW_PRICE_TABLE.map((row) => ({
  ...row,
  stars: starsForInPrice(row.inMicroPerMillion),
}));

export function findPriceRow(provider: Provider, tier: string): PriceRow | null {
  return DEFAULT_PRICE_TABLE.find((row) => row.provider === provider && row.tier === tier) ?? null;
}

/**
 * §8: "Chi phí mỗi lần gọi = tokens_in × giá đọc + tokens_out × giá viết,
 * chia 1.000.000." Rounded to the nearest integer micro-USD — never a float
 * — matching §5's "số nguyên micro-USD... để không sai số làm tròn".
 */
export function calculateCostMicro(tokensIn: number, tokensOut: number, provider: Provider, tier: string): number {
  const row = findPriceRow(provider, tier);
  if (!row) throw new Error(`no price row for ${provider}/${tier}`);
  const raw = (tokensIn * row.inMicroPerMillion + tokensOut * row.outMicroPerMillion) / 1_000_000;
  return Math.round(raw);
}

/**
 * Deterministic, cheap token-count estimate used for Mazen's pre-assignment
 * estimate (§7 point 3) and the mock Gateway's own `usage` event — not a
 * real tokenizer (none of mammoth/exceljs/pdfjs-dist's job, and no real
 * provider call ever happens against the mock). ~4 chars/token is the usual
 * rough-order-of-magnitude rule of thumb for Vietnamese/English mixed text;
 * `tokensOut` is a fixed small constant representing a short
 * acknowledgement + one tool call, since the mock never generates long
 * prose.
 */
export function estimateTokensForText(text: string): { tokensIn: number; tokensOut: number } {
  const tokensIn = Math.max(20, Math.ceil(text.length / 4));
  const tokensOut = 400;
  return { tokensIn, tokensOut };
}
