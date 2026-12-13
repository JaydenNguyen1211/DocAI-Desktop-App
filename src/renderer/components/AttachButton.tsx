import type { ReactNode } from 'react';
import './components.css';

export interface AttachButtonProps {
  /** Accessible name — carries "Đính kèm" (or whatever the caller's
   * `vi.json` namespace calls it) regardless of the icon-only visible
   * content, so existing `title`/`aria-label` based lookups keep working. */
  label: string;
  title: string;
}

/**
 * The design's icon-only "+" attach button (`.cbtn` in every `.dc.html`
 * composer, read verbatim from `project/DocAI UI v4 - Electron.dc.html`'s
 * `.hero .cbtn` svg — `<path d="M12 5v14M5 12h14"/>`). Home's composer
 * already used this exact markup (Kathy's gated UI-fidelity cycle, Round 1
 * rescore, gap #3's companion fix); this component factors it out so the
 * chat/DM composer's attach button — which stayed a plain text "Đính kèm"
 * label even after Round 2 unified the send button — uses the identical
 * control instead of two different treatments for the same disabled affordance
 * (Kathy's Round 2 rescore, item 4: "the DM/channel composer's attach
 * control is still a text-labelled 'Đính kèm' button, while Home's is the
 * design's icon-only '+'").
 *
 * Still disabled/deferred in both composers — real file attach is Phase 5's
 * `FileService`, same scope boundary as before; only the visual treatment
 * changes here, not the capability.
 */
export function AttachButton({ label, title }: AttachButtonProps): ReactNode {
  return (
    <button type="button" className="mz-attach-btn" disabled title={title} aria-label={label}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 5v14M5 12h14" />
      </svg>
    </button>
  );
}
