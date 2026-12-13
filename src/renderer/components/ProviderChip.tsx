import type { ReactNode } from 'react';
import type { Provider } from '@shared/types';
import { findPriceRow } from '@shared/prices';
import { t } from '../locales';
import { PROVIDER_COLORS, PROVIDER_LABELS } from '../data/providers';
import './components.css';

export interface ProviderChipProps {
  provider: Provider;
  tier: string;
}

const STAR_SCALE = 3;

/**
 * Design's `.stars` span next to every `.schip`
 * (`<span class="stars" aria-label="2 trên 3 sao">★★<span
 * class="off">★</span></span>`, read verbatim from
 * `project/Mazentas - Đội nhân viên AI.dc.html` frames S1/S3, and
 * `project/Mazentas - Kho nhân viên.dc.html`'s K1 cards) — flagged missing
 * since Kathy's gated-cycle Round 1, closed in Round 5. Star count comes
 * from `findPriceRow`'s own `stars` column (see `src/shared/prices.ts`'s
 * doc comment for how those values were derived from the design's 5
 * confirmed data points), same lookup `StaffProfilePanel` already uses for
 * the Lương row — no new per-staff field invented.
 */
function Stars({ provider, tier }: ProviderChipProps): ReactNode {
  const filled = findPriceRow(provider, tier)?.stars ?? 0;
  const off = STAR_SCALE - filled;
  return (
    <span className="mz-stars" aria-label={t('common.starsLabel', { filled, total: STAR_SCALE })}>
      {'★'.repeat(filled)}
      <span className="mz-stars-off">{'★'.repeat(off)}</span>
    </span>
  );
}

/**
 * Design's `.schip`/`.sch` — small colored badge holds the provider
 * *abbreviation* (`.sch`, e.g. "CL"), but the adjacent text is always the
 * hãng's *full* name + tier, e.g. `"Claude · Sonnet ★★☆"` — confirmed
 * verbatim across every `.schip` instance read live from both
 * `project/Mazentas - Đội nhân viên AI.dc.html` ("Claude · Sonnet",
 * "DeepSeek · Flash") and `project/Mazentas - Kho nhân viên.dc.html`
 * ("Claude · Sonnet", "OpenAI · Luna", "Grok · 4.7", "Claude · Opus") —
 * never the 2-letter code outside the badge itself. Flagged by Kathy's
 * gated-cycle Round 5 rescore (item 12) as a newly-priced divergence; fixed
 * in Round 6 by reusing `PROVIDER_LABELS` (already defined in
 * `../data/providers` and already used by `StaffProfilePanel`/
 * `KhoDetailScreen`), not a new mapping. SPEC.md §2's "never show a hãng's
 * logo, only its abbreviation" rule is about the *badge/icon*, not this
 * text — the design's own markup proves both can coexist in the same
 * `.schip`.
 */
export function ProviderChip({ provider, tier }: ProviderChipProps): ReactNode {
  return (
    <span className="mz-provider-chip">
      <span className="mz-provider-chip-badge" style={{ background: PROVIDER_COLORS[provider] }}>
        {provider}
      </span>
      {PROVIDER_LABELS[provider]} · {tier} <Stars provider={provider} tier={tier} />
    </span>
  );
}
