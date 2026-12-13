import { test, expect, _electron as electron, type ElectronApplication } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startMockGateway, type MockGateway } from '../../src/main/gateway/mock-server';
import { loginAsSeedAccount } from './helpers/login';
import { openDatabase } from '../../src/main/db/client';
import { setting } from '../../src/db/schema';

/**
 * Bob→Gwen→Kathy loop (GenOffice direct-edit) — Round 6. Drives the real
 * outline/bookmarks panel (checklist item 12 of
 * `docs/test-plan/TEST_CASES.md` §8.4, ported from genoffice's own real
 * `apps/pdf`'s `OutlinePanel.tsx`/`heading-outline.ts`) end to end against
 * the real rendered `.mz-ed-pdf-outline-panel` UI — not just the unit-level
 * `file-service-pdf-outline.spec.ts` coverage of the real PDFium bookmark
 * read alone.
 *
 * Fixture is the same hand-built, byte-offset-exact PDF (real `/Outlines`
 * dictionary, one top-level bookmark with two page-destination children) as
 * `file-service-pdf-outline.spec.ts`'s own `buildOutlinePdf` — duplicated
 * here, not imported, per this repo's existing "fixtures aren't shared
 * across spec files" convention. No prior file under this name exists
 * (confirmed via `Glob` before writing), so this is net-new, not an edit to
 * any existing spec.
 */

const MAIN_PATH = path.join(__dirname, '..', '..', '.vite', 'build', 'main.cjs');

async function launchAgainstDb(dbPath: string): Promise<{ gateway: MockGateway; app: ElectronApplication }> {
  const gateway = await startMockGateway();
  const app = await electron.launch({
    args: [MAIN_PATH],
    env: { ...process.env, NODE_ENV: 'test', MAZENTAS_GATEWAY_URL: gateway.url, MAZENTAS_DB_PATH: dbPath },
  });
  return { gateway, app };
}

function buildOutlinePdf(): Buffer {
  const parts: string[] = [];
  let offset = 0;
  const offsets: number[] = [];
  function push(str: string): void {
    parts.push(str);
    offset += Buffer.byteLength(str, 'latin1');
  }
  push('%PDF-1.4\n');
  offsets[1] = offset;
  push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R /Outlines 8 0 R >>\nendobj\n');
  offsets[2] = offset;
  push('2 0 obj\n<< /Type /Pages /Kids [3 0 R 5 0 R] /Count 2 >>\nendobj\n');
  offsets[3] = offset;
  push('3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 7 0 R >> >> /MediaBox [0 0 612 792] /Contents 4 0 R >>\nendobj\n');
  offsets[4] = offset;
  const stream1 = 'BT /F1 24 Tf 100 700 Td (Noi dung chuong 1) Tj ET';
  push(`4 0 obj\n<< /Length ${Buffer.byteLength(stream1, 'latin1')} >>\nstream\n${stream1}\nendstream\nendobj\n`);
  offsets[5] = offset;
  push('5 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 7 0 R >> >> /MediaBox [0 0 612 792] /Contents 6 0 R >>\nendobj\n');
  offsets[6] = offset;
  const stream2 = 'BT /F1 24 Tf 100 700 Td (Noi dung chuong 2) Tj ET';
  push(`6 0 obj\n<< /Length ${Buffer.byteLength(stream2, 'latin1')} >>\nstream\n${stream2}\nendstream\nendobj\n`);
  offsets[7] = offset;
  push('7 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
  offsets[8] = offset;
  push('8 0 obj\n<< /Type /Outlines /First 9 0 R /Last 9 0 R /Count 1 >>\nendobj\n');
  offsets[9] = offset;
  push('9 0 obj\n<< /Title (Muc luc) /Parent 8 0 R /First 10 0 R /Last 11 0 R /Count 2 >>\nendobj\n');
  offsets[10] = offset;
  push('10 0 obj\n<< /Title (Chuong 1) /Parent 9 0 R /Next 11 0 R /Dest [3 0 R /Fit] /Count 0 >>\nendobj\n');
  offsets[11] = offset;
  push('11 0 obj\n<< /Title (Chuong 2) /Parent 9 0 R /Prev 10 0 R /Dest [5 0 R /Fit] /Count 0 >>\nendobj\n');
  const xrefOffset = offset;
  const pad10 = (n: number): string => String(n).padStart(10, '0');
  let xref = 'xref\n0 12\n0000000000 65535 f \n';
  for (let i = 1; i <= 11; i++) xref += `${pad10(offsets[i] ?? 0)} 00000 n \n`;
  push(xref);
  push(`trailer\n<< /Size 12 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);
  return Buffer.from(parts.join(''), 'latin1');
}

function seedDefaultFolder(dbPath: string, folderPath: string): void {
  const opened = openDatabase(dbPath);
  opened.db
    .insert(setting)
    .values({ key: 'settings.defaultFolder', value: JSON.stringify(folderPath) })
    .onConflictDoUpdate({ target: setting.key, set: { value: JSON.stringify(folderPath) } })
    .run();
  opened.sqlite.close();
}

test('PDF: the real outline/bookmarks panel lists the real tree and navigates to the right page on click (item 12)', async () => {
  const dbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-e2e-pdf-outline-db-'));
  const dbPath = path.join(dbDir, 'mazentas.db');
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-e2e-pdf-outline-work-'));
  const pdfPath = path.join(workDir, 'sach.pdf');
  fs.writeFileSync(pdfPath, buildOutlinePdf());
  const { gateway, app } = await launchAgainstDb(dbPath);
  try {
    const page = await app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    await loginAsSeedAccount(page);
    await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();
    seedDefaultFolder(dbPath, workDir);
    await page.locator('.mz-seg button', { hasText: 'Thư mục' }).click();
    await page.locator('.mz-ft-tree').getByText('sach.pdf').click();
    await expect(page.locator('.mz-ed-pdf-page-img').first()).toBeVisible({ timeout: 15000 });

    // No outline panel until opened; the thumbnail rail is the default.
    await expect(page.locator('.mz-ed-pdf-outline-panel')).toHaveCount(0);
    await expect(page.locator('.mz-ed-pdf-thumbs')).toBeVisible();

    await page.locator('.mz-ed-pdf-toolbar .mz-ed-toolbar-btn', { hasText: '📑' }).click();
    const outlinePanel = page.locator('.mz-ed-pdf-outline-panel');
    await expect(outlinePanel).toBeVisible();
    await expect(page.locator('.mz-ed-pdf-thumbs')).toHaveCount(0);

    // The real bookmark tree: one top-level node, two nested children.
    await expect(outlinePanel.getByText('Muc luc', { exact: true })).toBeVisible();
    const chuong1 = outlinePanel.getByText('Chuong 1', { exact: true });
    const chuong2 = outlinePanel.getByText('Chuong 2', { exact: true });
    await expect(chuong1).toBeVisible();
    await expect(chuong2).toBeVisible();

    // Clicking a real bookmark genuinely navigates the main view.
    await expect(page.locator('.mz-ed-pdf-page-indicator')).toHaveText('Trang 1 / 2');
    await chuong2.click();
    await expect(page.locator('.mz-ed-pdf-page-indicator')).toHaveText('Trang 2 / 2');
    await chuong1.click();
    await expect(page.locator('.mz-ed-pdf-page-indicator')).toHaveText('Trang 1 / 2');

    // Toggling the button again switches back to the thumbnail rail.
    await page.locator('.mz-ed-pdf-toolbar .mz-ed-toolbar-btn', { hasText: '📑' }).click();
    await expect(page.locator('.mz-ed-pdf-outline-panel')).toHaveCount(0);
    await expect(page.locator('.mz-ed-pdf-thumbs')).toBeVisible();
  } finally {
    await app.close().catch(() => undefined);
    await gateway.close().catch(() => undefined);
    fs.rmSync(dbDir, { recursive: true, force: true });
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});

test('PDF: a document with no outline shows the real empty state, not a stuck loading spinner', async () => {
  const dbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-e2e-pdf-outline-empty-db-'));
  const dbPath = path.join(dbDir, 'mazentas.db');
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mazentas-e2e-pdf-outline-empty-work-'));
  const pdfPath = path.join(workDir, 'khong-muc-luc.pdf');
  // A single-page PDF, no /Outlines on the Catalog at all.
  const parts: string[] = [];
  let offset = 0;
  const offsets: number[] = [];
  const push = (str: string): void => {
    parts.push(str);
    offset += Buffer.byteLength(str, 'latin1');
  };
  push('%PDF-1.4\n');
  offsets[1] = offset;
  push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  offsets[2] = offset;
  push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  offsets[3] = offset;
  push('3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << >> /MediaBox [0 0 612 792] /Contents 4 0 R >>\nendobj\n');
  offsets[4] = offset;
  const stream = 'BT 100 700 Td ET';
  push(`4 0 obj\n<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream\nendobj\n`);
  const xrefOffset = offset;
  const pad10 = (n: number): string => String(n).padStart(10, '0');
  let xref = 'xref\n0 5\n0000000000 65535 f \n';
  for (let i = 1; i <= 4; i++) xref += `${pad10(offsets[i] ?? 0)} 00000 n \n`;
  push(xref);
  push(`trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);
  fs.writeFileSync(pdfPath, Buffer.from(parts.join(''), 'latin1'));

  const { gateway, app } = await launchAgainstDb(dbPath);
  try {
    const page = await app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    await loginAsSeedAccount(page);
    await expect(page.getByRole('heading', { name: 'Mazentas AI Workspace' })).toBeVisible();
    seedDefaultFolder(dbPath, workDir);
    await page.locator('.mz-seg button', { hasText: 'Thư mục' }).click();
    await page.locator('.mz-ft-tree').getByText('khong-muc-luc.pdf').click();
    await expect(page.locator('.mz-ed-pdf-page-img').first()).toBeVisible({ timeout: 15000 });

    await page.locator('.mz-ed-pdf-toolbar .mz-ed-toolbar-btn', { hasText: '📑' }).click();
    await expect(page.locator('.mz-ed-pdf-outline-empty')).toBeVisible({ timeout: 10000 });
  } finally {
    await app.close().catch(() => undefined);
    await gateway.close().catch(() => undefined);
    fs.rmSync(dbDir, { recursive: true, force: true });
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});
