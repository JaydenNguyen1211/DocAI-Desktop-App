import { describe, expect, it } from 'vitest';
import { formatUsdMicro, formatUsdWholeOrMicro, formatVndFromUsdMicro } from '../../src/shared/format-money';

/**
 * Round 14 — direct unit coverage for `src/shared/format-money.ts`, flagged
 * as a gap by Gwen's Round 13 report ("neither `formatUsdMicro` nor
 * `formatUsdWholeOrMicro` has its own dedicated unit spec... currently the
 * only coverage is the e2e-level `money-comma-decimal-format.spec.ts`").
 * This file exercises the pure functions directly (zero/whole/non-whole/
 * integer-boundary cases), independent of the install/chat e2e flow's own
 * flakiness surface — it does not replace the e2e file (which proves the
 * fix reaches the live DOM), it pins the formatting rules themselves.
 */
describe('formatUsdMicro', () => {
  it('formats zero as a 2-decimal comma figure, never bare', () => {
    expect(formatUsdMicro(0)).toBe('$0,00');
  });

  it('formats a whole-dollar amount with trailing comma-zeros (the design\'s own "Ví còn $20,00")', () => {
    expect(formatUsdMicro(20_000_000)).toBe('$20,00');
  });

  it('formats a non-whole amount with a comma, never a period', () => {
    // 370_000 micro-USD = $0.37 — the design's own ReviewCard example (~$0,37).
    expect(formatUsdMicro(370_000)).toBe('$0,37');
    expect(formatUsdMicro(370_000)).not.toContain('.');
  });

  it('formats a multi-digit non-whole amount correctly (DS/Pro real price row)', () => {
    // 1_320_000 micro-USD = $1.32 — src/shared/prices.ts's DS/Pro "in" rate.
    expect(formatUsdMicro(1_320_000)).toBe('$1,32');
  });

  it('rounds to 2 decimals rather than truncating or drifting', () => {
    // 1 micro-USD short of a clean cent boundary.
    expect(formatUsdMicro(999_999)).toBe('$1,00');
  });
});

describe('formatUsdWholeOrMicro', () => {
  it('renders a whole-dollar amount bare, no decimals (the design\'s own "$5" limit figure)', () => {
    expect(formatUsdWholeOrMicro(5_000_000)).toBe('$5');
  });

  it('renders zero bare, not "$0,00"', () => {
    expect(formatUsdWholeOrMicro(0)).toBe('$0');
  });

  it('falls back to the 2-decimal comma form for a non-whole amount (DS/Flash real price row)', () => {
    // 300_000 micro-USD = $0.30 — src/shared/prices.ts's DS/Flash "in" rate,
    // the real figure behind Quang's "Lương" row in the Kho catalog.
    expect(formatUsdWholeOrMicro(300_000)).toBe('$0,30');
  });

  it('sits exactly on the integer boundary correctly in both directions', () => {
    expect(formatUsdWholeOrMicro(2_000_000)).toBe('$2');
    expect(formatUsdWholeOrMicro(1_999_999)).toBe('$2,00');
    expect(formatUsdWholeOrMicro(2_000_001)).toBe('$2,00');
  });
});

describe('formatVndFromUsdMicro', () => {
  it('converts the real Kho catalog prices to the design\'s exact VND figures', () => {
    // src/main/gateway/mock-kho-routes.ts's real seed data, each commented
    // with the VND figure it's supposed to recover.
    expect(formatVndFromUsdMicro(4_125_000)).toBe('99.000đ');
    expect(formatVndFromUsdMicro(2_041_666)).toBe('49.000đ');
    expect(formatVndFromUsdMicro(8_291_666)).toBe('199.000đ');
  });

  it('rounds floating-point drift to the design\'s clean round-thousand figure', () => {
    // 2_041_666 * 0.024 = 48999.984, not an exact 49000 — Math.round must
    // close this gap, not truncate or leave a stray decimal.
    const result = formatVndFromUsdMicro(2_041_666);
    expect(result).not.toContain(',');
    expect(result).not.toContain('.000.');
  });

  it('formats zero as a bare "0đ" (callers gate the "Miễn phí" case themselves)', () => {
    expect(formatVndFromUsdMicro(0)).toBe('0đ');
  });

  it('uses the Vietnamese thousand-separator (period), never a comma, for the grouping digit', () => {
    // 1,000,000 micro-USD * 24 = 24,000,000đ — exercises more than one
    // grouping boundary.
    expect(formatVndFromUsdMicro(1_000_000_000)).toBe('24.000.000đ');
  });

  it('honors a custom exchange rate when one is supplied', () => {
    expect(formatVndFromUsdMicro(1_000_000, 25_000)).toBe('25.000đ');
  });
});
