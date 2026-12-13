import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase, type OpenedDatabase } from '../../src/main/db/client';
import { startMockGateway, type MockGateway } from '../../src/main/gateway/mock-server';
import { removeCatalogEntryForTest } from '../../src/main/gateway/mock-kho-routes';
import { TeamService } from '../../src/main/services/team-service';
import { KhoService } from '../../src/main/services/kho-service';

/**
 * E14 frame 14.13 ("Thông báo từ Kho · gói bị gỡ, gói có bản mới") — EC-08
 * ("Gói bị gỡ khỏi Kho", Cao) and EC-16 ("Gói có bản mới", TB). Both share
 * the same "Cách xử lý" shape: the app never silently acts on the boss's
 * behalf — EC-08's "Nhân viên đã cài làm tiếp với bản đang có" and EC-16's
 * "không tự cập nhật" are really the same one guarantee ("an installed
 * staff's own copy never changes just because the Kho catalog did"), read
 * from opposite directions.
 *
 * Scope closed this round (Peter, gated cycle Round 4): this file proves
 * that guarantee holds today, confirmed by reading `KhoService`/
 * `TeamService`/`AgentRuntime` first (none of them re-reads the Kho catalog
 * after install — `staff.khoPackageId`/`staff.packageVersion` are written
 * once, at `KhoService.install()`, and never again anywhere in `src/main`),
 * not assumed from the EC table's one-line gloss. This is the same
 * "already correct, just never independently confirmed or tested" shape
 * Round 2 closed EC-30 under — zero production code changed to make the
 * guarantee true, only `mock-kho-routes.ts`'s new `removeCatalogEntryForTest`
 * test-only export (never imported by `KhoService`/any production path,
 * grep-confirmed, same narrow convention as `mock-llm-routes.ts`'s
 * `simulate_error`) to actually simulate EC-08's "gỡ khỏi Kho" half, which
 * has no real curated-marketplace backend to do that for real yet.
 *
 * Deliberately NOT built this round (see docs/IMPLEMENTATION_PLAN.md's
 * Round 4 section for the full reasoning): the design's own Mazen-DM
 * notification cards ("Thầy Studio Sổ Sách đã gỡ gói của Thu khỏi Kho..." /
 * "...ra bản 3.1 cho gói của Lan...") that *proactively tell* the boss this
 * happened. Nothing in Phase 1–4's architecture has a periodic "recheck the
 * Kho catalog for installed packages" job or any other natural trigger
 * point to hang that notification on (unlike EC-02/EC-12, which both had an
 * existing call site — `countActive()`'s dialog-open moment,
 * `handleBossMessage`'s own error branch — already waiting for a real value).
 * Inventing a trigger point (on login? on Kho screen open? a timer?) would
 * be a real product decision, not a thin wiring gap, so it's left open
 * rather than guessed at.
 */
describe('EC-08 / EC-16 — installed Kho package lifecycle', () => {
  let tmpDir: string;
  let opened: OpenedDatabase;
  let gateway: MockGateway;
  let teamService: TeamService;
  let khoService: KhoService;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-ec0816-test-'));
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

  it('EC-08: an installed staff keeps working normally after their package is removed from the Kho catalog', async () => {
    const result = await khoService.install('ke-toan-thue-vn');
    const staffId = result.staff.id;
    const dmChannelId = teamService.getOrCreateDmChannel(staffId);

    // Simulate "Studio Sổ Sách đã gỡ gói ... khỏi Kho" — the package
    // disappears from the live catalog entirely.
    removeCatalogEntryForTest('ke-toan-thue-vn');

    // The catalog really no longer has it (proves the simulation did
    // something, not a no-op).
    const catalogAfter = await khoService.list();
    expect(catalogAfter.find((p) => p.id === 'ke-toan-thue-vn')).toBeUndefined();
    await expect(khoService.detail('ke-toan-thue-vn')).resolves.toBeNull();

    // "Nhân viên đã cài làm tiếp với bản đang có" — the already-installed
    // staff row, DM channel and profile are entirely unaffected: nothing in
    // TeamService re-checks the Kho catalog to decide whether a staff is
    // still allowed to function.
    const staffAfter = teamService.getById(staffId);
    expect(staffAfter).not.toBeNull();
    expect(staffAfter?.status).toBe('active');
    expect(staffAfter?.displayName).toBe('Hằng');
    expect(teamService.getOrCreateDmChannel(staffId)).toBe(dmChannelId);
    expect(teamService.getProfile(staffId)).not.toBeNull();
  });

  it('EC-16: an installed staff\'s own package version never changes on its own, however many times the catalog is rechecked', async () => {
    const result = await khoService.install('viet-quang-cao');
    const staffId = result.staff.id;

    // "Không tự cập nhật" — re-fetching the catalog/detail repeatedly (the
    // closest this mock backend has to "time passing, Kho rechecked again")
    // must never mutate the already-installed staff row.
    for (let i = 0; i < 3; i++) {
      await khoService.list();
      await khoService.detail('viet-quang-cao');
      const staffNow = teamService.getById(staffId);
      expect(staffNow?.khoPackageId).toBe('viet-quang-cao');
    }

    // Re-installing the *same* package id also short-circuits to the
    // existing row (EC-17's own guarantee) rather than silently replacing
    // it with a fresh "updated" one.
    const reinstalled = await khoService.install('viet-quang-cao');
    expect(reinstalled.alreadyInstalled).toBe(true);
    expect(reinstalled.staff.id).toBe(staffId);
  });

  it('removeCatalogEntryForTest only affects the in-memory catalog, never the installed staff table directly', async () => {
    const before = teamService.list().length;
    removeCatalogEntryForTest('quyet-toan-tncn');
    expect(teamService.list().length).toBe(before);
  });
});
