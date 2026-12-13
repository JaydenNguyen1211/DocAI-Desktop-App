import { useState, type ReactNode } from 'react';
import { getGlossaryEntries, t } from '../locales';
import './components.css';

export interface GlossaryTooltipProps {
  /** Must match one `glossary.entries[].term` in `vi.json` exactly — see
   * `src/renderer/locales/vi.json`'s `glossary.entries`, ported verbatim
   * from design frame Đội S6. */
  term: string;
}

/**
 * Design frame S6: "Không hiện thuật ngữ trong giao diện — Cột giữa chỉ
 * xuất hiện khi người dùng bấm 'Thật ra là gì?', không nằm trên nút hay
 * tiêu đề." — the popover only shows on click, never inline.
 */
export function GlossaryTooltip({ term }: GlossaryTooltipProps): ReactNode {
  const [open, setOpen] = useState(false);
  const entry = getGlossaryEntries().find((e) => e.term === term);
  if (!entry) return null;

  return (
    <span className="mz-glossary">
      <button
        type="button"
        className="mz-glossary-trigger"
        aria-label={t('glossary.triggerLabel')}
        onClick={() => setOpen((v) => !v)}
      >
        ?
      </button>
      {open ? (
        <span className="mz-glossary-popover" role="tooltip">
          <b>{entry.original}</b>
          <span>{entry.meaning}</span>
        </span>
      ) : null}
    </span>
  );
}
