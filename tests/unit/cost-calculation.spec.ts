import { describe, expect, it } from 'vitest';
import { DEFAULT_PRICE_TABLE, calculateCostMicro, estimateTokensForText } from '../../src/shared/prices';

/**
 * TC-UNIT-020 (docs/test-plan/TEST_CASES.md, Phase 4) — §8's formula,
 * verified against every row of the 12-row price table, not just one.
 */
describe('calculateCostMicro', () => {
  it.each(DEFAULT_PRICE_TABLE)('computes an exact integer micro-USD cost for $provider · $tier', (row) => {
    const cost = calculateCostMicro(1_000_000, 1_000_000, row.provider, row.tier);
    expect(cost).toBe(row.inMicroPerMillion + row.outMicroPerMillion);
    expect(Number.isInteger(cost)).toBe(true);
  });

  it('rounds to the nearest integer micro-USD, never drifting as a float', () => {
    // CL · Haiku: 100_000 in / 500_000 out per 1M tokens.
    const cost = calculateCostMicro(333, 777, 'CL', 'Haiku');
    expect(cost).toBe(Math.round((333 * 100_000 + 777 * 500_000) / 1_000_000));
    expect(Number.isInteger(cost)).toBe(true);
  });

  it('throws for an unknown provider/tier combination rather than silently returning 0', () => {
    expect(() => calculateCostMicro(100, 100, 'CL', 'NotATier')).toThrow();
  });
});

describe('estimateTokensForText', () => {
  it('scales tokensIn with text length and never returns a zero-ish floor', () => {
    const short = estimateTokensForText('a');
    const long = estimateTokensForText('a'.repeat(4000));
    expect(short.tokensIn).toBeGreaterThanOrEqual(20);
    expect(long.tokensIn).toBeGreaterThan(short.tokensIn);
    expect(short.tokensOut).toBeGreaterThan(0);
  });
});
