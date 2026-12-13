import type { ReactNode } from 'react';
import './components.css';

export interface SendButtonProps {
  disabled: boolean;
  onClick: () => void;
  /** Accessible name — carries "Gửi" (or whatever the caller's `vi.json`
   * namespace calls it) regardless of the icon-only visible content, so
   * existing `getByRole('button', { name: 'Gửi' })` e2e selectors keep
   * matching unchanged across both composers. */
  label: string;
}

/**
 * The design's round gradient up-arrow send button — read verbatim from
 * `project/DocAI UI v4 - Electron.dc.html`'s `.send` button svg
 * (`<path d="M12 19V5M5 12l7-7 7 7"/>`). Home's composer already used this
 * exact markup (Kathy's Round 1 UI-fidelity rescore, finding #2); this
 * component factors it out so the chat/DM composer's send button — which
 * stayed a plain text "Gửi" label — can use the identical control instead
 * of inventing a second treatment for the same action (Round 1 rescore,
 * gap #3).
 */
export function SendButton({ disabled, onClick, label }: SendButtonProps): ReactNode {
  return (
    <button
      type="button"
      className={`mz-send-btn${disabled ? ' off' : ''}`}
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 19V5M5 12l7-7 7 7" />
      </svg>
    </button>
  );
}
