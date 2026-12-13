import crypto from 'node:crypto';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { message } from '../../db/schema';
import type * as schema from '../../db/schema';
import type { ChatMessage, GatewayErrorCode, MessageBody, MessageKind, ReviewTaskEntry, StaffSummary } from '@shared/types';
import { formatUsdMicro } from '@shared/format-money';
import type { GatewayClient } from '../gateway/client';
import { MAZEN_STAFF_ID } from '../services/team-service';
import type { TeamService } from '../services/team-service';
import type { WalletService } from '../services/wallet-service';
import type { FileService } from '../services/file-service';
import type { SettingsService } from '../services/settings-service';
import { TaskQueue } from '../queue/task-queue';
import { FileLock } from '../queue/file-lock';
import { planTasks, type PlannedAssignment } from './deputy';
import { runStaffTask } from './staff';
import { getLogger } from '../logger';

const logger = getLogger('agent-runtime');

export interface BossMessageInput {
  channelId: string;
  channelKind: 'team' | 'dm';
  dmStaffId: string | null;
  text: string;
}

/**
 * Phase 4 — the top-level orchestrator SPEC.md §4 names `agents/
 * AgentRuntime` and §3's flow diagram wires between `ChatService` and
 * `TaskQueue`/Gateway `/llm/stream`. Ties `deputy.ts` (planning),
 * `queue/{TaskQueue,FileLock}` (serialization) and `staff.ts` (the actual
 * tool-use run) together, and is the one place that decides what the
 * chat transcript sees once a run finishes: a `review_card` message
 * (design frame E7's "Xong N việc, M việc chờ sếp duyệt"), a staff's own
 * self-reported stop (§9 general rule 5), or — before any task is even
 * created — EC-05's wallet-insufficient choice.
 *
 * Deliberately **not** wired through `ChatService.send()`'s own return
 * value: `handleBossMessage` is always called fire-and-forget (see
 * `ChatService`'s own doc comment on why), since a real `/llm/stream` call
 * takes real time and Phase 3's existing synchronous ack-reply contract
 * (already covered by `tests/unit/chat-service.spec.ts`, a file this phase
 * does not touch) must keep returning exactly what it always did.
 */
export class AgentRuntime {
  private readonly fileLock = new FileLock();
  private readonly queue = new TaskQueue(this.fileLock);

  constructor(
    private readonly db: BetterSQLite3Database<typeof schema>,
    private readonly teamService: TeamService,
    private readonly walletService: WalletService,
    private readonly gateway: GatewayClient,
    /** `webContents.send(IPC.chat.onMessage, ...)` in production; a no-op
     * recording array in tests. */
    private readonly pushMessage: (msg: ChatMessage) => void,
    /**
     * Phase 5 (restarted) Round 3 — real-folder plumbing for `create_file`
     * (see `staff.ts`'s own doc comment on `runStaffTask`'s matching
     * params). Both optional, trailing: `tests/unit/agent-runtime.spec.ts`
     * predates this fix and constructs `AgentRuntime` with exactly the five
     * params above, so leaving these undefined there keeps that file
     * compiling and behaving exactly as before (logical-placeholder-only
     * `create_file`, same as every round before this one) — not every
     * caller needs a real chosen folder to exist.
     */
    private readonly fileService?: FileService | null,
    private readonly settingsService?: SettingsService | null,
  ) {}

  private insert(channelId: string, author: string, kind: MessageKind, body: MessageBody): ChatMessage {
    const row = { id: crypto.randomUUID(), channelId, author, kind, bodyJson: JSON.stringify(body), createdAt: Date.now() };
    this.db.insert(message).values(row).run();
    const chatMessage: ChatMessage = { id: row.id, channelId, author, kind, body, createdAt: row.createdAt };
    this.pushMessage(chatMessage);
    return chatMessage;
  }

  async handleBossMessage(input: BossMessageInput): Promise<void> {
    const roster = this.teamService.list();
    const plan = planTasks(
      { channelKind: input.channelKind, dmStaffId: input.dmStaffId, text: input.text, roster },
      this.db,
      this.walletService,
    );

    if (plan.kind === 'no_assignee') return;

    if (plan.kind === 'insufficient_funds') {
      // EC-05 / §7 point 3 / design 14.6: Mazen never assigns; the boss gets
      // "Nạp tiền ↗"/"Để sau" instead of a silently-queued task.
      //
      // Round 14: Gwen's own un-prompted find during Round 13 — both dollar
      // figures here were built straight off `toFixed(2)`, the same
      // comma-vs-period bug Round 13 fixed in `ReviewCard.tsx`/
      // `StaffProfilePanel.tsx`, just never named until Gwen traced every
      // `toFixed(2)` call site in `src/main`. Routed through the same shared
      // `formatUsdMicro` helper (this message is always a running cost/
      // balance figure, same convention as ReviewCard's "Chi phí" column).
      this.insert(input.channelId, MAZEN_STAFF_ID, 'choice', {
        choiceKind: 'wallet_insufficient',
        text: `Việc này ước tính khoảng ${formatUsdMicro(plan.estimatedCostMicro)}. Ví còn ${formatUsdMicro(plan.balanceMicro)}, chưa đủ nên em chưa giao việc.`,
        estimatedCostMicro: plan.estimatedCostMicro,
        balanceMicro: plan.balanceMicro,
      });
      logger.info('agentRuntime.walletInsufficient');
      return;
    }

    const staffById = new Map(roster.map((s) => [s.id, s]));
    const results = await Promise.all(plan.assignments.map((assignment) => this.runOneAssignment(assignment, staffById)));
    const entries = results.map((r) => r.entry);

    for (const entry of entries) {
      if (entry.status === 'stopped') {
        // §9 general rule 5: the staff reports their own stop, not Mazen.
        this.insert(input.channelId, entry.assigneeStaffId, 'text', { text: entry.resultNote });
      }
    }

    // EC-12 — "Nhân viên: tự báo trong chat là đã dừng hoạt động. App hỏi
    // sếp: đợi hãng chạy lại hay tạm làm bằng hãng khác... Không bao giờ tự
    // đổi." The staff's own self-report above already covers the first
    // sentence; this is the app's (not the staff's, not Mazen's) follow-up
    // question — `author: 'system'`, same convention as `KhoService`'s own
    // install-announcement `system_notice`.
    for (const r of results) {
      if (r.errorCode !== 'provider_down') continue;
      const staff = staffById.get(r.entry.assigneeStaffId);
      if (!staff) continue;
      this.insert(input.channelId, 'system', 'choice', {
        choiceKind: 'provider_down',
        text: `${staff.displayName} đang dùng hãng ${staff.provider} bị lỗi, tạm dừng việc. Sếp muốn đợi hãng chạy lại hay tạm làm bằng hãng khác?`,
        staffId: staff.id,
        provider: staff.provider,
        hasBackupProvider: this.teamService.hasBackupProvider(staff.id),
      });
      logger.info('agentRuntime.providerDown');
    }

    const needsReview = entries.filter((e) => e.status === 'needs_review').length;
    const done = entries.length - needsReview;
    const headline =
      needsReview > 0
        ? `Xong ${done} việc, ${needsReview} việc chờ sếp duyệt:`
        : entries.every((e) => e.status === 'stopped')
          ? 'Việc bị dừng, xem chi tiết ở trên.'
          : `Xong ${done} việc.`;

    this.insert(input.channelId, MAZEN_STAFF_ID, 'review_card', { text: headline, tasks: entries });
    logger.info('agentRuntime.runComplete');
  }

  private async runOneAssignment(
    assignment: PlannedAssignment,
    staffById: Map<string, StaffSummary>,
  ): Promise<{ entry: ReviewTaskEntry; errorCode: GatewayErrorCode | null }> {
    const staff = staffById.get(assignment.assigneeStaffId);
    if (!staff) throw new Error(`unknown staff ${assignment.assigneeStaffId}`);

    const grantedFileIds = new Set(assignment.file.fileId ? [assignment.file.fileId] : []);
    let outcome: { entry: ReviewTaskEntry; errorCode: GatewayErrorCode | null } | null = null;

    await this.queue.enqueue({
      taskId: assignment.taskId,
      fileId: assignment.file.fileId,
      run: async () => {
        const result = await runStaffTask({
          taskId: assignment.taskId,
          staff,
          taskTitle: assignment.title,
          fileContext: assignment.file.fileId && assignment.file.fileName ? { fileId: assignment.file.fileId, fileName: assignment.file.fileName } : null,
          grantedFileIds,
          gateway: this.gateway,
          db: this.db,
          fileService: this.fileService ?? null,
          // Read fresh per run (not cached at construction time) — the boss
          // can change `settings.defaultFolder` between chat messages, and
          // the next `create_file` should see wherever they just pointed it.
          defaultFolderPath: this.settingsService?.get('defaultFolder') ?? null,
        });
        if (result.costMicro > 0) this.walletService.debit(result.costMicro);
        outcome = {
          entry: {
            taskId: result.taskId,
            title: assignment.title,
            assigneeStaffId: assignment.assigneeStaffId,
            status: result.finalStatus,
            resultNote: result.resultNote,
            costMicro: result.costMicro,
            fileId: result.fileId,
            fileName: result.fileName,
          },
          errorCode: result.errorCode,
        };
      },
    });

    if (!outcome) throw new Error('task queue did not run the task');
    return outcome;
  }
}
