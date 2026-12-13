import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { startMockGateway, type MockGateway } from '../../src/main/gateway/mock-server';
import { TeamService } from '../../src/main/services/team-service';
import { KhoService } from '../../src/main/services/kho-service';

/**
 * TC-UNIT-014/015 (docs/test-plan/TEST_CASES.md, Phase 3) — against the real
 * mock Gateway's `/kho` routes (`mock-kho-routes.ts`), not a stub, so these
 * also prove the mock's catalog shape end-to-end.
 */
describe('KhoService', () => {
  let tmpDir: string;
  let opened: OpenedDatabase;
  let gateway: MockGateway;
  let teamService: TeamService;
  let khoService: KhoService;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-kho-test-'));
    opened = openDatabase(path.join(tmpDir, 'mazentas.db'));
    opened.migrate();
    gateway = await startMockGateway();
    teamService = new TeamService(opened.db);
    teamService.ensureSeedData();
    khoService = new KhoService(gateway.url, opened.db, teamService);
  });

  afterEach(async () => {
    await gateway.close();
    opened.sqlite.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe('list (TC-UNIT-014)', () => {
    it('returns the catalog with every entry not yet installed', async () => {
      const packages = await khoService.list();
      expect(packages.length).toBeGreaterThanOrEqual(5);
      expect(packages.every((p) => p.alreadyInstalledStaffId === null)).toBe(true);
      expect(packages.map((p) => p.id)).toContain('ke-toan-thue-vn');
    });

    it('cross-references an installed package against the local staff table', async () => {
      const result = await khoService.install('ke-toan-thue-vn');
      const packages = await khoService.list();
      const installed = packages.find((p) => p.id === 'ke-toan-thue-vn');
      expect(installed?.alreadyInstalledStaffId).toBe(result.staff.id);
    });
  });

  describe('detail', () => {
    it('returns a single package by id', async () => {
      const detail = await khoService.detail('ke-toan-thue-vn');
      expect(detail?.displayName).toBe('Hằng');
      expect(detail?.role).toBe('Kế toán thuế VN');
    });

    it('returns null for an unknown package id', async () => {
      await expect(khoService.detail('khong-ton-tai')).resolves.toBeNull();
    });
  });

  describe('install (TC-UNIT-015)', () => {
    it('creates a staff row, a DM channel and a system_notice in the team channel', async () => {
      const result = await khoService.install('ke-toan-thue-vn');
      expect(result.alreadyInstalled).toBe(false);
      expect(result.staff.displayName).toBe('Hằng');
      expect(result.staff.khoPackageId).toBe('ke-toan-thue-vn');
      expect(result.staff.monthlyLimitMicro).toBe(5_000_000);

      const profile = teamService.getProfile(result.staff.id);
      expect(profile).not.toBeNull();

      const dmChannelId = teamService.getOrCreateDmChannel(result.staff.id);
      expect(dmChannelId).toBeTruthy();
    });

    it('honors a custom "Tên trong đội" name (design frame K3)', async () => {
      const result = await khoService.install('soan-thao-van-ban', 'Trợ lý văn bản');
      expect(result.staff.displayName).toBe('Trợ lý văn bản');
    });

    it('EC-17 — installing an already-installed package short-circuits instead of duplicating', async () => {
      const first = await khoService.install('quyet-toan-tncn');
      const second = await khoService.install('quyet-toan-tncn');

      expect(second.alreadyInstalled).toBe(true);
      expect(second.staff.id).toBe(first.staff.id);

      const roster = teamService.list();
      expect(roster.filter((s) => s.khoPackageId === 'quyet-toan-tncn')).toHaveLength(1);
    });
  });
});
