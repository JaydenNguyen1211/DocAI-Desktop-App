import type { ReactNode } from 'react';
import { BrandMark } from '../../components/BrandMark';
import { t } from '../../locales';
import './shell.css';

export interface ShellProps {
  sidebar?: ReactNode;
  aiPanel?: ReactNode;
  main?: ReactNode;
  /** Current screen's name, shown in the one always-open "tab" — see the
   * title-bar doc comment below for why this is a single stub tab, not a
   * real multi-document tab strip yet. */
  tabLabel?: string;
  /** Wires the title-bar gear icon to the same Settings screen the
   * sidebar's own Settings button already opens (Kathy's Round 1
   * UI-fidelity report, gap #1) — supplements that button rather than
   * replacing it, since the sidebar's is still the more discoverable one
   * for a non-technical user per SPEC.md §1. */
  onOpenSettings?: () => void;
}

/**
 * The window's custom title-bar chrome — every design frame
 * (`project/DocAI UI v4 - Electron.dc.html`'s `.tb`/`.tabs`/`.tab`/
 * `.tab-add`/`.tb-r`/`.capb`, confirmed again in
 * `project/screenshots2/flow6_full.png`) shows a browser-tab-style strip:
 * the app's own icon, one open tab with a close "×", a "+" new-tab button,
 * a gear/Settings icon, then the OS window controls. Kathy's Round 1
 * UI-fidelity report (gap #1, highest priority — "affects every single
 * screen at once") flagged this as entirely missing; Phase 1's `Shell` only
 * ever rendered the empty drag region below.
 *
 * Real multi-document tabs (opening a second file/Kho/chat in its own tab)
 * are Phase 3/5 content per Phase 1's own design-fidelity notes — this
 * component renders exactly one tab, labelled with whatever screen is
 * currently showing, and makes the "+"/"×" affordances visibly present but
 * inert (titled with why, not silently doing nothing), rather than building
 * a real tab-management model this round.
 *
 * The OS's own minimize/maximize/close buttons are not drawn here at all:
 * `window-config.ts`'s `titleBarOverlay` already asks Windows to paint them
 * in this exact region (same 40px height, `#ECEEF3` background) — adding a
 * second, fake set of controls here would just double them up. The
 * right-side padding below reserves room for that overlay.
 */
export function Shell({ sidebar, aiPanel, main, tabLabel, onOpenSettings }: ShellProps): ReactNode {
  return (
    <div className="shell">
      <div className="shell-titlebar">
        <div className="shell-tabs">
          <div className="shell-tabs-brand">
            <BrandMark size={20} radius={6} />
          </div>
          <div className="shell-tab shell-tab-on">
            {/* An `<h1>`, not a `<span>`: the window/app's own landmark
             * heading lives here rather than on any one screen, since the
             * screen shown underneath changes (Home/Kho/Settings/chat) while
             * this tab's own row is the one constant across all of them —
             * same reasoning a browser's own window title follows. On first
             * landing after login this reads the app's own name (`app.name`
             * — the literal text the pre-existing e2e suite already uses
             * app-wide as its "I'm authenticated" sentinel, via
             * `getByRole('heading', { name: 'Mazentas AI Workspace' })`);
             * Home's own *contextual* heading inside the hero
             * ("Hôm nay sếp cần gì?", design frame E2) is a separate,
             * lower-level heading in `HomeScreen.tsx` — fixing that one's
             * copy (Kathy's Round 1 UI-fidelity report, gap #2) doesn't
             * remove this one. */}
            <h1 className="shell-tab-label">{tabLabel ?? t('app.name')}</h1>
            <span className="shell-tab-x" title={t('shell.tabCloseDeferredNote')}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </span>
          </div>
          <button type="button" className="shell-tab-add" aria-label={t('shell.newTab')} title={t('shell.newTabDeferredNote')} disabled>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        </div>
        <div className="shell-titlebar-right">
          {onOpenSettings ? (
            <button type="button" className="shell-cap-btn" aria-label={t('settings.title')} title={t('settings.title')} onClick={onOpenSettings}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
              </svg>
            </button>
          ) : null}
        </div>
      </div>
      <div className="shell-body">
        <aside className="shell-sidebar">{sidebar}</aside>
        <main className="shell-main">{main}</main>
        {aiPanel !== undefined ? <aside className="shell-ai-panel">{aiPanel}</aside> : null}
      </div>
    </div>
  );
}
