import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { TeamService } from '../../src/main/services/team-service';
import { WalletService } from '../../src/main/services/wallet-service';
import { SettingsService } from '../../src/main/services/settings-service';
import { FileService } from '../../src/main/services/file-service';
import { FolderService } from '../../src/main/services/folder-service';
import { AgentRuntime } from '../../src/main/agents/agent-runtime';
import { staff, folder as folderTable } from '../../src/db/schema';
import type { GatewayClient } from '../../src/main/gateway/client';
import type { LlmStreamEvent, LlmStreamRequest } from '../../src/main/gateway/llm-types';
import type { ChatMessage, ReviewCardMessageBody } from '../../src/shared/types';

/**
 * Phase 5 (restarted) — Round 3 fix-first item 2 (Gwen's Round 2 "chat→real-
 * folder integration gap" finding, `docs/TEST_RESULTS.md`'s Round 2 Gwen
 * section). Before this round, `agents/tools.ts`'s `create_file` always
 * wrote `file.path` as a logical `"Documents/<name>"` string, which
 * `FolderService.scanDir()`'s real `fs.readdirSync` scan could never
 * discover — so a chat-created file's `change_set` could never surface in
 * `FolderTree`/`EditorScreen` through any real user flow, only via direct DB
 * seeding (as `tests/e2e/editor-pending-change-card.spec.ts`'s own doc
 * comment already disclosed). This file proves the fix end to end at the
 * unit level: a chat task's `create_file` tool call, run through the real
 * `AgentRuntime`/`staff.ts` plumbing (not a hand-built `ToolContext`), writes
 * genuinely openable bytes under the boss's real chosen
 * `settings.defaultFolder`, at a path `FolderService.scanDir()` would
 * actually walk — plus the disclosed fallback case (no folder chosen yet)
 * stays exactly as it always was.
 */

const FILE_NAME = 'BangKe_GTGT.xlsx';

function fakeCreateFileGatewayClient(): GatewayClient {
  return {
    health: async () => true,
    streamLlm: async (_request: LlmStreamRequest, onEvent: (e: LlmStreamEvent) => void): Promise<void> => {
      onEvent({ type: 'delta', text: 'Đang xử lý…' });
      onEvent({ type: 'tool_call', name: 'create_file', args: { fileName: FILE_NAME, summary: 'Tạo bảng kê' } });
      onEvent({ type: 'usage', tokens_in: 100, tokens_out: 400, cost_micro: 2_100_000 });
    },
  };
}

const THU_STAFF_ID = 'thu';

describe('AgentRuntime create_file — real-folder integration fix (Phase 5 restarted, Round 3)', () => {
  let tmpDir: string;
  let workDir: string;
  let opened: OpenedDatabase;
  let teamService: TeamService;
  let walletService: WalletService;
  let settingsService: SettingsService;
  let fileService: FileService;
  let folderService: FolderService;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-create-file-real-path-test-'));
    workDir = path.join(tmpDir, 'work');
    fs.mkdirSync(workDir);
    process.env.MAZENTAS_VERSIONS_DIR = path.join(tmpDir, 'versions');
    opened = openDatabase(path.join(tmpDir, 'mazentas.db'));
    opened.migrate();
    teamService = new TeamService(opened.db);
    teamService.ensureSeedData();
    walletService = new WalletService(opened.db);
    settingsService = new SettingsService(opened.db);
    fileService = new FileService(opened.db);
    folderService = new FolderService(opened.db, fileService);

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
  });

  afterEach(() => {
    delete process.env.MAZENTAS_VERSIONS_DIR;
    if (opened.sqlite.open) opened.sqlite.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('writes real, genuinely openable bytes under settings.defaultFolder, discoverable by FolderService.scanDir()', async () => {
    settingsService.set('defaultFolder', workDir);

    const pushed: ChatMessage[] = [];
    const runtime = new AgentRuntime(
      opened.db,
      teamService,
      walletService,
      fakeCreateFileGatewayClient(),
      (msg) => pushed.push(msg),
      fileService,
      settingsService,
    );

    const dmChannelId = teamService.getOrCreateDmChannel(THU_STAFF_ID);
    await runtime.handleBossMessage({ channelId: dmChannelId, channelKind: 'dm', dmStaffId: THU_STAFF_ID, text: 'Làm bảng kê GTGT tháng này giúp em' });

    const reviewMsg = pushed.find((m) => m.kind === 'review_card');
    expect(reviewMsg).toBeDefined();
    const body = reviewMsg?.body as ReviewCardMessageBody;
    expect(body.tasks[0]?.status).toBe('needs_review');
    expect(body.tasks[0]?.fileName).toBe(FILE_NAME);

    // The real byte-level proof: a real file on disk, at the boss's real
    // chosen folder, non-empty, genuinely re-openable through the same
    // `FileService.openFile()` `EditorScreen` itself calls.
    const diskPath = path.join(workDir, FILE_NAME);
    expect(fs.existsSync(diskPath)).toBe(true);
    expect(fs.statSync(diskPath).size).toBeGreaterThan(0);

    const openResult = await fileService.openFile(body.tasks[0]!.fileId!);
    expect(openResult.content.kind).toBe('grid');

    // The actual regression target: FolderTree's own discovery mechanism
    // (a plain fs scan of the real chosen folder) must now find this file —
    // proving the fix closes the gap at the exact seam Gwen traced it to,
    // not just that *some* real path string was produced.
    const listed = folderService.list(workDir);
    expect(listed).not.toBeNull();
    const fileNode = listed!.nodes.find((n) => n.type === 'file' && n.name === FILE_NAME);
    expect(fileNode).toBeDefined();

    // The folder row created for this task's output is the *same* row the
    // real `FolderTree` root resolves to, not a second, disconnected one.
    const folderRows = opened.db.select().from(folderTable).all();
    expect(folderRows.filter((f) => f.path === workDir)).toHaveLength(1);
  });

  it('falls back to the disclosed logical "Documents" placeholder when no working folder has been chosen yet (unchanged behavior)', async () => {
    // settingsService.defaultFolder left at its default (null) — this is
    // the pre-existing, pre-Round-3 behavior, still correct for a boss who
    // hasn't picked a folder: there is nowhere real to write, so no real
    // bytes are expected, and none are claimed.
    const pushed: ChatMessage[] = [];
    const runtime = new AgentRuntime(
      opened.db,
      teamService,
      walletService,
      fakeCreateFileGatewayClient(),
      (msg) => pushed.push(msg),
      fileService,
      settingsService,
    );

    const dmChannelId = teamService.getOrCreateDmChannel(THU_STAFF_ID);
    await runtime.handleBossMessage({ channelId: dmChannelId, channelKind: 'dm', dmStaffId: THU_STAFF_ID, text: 'Làm bảng kê GTGT tháng này giúp em' });

    const reviewMsg = pushed.find((m) => m.kind === 'review_card');
    const body = reviewMsg?.body as ReviewCardMessageBody;
    expect(body.tasks[0]?.status).toBe('needs_review');

    const row = opened.db
      .select()
      .from(folderTable)
      .all()
      .find((f) => f.path === 'Documents');
    expect(row).toBeDefined();
    expect(fs.existsSync(path.join(workDir, FILE_NAME))).toBe(false);
  });

  it('still works with no fileService/settingsService at all (pre-Round-3 construction shape stays valid)', async () => {
    const pushed: ChatMessage[] = [];
    const runtime = new AgentRuntime(opened.db, teamService, walletService, fakeCreateFileGatewayClient(), (msg) => pushed.push(msg));

    const dmChannelId = teamService.getOrCreateDmChannel(THU_STAFF_ID);
    await runtime.handleBossMessage({ channelId: dmChannelId, channelKind: 'dm', dmStaffId: THU_STAFF_ID, text: 'Làm bảng kê GTGT tháng này giúp em' });

    const reviewMsg = pushed.find((m) => m.kind === 'review_card');
    const body = reviewMsg?.body as ReviewCardMessageBody;
    expect(body.tasks[0]?.status).toBe('needs_review');
  });
});
