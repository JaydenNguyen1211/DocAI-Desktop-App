/**
 * File extension → small icon badge (letter + color), read from the
 * design's file-chip rows (design frame E7's "Xong N việc…" result card,
 * `project/screenshots2/flow6_full.png`) and reused for design frame
 * f13-1's own "Trả lời về {file}" composer ctx chip icon — Round 10,
 * `docs/TEST_RESULTS.md`'s Round 9 Kathy rescore.
 *
 * Extracted into its own module (not left as `ReviewCard.tsx`'s private
 * helper) so two different screens (`ReviewCard`, `ChatScreen`) can share
 * one extension→icon map without either re-deriving it — and so exporting
 * it doesn't trip `react-refresh/only-export-components` on a component
 * file (`ReviewCard.tsx` previously exported both a component and this
 * function; `npm run lint`'s `--max-warnings 0` treats that as a failure).
 */
const FILE_EXT_STYLE: Record<string, { letter: string; color: string }> = {
  doc: { letter: 'W', color: 'var(--accent-word)' },
  docx: { letter: 'W', color: 'var(--accent-word)' },
  xls: { letter: 'X', color: 'var(--accent-excel)' },
  xlsx: { letter: 'X', color: 'var(--accent-excel)' },
  ppt: { letter: 'P', color: 'var(--accent-ppt)' },
  pptx: { letter: 'P', color: 'var(--accent-ppt)' },
  pdf: { letter: 'PDF', color: 'var(--accent-pdf)' },
};

export function fileIconFor(fileName: string): { letter: string; color: string } {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  return FILE_EXT_STYLE[ext] ?? { letter: '•', color: 'var(--accent-other)' };
}
