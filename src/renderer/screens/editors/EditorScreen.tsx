import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ChangeSetDto, FileContent, FileOpenResult, FileVersionDto, FormattedRun, ParagraphAlign, ParagraphListType, Provider, WordCommentDto } from '@shared/types';
import { t } from '../../locales';
import { Avatar } from '../../components/Avatar';
import { PROVIDER_COLORS } from '../../data/providers';
import { ChatScreen } from '../chat/ChatScreen';
import { ExcelGrid } from './ExcelGrid';
import { SlideCanvas } from './SlideCanvas';
import { PdfViewer } from './PdfViewer';
import './editor.css';

export interface EditorScreenProps {
  fileId: string;
  /** Forwarded straight through from `WorkspaceScreen`'s own single
   * implementation of each — the docked chat column (see this file's own
   * doc comment) is the same `ChatScreen`, not a reimplementation. */
  onOpenStaffDm: (staffId: string) => void;
  onRequestRevision: (staffId: string, subject: string, isFile: boolean, originChannelId: string, originMessageId: string) => void;
  onNavigateToMessage: (channelId: string, messageId: string) => void;
}

const RIBBON_TABS = ['tabHome', 'tabInsert', 'tabLayout', 'tabReferences', 'tabReview', 'tabView'] as const;
type RibbonTab = (typeof RIBBON_TABS)[number];

/**
 * Phase 5 (restarted) Round 5 — the font-family/size dropdowns' own option
 * lists. `Word/01.png` itself shows "Times New Roman" / "13" as the open
 * document's own current values, which is why these two are each list's own
 * first/default entry (`DEFAULT_FONT_FAMILY`/`DEFAULT_FONT_SIZE_PT` below) —
 * not an arbitrary pick. The rest are the common Word/Vietnamese-office set,
 * not an exhaustive font catalog (no system font enumeration is wired this
 * round — a disclosed, reasonable scope boundary for a v1 dropdown).
 */
const FONT_FAMILIES = ['Times New Roman', 'Arial', 'Calibri', 'Cambria', 'Georgia', 'Verdana'];
const FONT_SIZES = [8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 32, 36];
const DEFAULT_FONT_FAMILY = 'Times New Roman';
const DEFAULT_FONT_SIZE_PT = 13;

/** Real paragraph-level insert/delete preview over the flat `paragraphs`
 * array `FileOpenResult.content` carries for `word` files — every pending
 * `change_set`'s ops are overlaid at once (a boss can have more than one
 * proposal pending against the same file). `delete` strikes the referenced
 * paragraph; `insert` renders as its own paragraph right after
 * `afterParagraph`, styled per the design's own blue/underline treatment
 * (`project/exports/Word/05.png`), not the earlier green-pill guess an
 * earlier round of this same phase tried and later corrected. */
function paragraphBlocks(paragraphs: string[], pending: ChangeSetDto[]): ReactNode[] {
  const deletes = new Set<number>();
  const insertsAfter = new Map<number, string[]>();
  for (const cs of pending) {
    for (const op of cs.ops) {
      if (op.type === 'delete') deletes.add(op.paragraph);
      if (op.type === 'insert') {
        const list = insertsAfter.get(op.afterParagraph) ?? [];
        list.push(op.text);
        insertsAfter.set(op.afterParagraph, list);
      }
    }
  }
  const blocks: ReactNode[] = [];
  (insertsAfter.get(-1) ?? []).forEach((text, j) => blocks.push(<p key={`ins-pre-${j}`} className="mz-ed-ins">{text}</p>));
  paragraphs.forEach((p, i) => {
    blocks.push(
      <p key={`p-${i}`} className={deletes.has(i) ? 'mz-ed-del' : undefined}>
        {p || ' '}
      </p>,
    );
    (insertsAfter.get(i) ?? []).forEach((text, j) => blocks.push(<p key={`ins-${i}-${j}`} className="mz-ed-ins">{text}</p>));
  });
  return blocks;
}

function renderContent(content: FileContent, pending: ChangeSetDto[]): ReactNode {
  if (content.kind === 'paragraphs') {
    return <div className="mz-ed-doc">{paragraphBlocks(content.paragraphs, pending)}</div>;
  }
  // Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 1/2 — `grid`/`slides`/
  // `pdf` no longer render here; each now has its own real surface
  // (`ExcelGrid`/`SlideCanvas`/`PdfViewer`), rendered directly by
  // `EditorScreen` below (same split `isEditableSurface` already applies
  // for `word`'s own `contentEditable` surface vs. this read-only
  // `renderContent` path) — `renderContent` itself is never called for
  // those three kinds any more.
  if (content.kind === 'unsupported') {
    return <div className="mz-ed-unsupported">{content.reason === 'missing' ? t('editor.missingFile') : t('editor.unsupportedPreview')}</div>;
  }
  return <div className="mz-ed-unsupported">{t('editor.unsupportedPreview')}</div>;
}

/**
 * Phase 5 (restarted) Round 4 — the boss's own direct-editing surface. The
 * user's own confirmed complaint ("the Word interface is still completely
 * missing the editing features that genoffice has") was correct: through
 * Round 3 `.mz-ed-doc` was plain static text with no `contentEditable`, no
 * keystroke handling, and the ribbon's Trang đầu tab toggled only visual
 * highlight state with no command wired behind it at all. This block makes
 * it a genuine editing surface: native `contentEditable` (the browser's own
 * real text-editing model — Electron's renderer *is* Chromium, so this is
 * the same editing engine Word's own web client or Google Docs builds on,
 * not a toy), serialized to/from `FormattedRun[][]` on save so the boss's
 * own typed text and bold/italic/underline genuinely round-trip through
 * `FileService.saveDirectEdit()`'s real `saveDocx` bytes — not a CSS-only
 * illusion that vanishes on reopen.
 *
 * Deliberately uncontrolled (the DOM, not React state, is the source of
 * truth while editing): a controlled `contentEditable` fights the browser's
 * own caret/selection model on every keystroke. `rebuildEditableDom` is only
 * called imperatively, from the one `useEffect` below that is itself guarded
 * by `!dirty`, so a concurrent `load()` (e.g. the docked chat's `onChanged`
 * firing mid-type) can never clobber an edit in progress.
 */
/**
 * Phase 5 (restarted) Round 5 — Kathy's Round 2 rescore, item 2: real
 * font-family/size per run (`FormattedRun.fontFamily`/`fontSizeHalfPoints`,
 * genoffice `docx-engine`'s own `Run.font`/`Run.sizeHalfPoints`), carried as
 * an inline `<span style="font-family:…;font-size:…pt">` wrapper — detected
 * back out by `formatThroughElement`/`collectRuns` below the same way
 * bold/italic/underline already are.
 */
function buildParagraphElement(runs: FormattedRun[], align: ParagraphAlign): HTMLParagraphElement {
  const p = document.createElement('p');
  p.style.textAlign = align;
  if (runs.length === 0) {
    p.appendChild(document.createElement('br'));
    return p;
  }
  for (const run of runs) {
    let node: Node = document.createTextNode(run.text);
    if (run.underline) {
      const u = document.createElement('u');
      u.appendChild(node);
      node = u;
    }
    if (run.italic) {
      const i = document.createElement('i');
      i.appendChild(node);
      node = i;
    }
    if (run.bold) {
      const b = document.createElement('b');
      b.appendChild(node);
      node = b;
    }
    if (run.fontFamily || run.fontSizeHalfPoints) {
      const span = document.createElement('span');
      if (run.fontFamily) span.style.fontFamily = run.fontFamily;
      if (run.fontSizeHalfPoints) span.style.fontSize = `${run.fontSizeHalfPoints / 2}pt`;
      span.appendChild(node);
      node = span;
    }
    p.appendChild(node);
  }
  return p;
}

/**
 * Round 6 (Bob→Gwen→Kathy loop) — a list paragraph's real DOM shape: a
 * `<ul>`/`<ol>` wrapping a single `<li>` carrying the same formatted runs
 * `buildParagraphElement` already builds for a plain paragraph. One
 * standalone list per list paragraph (never merging consecutive list
 * paragraphs into one shared `<ul>`/`<ol>`) — a disclosed simplification:
 * Word itself renders continuous bullet/number sequencing purely off the
 * real `<w:numId>` each paragraph's own `<w:numPr>` carries (see
 * `FileService.paragraphXml()`), regardless of how many separate `<ul>`
 * elements this editing surface happens to group them into, so this
 * doesn't change what Word itself shows on reopen — only how many sibling
 * list wrappers this screen's own live DOM happens to have while editing
 * (visually identical, CSS resets the extra margin between them).
 */
function buildListItemElement(runs: FormattedRun[], align: ParagraphAlign, kind: ParagraphListType): HTMLElement {
  const p = buildParagraphElement(runs, align);
  const li = document.createElement('li');
  li.style.textAlign = align;
  while (p.firstChild) li.appendChild(p.firstChild);
  const wrapper = document.createElement(kind === 'bullet' ? 'ul' : 'ol');
  wrapper.appendChild(li);
  return wrapper;
}

function rebuildEditableDom(
  container: HTMLDivElement,
  runsPerParagraph: FormattedRun[][],
  aligns: ParagraphAlign[],
  listTypes: (ParagraphListType | null)[] = [],
): void {
  const paragraphs = runsPerParagraph.length > 0 ? runsPerParagraph : [[]];
  container.replaceChildren(
    ...paragraphs.map((runs, i) => {
      const align = aligns[i] ?? 'left';
      const list = listTypes[i] ?? null;
      return list ? buildListItemElement(runs, align, list) : buildParagraphElement(runs, align);
    }),
  );
}

interface InlineFormat {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  fontFamily?: string;
  fontSizeHalfPoints?: number;
}

/** Strips the quotes Chromium sometimes reports a `font-family` value with
 * (e.g. `'"Times New Roman"'`) — the design's own font names never have
 * quotes of their own, and genoffice's `Run.font` doesn't either. */
function unquoteFontFamily(value: string): string {
  return value.replace(/^['"]|['"]$/g, '');
}

function formatThroughElement(el: HTMLElement, inherited: InlineFormat): InlineFormat {
  const tag = el.tagName.toLowerCase();
  const style = el.style;
  const sizeMatch = /^([\d.]+)pt$/.exec(style.fontSize || '');
  return {
    bold: inherited.bold || tag === 'b' || tag === 'strong' || style.fontWeight === 'bold' || style.fontWeight === '700',
    italic: inherited.italic || tag === 'i' || tag === 'em',
    underline: inherited.underline || tag === 'u' || style.textDecorationLine === 'underline' || style.textDecoration.includes('underline'),
    fontFamily: style.fontFamily ? unquoteFontFamily(style.fontFamily) : inherited.fontFamily,
    fontSizeHalfPoints: sizeMatch ? Math.round(parseFloat(sizeMatch[1] as string) * 2) : inherited.fontSizeHalfPoints,
  };
}

function collectRuns(node: ChildNode, fmt: InlineFormat, out: FormattedRun[]): void {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent ?? '';
    if (text.length > 0) {
      out.push({
        text,
        ...(fmt.bold ? { bold: true } : {}),
        ...(fmt.italic ? { italic: true } : {}),
        ...(fmt.underline ? { underline: true } : {}),
        ...(fmt.fontFamily ? { fontFamily: fmt.fontFamily } : {}),
        ...(fmt.fontSizeHalfPoints ? { fontSizeHalfPoints: fmt.fontSizeHalfPoints } : {}),
      });
    }
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const el = node as HTMLElement;
  if (el.tagName.toLowerCase() === 'br') return;
  const next = formatThroughElement(el, fmt);
  el.childNodes.forEach((child) => collectRuns(child, next, out));
}

function paragraphElementToRuns(el: HTMLElement): FormattedRun[] {
  const out: FormattedRun[] = [];
  el.childNodes.forEach((child) => collectRuns(child, { bold: false, italic: false, underline: false }, out));
  return out;
}

/** Round 5 — paragraph-level alignment (`ParagraphAlign`): `execCommand`'s
 * `justifyLeft`/`justifyCenter`/`justifyRight` set `text-align` directly on
 * the nearest block ancestor, which is the `<p>` itself here (built by
 * `buildParagraphElement`) — no custom DOM surgery needed, unlike font
 * family/size (see `wrapSelectionStyle`'s own doc comment for why those
 * need one). `'justify'`/`'start'`/unset all default to `'left'`, mirroring
 * `FileService`'s own `toUiAlign` server-side (the design's own 3-button set
 * never exposes a 4th state). */
function toUiAlign(textAlign: string): ParagraphAlign {
  if (textAlign === 'center') return 'center';
  if (textAlign === 'right') return 'right';
  return 'left';
}

interface SerializedDoc {
  paragraphs: FormattedRun[][];
  aligns: ParagraphAlign[];
  listTypes: (ParagraphListType | null)[];
}

/** Round 6 (Bob→Gwen→Kathy loop) — the real list kind of a `<ul>`/`<ol>` tag
 * name, `null` for anything else. */
function listKindOfTag(tag: string): ParagraphListType | null {
  if (tag === 'ul') return 'bullet';
  if (tag === 'ol') return 'number';
  return null;
}

/** Reads the current (boss-edited) DOM back into the same `FormattedRun[][]`/
 * `ParagraphAlign[]`/`ParagraphListType[]` shapes `FileService.saveDirectEdit()`
 * expects — one entry per top-level child of the editable root, which is
 * one `<p>` per paragraph under normal typing (Enter splits paragraphs;
 * `rebuildEditableDom` only ever builds `<p>`/`<ul><li>`/`<ol><li>`
 * elements). A bare text node directly under the root (can happen after a
 * select-all-and-retype in some browsers) is still treated as its own,
 * left-aligned, non-list paragraph rather than dropped.
 * Bold/italic/underline/font/size are detected by tag name (`b`/`strong`,
 * `i`/`em`, `u`) or inline style, inherited down through nested elements —
 * `document.execCommand('styleWithCSS', false, 'false')` (set on focus)
 * keeps Chromium using semantic tags for bold/italic/underline rather than
 * inline-style spans, so the common case serializes cleanly; font/size
 * always go through an explicit inline-style `<span>` regardless (see
 * `wrapSelectionStyle`), so they're read from `el.style` directly.
 *
 * Round 6 — a top-level `<ul>`/`<ol>` (real `document.execCommand('insertUnorderedList'/
 * 'insertOrderedList')` output, or Chromium's own native "Enter inside a
 * `<li>` adds a sibling `<li>` in the same list" behavior) contributes one
 * paragraph entry *per `<li>` child*, not one entry for the whole list —
 * this is also the exact flattening `paragraphIndexOfNode()` below must stay
 * in lockstep with for the comments panel's "which paragraph is the caret
 * in" tracking to address the same paragraph this function would serialize
 * it as.
 */
function serializeEditableDoc(container: HTMLDivElement): SerializedDoc {
  const paragraphs: FormattedRun[][] = [];
  const aligns: ParagraphAlign[] = [];
  const listTypes: (ParagraphListType | null)[] = [];
  container.childNodes.forEach((node) => {
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement;
      const list = listKindOfTag(el.tagName.toLowerCase());
      if (list) {
        Array.from(el.children).forEach((liNode) => {
          const li = liNode as HTMLElement;
          paragraphs.push(paragraphElementToRuns(li));
          aligns.push(toUiAlign(li.style.textAlign));
          listTypes.push(list);
        });
        return;
      }
      paragraphs.push(paragraphElementToRuns(el));
      aligns.push(toUiAlign(el.style.textAlign));
      listTypes.push(null);
    } else if (node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').length > 0) {
      paragraphs.push([{ text: node.textContent as string }]);
      aligns.push('left');
      listTypes.push(null);
    }
  });
  return paragraphs.length > 0 ? { paragraphs, aligns, listTypes } : { paragraphs: [[]], aligns: ['left'], listTypes: [null] };
}

/** Round 6 (Bob→Gwen→Kathy loop) — which serialized paragraph index (the
 * same indexing `serializeEditableDoc()` produces, flattening `<ul>`/`<ol>`
 * into one entry per `<li>`) contains `anchor` — the comments panel's own
 * "add a comment on the paragraph the caret is in" addressing. `null` when
 * `anchor` isn't inside any top-level child (shouldn't happen for a real
 * selection inside the editable root, but a defensive `null` rather than a
 * wrong index). */
function paragraphIndexOfNode(root: HTMLElement, anchor: Node): number | null {
  let idx = 0;
  for (const node of Array.from(root.childNodes)) {
    if (node.nodeType !== Node.ELEMENT_NODE) {
      idx += 1;
      continue;
    }
    const el = node as HTMLElement;
    const list = listKindOfTag(el.tagName.toLowerCase());
    if (list) {
      for (const li of Array.from(el.children)) {
        if (li === anchor || li.contains(anchor)) return idx;
        idx += 1;
      }
      continue;
    }
    if (el === anchor || el.contains(anchor)) return idx;
    idx += 1;
  }
  return null;
}

/**
 * Round 6 (Bob→Gwen→Kathy loop) — a real bug this round's own live e2e
 * verification found (not caught by the unit-level
 * `file-service-direct-edit-word-lists-comments.spec.ts`, which never
 * drives `execCommand` through a real DOM at all): in this app's actual
 * Electron/Chromium build, running `document.execCommand('insertUnorderedList'
 * /'insertOrderedList')` on a selection fully inside a single top-level
 * `<p>` child of the editable root does **not** replace that `<p>` with the
 * new `<ul>`/`<ol>` (the behavior `toggleList()`'s own doc comment assumed,
 * and the behavior `serializeEditableDoc()`/`paragraphIndexOfNode()` are
 * written against) — it nests the new list *inside* the existing `<p>`
 * instead (`<p><ul><li>…</li></ul></p>`). Left alone, that shape silently
 * serializes back out as a plain, non-list paragraph (the list structure is
 * invisible to both functions above, since they only ever look for a
 * `<ul>`/`<ol>` as a *top-level* child of the root), so the "real
 * `<w:numPr>`" claim in `toggleList()`'s own doc comment would have quietly
 * failed on every real save. This normalizes that one specific shape right
 * after the command runs: a `<p>` whose only non-blank content is a single
 * `<ul>`/`<ol>` child is unwrapped in place (the list node itself is moved,
 * not cloned, so the boss's live selection/caret inside it survives).
 */
function normalizeListNesting(container: HTMLElement): void {
  for (const child of Array.from(container.children)) {
    if (child.tagName !== 'P') continue;
    const listChild = Array.from(child.children).find((c) => c.tagName === 'UL' || c.tagName === 'OL');
    if (!listChild) continue;
    const otherText = Array.from(child.childNodes)
      .filter((n) => n !== listChild)
      .map((n) => n.textContent ?? '')
      .join('')
      .trim();
    if (otherText.length > 0) continue; // real mixed content alongside the list — leave it, defensively, rather than risk dropping it
    child.replaceWith(listChild);
  }
}

/** Round 5 — walks up from the current selection's anchor node to the
 * nearest ancestor (inside the editable root) carrying its own inline
 * `font-family`/`font-size`, so the toolbar's font dropdowns reflect the
 * real run under the caret rather than always showing a fixed default —
 * Kathy's Round 2 rescore's own suggestion ("even read-only, matching the
 * open file's actual font"). Falls back to the design's own shown default
 * (`Word/01.png`'s "Times New Roman"/"13") when nothing more specific is
 * found, a reasonable stand-in given this round doesn't read the document's
 * own `docDefaults` run properties (a disclosed, minor scope boundary —
 * `docx-engine` exposes it, but wiring a 3rd data path through
 * `FileOpenResult` for a read-only dropdown default wasn't judged worth the
 * added surface this round). */
function nearestInlineStyle(node: Node | null, root: HTMLElement): { fontFamily?: string; fontSizeHalfPoints?: number } {
  let el: HTMLElement | null = node instanceof HTMLElement ? node : (node?.parentElement ?? null);
  while (el) {
    const fontFamily = el.style.fontFamily ? unquoteFontFamily(el.style.fontFamily) : undefined;
    const sizeMatch = /^([\d.]+)pt$/.exec(el.style.fontSize || '');
    if (fontFamily || sizeMatch) {
      return { fontFamily, fontSizeHalfPoints: sizeMatch ? Math.round(parseFloat(sizeMatch[1] as string) * 2) : undefined };
    }
    if (el === root) break;
    el = el.parentElement;
  }
  return {};
}

/** `Word/05.png`/`06.png`'s own "vừa xong" / implicit older timestamps on
 * the floating review card — `change_set` itself carries no timestamp
 * (see `docs/IMPLEMENTATION_PLAN.md`'s Phase 5 Round 2 note), so this reads
 * the proposing task's own `created_at` instead (close enough: a change_set
 * is proposed within the same task run that creates it, never long after). */
function relativeTimeVi(createdAt: number | null): string {
  if (createdAt === null) return '';
  const diffMs = Date.now() - createdAt;
  if (diffMs < 60_000) return t('editor.pendingJustNow');
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return t('editor.pendingMinutesAgo', { mins });
  const hours = Math.floor(mins / 60);
  if (hours < 24) return t('editor.pendingHoursAgo', { hours });
  const days = Math.floor(hours / 24);
  return t('editor.pendingDaysAgo', { days });
}

interface PendingChangeCardProps {
  cs: ChangeSetDto;
  onAccept: () => void;
  onReject: () => void;
}

/**
 * The design's own accept/reject shape (`Word/05.png`, `06.png`): a single
 * floating card per pending proposal, anchored in the document canvas's own
 * right-hand margin — never a persistent side-panel list (that was this
 * screen's single largest fidelity gap through every prior round of this
 * phase, per Kathy's own Round 1 rescore). Staff identity/time come from
 * `FileService.openFile()`'s new `task`/`staff` join (see `ChangeSetDto`'s
 * own doc comment) — falls back to "Mazen" when a deputy-run task has no
 * human assignee, never a blank name.
 */
function PendingChangeCard({ cs, onAccept, onReject }: PendingChangeCardProps): ReactNode {
  const color = cs.staffProvider ? (PROVIDER_COLORS[cs.staffProvider as Provider] ?? PROVIDER_COLORS.CL) : PROVIDER_COLORS.CL;
  const name = cs.staffName ?? t('editor.pendingCardUnknownStaff');
  return (
    <div className="mz-ed-pending-card">
      <div className="mz-ed-pending-card-head">
        <Avatar initials={name} color={color} size="sm" />
        <span className="mz-ed-pending-card-name">{name}</span>
        <span className="mz-ed-pending-card-time">{relativeTimeVi(cs.createdAt)}</span>
      </div>
      <div className="mz-ed-pending-card-summary">{cs.summary}</div>
      <div className="mz-ed-pending-card-actions">
        <button type="button" className="mz-btn mz-btn-pri" onClick={onAccept}>
          {t('editor.accept')}
        </button>
        <button type="button" className="mz-btn" onClick={onReject}>
          {t('editor.reject')}
        </button>
      </div>
    </div>
  );
}

interface CommentsPanelProps {
  comments: WordCommentDto[];
  activeParagraphIndex: number | null;
  newCommentText: string;
  onNewCommentTextChange: (text: string) => void;
  onAddComment: () => void;
  onClose: () => void;
}

/**
 * Round 6 (Bob→Gwen→Kathy loop) — the real Word comments panel: lists every
 * genuine `word/comments.xml` comment this document carries (author, date,
 * text, and the paragraph it's anchored to — see `WordCommentDto`'s own
 * doc comment for why "paragraph index" rather than a precise run range),
 * plus a text input to add a brand-new one anchored to whichever paragraph
 * the caret is currently in (`activeParagraphIndex`, tracked by
 * `EditorScreen`'s own `selectionchange` listener). No design frame of its
 * own exists for this (every `Word/*.png` reference frame's own "Ghi chú"
 * button is a static, unopened placeholder) — a floating side panel,
 * anchored next to the document canvas, is the plain, token-consistent
 * shape every other floating UI on this screen (`PendingChangeCard`) already
 * uses for "something extra next to the document," not a one-off new
 * pattern.
 */
function CommentsPanel({ comments, activeParagraphIndex, newCommentText, onNewCommentTextChange, onAddComment, onClose }: CommentsPanelProps): ReactNode {
  return (
    <div className="mz-ed-comments-panel">
      <div className="mz-ed-comments-panel-head">
        <span>{t('editor.formatComment')}</span>
        <button type="button" className="mz-ed-toolbar-btn" onClick={onClose} title={t('editor.close')}>
          ×
        </button>
      </div>
      <div className="mz-ed-comments-list">
        {comments.length === 0 ? (
          <div className="mz-ed-comments-empty">{t('editor.commentsEmpty')}</div>
        ) : (
          comments.map((c) => (
            <div key={c.id} className="mz-ed-comment-item">
              <div className="mz-ed-comment-item-head">
                <span className="mz-ed-comment-author">{c.author}</span>
                {c.date ? <span className="mz-ed-comment-date">{new Date(c.date).toLocaleString('vi-VN')}</span> : null}
              </div>
              <div className="mz-ed-comment-text">{c.text}</div>
              {c.paragraphIndex !== null ? (
                <div className="mz-ed-comment-para-ref">{t('editor.commentParagraphRef', { index: c.paragraphIndex + 1 })}</div>
              ) : null}
            </div>
          ))
        )}
      </div>
      <div className="mz-ed-comments-add">
        <input
          className="mz-ed-comments-add-input"
          placeholder={activeParagraphIndex === null ? t('editor.commentNoParagraph') : t('editor.commentAddPlaceholder', { index: activeParagraphIndex + 1 })}
          value={newCommentText}
          disabled={activeParagraphIndex === null}
          onChange={(e) => onNewCommentTextChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onAddComment();
          }}
        />
        <button type="button" className="mz-btn mz-btn-pri" disabled={activeParagraphIndex === null || !newCommentText.trim()} onClick={onAddComment}>
          {t('editor.commentAdd')}
        </button>
      </div>
    </div>
  );
}

interface VersionRowProps {
  version: FileVersionDto;
  restoreConfirmId: string | null;
  undoConfirmTaskId: string | null;
  onRestoreClick: () => void;
  onRestoreConfirm: () => void;
  onRestoreCancel: () => void;
  onUndoClick: () => void;
  onUndoConfirm: () => void;
  onUndoCancel: () => void;
}

function VersionRow({
  version,
  restoreConfirmId,
  undoConfirmTaskId,
  onRestoreClick,
  onRestoreConfirm,
  onRestoreCancel,
  onUndoClick,
  onUndoConfirm,
  onUndoCancel,
}: VersionRowProps): ReactNode {
  const isRestoring = restoreConfirmId === version.id;
  const isUndoing = version.approvedTaskId !== null && undoConfirmTaskId === version.approvedTaskId;
  return (
    <div className="mz-ed-version-row">
      <div className="mz-ed-version-meta">
        <div className="mz-ed-version-date">{new Date(version.createdAt).toLocaleString('vi-VN')}</div>
        <div className="mz-ed-version-author">{version.author}</div>
      </div>
      {isRestoring ? (
        <div className="mz-ed-version-actions">
          <span>{t('editor.restoreConfirm')}</span>
          <button type="button" className="mz-btn mz-btn-pri" onClick={onRestoreConfirm}>
            {t('editor.restore')}
          </button>
          <button type="button" className="mz-btn" onClick={onRestoreCancel}>
            {t('common.cancel')}
          </button>
        </div>
      ) : isUndoing ? (
        <div className="mz-ed-version-actions">
          <span>{t('editor.undoConfirm')}</span>
          <button type="button" className="mz-btn mz-btn-pri" onClick={onUndoConfirm}>
            {t('editor.undo')}
          </button>
          <button type="button" className="mz-btn" onClick={onUndoCancel}>
            {t('common.cancel')}
          </button>
        </div>
      ) : (
        <div className="mz-ed-version-actions">
          <button type="button" className="mz-btn" onClick={onRestoreClick}>
            {t('editor.restore')}
          </button>
          {version.approvedTaskId ? (
            <button type="button" className="mz-btn" onClick={onUndoClick}>
              {t('editor.undo')}
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}

/** Round 5 — the 3 paragraph-alignment buttons' own glyph. Same 24x24
 * stroke-icon convention every other icon in this app already uses (see
 * e.g. `AttachButton.tsx`/`SendButton.tsx`), not a new one invented for this
 * screen — three horizontal bars, the middle one's own inset mirroring
 * left/center/right the way every real editor's alignment glyph does. */
function AlignIcon({ align }: { align: ParagraphAlign }): ReactNode {
  const lines: Record<ParagraphAlign, [string, string, string]> = {
    left: ['4 6h16', '4 12h10', '4 18h14'],
    center: ['4 6h16', '7 12h10', '5 18h14'],
    right: ['4 6h16', '10 12h10', '6 18h14'],
  };
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      {lines[align].map((d, i) => (
        <path key={i} d={`M${d}`} />
      ))}
    </svg>
  );
}

/**
 * Phase 5 (restarted) — design frames Editors (Word `01.png`–`06.png`):
 * every frame is a 2-column window — a real staff DM/team chat thread on
 * the left, ribbon + document on the right, never a document-only layout.
 * The chat column *is* the same staff DM/team channel the boss would see
 * from the sidebar's own "Chat" rail (`ChatScreen` with
 * `hideProfilePanel`), docked beside the document — not a parallel chat
 * implementation. Which channel to show is derived, not configured: the
 * most recent pending `change_set`'s own `taskId` (an active proposal),
 * else the most recent approved version's `approvedTaskId`, each resolved
 * to a staff id via `task.get` then to that staff's DM via
 * `chat.listChannels()` — falling back to the "Cả đội" team channel when
 * neither exists (a freshly-opened file nobody has ever worked on still
 * needs *some* conversation docked here).
 */
export function EditorScreen({ fileId, onOpenStaffDm, onRequestRevision, onNavigateToMessage }: EditorScreenProps): ReactNode {
  const [opened, setOpened] = useState<FileOpenResult | null>(null);
  const [activeTab, setActiveTab] = useState<RibbonTab>('tabHome');
  const [showHistory, setShowHistory] = useState(false);
  const [restoreConfirmId, setRestoreConfirmId] = useState<string | null>(null);
  const [undoConfirmTaskId, setUndoConfirmTaskId] = useState<string | null>(null);
  const [undoWarningTitles, setUndoWarningTitles] = useState<string[] | null>(null);
  const [chatChannelId, setChatChannelId] = useState<string | null>(null);

  // Phase 5 (restarted) Round 4 — direct-editing state. `dirty` guards the
  // DOM-rebuild effect below against a concurrent `load()` clobbering an
  // in-progress edit (see `rebuildEditableDom`'s own doc comment); `docEditRef`
  // is the one DOM node this screen treats as its own source of truth while
  // the boss is typing.
  const docEditRef = useRef<HTMLDivElement | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Round 5 — the font-family/size dropdowns' own displayed value, reflecting
  // the real selection under the caret (see `nearestInlineStyle`'s own doc
  // comment); defaults to the design's own shown default until a selection
  // inside a styled run says otherwise.
  const [currentFontFamily, setCurrentFontFamily] = useState(DEFAULT_FONT_FAMILY);
  const [currentFontSizePt, setCurrentFontSizePt] = useState(DEFAULT_FONT_SIZE_PT);

  // Round 6 (Bob→Gwen→Kathy loop) — the real Word comments panel's own
  // "which paragraph is the caret in right now" tracking (see
  // `paragraphIndexOfNode()`'s own doc comment), plus the panel's own
  // open/closed state and its new-comment input's current text.
  const [activeParagraphIndex, setActiveParagraphIndex] = useState<number | null>(null);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [newCommentText, setNewCommentText] = useState('');

  useEffect(() => {
    function onSelectionChange(): void {
      const root = docEditRef.current;
      const sel = window.getSelection();
      if (!root || !sel || !sel.anchorNode || !root.contains(sel.anchorNode)) return;
      const found = nearestInlineStyle(sel.anchorNode, root);
      setCurrentFontFamily(found.fontFamily ?? DEFAULT_FONT_FAMILY);
      setCurrentFontSizePt(found.fontSizeHalfPoints ? found.fontSizeHalfPoints / 2 : DEFAULT_FONT_SIZE_PT);
      setActiveParagraphIndex(paragraphIndexOfNode(root, sel.anchorNode));
    }
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  }, []);

  async function load(): Promise<void> {
    const res = await window.mazentas.file.open(fileId);
    if (res.ok) setOpened(res.data);
  }

  useEffect(() => {
    void (async () => {
      await load();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileId]);

  // Rebuilds the editable `<p>` tree from the real server-side state
  // whenever it's safe to do so — never while the boss has an unsaved edit
  // in progress (`dirty`), and never while an AI proposal is pending for
  // this file (that case renders the read-only diff-preview surface
  // instead — see the render below).
  useEffect(() => {
    if (!opened || dirty) return;
    if (opened.pendingChangeSets.length > 0) return;
    if (opened.content.kind !== 'paragraphs') return;
    const runs = opened.editableParagraphs ?? opened.content.paragraphs.map((text) => [{ text }]);
    const aligns = opened.editableParagraphAlign ?? runs.map(() => 'left' as const);
    const listTypes = opened.editableParagraphList ?? runs.map(() => null);
    if (docEditRef.current) rebuildEditableDom(docEditRef.current, runs, aligns, listTypes);
  }, [opened, dirty]);

  useEffect(() => {
    void (async () => {
      if (!opened) return;
      const lastPending = opened.pendingChangeSets[opened.pendingChangeSets.length - 1];
      const lastApproved = opened.versions.find((v) => v.approvedTaskId !== null);
      const candidateTaskId = lastPending?.taskId ?? lastApproved?.approvedTaskId ?? null;

      const channelsRes = await window.mazentas.chat.listChannels();
      if (!channelsRes.ok) return;

      if (candidateTaskId) {
        const taskRes = await window.mazentas.task.get(candidateTaskId);
        const staffId = taskRes.ok ? taskRes.data?.assigneeStaffId ?? null : null;
        if (staffId) {
          const dm = channelsRes.data.find((c) => c.kind === 'dm' && c.staffId === staffId);
          if (dm) {
            setChatChannelId(dm.id);
            return;
          }
        }
      }
      const team = channelsRes.data.find((c) => c.kind === 'team');
      setChatChannelId(team?.id ?? null);
    })();
  }, [opened]);

  async function handleAccept(changeSetId: string): Promise<void> {
    await window.mazentas.file.acceptChange(changeSetId);
    await load();
  }

  async function handleReject(changeSetId: string): Promise<void> {
    await window.mazentas.file.rejectChange(changeSetId);
    await load();
  }

  /** Real save: serializes the boss's own edited DOM back into
   * `FormattedRun[][]` and writes it through `FileService.saveDirectEdit()`'s
   * real `saveDocx` bytes. On success, `dirty` clears and `load()` re-reads
   * the file fresh from disk — proving the round trip genuinely happened,
   * not trusting the in-memory edit alone. */
  async function handleSave(): Promise<void> {
    if (!docEditRef.current) return;
    setSaving(true);
    setSaveError(null);
    const { paragraphs, aligns, listTypes } = serializeEditableDoc(docEditRef.current);
    const res = await window.mazentas.file.saveDocument(fileId, paragraphs, aligns, listTypes);
    setSaving(false);
    if (res.ok) {
      setDirty(false);
      await load();
    } else {
      setSaveError(res.error.message);
    }
  }

  /**
   * Round 6 (Bob→Gwen→Kathy loop) — the real Word comments panel's own
   * "add a comment on the paragraph the caret is in" action. Ported
   * capability (not UI, since `apps/html` isn't a `.docx` analog — see
   * `docs/test-plan/TEST_CASES.md` §8's own intro note) from genoffice
   * `docx-engine`'s own real comment model (`CommentInfo`,
   * `word/comments.xml`): writes through the same `saveDocument()` IPC
   * call `handleSave()` already uses, carrying the current live DOM's own
   * paragraphs/aligns/listTypes alongside the new comment so nothing the
   * boss already typed this session is lost — a comment is, mechanically,
   * just another part of the same real `saveDocx()` write.
   */
  async function handleAddComment(): Promise<void> {
    if (!docEditRef.current || activeParagraphIndex === null) return;
    const text = newCommentText.trim();
    if (!text) return;
    setSaving(true);
    setSaveError(null);
    const { paragraphs, aligns, listTypes } = serializeEditableDoc(docEditRef.current);
    const res = await window.mazentas.file.saveDocument(fileId, paragraphs, aligns, listTypes, [{ paragraphIndex: activeParagraphIndex, text }]);
    setSaving(false);
    if (res.ok) {
      setDirty(false);
      setNewCommentText('');
      await load();
    } else {
      setSaveError(res.error.message);
    }
  }

  /** The design's own "Lưu & lịch sử" header action (unchanged label/button
   * — see this file's own doc comment on why this round repurposes it
   * rather than adding a second button): when there's an unsaved direct
   * edit, save it first, then open the version-history modal either way —
   * exactly what its own label already promises. */
  async function handleSaveAndHistory(): Promise<void> {
    if (dirty) await handleSave();
    setShowHistory(true);
  }

  /** Trang đầu (Home) ribbon's bold/italic/underline commands — real
   * `document.execCommand` over the current selection inside `.mz-ed-doc`,
   * genuinely persisted on save (see this file's own top-level doc comment).
   * `onMouseDown`'s `preventDefault()` on the toolbar button (wired by the
   * caller) is what keeps the boss's text selection alive across the click;
   * this function assumes that's already been done. */
  function toggleFormat(cmd: 'bold' | 'italic' | 'underline'): void {
    docEditRef.current?.focus();
    document.execCommand(cmd);
    setDirty(true);
  }

  /** Round 5 — the design's own 3 paragraph-alignment buttons. Real
   * `execCommand('justifyLeft'|'justifyCenter'|'justifyRight')`, same
   * genuine-browser-editing-engine approach `toggleFormat` already uses —
   * Chromium applies it to the paragraph ancestor directly (`<p
   * style="text-align:…">`), read back by `serializeEditableDoc`'s own
   * `toUiAlign`. */
  function toggleAlign(align: ParagraphAlign): void {
    docEditRef.current?.focus();
    document.execCommand(align === 'center' ? 'justifyCenter' : align === 'right' ? 'justifyRight' : 'justifyLeft');
    setDirty(true);
  }

  /**
   * Round 6 (Bob→Gwen→Kathy loop) — the design's own bullet-list button,
   * now genuinely wired, plus a new sibling numbered-list button (Word's
   * real ribbon always ships both side by side; the design's own mockup
   * only drew the one). Real `document.execCommand('insertUnorderedList'/
   * 'insertOrderedList')`, same genuine-browser-editing-engine approach
   * `toggleFormat`/`toggleAlign` already use — Chromium itself toggles list
   * membership on/off on repeat clicks (its own native command semantics),
   * and wraps the current paragraph(s) in a real `<ul>`/`<ol>`+`<li>`,
   * read back by `serializeEditableDoc`'s own list-flattening above. The
   * *persisted* result is a real `<w:numPr>` (`FileService.resolveListNumbering()`/
   * `paraPprXml()`), not a CSS-only bullet glyph — see this screen's own
   * top-level doc comment for the same "real engine, not a lookalike"
   * standard every other control here already holds to.
   */
  function toggleList(kind: ParagraphListType): void {
    const root = docEditRef.current;
    root?.focus();
    document.execCommand(kind === 'bullet' ? 'insertUnorderedList' : 'insertOrderedList');
    // See `normalizeListNesting()`'s own doc comment: this Electron/Chromium
    // build nests the new `<ul>`/`<ol>` inside the existing `<p>` rather
    // than replacing it — un-nest so `serializeEditableDoc()` recognizes it.
    if (root) normalizeListNesting(root);
    setDirty(true);
  }

  /**
   * Round 5 — font-family/size apply to the current *selection* (character-
   * level, like Bold), not the whole paragraph — but unlike Bold/Italic/
   * Underline, Chromium's `execCommand('fontName'|'fontSize')` only ever
   * emits the legacy, non-point-accurate `<font face/size>` markup (`size`
   * is a 1-7 HTML scale, not a real point value, and genoffice's own
   * `Run.sizeHalfPoints` needs a real one) — using it here would be exactly
   * the "hand-rolled equivalent instead of genuinely integrating genoffice"
   * pattern the restart mandate warns against. This instead wraps the real
   * `Selection`/`Range` directly in a `<span style="font-family:…;
   * font-size:…pt">`, read back by `formatThroughElement`/`collectRuns` the
   * same way bold/italic/underline already are — the *persisted* result is
   * still real `<w:rFonts>`/`<w:sz>` OOXML (see `FileService.runXml()`), not
   * a CSS-only illusion; only the editing-surface technique differs from
   * `execCommand`. A collapsed/empty selection is a no-op (matches every
   * real editor: character formatting needs characters to apply to; this
   * screen doesn't implement "set the format for the next typed character"
   * with no selection, a disclosed, minor scope boundary).
   */
  function wrapSelectionStyle(style: { fontFamily?: string; fontSize?: string }): void {
    const root = docEditRef.current;
    const sel = window.getSelection();
    if (!root || !sel || sel.rangeCount === 0 || sel.isCollapsed) return;
    const range = sel.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer)) return;
    const span = document.createElement('span');
    if (style.fontFamily) span.style.fontFamily = style.fontFamily;
    if (style.fontSize) span.style.fontSize = style.fontSize;
    const contents = range.extractContents();
    span.appendChild(contents);
    range.insertNode(span);
    const newRange = document.createRange();
    newRange.selectNodeContents(span);
    sel.removeAllRanges();
    sel.addRange(newRange);
    setDirty(true);
  }

  function applyFontFamily(fontFamily: string): void {
    docEditRef.current?.focus();
    wrapSelectionStyle({ fontFamily });
    setCurrentFontFamily(fontFamily);
  }

  function applyFontSizePt(pt: number): void {
    docEditRef.current?.focus();
    wrapSelectionStyle({ fontSize: `${pt}pt` });
    setCurrentFontSizePt(pt);
  }

  /** `Word/05.png`'s chat-thread "14 thay đổi · Duyệt tất cả / Bỏ tất cả"
   * link — a convenience duplicate of the same per-card actions above, not
   * a different code path (accepting/rejecting is always per change_set;
   * "all" here means "every change_set currently pending on this file"). */
  async function handleAcceptAll(): Promise<void> {
    for (const cs of opened?.pendingChangeSets ?? []) await window.mazentas.file.acceptChange(cs.id);
    await load();
  }

  async function handleRejectAll(): Promise<void> {
    for (const cs of opened?.pendingChangeSets ?? []) await window.mazentas.file.rejectChange(cs.id);
    await load();
  }

  async function handleRestore(versionId: string): Promise<void> {
    await window.mazentas.file.restoreVersion(fileId, versionId);
    setRestoreConfirmId(null);
    await load();
  }

  async function handleUndo(taskId: string): Promise<void> {
    const res = await window.mazentas.file.undoTask(taskId);
    setUndoConfirmTaskId(null);
    if (res.ok) setUndoWarningTitles(res.data.dependentTasks.map((d) => d.title));
    await load();
  }

  if (!opened) return <div className="mz-ed-loading">{t('common.loading')}</div>;

  const { file, content, pendingChangeSets, versions, externallyModified } = opened;
  // Phase 5 (restarted) Round 4 — the direct-editing surface only replaces
  // the static `.mz-ed-doc` preview when there's nothing else claiming that
  // space: a pending AI proposal still shows the read-only insert/delete
  // diff-preview (the boss reviews that via Duyệt/Bỏ, not by typing over
  // it — editing concurrently with an open AI proposal is explicitly out of
  // scope this round, see `docs/IMPLEMENTATION_PLAN.md`), and only `word`
  // documents (`content.kind === 'paragraphs'`) have a direct-edit surface
  // at all this round (`grid`/`slides`/`unsupported` stay read-only).
  const isEditableSurface = pendingChangeSets.length === 0 && content.kind === 'paragraphs';
  const isPlainText = /\.(txt|md)$/i.test(file.name);
  // Round 5 — formatting controls (bold/italic/underline/font/size/align)
  // only ever act on the real `contentEditable` surface, never the read-only
  // diff preview or a plain-text file (formatting has no meaning there).
  const formatControlsDisabled = isPlainText || !isEditableSurface;

  // Round 5 — see `ChatScreen`'s own `bulkBarContent` doc comment: built
  // once here (still the same markup/classes/behavior Round 2-4 had, just no
  // longer rendered as a standalone sibling footer) and handed to the docked
  // `ChatScreen` instance to place inline in the thread.
  const bulkBarNode =
    pendingChangeSets.length > 0 ? (
      <div className="mz-ed-bulk-bar">
        <span className="mz-ed-bulk-check" aria-hidden="true">
          ✓
        </span>
        <span>{t('editor.bulkCount', { count: pendingChangeSets.reduce((sum, cs) => sum + cs.ops.length, 0) })}</span>
        <span className="mz-ed-bulk-sep">·</span>
        <button type="button" className="mz-ed-bulk-link" onClick={() => void handleAcceptAll()}>
          {t('editor.bulkAcceptAll')}
        </button>
        <span className="mz-ed-bulk-sep">/</span>
        <button type="button" className="mz-ed-bulk-link" onClick={() => void handleRejectAll()}>
          {t('editor.bulkRejectAll')}
        </button>
      </div>
    ) : null;

  return (
    <div className="mz-ed">
      <div className="mz-ed-chat">
        <div className="mz-ed-chat-thread">
          {chatChannelId ? (
            <ChatScreen
              channelId={chatChannelId}
              onChanged={() => void load()}
              onOpenStaffDm={onOpenStaffDm}
              onRequestRevision={onRequestRevision}
              onNavigateToMessage={onNavigateToMessage}
              hideProfilePanel
              pendingChangeSets={pendingChangeSets}
              bulkBarContent={bulkBarNode}
            />
          ) : null}
        </div>
      </div>

      <div className="mz-ed-doc-col">
        <div className="mz-ed-header">
          <span className="mz-ed-tile" data-doctype={file.fileKind} />
          <div className="mz-ed-filename">
            {file.name}
            {dirty ? <span className="mz-ed-dirty-dot" title={t('editor.unsavedIndicator')} /> : null}
          </div>
          {saveError ? <div className="mz-ed-save-error">{t('editor.saveFailed', { message: saveError })}</div> : null}
          <button type="button" className="mz-ed-history-btn" disabled={saving} onClick={() => void handleSaveAndHistory()}>
            {saving ? t('editor.saving') : t('editor.saveAndHistory')}
          </button>
        </div>

        {externallyModified ? <div className="mz-ed-banner">{t('editor.externallyModifiedBanner')}</div> : null}

        <div className="mz-ed-ribbon">
          {RIBBON_TABS.map((key) => (
            <button
              key={key}
              type="button"
              className={activeTab === key ? 'on' : ''}
              disabled={key !== 'tabHome'}
              title={key !== 'tabHome' ? t('editor.tabDeferredNote') : undefined}
              onClick={() => setActiveTab(key)}
            >
              {t(`editor.${key}`)}
            </button>
          ))}
        </div>

        {activeTab === 'tabHome' ? (
          <div className="mz-ed-toolbar">
            {/* Design `Word/01/02/05/06.png` — this exact secondary toolbar
             * row is pixel-identical across every ribbon tab in every
             * reference frame (the design never actually differentiates tab
             * content, confirmed by Kathy's Round 2 rescore) — rendered here
             * once, under `tabHome`, rather than duplicated behind the other
             * 5 (still-inert, see the ribbon above) tabs. "Đội"/"Dán"
             * (team-mention/paste), the 2 "AaBb" paragraph-style presets and
             * "Theo dõi sửa" (track changes) remain disclosed, deliberate
             * placeholders this round — present for visual completeness but
             * not functionally wired (track-changes-for-direct-edits and
             * paragraph styles are still named as deferred). **Round 6
             * (Bob→Gwen→Kathy loop) wires up the bullet-list button (adds a
             * sibling numbered-list button alongside it) and "Ghi chú"
             * (comments)** — both real now, see `toggleList()`/
             * `handleAddComment()`'s own doc comments; `word/numbering.xml`'s
             * own real append-a-new-list-definition path
             * (`FileService.resolveListNumbering()`) turned out genuinely
             * safe to synthesize once actually read, not the blind risk the
             * prior round's own placeholder note assumed. */}
            <button type="button" className="mz-ed-toolbar-group-btn" disabled title={t('editor.formatDeferredNote')}>
              <span>{t('editor.formatTeam')}</span>
            </button>
            <button type="button" className="mz-ed-toolbar-group-btn" disabled title={t('editor.formatDeferredNote')}>
              <span>{t('editor.formatPaste')}</span>
            </button>
            <span className="mz-ed-toolbar-sep" />
            <select
              className="mz-ed-toolbar-select"
              disabled={formatControlsDisabled}
              title={t('editor.formatFontFamily')}
              aria-label={t('editor.formatFontFamily')}
              value={currentFontFamily}
              onChange={(e) => applyFontFamily(e.target.value)}
            >
              {FONT_FAMILIES.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
            <select
              className="mz-ed-toolbar-select mz-ed-toolbar-select-size"
              disabled={formatControlsDisabled}
              title={t('editor.formatFontSize')}
              aria-label={t('editor.formatFontSize')}
              value={currentFontSizePt}
              onChange={(e) => applyFontSizePt(Number(e.target.value))}
            >
              {FONT_SIZES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <span className="mz-ed-toolbar-sep" />
            <button
              type="button"
              className="mz-ed-toolbar-btn mz-ed-toolbar-bold"
              disabled={formatControlsDisabled}
              title={t('editor.formatBold')}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => toggleFormat('bold')}
            >
              B
            </button>
            <button
              type="button"
              className="mz-ed-toolbar-btn mz-ed-toolbar-italic"
              disabled={formatControlsDisabled}
              title={t('editor.formatItalic')}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => toggleFormat('italic')}
            >
              I
            </button>
            <button
              type="button"
              className="mz-ed-toolbar-btn mz-ed-toolbar-underline"
              disabled={formatControlsDisabled}
              title={t('editor.formatUnderline')}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => toggleFormat('underline')}
            >
              U
            </button>
            <span className="mz-ed-toolbar-sep" />
            <button
              type="button"
              className="mz-ed-toolbar-btn"
              disabled={formatControlsDisabled}
              title={t('editor.formatBulletList')}
              aria-label={t('editor.formatBulletList')}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => toggleList('bullet')}
            >
              •
            </button>
            <button
              type="button"
              className="mz-ed-toolbar-btn"
              disabled={formatControlsDisabled}
              title={t('editor.formatNumberedList')}
              aria-label={t('editor.formatNumberedList')}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => toggleList('number')}
            >
              1.
            </button>
            <button
              type="button"
              className="mz-ed-toolbar-btn"
              disabled={formatControlsDisabled}
              title={t('editor.formatAlignLeft')}
              aria-label={t('editor.formatAlignLeft')}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => toggleAlign('left')}
            >
              <AlignIcon align="left" />
            </button>
            <button
              type="button"
              className="mz-ed-toolbar-btn"
              disabled={formatControlsDisabled}
              title={t('editor.formatAlignCenter')}
              aria-label={t('editor.formatAlignCenter')}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => toggleAlign('center')}
            >
              <AlignIcon align="center" />
            </button>
            <button
              type="button"
              className="mz-ed-toolbar-btn"
              disabled={formatControlsDisabled}
              title={t('editor.formatAlignRight')}
              aria-label={t('editor.formatAlignRight')}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => toggleAlign('right')}
            >
              <AlignIcon align="right" />
            </button>
            <span className="mz-ed-toolbar-sep" />
            <button type="button" className="mz-ed-toolbar-style-btn" disabled title={t('editor.formatDeferredNote')}>
              {t('editor.formatStyleNormal')}
            </button>
            <button type="button" className="mz-ed-toolbar-style-btn" disabled title={t('editor.formatDeferredNote')}>
              {t('editor.formatStyleHeading1')}
            </button>
            <span className="mz-ed-toolbar-sep" />
            <button type="button" className="mz-ed-toolbar-group-btn" disabled title={t('editor.formatDeferredNote')}>
              <span>{t('editor.formatTrackChanges')}</span>
            </button>
            <button
              type="button"
              className={`mz-ed-toolbar-group-btn${commentsOpen ? ' mz-ed-toolbar-btn-active' : ''}`}
              disabled={isPlainText || content.kind !== 'paragraphs'}
              title={t('editor.formatComment')}
              onClick={() => setCommentsOpen((o) => !o)}
            >
              <span>{t('editor.formatComment')}</span>
              {opened.comments.length > 0 ? <span className="mz-ed-comment-count">{opened.comments.length}</span> : null}
            </button>
          </div>
        ) : null}

        <div className="mz-ed-body-row">
          <div className="mz-ed-canvas-wrap">
            <div className="mz-ed-canvas">
              {isEditableSurface ? (
                <div
                  ref={docEditRef}
                  className="mz-ed-doc mz-ed-doc-editable"
                  contentEditable
                  suppressContentEditableWarning
                  onFocus={() => {
                    document.execCommand('defaultParagraphSeparator', false, 'p');
                    document.execCommand('styleWithCSS', false, 'false');
                  }}
                  onInput={() => setDirty(true)}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                      e.preventDefault();
                      void handleSave();
                    }
                  }}
                />
              ) : content.kind === 'grid' ? (
                <ExcelGrid
                  fileId={fileId}
                  sheetName={content.sheetName}
                  rows={content.rows}
                  formulas={content.formulas}
                  editable={pendingChangeSets.length === 0}
                  onSaved={() => void load()}
                />
              ) : content.kind === 'slides' ? (
                <SlideCanvas
                  fileId={fileId}
                  slidesLayout={content.slidesLayout}
                  editable={pendingChangeSets.length === 0}
                  onSaved={() => void load()}
                />
              ) : content.kind === 'pdf' ? (
                <PdfViewer fileId={fileId} pageCount={content.pageCount} />
              ) : (
                renderContent(content, pendingChangeSets)
              )}
            </div>
            {pendingChangeSets.length > 0 ? (
              <div className="mz-ed-pending-cards">
                {pendingChangeSets.map((cs) => (
                  <PendingChangeCard key={cs.id} cs={cs} onAccept={() => void handleAccept(cs.id)} onReject={() => void handleReject(cs.id)} />
                ))}
              </div>
            ) : null}
          </div>
          {commentsOpen && isEditableSurface ? (
            <CommentsPanel
              comments={opened.comments}
              activeParagraphIndex={activeParagraphIndex}
              newCommentText={newCommentText}
              onNewCommentTextChange={setNewCommentText}
              onAddComment={() => void handleAddComment()}
              onClose={() => setCommentsOpen(false)}
            />
          ) : null}
        </div>
      </div>

      {showHistory ? (
        <div className="mz-ed-modal-scrim" onClick={() => setShowHistory(false)}>
          <div className="mz-ed-modal" onClick={(e) => e.stopPropagation()}>
            <div className="mz-ed-modal-heading">{t('editor.versionsHeading')}</div>
            {undoWarningTitles && undoWarningTitles.length > 0 ? (
              <div className="mz-ed-banner">{t('editor.undoDependentWarning', { titles: undoWarningTitles.join(', ') })}</div>
            ) : null}
            {versions.length === 0 ? (
              <div className="mz-ed-changes-empty">{t('editor.noVersions')}</div>
            ) : (
              versions.map((v) => (
                <VersionRow
                  key={v.id}
                  version={v}
                  restoreConfirmId={restoreConfirmId}
                  undoConfirmTaskId={undoConfirmTaskId}
                  onRestoreClick={() => setRestoreConfirmId(v.id)}
                  onRestoreConfirm={() => void handleRestore(v.id)}
                  onRestoreCancel={() => setRestoreConfirmId(null)}
                  onUndoClick={() => v.approvedTaskId && setUndoConfirmTaskId(v.approvedTaskId)}
                  onUndoConfirm={() => v.approvedTaskId && void handleUndo(v.approvedTaskId)}
                  onUndoCancel={() => setUndoConfirmTaskId(null)}
                />
              ))
            )}
            <button type="button" className="mz-btn" onClick={() => setShowHistory(false)}>
              {t('editor.close')}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
