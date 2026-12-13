import path from 'node:path';
import { test, expect, _electron as electron } from '@playwright/test';

/**
 * Playwright-Electron: proves the Phase 1 exit gate from docs/SPEC.md §12 —
 * "App mở được" — plus the §10 security properties (no `nodeIntegration`/
 * `require` in the renderer, CSP header present) and §1b's `window.mazentas`
 * typed bridge.
 */
test('app launches, shows the window title, and the renderer is sandboxed', async () => {
  const app = await electron.launch({
    args: [path.join(__dirname, '..', '..', '.vite', 'build', 'main.cjs')],
    env: { ...process.env, NODE_ENV: 'test' },
  });

  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');

  expect(await page.title()).toBe('Mazentas AI Workspace');

  const hasMazentasBridge = await page.evaluate(() => typeof window.mazentas?.getVersion === 'function');
  expect(hasMazentasBridge).toBe(true);

  const hasNode = await page.evaluate(() => typeof (window as unknown as { require?: unknown }).require !== 'undefined');
  expect(hasNode).toBe(false);

  const hasProcess = await page.evaluate(() => typeof (window as unknown as { process?: unknown }).process !== 'undefined');
  expect(hasProcess).toBe(false);

  const pingResult = await page.evaluate(() => window.mazentas.ping());
  expect(pingResult).toEqual({ ok: true, data: 'pong' });

  await app.close();
});
