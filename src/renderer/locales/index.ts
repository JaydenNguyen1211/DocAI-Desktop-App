import vi from './vi.json';

/**
 * v1 ships Vietnamese only (docs/SPEC.md §1: "giao diện tiếng Việt"), so
 * there's no runtime locale switching yet — but `t()`'s signature doesn't
 * hardcode "vi" anywhere, so Phase 2's future Settings language field isn't
 * blocked by this file's shape.
 */
type LocaleTree = string | LocaleTree[] | { [key: string]: LocaleTree };

const dictionary: LocaleTree = vi;

/**
 * `vars`, if given, fills `{name}` placeholders in the resolved string —
 * needed for E12 12.2's "Còn {count} việc đang chạy · dừng không?" and
 * similar copy that can't be fully static.
 */
export function t(key: string, vars?: Record<string, string | number>): string {
  const parts = key.split('.');
  let node: string | LocaleTree = dictionary;
  for (const part of parts) {
    if (typeof node !== 'object' || node === null || Array.isArray(node) || !(part in node)) return key;
    node = (node as Record<string, LocaleTree>)[part] as string | LocaleTree;
  }
  if (typeof node !== 'string') return key;
  if (!vars) return node;
  return node.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}

export interface GlossaryEntry {
  term: string;
  original: string;
  meaning: string;
}

/**
 * Design frame Đội S6's "Bảng dịch khái niệm" — the single source every
 * "Thật ra là gì?" tooltip reads from (per that frame's own note: "Một
 * nguồn cho mọi tooltip"). Stored in `vi.json` (not a separate data file)
 * per SPEC.md §12's rule "Mọi chữ trên giao diện lấy từ vi.json, không viết
 * cứng" — this reads the array directly rather than through `t()`, since
 * `t()` only ever resolves a single string leaf, not a list.
 */
export function getGlossaryEntries(): GlossaryEntry[] {
  return (vi as { glossary: { entries: GlossaryEntry[] } }).glossary.entries;
}
