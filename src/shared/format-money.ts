/**
 * Round 13 of the gated UI-fidelity cycle. Confirmed by grepping every
 * `$[0-9]+[.,][0-9]+` occurrence across all 3 relevant design sources
 * (`project/DocAI UI v4 - Electron.dc.html`, `project/Mazentas - Đội nhân
 * viên AI.dc.html`, `project/Mazentas - Kho nhân viên.dc.html`): 24+
 * instances, zero exceptions, all use a comma as the decimal separator
 * ("$0,37", "$1,32", "$20,00"), never a period — the Vietnamese-locale
 * convention, consistent with every other number in these design files
 * ("★ 4,6", "1 trên 3 sao"). `Number.prototype.toFixed()` always produces a
 * period, so every call site that built a USD string straight off
 * `toFixed(2)` (confirmed: `ReviewCard.tsx`'s task-cost column,
 * `StaffProfilePanel.tsx`'s "Lương"/"Tháng này" rows) was silently wrong
 * for any non-whole dollar figure — not previously flagged by name in any
 * prior round's report. `KhoScreen.tsx`/`KhoDetailScreen.tsx`'s own
 * `toFixed(2)}$` package-price strings were originally assumed (Round
 * 13/Gwen/Kathy) to share this same comma-vs-period bug, deferred to a later
 * round — Round 14 found on closer inspection that call site isn't a `$`
 * figure in the design at all; see `formatVndFromUsdMicro`'s own doc comment
 * below for the real fix.
 */

/** Always 2 decimals, comma separator — matches the design's convention for
 * a running figure that can land on a whole dollar by coincidence but is
 * still inherently a "balance"/"cost" kind of number (a task's `~$0,37`
 * cost, the "Tháng này" spend total, a wallet balance like "Ví còn $20,00"
 * after a round top-up). */
export function formatUsdMicro(micro: number): string {
  const dollars = micro / 1_000_000;
  return `$${dollars.toFixed(2).replace('.', ',')}`;
}

/** Bare, no decimals, when the dollar amount is a whole number; otherwise
 * falls back to the same 2-decimal comma form as `formatUsdMicro`. Matches
 * the design's convention for a round, human-set figure — a monthly limit
 * ("hạn mức tháng $5", the design's own "$2,28 / $5" row shows the spend
 * with decimals but the limit bare) or a per-million-token price that
 * happens to be a whole dollar ("$2 đọc · $10 viết"). Every design example
 * checked (both whole and non-whole) matches this rule with no observed
 * exception — there is no single-decimal case in the design ("$1,5" never
 * appears), so this never needs to do anything between "bare integer" and
 * "full 2-decimal comma". */
export function formatUsdWholeOrMicro(micro: number): string {
  const dollars = micro / 1_000_000;
  if (Number.isInteger(dollars)) return `$${dollars}`;
  return formatUsdMicro(micro);
}

/** Round 14 finding: `KhoScreen.tsx`'s/`KhoDetailScreen.tsx`'s package-price
 * chip was flagged (Round 13) as sharing the comma-vs-period `toFixed(2)` bug
 * above — but re-reading the design's own K1/K2 markup directly
 * (`project/Mazentas - Kho nhân viên.dc.html`, the "appcard" footer row and
 * K2's "Bộ chuyên môn 99.000đ/tháng" line) shows that chip was never a `$`
 * figure at all in the design: it's a VND amount with a Vietnamese
 * thousand-separator and a trailing "đ" ("99.000đ", "49.000đ", "199.000đ",
 * "Miễn phí" when free) — not `$4,13`/`$2,04` the way `formatUsdMicro` would
 * render it. `mock-kho-routes.ts`'s own doc comment confirms `priceMicro` is
 * deliberately stored as USD-micro at a fixed illustrative 24,000 VND/USD
 * rate specifically so a renderer could convert back to the design's VND
 * copy — a conversion neither `KhoScreen.tsx` nor `KhoDetailScreen.tsx` ever
 * actually performed; they divided by 1e6 and rendered a `$`-prefixed string
 * instead. Verified the rate recovers the design's exact figures:
 * `4_125_000` → 99 000đ, `2_041_666` → ~49 000đ, `8_291_666` → ~199 000đ
 * (floating-point gives 48999.984/198999.984 — `Math.round` closes the gap
 * to the design's round figures). */
export function formatVndFromUsdMicro(usdMicro: number, vndPerUsd = 24_000): string {
  const vnd = Math.round((usdMicro / 1_000_000) * vndPerUsd);
  return `${vnd.toLocaleString('vi-VN')}đ`;
}
