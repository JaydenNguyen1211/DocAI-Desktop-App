import crypto from 'node:crypto';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { asc, eq } from 'drizzle-orm';
import { channel, message } from '../../db/schema';
import type * as schema from '../../db/schema';
import type { ChannelSummary, ChatMessage, MessageBody, MessageKind, SendMessageResult } from '@shared/types';
import { TeamService, MAZEN_STAFF_ID } from './team-service';
import { KhoService } from './kho-service';
import { parseMentionTokens } from '../agents/mention-parser';
import type { AgentRuntime } from '../agents/agent-runtime';
import { getLogger } from '../logger';

const logger = getLogger('chat');

/** Phase 4 extracted this regex into `agents/mention-parser.ts` (both
 * `ChatService` and `agents/deputy.ts` need the identical "@Name" parsing —
 * see that file's own doc comment) — same behavior, not a rename. */
function parseMentions(text: string): string[] {
  return parseMentionTokens(text);
}

type MessageRow = typeof message.$inferSelect;

function toChatMessage(row: MessageRow): ChatMessage {
  let body: MessageBody;
  try {
    body = JSON.parse(row.bodyJson) as MessageBody;
  } catch {
    body = { text: row.bodyJson };
  }
  return { id: row.id, channelId: row.channelId, author: row.author, kind: row.kind as MessageKind, body, createdAt: row.createdAt };
}

function previewText(body: MessageBody): string | null {
  if (typeof body === 'object' && body !== null && 'text' in body && typeof (body as { text: unknown }).text === 'string') {
    return (body as { text: string }).text;
  }
  return null;
}

/**
 * Phase 3 — Chat và đội core (SPEC.md §12 row 3, §5 `channel`/`message`,
 * design frames Đội S1–S3). `send()`'s auto-reply is a deliberate,
 * documented **stub**: it synthesizes one canned acknowledgement line from
 * the mentioned/DM'd staff member (or a Kho suggestion card per EC-09/EC-11
 * when an `@name` doesn't match anyone installed) so Phase 3's own "Xong
 * khi: cài được nhân viên từ Kho giả và chat với họ" holds end-to-end
 * without needing `AgentRuntime`/`TaskQueue`/real Gateway `/llm/stream`
 * streaming — those are explicitly Phase 4's job (SPEC.md §12 row 4). No
 * real task is created, no cost is estimated, no file is touched; replacing
 * this stub with real agent output is Phase 4's task, not a Phase 3 defect.
 *
 * No prior `docai/`/`electron/` code has a multi-channel/multi-staff chat
 * model (the old app's single chat view talked to one fixed assistant) —
 * fresh work, not a port.
 *
 * Phase 4 note: `agentRuntime` is a new, **optional** 4th constructor
 * argument — every Phase 3 call site (production and
 * `tests/unit/chat-service.spec.ts`, which this phase does not edit)
 * constructs `ChatService` with exactly 3 arguments and therefore never
 * triggers it, so that file's existing assertions (exact `replies` count/
 * content, exact `listMessages` count right after `send()` resolves) are
 * completely unaffected. When it *is* supplied (production's
 * `src/main/index.ts`, and this phase's own new tests), `send()` fires it
 * off via `setImmediate` — deliberately scheduled as a macrotask, not just
 * an unawaited async call, so it can never run any of its own synchronous
 * DB writes within the same tick as `send()`'s return (a plain
 * `void asyncFn()` would still execute everything before that function's
 * first real `await` synchronously, in the same tick, which would have
 * raced `chat-service.spec.ts`'s synchronous post-`send()` assertions).
 */
export class ChatService {
  constructor(
    private readonly db: BetterSQLite3Database<typeof schema>,
    private readonly teamService: TeamService,
    private readonly khoService: KhoService,
    private readonly agentRuntime?: AgentRuntime,
  ) {}

  listChannels(): ChannelSummary[] {
    const channels = this.db.select().from(channel).all();
    const staffById = new Map(this.teamService.list().map((s) => [s.id, s]));

    const summaries: ChannelSummary[] = channels.map((row) => {
      const lastRow = this.db
        .select()
        .from(message)
        .where(eq(message.channelId, row.id))
        .orderBy(asc(message.createdAt))
        .all()
        .at(-1);
      const subtitle = lastRow ? previewText(toChatMessage(lastRow).body) : null;

      if (row.kind === 'team') {
        return { id: row.id, kind: 'team', staffId: null, title: 'Cả đội', subtitle, unreadCount: 0 };
      }
      const staffSummary = row.staffId ? staffById.get(row.staffId) : undefined;
      return {
        id: row.id,
        kind: 'dm',
        staffId: row.staffId,
        title: staffSummary?.displayName ?? row.staffId ?? '?',
        subtitle,
        unreadCount: 0,
      };
    });

    // Team channel first, then Mazen's DM, then every other staff DM — the
    // order design frame S1's sidebar shows.
    summaries.sort((a, b) => {
      const rank = (c: ChannelSummary): number => (c.kind === 'team' ? 0 : c.staffId === MAZEN_STAFF_ID ? 1 : 2);
      return rank(a) - rank(b);
    });
    return summaries;
  }

  listMessages(channelId: string): ChatMessage[] {
    return this.db
      .select()
      .from(message)
      .where(eq(message.channelId, channelId))
      .orderBy(asc(message.createdAt))
      .all()
      .map(toChatMessage);
  }

  private insert(channelId: string, author: string, kind: MessageKind, body: MessageBody, at: number): ChatMessage {
    const row = { id: crypto.randomUUID(), channelId, author, kind, bodyJson: JSON.stringify(body), createdAt: at };
    this.db.insert(message).values(row).run();
    return toChatMessage(row);
  }

  async send(channelId: string, text: string): Promise<SendMessageResult> {
    const trimmed = text.trim();
    if (!trimmed) throw new Error('empty message');

    const channelRow = this.db.select().from(channel).where(eq(channel.id, channelId)).get();
    if (!channelRow) throw new Error(`unknown channel ${channelId}`);

    const roster = this.teamService.list();
    const rosterByName = new Map(roster.map((s) => [s.displayName.toLowerCase(), s]));
    const mentionTokens = parseMentions(trimmed);
    const matchedStaffIds = [
      ...new Set(mentionTokens.map((tok) => rosterByName.get(tok.toLowerCase())?.id).filter((id): id is string => Boolean(id))),
    ];
    const unmatchedTokens = mentionTokens.filter((tok) => !rosterByName.has(tok.toLowerCase()));

    let now = Date.now();
    const bossMessage = this.insert(channelId, 'boss', 'text', { text: trimmed, mentionedStaffIds: matchedStaffIds }, now);

    const replies: ChatMessage[] = [];

    if (channelRow.kind === 'dm' && channelRow.staffId) {
      // Design S3 — the DM'd staff always replies, mention or not.
      now += 1;
      replies.push(
        this.insert(
          channelId,
          channelRow.staffId,
          'text',
          { text: 'Dạ, em đã nhận tin của sếp, em xem ngay.' },
          now,
        ),
      );
    } else if (matchedStaffIds[0]) {
      // Design S2 — "@Tên" in the team channel routes straight to that
      // person; they acknowledge receiving the work.
      now += 1;
      replies.push(this.insert(channelId, matchedStaffIds[0], 'text', { text: 'Em nhận việc, em làm ngay.' }, now));
    } else if (unmatchedTokens[0]) {
      // EC-09/EC-11 — "@" người ngoài đội / không ai phù hợp: Mazen
      // suggests Kho packages instead of a silent no-op.
      const catalog = await this.khoService.list();
      const notInstalled = catalog.filter((p) => !p.alreadyInstalledStaffId);
      const token = unmatchedTokens[0].toLowerCase();
      const matchedByText = notInstalled.filter(
        (p) => p.displayName.toLowerCase().includes(token) || p.role.toLowerCase().includes(token),
      );
      const suggestions = (matchedByText.length > 0 ? matchedByText : notInstalled).slice(0, 2);
      now += 1;
      replies.push(
        this.insert(
          channelId,
          MAZEN_STAFF_ID,
          'choice',
          { choiceKind: 'kho_suggestion', text: 'Dạ, trong Kho có người hợp với việc của sếp:', khoSuggestions: suggestions },
          now,
        ),
      );
    }

    // Phase 4 — real agent work, layered underneath the ack above rather
    // than replacing it (see this class's own doc comment + `AgentRuntime`'s
    // doc comment for why this is deliberately deferred past the current
    // tick via `setImmediate`, not just `void`-called). Only fires when
    // there is an actual assignee to hand the message to — a plain team
    // message with no match (the `unmatchedTokens`/no-mention branches
    // above) never reaches here, matching the "gets no synthesized reply"
    // / EC-09/11 cases staying exactly as Phase 3 left them.
    if (this.agentRuntime && (channelRow.kind === 'dm' || matchedStaffIds.length > 0)) {
      const agentRuntime = this.agentRuntime;
      const payload = {
        channelId,
        channelKind: channelRow.kind as 'team' | 'dm',
        dmStaffId: channelRow.staffId ?? null,
        text: trimmed,
      };
      setImmediate(() => {
        void agentRuntime.handleBossMessage(payload).catch(() => {
          logger.error('chat.send.agentRuntime.failed');
        });
      });
    }

    logger.info('chat.send.ok');
    return { message: bossMessage, replies };
  }
}
