import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { startMockGateway, type MockGateway } from '../../src/main/gateway/mock-server';
import { TeamService, MAZEN_STAFF_ID } from '../../src/main/services/team-service';
import { KhoService } from '../../src/main/services/kho-service';
import { ChatService } from '../../src/main/services/chat-service';
import type { ChoiceMessageBody, TextMessageBody } from '../../src/shared/types';

/**
 * TC-UNIT-012/013 (docs/test-plan/TEST_CASES.md, Phase 3). `ChatService.send`
 * is a documented stub for Phase 4's real AgentRuntime (see its own doc
 * comment) — these tests assert the stub's observable contract (persisted
 * boss message + the right *kind* of synthesized reply), not real agent
 * output.
 */
describe('ChatService', () => {
  let tmpDir: string;
  let opened: OpenedDatabase;
  let gateway: MockGateway;
  let teamService: TeamService;
  let khoService: KhoService;
  let chatService: ChatService;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-chat-test-'));
    opened = openDatabase(path.join(tmpDir, 'mazentas.db'));
    opened.migrate();
    gateway = await startMockGateway();
    teamService = new TeamService(opened.db);
    teamService.ensureSeedData();
    khoService = new KhoService(gateway.url, opened.db, teamService);
    chatService = new ChatService(opened.db, teamService, khoService);
  });

  afterEach(async () => {
    await gateway.close();
    opened.sqlite.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe('listChannels (TC-UNIT-012)', () => {
    it('always has the team channel first, then Mazen DM', () => {
      const channels = chatService.listChannels();
      expect(channels[0]?.kind).toBe('team');
      expect(channels[0]?.title).toBe('Cả đội');
      expect(channels[1]?.staffId).toBe(MAZEN_STAFF_ID);
    });
  });

  describe('send to a DM channel (TC-UNIT-013)', () => {
    it('always gets a canned staff acknowledgement, mention or not', async () => {
      const channels = chatService.listChannels();
      const mazenDm = channels.find((c) => c.staffId === MAZEN_STAFF_ID);
      expect(mazenDm).toBeDefined();

      const result = await chatService.send(mazenDm!.id, 'Lập bảng kê GTGT tháng này');
      expect(result.message.author).toBe('boss');
      expect(result.replies).toHaveLength(1);
      expect(result.replies[0]?.author).toBe(MAZEN_STAFF_ID);
      expect(result.replies[0]?.kind).toBe('text');

      const messages = chatService.listMessages(mazenDm!.id);
      expect(messages).toHaveLength(2);
    });
  });

  describe('send to the team channel with a matched @mention', () => {
    it('routes the acknowledgement to the mentioned staff (design S2)', async () => {
      const installed = await khoService.install('ke-toan-thue-vn');
      const channels = chatService.listChannels();
      const teamChannel = channels.find((c) => c.kind === 'team')!;

      const result = await chatService.send(teamChannel.id, `@${installed.staff.displayName} làm bảng kê GTGT`);
      expect(result.replies).toHaveLength(1);
      expect(result.replies[0]?.author).toBe(installed.staff.id);
      const body = result.message.body as TextMessageBody;
      expect(body.mentionedStaffIds).toContain(installed.staff.id);
    });
  });

  describe('EC-09/EC-11 — @mention with no match in the team channel', () => {
    it('suggests Kho packages instead of silently no-opping', async () => {
      const channels = chatService.listChannels();
      const teamChannel = channels.find((c) => c.kind === 'team')!;

      const result = await chatService.send(teamChannel.id, '@KeToanVien làm bảng kê GTGT giúp em');
      expect(result.replies).toHaveLength(1);
      expect(result.replies[0]?.author).toBe(MAZEN_STAFF_ID);
      expect(result.replies[0]?.kind).toBe('choice');
      const body = result.replies[0]?.body as ChoiceMessageBody;
      expect(body.khoSuggestions.length).toBeGreaterThan(0);
      expect(body.khoSuggestions.map((p) => p.id)).toContain('ke-toan-thue-vn');
    });

    it('does not suggest a package that is already installed', async () => {
      await khoService.install('ke-toan-thue-vn');
      const channels = chatService.listChannels();
      const teamChannel = channels.find((c) => c.kind === 'team')!;

      const result = await chatService.send(teamChannel.id, '@KeToanVien làm bảng kê GTGT giúp em');
      const body = result.replies[0]?.body as ChoiceMessageBody;
      expect(body.khoSuggestions.map((p) => p.id)).not.toContain('ke-toan-thue-vn');
    });
  });

  describe('plain team message with no mention', () => {
    it('gets no synthesized reply', async () => {
      const channels = chatService.listChannels();
      const teamChannel = channels.find((c) => c.kind === 'team')!;

      const result = await chatService.send(teamChannel.id, 'Chào cả đội');
      expect(result.replies).toHaveLength(0);
    });
  });
});
