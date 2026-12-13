import { useEffect, useRef, useState, type ReactNode } from 'react';
import type {
  ChangeSetDto,
  ChannelSummary,
  ChatMessage,
  ChoiceMessageBody,
  ProviderDownChoiceBody,
  ReviewCardMessageBody,
  StaffSummary,
  TaskStatus,
  TextMessageBody,
  WalletInsufficientChoiceBody,
} from '@shared/types';
import { t } from '../../locales';
import { Avatar } from '../../components/Avatar';
import { SendButton } from '../../components/SendButton';
import { AttachButton } from '../../components/AttachButton';
import { ProviderChip } from '../../components/ProviderChip';
import { PROVIDER_COLORS } from '../../data/providers';
import { StaffProfilePanel } from './StaffProfilePanel';
import { ReviewCard } from './ReviewCard';
import { fileIconFor } from '../../data/file-icons';
import './chat.css';

export interface ChatScreenProps {
  channelId: string;
  /** Called after sending a message or installing a Kho suggestion — lets
   * the parent re-fetch the sidebar's channel list (new DM, updated
   * subtitle) without this component owning that state itself. */
  onChanged: () => void;
  /** Resolves a staff id to its DM channel and navigates there — needed
   * because `KhoService.install()`'s result only carries the new staff's
   * id, not its (separately generated) DM channel id; the parent already
   * owns that lookup (`WorkspaceScreen.openChatWithStaff`) for the same
   * reason `KhoFlow`'s `onOpenChat` does. */
  onOpenStaffDm: (staffId: string) => void;
  /** Phase 4 — design frame E7/E13's "Yêu cầu sửa": navigates to the
   * assignee's DM and prefills (never auto-sends) the composer, per
   * TC-FLOW-007/011. Resolving staffId→DM-channel-id is the same lookup
   * `onOpenStaffDm` already needs, so the parent (`WorkspaceScreen`) owns
   * it for both. Third argument (`isFile`) mirrors `ReviewCard`'s own
   * `hasFile` check — Round 10, see `prefillIsFile`'s own doc comment. */
  onRequestRevision: (staffId: string, subject: string, isFile: boolean, originChannelId: string, originMessageId: string) => void;
  /** The file (or task title, if no file) the "Yêu cầu sửa" click was
   * about — design frame f13-1 shows this as a "Trả lời về {file}" chip
   * above the composer input and a matching system line in the thread
   * ("Mở từ 'Yêu cầu sửa'"), confirmed by reading `project/DocAI UI v4 -
   * Electron.dc.html` directly (Round 9), re-confirmed against two
   * independent design frames by Kathy's Round 9 rescore. Set once, right
   * after navigating here; this component itself builds the full prefilled
   * sentence (`review.requestRevisionPrefill`) from this plus the DM's own
   * `channel.title` (the assignee's display name) — Round 10, replacing
   * Round 9's pre-built-string prop, since the design's literal sentence
   * (`"{name} ơi, sửa lại {file}: "`) needs the assignee's name, which this
   * component already has once `channel` loads but the parent
   * (`WorkspaceScreen`) does not fetch. Applied to the composer at most once
   * per distinct value — see the render-phase guard below. */
  prefillSubject?: string;
  /** Round 10 — whether `prefillSubject` is a real touched file (vs. a
   * task-title fallback with no extension) — design frame f13-1's own
   * "Trả lời về {file}" chip is icon+text, not text alone; the icon only
   * makes sense for an actual file. Mirrors `ReviewCard`'s `hasFile`. */
  prefillIsFile?: boolean;
  /** Round 11 — the channel/message the "Yêu cầu sửa" click originated
   * from (the `review_card` message's own `channelId`/`id`, read directly
   * off the `.map` this component already runs over its own `messages` —
   * no extra fetch needed). Closes design frame f13-1's own `· <a
   * href="#scrE7">E7 Kết quả tổng hợp</a>` back-link (confirmed via
   * `project/DocAI UI v4 - Electron.dc.html` line ~600, `id="scrE7"` /
   * `<h2 ... id="hE7">Kết quả tổng hợp</h2>` at line ~516 — the "Cả đội"
   * team-channel screen where the AI posts its `review_card`, not a
   * separate route). Carried into the composer's one-shot prefill guard
   * alongside `prefillSubject` (see `appliedOrigin` below) so the banner's
   * link target survives re-renders without needing its own prop-vs-state
   * dance. */
  prefillOriginChannelId?: string;
  prefillOriginMessageId?: string;
  /** Round 11 — companion to `prefillOriginChannelId`/`prefillOriginMessageId`:
   * clicking the banner's back-link calls this (parent owns channel
   * switching, same reason `onOpenStaffDm`/`onRequestRevision` do) to
   * navigate to the origin channel (a no-op if already there — the
   * same-channel case Kathy's Round 10 rescore flagged as worth covering,
   * e.g. a review card posted straight into a DM) and scroll to/highlight
   * the origin message once it's back in `messages`. */
  onNavigateToMessage: (channelId: string, messageId: string) => void;
  /** Round 11 — set by the parent only while `channelId` already equals
   * the pending scroll target's own channel (mirrors `prefillSubject`'s
   * `pendingPrefill?.channelId === activeChannelId` gating in
   * `WorkspaceScreen`). Consumed by a `useEffect` below, not the
   * render-phase guard `prefillSubject` uses, since it drives a real DOM
   * side effect (`scrollIntoView`), not state. */
  scrollToMessageId?: string;
  /** Phase 5 (restarted) — `EditorScreen`'s docked chat column embeds this
   * same screen (the real shared DM/team channel, not a parallel chat
   * surface) beside the document; none of the 6 confirmed Editors design
   * frames show a 3rd profile column there, only chat + document. Defaults
   * to `false` so every pre-existing call site (the standalone Chat/Đội
   * surface) is unchanged. */
  hideProfilePanel?: boolean;
  /**
   * Phase 5 (restarted) Round 5 — Kathy's Round 2 rescore, item 1: the
   * design's own "✓ N thay đổi · Duyệt tất cả / Bỏ tất cả" bulk-action line
   * (`Word/05.png`) sits inline in the chat thread, directly under the
   * specific message that proposed the pending `change_set`s — not as a
   * standalone footer disconnected from any message (Round 2-4's own
   * `.mz-ed-bulk-bar` placement, which Kathy's rescore found read as "global
   * status chrome" rather than a conversational annotation). `EditorScreen`
   * passes the real pending `ChangeSetDto[]` here so this component — which
   * already owns the message list `review_card`s live in — can find the
   * specific message that proposed them (matched by `ReviewTaskEntry.taskId`
   * against `ChangeSetDto.taskId`) and render `bulkBarContent` right under
   * it. When no loaded message matches (confirmed still the common case:
   * `tests/e2e/editor-pending-change-card.spec.ts`'s own doc comment
   * discloses there is no real end-to-end path yet from a chat-driven task
   * to a seeded `change_set`/task row pair — these fixtures seed the rows
   * directly, with no chat message at all), this falls back to rendering
   * `bulkBarContent` as the last item of the scrollable thread itself — still
   * inline content that scrolls with the conversation, never a pinned
   * footer, just with no specific message to anchor to. Both optional so
   * every other call site (Phase 3/4's own Chat/Đội screens) is unaffected.
   */
  pendingChangeSets?: ChangeSetDto[];
  bulkBarContent?: ReactNode;
}

function isTextBody(body: ChatMessage['body']): body is TextMessageBody {
  return (
    typeof body === 'object' &&
    body !== null &&
    'text' in body &&
    !('khoSuggestions' in body) &&
    !('estimatedCostMicro' in body) &&
    !('hasBackupProvider' in body)
  );
}

function isKhoChoiceBody(body: ChatMessage['body']): body is ChoiceMessageBody {
  return typeof body === 'object' && body !== null && 'khoSuggestions' in body;
}

function isWalletChoiceBody(body: ChatMessage['body']): body is WalletInsufficientChoiceBody {
  return typeof body === 'object' && body !== null && 'estimatedCostMicro' in body;
}

/** EC-12, gated UI-fidelity cycle Round 3 — see `ProviderDownChoiceBody`'s
 * own doc comment in `src/shared/types.ts`. */
function isProviderDownChoiceBody(body: ChatMessage['body']): body is ProviderDownChoiceBody {
  return typeof body === 'object' && body !== null && 'hasBackupProvider' in body;
}

function isReviewCardBody(body: ChatMessage['body']): body is ReviewCardMessageBody {
  return typeof body === 'object' && body !== null && 'tasks' in body;
}

/** Renders `@Name` tokens with the design's `.mention` highlight — purely
 * cosmetic, re-derived from the already-persisted text, never re-parsed as
 * a new mention (that already happened server-side in `ChatService.send`). */
function renderMentionText(text: string): ReactNode {
  const parts = text.split(/(@[\p{L}\p{N}_]+)/gu);
  return parts.map((part, i) =>
    part.startsWith('@') ? (
      <span key={i} className="mz-mention">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

/**
 * Design frames E4–E6 / Đội S1–S3 — the chat screen for both the "Cả đội"
 * team channel and any staff DM. `send()`'s synthesized replies (see
 * `chat-service.ts`'s doc comment) render exactly like any other message —
 * the renderer has no "is this real AI" branch, since Phase 4 will later
 * replace the main-process stub without this component changing at all.
 */
export function ChatScreen({
  channelId,
  onChanged,
  onOpenStaffDm,
  onRequestRevision,
  prefillSubject,
  prefillIsFile,
  prefillOriginChannelId,
  prefillOriginMessageId,
  onNavigateToMessage,
  scrollToMessageId,
  hideProfilePanel = false,
  pendingChangeSets,
  bulkBarContent,
}: ChatScreenProps): ReactNode {
  const [channel, setChannel] = useState<ChannelSummary | null>(null);
  const [staffList, setStaffList] = useState<StaffSummary[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState<Record<string, TaskStatus>>({});
  const scrollRef = useRef<HTMLDivElement | null>(null);

  /** Phase 4 — re-fetches every `review_card` task's *live* status (see
   * `ReviewCard`'s own doc comment on why the message snapshot alone can go
   * stale after "Duyệt"). Safe to call repeatedly — `task.get` is a plain
   * read. */
  async function refreshLiveStatus(forMessages: ChatMessage[]): Promise<void> {
    const taskIds = forMessages.flatMap((m) => (isReviewCardBody(m.body) ? m.body.tasks.map((entry) => entry.taskId) : []));
    if (taskIds.length === 0) return;
    const results = await Promise.all(taskIds.map((id) => window.mazentas.task.get(id)));
    setLiveStatus((prev) => {
      const next = { ...prev };
      results.forEach((r, i) => {
        const id = taskIds[i];
        if (r.ok && r.data && id) next[id] = r.data.status;
      });
      return next;
    });
  }

  async function reload(): Promise<void> {
    const [channelsResult, staffResult, messagesResult] = await Promise.all([
      window.mazentas.chat.listChannels(),
      window.mazentas.team.list(),
      window.mazentas.chat.listMessages(channelId),
    ]);
    if (channelsResult.ok) setChannel(channelsResult.data.find((c) => c.id === channelId) ?? null);
    if (staffResult.ok) setStaffList(staffResult.data);
    if (messagesResult.ok) {
      setMessages(messagesResult.data);
      await refreshLiveStatus(messagesResult.data);
    }
  }

  useEffect(() => {
    void (async () => {
      await reload();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelId]);

  // Phase 4 — AgentRuntime's async completions (a review card, or a wallet-
  // insufficient notice) arrive well after `chat.send()`'s own promise
  // already resolved (real `/llm/stream` streaming takes real time) — this
  // is the one place the renderer learns about them without polling.
  useEffect(() => {
    const unsubscribe = window.mazentas.chat.onMessage((msg) => {
      if (msg.channelId !== channelId) return;
      setMessages((prev) => [...prev, msg]);
      void refreshLiveStatus([msg]);
    });
    return unsubscribe;
  }, [channelId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages]);

  // Round 11 — the "· E7 Kết quả tổng hợp" back-link's actual scroll-to.
  // Runs *after* the bottom-scroll effect above (same `messages` dep,
  // declared later — effects fire in declaration order within one commit),
  // so landing on a specific past message always wins over the default
  // scroll-to-bottom, including the first render right after a channel
  // switch. `appliedScrollMessageRef` (a ref, not state) stops this from
  // re-firing — and re-flashing the highlight — on every later message
  // this channel receives while the prop keeps being passed (it's never
  // cleared by the parent, same one-more-render-than-needed shape
  // `prefillSubject` already accepts). Known, stated limit: if the target
  // message isn't present yet (e.g. the channel's `reload()` for this
  // `channelId` hasn't resolved), this simply does nothing once per commit
  // until `messages` next changes and the element exists — there's no
  // retry/poll beyond that, and if the message is ever removed from the
  // loaded set (no pagination exists to make that possible today) the link
  // would silently do nothing.
  const appliedScrollMessageRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!scrollToMessageId || appliedScrollMessageRef.current === scrollToMessageId) return;
    const el = scrollRef.current?.querySelector<HTMLElement>(`[data-msg-id="${scrollToMessageId}"]`);
    if (!el) return;
    appliedScrollMessageRef.current = scrollToMessageId;
    el.scrollIntoView({ block: 'center' });
    el.classList.add('mz-msg-highlight');
    const timer = window.setTimeout(() => el.classList.remove('mz-msg-highlight'), 2000);
    return () => window.clearTimeout(timer);
  }, [scrollToMessageId, messages]);

  // React's own "adjusting state when a prop changes" pattern — a `useState`
  // comparison during render, never a ref (refs can't be read/written during
  // render at all per the `react-hooks/refs` rule) and never a `useEffect`
  // (which would trip `react-hooks/set-state-in-effect`) — so a new
  // `prefillSubject` value overwrites the composer exactly once per distinct
  // value, not on every re-render (e.g. the live-status refresh effect
  // above).
  const [appliedPrefillSubject, setAppliedPrefillSubject] = useState<string | undefined>(undefined);
  // Round 9 — design frame f13-1's "Trả lời về {file}" ctx chip + "Mở từ
  // 'Yêu cầu sửa'" banner only show while *this* applied prefill is still
  // the live one; cleared together with `appliedPrefillSubject` has the same
  // one-shot-per-value semantics the existing composer-overwrite guard
  // above already established, not a new inconsistency.
  const [revisionActive, setRevisionActive] = useState(false);
  // Round 11 — the back-link's own navigation target, captured alongside
  // `appliedPrefillSubject` in the same one-shot guard below (not read
  // directly from `prefillOriginChannelId`/`prefillOriginMessageId` at
  // render time) so it survives exactly as long as the banner itself does,
  // not one render longer or shorter.
  const [appliedOrigin, setAppliedOrigin] = useState<{ channelId: string; messageId: string } | undefined>(undefined);
  // Round 10 — the sentence is built *here*, not passed in pre-built, so it
  // can use `channel.title` (the DM's own assignee name, already loaded by
  // the time `channel` is non-null — `channel` is a plain `useState` value,
  // not a hook, so reading it before its own `if (!channel) return null`
  // guard further down is fine) for the design's literal `"{name} ơi, sửa
  // lại {file}: "` (confirmed via two independent design frames by Kathy's
  // Round 9 rescore — f13-1 and 14.15 — replacing Round 9's app-invented
  // "Sếp muốn sửa lại việc…" framing, which never matched the design).
  if (prefillSubject && channel && appliedPrefillSubject !== prefillSubject) {
    setAppliedPrefillSubject(prefillSubject);
    setText(t('review.requestRevisionPrefill', { name: channel.title, file: prefillSubject }));
    setRevisionActive(true);
    setAppliedOrigin(prefillOriginChannelId && prefillOriginMessageId ? { channelId: prefillOriginChannelId, messageId: prefillOriginMessageId } : undefined);
  }

  async function handleApprove(taskId: string): Promise<void> {
    const result = await window.mazentas.task.approve(taskId);
    if (result.ok) setLiveStatus((prev) => ({ ...prev, [taskId]: result.data.status }));
  }

  const staffById = new Map(staffList.map((s) => [s.id, s]));

  function authorName(author: string): string {
    if (author === 'boss') return t('chat.you');
    if (author === 'system') return t('app.name');
    return staffById.get(author)?.displayName ?? author;
  }

  function authorIsAi(author: string): boolean {
    return author !== 'boss' && author !== 'system';
  }

  function handleTextChange(value: string): void {
    setText(value);
    const match = /@([\p{L}\p{N}_]*)$/u.exec(value);
    setMentionQuery(match ? match[1] ?? '' : null);
  }

  function applyMentionSuggestion(name: string): void {
    setText((prev) => prev.replace(/@([\p{L}\p{N}_]*)$/u, `@${name} `));
    setMentionQuery(null);
  }

  async function handleSend(): Promise<void> {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    try {
      await window.mazentas.chat.send(channelId, trimmed);
      setText('');
      setMentionQuery(null);
      setRevisionActive(false);
      await reload();
      onChanged();
    } finally {
      setSending(false);
    }
  }

  async function handleInstallSuggestion(packageId: string): Promise<void> {
    const result = await window.mazentas.kho.install(packageId);
    if (result.ok) {
      onChanged();
      await reload();
      onOpenStaffDm(result.data.staff.id);
    }
  }

  // EC-12 — "Tạm đổi hãng khác" is an explicit boss click, never automatic
  // (SPEC.md §9). `resolvedProviderChoices` just hides a card's action
  // buttons once the boss picked "Đợi hãng chạy lại" — no backend state for
  // that branch since there's nothing to change, only to acknowledge.
  const [resolvedProviderChoices, setResolvedProviderChoices] = useState<Set<string>>(new Set());

  function handleWaitForProvider(messageId: string): void {
    setResolvedProviderChoices((prev) => new Set(prev).add(messageId));
  }

  async function handleSwitchBackupProvider(staffId: string): Promise<void> {
    const result = await window.mazentas.team.switchBackupProvider(staffId, channelId);
    if (result.ok) await reload();
  }

  if (!channel) return null;

  const isDm = channel.kind === 'dm' && channel.staffId;
  const dmStaff = isDm ? staffById.get(channel.staffId as string) : undefined;
  const mentionCandidates =
    mentionQuery !== null ? staffList.filter((s) => s.displayName.toLowerCase().startsWith(mentionQuery.toLowerCase())) : [];

  // Round 5 — see `bulkBarContent`'s own doc comment: finds the specific
  // `review_card` message (if any loaded in this channel) that proposed at
  // least one of the pending `change_set`s, matched by `taskId`. `null` when
  // there's no match (the common case today), in which case the caller below
  // falls back to rendering `bulkBarContent` at the end of the thread.
  const bulkBarTaskIds = new Set((pendingChangeSets ?? []).map((cs) => cs.taskId));
  const bulkBarMessageId =
    bulkBarContent && bulkBarTaskIds.size > 0
      ? (messages.find((m) => m.kind === 'review_card' && isReviewCardBody(m.body) && m.body.tasks.some((entry) => bulkBarTaskIds.has(entry.taskId)))
          ?.id ?? null)
      : null;

  return (
    <div className="mz-chat-screen">
      <div className="mz-chat-screen-body">
        <div className="mz-chat-main">
          <div className="mz-chat-header">
            {isDm && dmStaff ? (
              <Avatar initials={dmStaff.displayName} color={PROVIDER_COLORS[dmStaff.provider]} size="sm" />
            ) : (
              <div className="mz-hash">#</div>
            )}
            <div>
              <div className="mz-chat-header-title">{channel.title}</div>
              <div className="mz-chat-header-sub">
                {isDm ? t('chat.dmSubtitleOnly', { name: channel.title }) : `${staffList.length + 1}${t('chat.membersSuffix')}`}
              </div>
            </div>
          </div>

          <div className="mz-msgs" ref={scrollRef}>
            {/* Round 10 — moved from the bottom (Round 9's placement) to the
             * top of the thread: design frame f13-1 shows "Mở từ 'Yêu cầu
             * sửa'" as the *first* item in the message list, above the AI's
             * own message, not the last (Kathy's Round 9 rescore, live DOM
             * capture). Round 11 — the design's own `· <a
             * href="#scrE7">E7 Kết quả tổng hợp</a>` back-link, closed: a
             * real deep-link now exists (`appliedOrigin`,
             * `onNavigateToMessage`), scoped honestly — see this block's own
             * button and the scroll effect above for exactly what it does
             * and doesn't cover. */}
            {revisionActive ? (
              <div className="mz-sysline">
                {t('review.requestRevisionBanner')}
                {appliedOrigin ? (
                  <>
                    {' · '}
                    <button
                      type="button"
                      className="mz-sysline-link"
                      onClick={() => onNavigateToMessage(appliedOrigin.channelId, appliedOrigin.messageId)}
                    >
                      {t('review.requestRevisionBackLink')}
                    </button>
                  </>
                ) : null}
              </div>
            ) : null}
            {messages.length === 0 ? <div className="mz-chat-empty">{t('chat.emptyHint')}</div> : null}
            {messages.map((m) => {
              if (m.kind === 'system_notice' && isTextBody(m.body)) {
                return (
                  <div key={m.id} data-msg-id={m.id} className="mz-sysline">
                    {m.body.text}
                  </div>
                );
              }
              if (m.kind === 'choice' && isKhoChoiceBody(m.body)) {
                return (
                  <div key={m.id} data-msg-id={m.id} className="mz-cm">
                    <Avatar initials={authorName(m.author)} color={PROVIDER_COLORS.CL} size="sm" />
                    <div className="mz-cm-bd">
                      <div className="mz-cm-who">{authorName(m.author)}</div>
                      <div className="mz-bub">{m.body.text}</div>
                      <div className="mz-kho-suggestions">
                        {m.body.khoSuggestions.map((pkg) => (
                          <div key={pkg.id} className="mz-kho-suggestion-card">
                            <div className="mz-kho-suggestion-head">
                              <Avatar initials={pkg.displayName} color={PROVIDER_COLORS[pkg.provider]} size="sm" isAi />
                              <div>
                                <div className="mz-kho-suggestion-name">
                                  {pkg.displayName} · {pkg.role}
                                </div>
                                <ProviderChip provider={pkg.provider} tier={pkg.tier} />
                              </div>
                            </div>
                            <button type="button" className="mz-btn mz-btn-pri" onClick={() => void handleInstallSuggestion(pkg.id)}>
                              {t('chat.install')}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              }
              if (m.kind === 'choice' && isWalletChoiceBody(m.body)) {
                // EC-05 / design 14.6 — Mazen never assigned the task; the
                // boss gets "Nạp tiền ↗"/"Để sau" instead. Phase 6 owns the
                // real top-up flow (`shell.openExternal`) — "Nạp tiền ↗" is
                // reserved/disabled here, same deferral shape Phase 2 used
                // for Settings' folder picker.
                return (
                  <div key={m.id} data-msg-id={m.id} className="mz-cm">
                    <Avatar initials={authorName(m.author)} color={PROVIDER_COLORS.CL} size="sm" isAi />
                    <div className="mz-cm-bd">
                      <div className="mz-cm-who">{authorName(m.author)}</div>
                      <div className="mz-bub">{m.body.text}</div>
                      <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                        <button type="button" className="mz-btn mz-btn-pri" disabled title={t('review.topUpDeferredNote')}>
                          {t('review.topUp')}
                        </button>
                        <button type="button" className="mz-btn">
                          {t('review.later')}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              }
              if (m.kind === 'choice' && isProviderDownChoiceBody(m.body)) {
                // EC-12 — "App hỏi sếp: đợi hãng chạy lại hay tạm làm bằng
                // hãng khác... Không bao giờ tự đổi." `hasBackupProvider`
                // gates whether "Tạm đổi hãng khác" even renders — it's only
                // ever `true` when `staff.backup_providers` has a real entry
                // (today: only Mazen), never a fake widening of this choice.
                const resolved = resolvedProviderChoices.has(m.id);
                const providerDownBody = m.body;
                return (
                  <div key={m.id} data-msg-id={m.id} className="mz-cm">
                    <Avatar initials={authorName(m.author)} color={PROVIDER_COLORS.CL} size="sm" isAi />
                    <div className="mz-cm-bd">
                      <div className="mz-cm-who">{authorName(m.author)}</div>
                      <div className="mz-bub">{providerDownBody.text}</div>
                      {!resolved ? (
                        <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                          <button type="button" className="mz-btn" onClick={() => handleWaitForProvider(m.id)}>
                            {t('chat.providerDown.waitAction', { provider: providerDownBody.provider })}
                          </button>
                          {providerDownBody.hasBackupProvider ? (
                            <button type="button" className="mz-btn mz-btn-pri" onClick={() => void handleSwitchBackupProvider(providerDownBody.staffId)}>
                              {t('chat.providerDown.switchAction')}
                            </button>
                          ) : null}
                        </div>
                      ) : (
                        <div className="mz-sysline" style={{ marginTop: 6 }}>
                          {t('chat.providerDown.waitingNote', { provider: providerDownBody.provider })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              }
              if (m.kind === 'review_card' && isReviewCardBody(m.body)) {
                return (
                  <div key={m.id} data-msg-id={m.id} className="mz-cm">
                    <Avatar initials={authorName(m.author)} color={PROVIDER_COLORS.CL} size="sm" isAi />
                    <div className="mz-cm-bd">
                      <div className="mz-cm-who">{authorName(m.author)}</div>
                      <div className="mz-bub">{m.body.text}</div>
                      <ReviewCard
                        body={m.body}
                        staffById={staffById}
                        liveStatus={liveStatus}
                        onApprove={(taskId) => void handleApprove(taskId)}
                        onRequestRevision={(staffId, subject, isFile) => onRequestRevision(staffId, subject, isFile, channelId, m.id)}
                      />
                      {bulkBarContent && m.id === bulkBarMessageId ? bulkBarContent : null}
                    </div>
                  </div>
                );
              }
              if (isTextBody(m.body)) {
                const mine = m.author === 'boss';
                return (
                  <div key={m.id} data-msg-id={m.id} className={`mz-cm ${mine ? 'mz-cm-me' : ''}`}>
                    <Avatar initials={authorName(m.author)} color={mine ? '#0F172A' : PROVIDER_COLORS.CL} size="sm" isAi={authorIsAi(m.author)} />
                    <div className="mz-cm-bd">
                      <div className="mz-cm-who">{authorName(m.author)}</div>
                      <div className="mz-bub">{renderMentionText(m.body.text)}</div>
                    </div>
                  </div>
                );
              }
              return null;
            })}
            {/* Round 5 — fallback when no loaded `review_card` message
             * matched (see `bulkBarMessageId`'s own doc comment): still part
             * of the scrollable thread, not a pinned footer, just with no
             * specific message to anchor under. */}
            {bulkBarContent && !bulkBarMessageId ? bulkBarContent : null}
          </div>

          <div className="mz-chat-in">
            {mentionCandidates.length > 0 ? (
              <div className="mz-mention-suggest">
                {mentionCandidates.map((s) => (
                  <button type="button" key={s.id} onClick={() => applyMentionSuggestion(s.displayName)}>
                    <Avatar initials={s.displayName} color={PROVIDER_COLORS[s.provider]} size="sm" />
                    {s.displayName}
                  </button>
                ))}
              </div>
            ) : null}
            <div className="mz-composer">
              {/* Round 9 — design frame f13-1's "Trả lời về {file}" chip,
               * shown only while the composer's current text is still the
               * applied "Yêu cầu sửa" prefill (see `revisionActive`'s own
               * doc comment above). Round 10 — the design's chip is an
               * icon badge *plus* text, not text alone (Kathy's Round 9
               * rescore, live screenshot); reuses `ReviewCard`'s own
               * `fileIconFor()` rather than duplicating its extension→
               * letter/color map. Icon only renders for a real file
               * (`prefillIsFile`), never for the task-title fallback. */}
              {revisionActive && prefillSubject ? (
                <div className="mz-composer-ctx">
                  {prefillIsFile ? (
                    <span className="mz-composer-ctx-icon" style={{ background: fileIconFor(prefillSubject).color }}>
                      {fileIconFor(prefillSubject).letter}
                    </span>
                  ) : null}
                  {t('review.requestRevisionCtx', { file: prefillSubject })}
                </div>
              ) : null}
              <textarea
                className="mz-composer-input"
                placeholder={isDm ? t('chat.composerPlaceholderDm', { name: channel.title }) : t('chat.composerPlaceholderTeam')}
                value={text}
                onChange={(e) => handleTextChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
              />
              <div className="mz-composer-ctl">
                {/* Kathy's gated UI-fidelity cycle, Round 2 rescore report,
                 * item 4 — reuses Home composer's exact icon-only attach
                 * control (`AttachButton`) instead of a text "Đính kèm"
                 * label, so the same disabled affordance looks the same in
                 * both composers (same shape as the send-button unification
                 * below, Round 1's gap #3). */}
                <AttachButton label={t('chat.attach')} title={t('chat.attachDeferredNote')} />
                {revisionActive ? <span className="mz-composer-hint">{t('review.requestRevisionHint')}</span> : null}
                <SendButton disabled={!text.trim() || sending} onClick={() => void handleSend()} label={t('chat.send')} />
              </div>
            </div>
          </div>
        </div>

        {isDm && channel.staffId && !hideProfilePanel ? <StaffProfilePanel staffId={channel.staffId} /> : null}
      </div>
    </div>
  );
}
