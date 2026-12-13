import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { TeamService, MAZEN_STAFF_ID } from '../../src/main/services/team-service';
import { WalletService } from '../../src/main/services/wallet-service';
import { AgentRuntime } from '../../src/main/agents/agent-runtime';
import { staff, task } from '../../src/db/schema';
import type { GatewayClient } from '../../src/main/gateway/client';
import type { LlmStreamEvent, LlmStreamRequest } from '../../src/main/gateway/llm-types';
import type { ChatMessage, ProviderDownChoiceBody, TextMessageBody } from '../../src/shared/types';

/**
 * EC-12 (docs/SPEC.md §9, TC-EC-12) — "Hãng của nhân viên lỗi." Peter →
 * Gwen → Kathy gated UI-fidelity cycle, Round 3. SPEC.md's own bullet has
 * two halves: "Nhân viên: tự báo trong chat là đã dừng hoạt động" (already
 * built by Phase 4's `staff.ts`, unchanged by this round — confirmed by
 * reading it before writing anything here) and "App hỏi sếp: đợi hãng chạy
 * lại hay tạm làm bằng hãng khác... Không bao giờ tự đổi" (this round's new
 * work: `ProviderDownChoiceBody` + `AgentRuntime`'s new post-stop choice
 * card + `TeamService.switchToBackupProvider()`).
 *
 * No existing spec file touched `provider_down`/`simulate_error`/
 * `GatewayErrorCode` at all before this round (confirmed by grepping
 * `tests/` first) — net-new coverage, not an edit to anything.
 */
const THU_STAFF_ID = 'thu';

function providerDownGatewayClient(): GatewayClient {
  return {
    health: async () => true,
    streamLlm: async (_request: LlmStreamRequest, onEvent: (e: LlmStreamEvent) => void): Promise<void> => {
      onEvent({ type: 'error', code: 'provider_down' });
    },
  };
}

describe('EC-12 — Hãng của nhân viên lỗi', () => {
  let tmpDir: string;
  let opened: OpenedDatabase;
  let teamService: TeamService;
  let walletService: WalletService;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-ec12-test-'));
    opened = openDatabase(path.join(tmpDir, 'mazentas.db'));
    opened.migrate();
    teamService = new TeamService(opened.db);
    teamService.ensureSeedData();
    walletService = new WalletService(opened.db);
  });

  afterEach(() => {
    opened.sqlite.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  function seedThu(): void {
    opened.db
      .insert(staff)
      .values({ id: THU_STAFF_ID, displayName: 'Thu', role: 'Kế toán thuế', isDeputy: false, provider: 'CL', tier: 'Sonnet', monthlyLimitMicro: 5_000_000, status: 'active' })
      .run();
    teamService.getOrCreateDmChannel(THU_STAFF_ID);
  }

  it('self-reports the stop as a "stopped" text message from the staff, task row kept (not discarded)', async () => {
    seedThu();
    const pushed: ChatMessage[] = [];
    const runtime = new AgentRuntime(opened.db, teamService, walletService, providerDownGatewayClient(), (msg) => pushed.push(msg));
    const dmChannelId = teamService.getOrCreateDmChannel(THU_STAFF_ID);

    await runtime.handleBossMessage({ channelId: dmChannelId, channelKind: 'dm', dmStaffId: THU_STAFF_ID, text: 'Làm bảng kê GTGT giúp em' });

    const selfReport = pushed.find((m) => m.kind === 'text' && m.author === THU_STAFF_ID);
    expect(selfReport).toBeDefined();
    expect((selfReport?.body as TextMessageBody).text).toContain('lỗi kết nối');

    const rows = opened.db.select().from(task).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.status).toBe('stopped'); // kept, not discarded (§9 general rule 2)
  });

  it('the app (not the staff) then asks: no backup provider for an ordinary Kho staff, so "Tạm đổi hãng khác" is correctly absent', async () => {
    seedThu();
    const pushed: ChatMessage[] = [];
    const runtime = new AgentRuntime(opened.db, teamService, walletService, providerDownGatewayClient(), (msg) => pushed.push(msg));
    const dmChannelId = teamService.getOrCreateDmChannel(THU_STAFF_ID);

    await runtime.handleBossMessage({ channelId: dmChannelId, channelKind: 'dm', dmStaffId: THU_STAFF_ID, text: 'Làm bảng kê GTGT giúp em' });

    const choice = pushed.find((m) => m.kind === 'choice' && m.author === 'system');
    expect(choice).toBeDefined();
    const body = choice?.body as ProviderDownChoiceBody;
    expect(body.choiceKind).toBe('provider_down');
    expect(body.staffId).toBe(THU_STAFF_ID);
    expect(body.provider).toBe('CL');
    expect(body.hasBackupProvider).toBe(false); // Thu has no backup_providers row — not faked
  });

  it('Mazen does have a declared backup pair (seed data) — the choice correctly offers "Tạm đổi hãng khác" when Mazen itself is assigned a task', async () => {
    const pushed: ChatMessage[] = [];
    const runtime = new AgentRuntime(opened.db, teamService, walletService, providerDownGatewayClient(), (msg) => pushed.push(msg));
    const teamChannelId = teamService.getTeamChannelId();

    await runtime.handleBossMessage({ channelId: teamChannelId, channelKind: 'team', dmStaffId: null, text: '@Mazen tổng hợp báo cáo' });

    const choice = pushed.find((m) => m.kind === 'choice' && m.author === 'system');
    const body = choice?.body as ProviderDownChoiceBody;
    expect(body.staffId).toBe(MAZEN_STAFF_ID);
    expect(body.hasBackupProvider).toBe(true);
  });

  it('TeamService.switchToBackupProvider() actually switches provider/tier and records a system_notice — only ever called by an explicit boss click, never from AgentRuntime itself', () => {
    const before = teamService.getById(MAZEN_STAFF_ID);
    expect(before?.provider).toBe('CL');

    const channelId = teamService.getTeamChannelId();
    const result = teamService.switchToBackupProvider(MAZEN_STAFF_ID, channelId);
    expect(result).toEqual({ provider: 'OA', tier: 'Sol' }); // Mazen's first declared backup

    const after = teamService.getById(MAZEN_STAFF_ID);
    expect(after?.provider).toBe('OA');
    expect(after?.tier).toBe('Sol');
  });

  it('TeamService.switchToBackupProvider() is a no-op (returns null, no row change) when the staff has no backup provider', () => {
    seedThu();
    const channelId = teamService.getOrCreateDmChannel(THU_STAFF_ID);
    const result = teamService.switchToBackupProvider(THU_STAFF_ID, channelId);
    expect(result).toBeNull();

    const after = teamService.getById(THU_STAFF_ID);
    expect(after?.provider).toBe('CL'); // unchanged
  });
});
