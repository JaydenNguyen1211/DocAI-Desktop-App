import type { Provider } from '@shared/types';

/**
 * Provider abbreviation → display color, read from the design's `.sch`
 * chip backgrounds (`project/Mazentas - Kho nhân viên.dc.html`: CL `#B45309`,
 * OA `#0F172A`, DS `#1D4ED8`, GK `#334155`). SPEC.md §2 is explicit the app
 * never shows a hãng's logo, only its abbreviation — this map is the only
 * thing standing in for a logo.
 *
 * `GL` (GLM) has no matching chip in any design frame actually read for
 * this phase (only CL/OA/DS/GK appear in the Kho/Đội frames) — its color
 * below is an inferred placeholder consistent with the brand palette, not a
 * value taken from the design; flagging rather than presenting it as
 * verified.
 */
export const PROVIDER_COLORS: Record<Provider, string> = {
  CL: '#B45309',
  OA: '#0F172A',
  DS: '#1D4ED8',
  GL: '#0F766E', // inferred placeholder — see module doc comment
  GK: '#334155',
};

export const PROVIDER_LABELS: Record<Provider, string> = {
  CL: 'Claude',
  OA: 'OpenAI',
  DS: 'DeepSeek',
  GL: 'GLM',
  GK: 'Grok',
};
