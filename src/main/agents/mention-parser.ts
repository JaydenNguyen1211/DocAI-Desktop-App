/**
 * `@Name` token parsing, shared between `services/chat-service.ts` (Phase 3)
 * and `agents/deputy.ts` (Phase 4) — both need to turn free-form boss text
 * into a list of candidate staff display names, and Phase 3's copy of this
 * regex (previously private to `chat-service.ts`) is extracted here instead
 * of duplicated, per docs/IMPLEMENTATION_PLAN.md's reuse-before-rewrite rule
 * applied to Peter's own Phase 3 code, not just `docai/`/`electron/`.
 *
 * Vietnamese display names in the design (Mazen, Thu, Minh, Lan…) are always
 * a single word with no spaces, so a run of Unicode letters/digits/
 * underscore after `@` is enough; this intentionally does not try to match a
 * multi-word name.
 */
const MENTION_RE = /@([\p{L}\p{N}_]+)/gu;

export function parseMentionTokens(text: string): string[] {
  const tokens: string[] = [];
  for (const m of text.matchAll(MENTION_RE)) {
    const token = m[1];
    if (token) tokens.push(token);
  }
  return tokens;
}
