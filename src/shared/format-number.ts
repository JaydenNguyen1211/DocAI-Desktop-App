/**
 * Round 15 of the gated UI-fidelity cycle: Kathy's Round 14 rescore found
 * that the Kho `rating` field renders with a period ("4.8"), never the
 * comma `toFixed(1)` itself produces being swapped out, on both K1
 * (`KhoScreen.tsx`) and K2 (`KhoDetailScreen.tsx`) — the design's own figure
 * reads "4,8" (comma), matching every other number in these design files
 * ("$0,37", "99.000đ"). Unlike `src/shared/format-money.ts`'s helpers, a
 * rating is not a currency figure — it gets its own small sibling file
 * instead of being folded into the money-specific module, same split
 * `prices.ts`/`format-money.ts` already keep between "what a price is" and
 * "how a dollar figure is printed".
 */

/** `4,8` — one decimal, comma separator, the Vietnamese-locale convention
 * every design source uses for a star rating. `Number.prototype.toFixed()`
 * always produces a period, so a bare `rating.toFixed(1)` call renders
 * wrong for any rating whose first decimal isn't naturally "," in some
 * other locale's formatting — same bug *class* as `formatUsdMicro`'s own
 * `.replace('.', ',')`, applied to a non-money field. */
export function formatRating(rating: number): string {
  return rating.toFixed(1).replace('.', ',');
}
