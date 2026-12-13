import type { ReactNode } from 'react';
import './components.css';

export interface BrandMarkProps {
  /** Outer squircle side length, px. */
  size?: number;
  /** Outer squircle corner radius, px. Design frames use a fixed ratio per
   * instance (`.logo` 20px/6px, `.logo-lg` 52px/15px) rather than one
   * formula, so callers pass it explicitly instead of this component
   * guessing a ratio. */
  radius?: number;
  /** `.logo-lg`'s own brand drop-shadow — only the larger instances (auth
   * cards, Kho's page header) use it per the design. */
  shadow?: boolean;
}

/**
 * The app's own brand glyph — a stylized "M" plus a dot, on the
 * `--brand-grad` squircle — read verbatim from every `.dc.html` design
 * file's repeated `<div class="logo">`/`<div class="logo-lg">` markup (same
 * `<path d="M5 18V6.5l7 8.5 7-8.5V18">` + dot in all of them: Kho's page
 * header, the Electron file's title-bar tab, its auth-card screenshots).
 * Used for the title-bar tab icon (Shell) and the auth-card logo (gap #3,
 * Kathy's Round 1 UI-fidelity report) so both pull from one source instead
 * of two near-identical inline SVGs drifting apart.
 */
export function BrandMark({ size = 20, radius = 6, shadow = false }: BrandMarkProps): ReactNode {
  const iconSize = Math.round(size * 0.52);
  return (
    <div
      className={`mz-brand-mark${shadow ? ' mz-brand-mark-shadow' : ''}`}
      style={{ width: size, height: size, borderRadius: radius }}
      aria-hidden="true"
    >
      <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none">
        <path d="M5 18V6.5l7 8.5 7-8.5V18" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="12" cy="5.2" r="1.5" fill="#fff" />
      </svg>
    </div>
  );
}
