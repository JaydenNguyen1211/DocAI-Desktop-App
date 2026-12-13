import type { ReactNode } from 'react';
import { BrandMark } from '../../components/BrandMark';
import './auth.css';

export interface AuthLayoutProps {
  children: ReactNode;
}

/** Shared chrome for every `/auth/*` screen — design frames 1.1–1.9 all sit
 * inside the same centered card over a soft radial-gradient background
 * (`.auth-bg`/`.auth` in the design's own CSS — see `auth.css`'s port), each
 * with the brand squircle (`.logo-lg`) flush left, directly above the
 * heading — the design's `.card > .logo.logo-lg` carries
 * `align-self:flex-start`, not centered (corrected in Round 8 per Kathy's
 * Round 7 finding; `auth.css`'s `.auth-logo` previously centered it, a
 * wrongly-generalized carryover from Home's `.hero`). Kathy's Round 1
 * UI-fidelity report (gap #3) flagged every auth card as missing this icon
 * at all — `AuthLayout` renders it once here rather than each of the 6
 * screens doing it individually.
 * Each screen renders its own `<form>` inside this (not here), so multiple
 * screens never end up nesting `<form>` elements. */
export function AuthLayout({ children }: AuthLayoutProps): ReactNode {
  return (
    <div className="auth-bg">
      <div className="auth-card">
        <div className="auth-logo">
          <BrandMark size={52} radius={15} shadow />
        </div>
        {children}
      </div>
    </div>
  );
}
