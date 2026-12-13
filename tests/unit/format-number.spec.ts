import { describe, expect, it } from 'vitest';
import { formatRating } from '@shared/format-number';

/**
 * Gwen, Round 15 of the gated UI-fidelity cycle: Peter's Round 15 shipped
 * `src/shared/format-number.ts`'s `formatRating` (fixing Kathy's Round 14
 * incidental finding — Kho K1/K2 ratings rendered with a period, "4.8",
 * never the design's own comma-decimal form, "4,8") with only e2e/DOM-level
 * coverage (`tests/e2e/kho-k2-stat-cards-and-inline-price.spec.ts`). Closing
 * the unit-level gap here, same precedent Round 14 set for the analogous
 * `format-money.ts` fix (`tests/unit/format-money.spec.ts`) — new file, no
 * existing test file touched.
 */
describe('formatRating', () => {
  it('formats a whole-plus-one-decimal rating with a comma, never a period', () => {
    expect(formatRating(4.8)).toBe('4,8');
  });

  it("matches the design's own K2 figure for Hằng exactly", () => {
    expect(formatRating(4.8)).toBe('4,8');
    expect(formatRating(4.8)).not.toContain('.');
  });

  it('pads a whole number to one decimal place, comma-separated', () => {
    expect(formatRating(5)).toBe('5,0');
  });

  it('rounds a longer decimal to one place before swapping the separator', () => {
    expect(formatRating(4.849)).toBe('4,8');
    expect(formatRating(4.86)).toBe('4,9');
  });

  it('never leaves a bare period in the output for any input in the 0-5 rating range', () => {
    for (const rating of [0, 1.1, 2.25, 3.333, 4.7, 4.9, 5]) {
      expect(formatRating(rating)).not.toContain('.');
    }
  });
});
