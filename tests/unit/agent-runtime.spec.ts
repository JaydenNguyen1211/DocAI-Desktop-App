import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { TeamService } from '../../src/main/services/team-service';
import { WalletService } from '../../src/main/services/wallet-service';
import { TaskService } from '../../src/main/services/task-service';
import { AgentRuntime } from '../../src/main/agents/agent-runtime';
import { planTasks } from '../../src/main/agents/deputy';
import { executeTool } from '../../src/main/agents/tools';
import { staff, file, changeSet, task } from '../../src/db/schema';
import type { GatewayClient } from '../../src/main/gateway/client';
import type { LlmStreamEvent, LlmStreamRequest } from '../../src/main/gateway/llm-types';
import type { ChatMessage, ReviewCardMessageBody, WalletInsufficientChoiceBody } from '../../src/shared/types';

/**
 * TC-UNIT-016/017/021 (docs/test-plan/TEST_CASES.md, Phase 4's gate) + a
 * happy-path integration test proving §12 row 4's own "Xong khi: Giao một
 * việc Excel, nhận kết quả vào khay duyệt" at the unit level (the e2e
 * `tests/e2e/review-card.spec.ts` proves the same thing through the real
 * UI — this is the fast, deterministic companion).
 */

const FILE_ID_RE = /\(file_id: ([^)]+)\)/;

/** A tiny, fully synchronous stand-in for the real Gateway client — mirrors
 * `mock-llm-routes.ts`'s own scripted decision (propose_edit vs. create_file
 * depending on whether the prompt already names an existing `file_id`)
 * without an actual HTTP round trip, so these tests run in milliseconds and
 * never depend on the mock server's artificial delays. */
function fakeGatewayClient(): GatewayClient {
  return {
    health: async () => true,
    streamLlm: async (request: LlmStreamRequest, onEvent: (e: LlmStreamEvent) => void): Promise<void> => {
      const userText = request.messages.find((m) => m.role === 'user')?.content ?? '';
      onEvent({ type: 'delta', text: 'Đang xử lý…' });
      const existingFileId = FILE_ID_RE.exec(userText)?.[1];
      if (existingFileId) {
        onEvent({ type: 'tool_call', name: 'propose_edit', args: { fileId: existingFileId, summary: 'Cập nhật' } });
      } else {
        onEvent({ type: 'tool_call', name: 'create_file', args: { fileName: 'BangKe_GTGT.xlsx', summary: 'Tạo bảng kê' } });
      }
      onEvent({ type: 'usage', tokens_in: 100, tokens_out: 400, cost_micro: 2_100_000 });
    },
  };
}

function throwingGatewayClient(): GatewayClient {
  return {
    health: async () => true,
    streamLlm: async () => {
      throw new Error('must never be called when the wallet is insufficient');
    },
  };
}

const THU_STAFF_ID = 'thu';

describe('AgentRuntime / deputy / tools (Phase 4)', () => {
  let tmpDir: string;
  let opened: OpenedDatabase;
  let teamService: TeamService;
  let walletService: WalletService;
  let taskService: TaskService;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-agent-test-'));
    opened = openDatabase(path.join(tmpDir, 'mazentas.db'));
    opened.migrate();
    teamService = new TeamService(opened.db);
    teamService.ensureSeedData();
    walletService = new WalletService(opened.db);
    taskService = new TaskService(opened.db);
  });

  afterEach(() => {
    opened.sqlite.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  function seedThu(): void {
    opened.db
      .insert(staff)
      .values({
        id: THU_STAFF_ID,
        displayName: 'Thu',
        role: 'Kế toán thuế',
        isDeputy: false,
        provider: 'CL',
        tier: 'Sonnet',
        monthlyLimitMicro: 5_000_000,
        status: 'active',
      })
      .run();
    teamService.getOrCreateDmChannel(THU_STAFF_ID);
  }

  function seedBareTask(id: string): void {
    opened.db
      .insert(task)
      .values({ id, parentTaskId: null, assigneeStaffId: THU_STAFF_ID, status: 'running', stepIndex: 0, costMicro: 0, createdAt: Date.now() })
      .run();
  }

  describe('TC-UNIT-016 — tool-permission enforcement is server-side', () => {
    it('rejects propose_edit on a file the task was never granted, before any change_set is written', () => {
      seedThu();
      seedBareTask('task-1');
      const result = executeTool(
        'propose_edit',
        { fileId: 'never-granted-file-id', summary: 'x' },
        { taskId: 'task-1', staffId: THU_STAFF_ID, db: opened.db, grantedFileIds: new Set() },
      );
      expect(result.ok).toBe(false);
      expect(opened.db.select().from(changeSet).all()).toHaveLength(0);
    });

    it('allows propose_edit once the file id is in grantedFileIds', () => {
      seedThu();
      seedBareTask('task-1');
      opened.db.insert(file).values({ id: 'granted-file', path: 'Documents/x.xlsx' }).run();
      const result = executeTool(
        'propose_edit',
        { fileId: 'granted-file', summary: 'x' },
        { taskId: 'task-1', staffId: THU_STAFF_ID, db: opened.db, grantedFileIds: new Set(['granted-file']) },
      );
      expect(result.ok).toBe(true);
    });
  });

  describe('TC-UNIT-017 — Mazen task-splitting creates correctly-linked child tasks', () => {
    it('creates one standalone task for a single-mention team message, cost already set', () => {
      seedThu();
      const roster = teamService.list();
      const plan = planTasks({ channelKind: 'team', dmStaffId: null, text: '@Thu làm bảng kê GTGT tháng này', roster }, opened.db, walletService);
      expect(plan.kind).toBe('assigned');
      if (plan.kind !== 'assigned') return;
      expect(plan.parentTaskId).toBeNull();
      expect(plan.assignments).toHaveLength(1);
      expect(plan.assignments[0]?.assigneeStaffId).toBe(THU_STAFF_ID);
      expect(plan.assignments[0]?.estimatedCostMicro).toBeGreaterThan(0);

      const row = taskService.get(plan.assignments[0]!.taskId);
      expect(row?.status).toBe('queued');
      expect(row?.costMicro).toBeGreaterThan(0); // cost was pre-estimated before the row was ever marked queued
    });

    it('creates a Mazen coordination parent + correctly-linked children for a multi-mention message', () => {
      seedThu();
      opened.db
        .insert(staff)
        .values({ id: 'minh', displayName: 'Minh', role: 'Soạn thảo', isDeputy: false, provider: 'CL', tier: 'Sonnet', status: 'active' })
        .run();
      teamService.getOrCreateDmChannel('minh');

      const roster = teamService.list();
      const plan = planTasks({ channelKind: 'team', dmStaffId: null, text: '@Thu và @Minh tổng hợp kết quả sáng nay', roster }, opened.db, walletService);
      expect(plan.kind).toBe('assigned');
      if (plan.kind !== 'assigned') return;
      expect(plan.parentTaskId).not.toBeNull();
      expect(plan.assignments).toHaveLength(2);
      for (const assignment of plan.assignments) {
        const row = taskService.get(assignment.taskId);
        expect(row?.parentTaskId).toBe(plan.parentTaskId);
      }
    });

    it('a DM message is a single task with no parent', () => {
      seedThu();
      const roster = teamService.list();
      const plan = planTasks({ channelKind: 'dm', dmStaffId: THU_STAFF_ID, text: 'Làm bảng kê GTGT giúp em', roster }, opened.db, walletService);
      expect(plan.kind).toBe('assigned');
      if (plan.kind !== 'assigned') return;
      expect(plan.parentTaskId).toBeNull();
      expect(plan.assignments[0]?.assigneeStaffId).toBe(THU_STAFF_ID);
    });
  });

  describe('TC-UNIT-021 — pre-assignment wallet-sufficiency check', () => {
    it('does not assign (no task row, no Gateway call) when the estimate exceeds the balance', async () => {
      seedThu();
      // Drain the wallet to well under any plausible estimate.
      const balance = walletService.getBalanceMicro();
      walletService.debit(balance);
      expect(walletService.getBalanceMicro()).toBe(0);

      const pushed: ChatMessage[] = [];
      const runtime = new AgentRuntime(opened.db, teamService, walletService, throwingGatewayClient(), (msg) => pushed.push(msg));
      await runtime.handleBossMessage({ channelId: teamService.getTeamChannelId(), channelKind: 'team', dmStaffId: null, text: '@Thu làm bảng kê GTGT' });

      expect(opened.db.select().from(task).all()).toHaveLength(0);

      expect(pushed).toHaveLength(1);
      expect(pushed[0]?.kind).toBe('choice');
      const body = pushed[0]?.body as WalletInsufficientChoiceBody;
      expect(body.choiceKind).toBe('wallet_insufficient');
      expect(body.balanceMicro).toBe(0);
      expect(body.estimatedCostMicro).toBeGreaterThan(0);
    });
  });

  describe('Happy path — an Excel task reaches the review tray (§12 row 4 "Xong khi")', () => {
    it('assigns, runs, and produces a needs_review review_card for a single DM request', async () => {
      seedThu();
      const pushed: ChatMessage[] = [];
      const runtime = new AgentRuntime(opened.db, teamService, walletService, fakeGatewayClient(), (msg) => pushed.push(msg));

      const dmChannelId = teamService.getOrCreateDmChannel(THU_STAFF_ID);
      await runtime.handleBossMessage({ channelId: dmChannelId, channelKind: 'dm', dmStaffId: THU_STAFF_ID, text: 'Làm bảng kê GTGT tháng này giúp em' });

      const reviewMsg = pushed.find((m) => m.kind === 'review_card');
      expect(reviewMsg).toBeDefined();
      const body = reviewMsg?.body as ReviewCardMessageBody;
      expect(body.tasks).toHaveLength(1);
      expect(body.tasks[0]?.status).toBe('needs_review');
      expect(body.tasks[0]?.fileName).toBe('BangKe_GTGT.xlsx');

      const live = taskService.get(body.tasks[0]!.taskId);
      expect(live?.status).toBe('needs_review');
      expect(live?.costMicro).toBe(2_100_000);

      // Approving it (design E7's "Duyệt") writes a file_version and flips
      // the task to approved — TC-FLOW-007's main-process half.
      const approved = taskService.approve(body.tasks[0]!.taskId);
      expect(approved.status).toBe('approved');
    });
  });
});
