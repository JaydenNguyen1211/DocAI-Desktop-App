import { describe, expect, it } from 'vitest';
import { createSecureWindowOptions, resolvePreloadPath } from '../../src/main/security/window-config';

/**
 * Covers docs/SPEC.md §10's `BrowserWindow` hardening requirement for Phase
 * 1's `src/main/security/window-config.ts`: every flag §10 lists must be
 * set, with no accidental regression to a less-strict default.
 */
describe('createSecureWindowOptions', () => {
  it('sets every §10-required webPreferences flag', () => {
    const options = createSecureWindowOptions('/fake/preload.cjs');
    expect(options.webPreferences?.contextIsolation).toBe(true);
    expect(options.webPreferences?.nodeIntegration).toBe(false);
    expect(options.webPreferences?.sandbox).toBe(true);
    expect(options.webPreferences?.webSecurity).toBe(true);
    expect(options.webPreferences?.preload).toBe('/fake/preload.cjs');
  });

  it('uses the frameless chrome + Phase-1 window sizing', () => {
    const options = createSecureWindowOptions('/fake/preload.cjs');
    expect(options.titleBarStyle).toBe('hidden');
    expect(options.width).toBe(1360);
    expect(options.height).toBe(860);
    expect(options.minWidth).toBe(1000);
    expect(options.minHeight).toBe(640);
    expect(options.backgroundColor).toBe('#EEF0F5');
  });
});

describe('resolvePreloadPath', () => {
  it('points at the Vite-built preload.cjs bundle, as a sibling of the caller, not a .js source path', () => {
    // Round 2 fix: this no longer takes an `appRoot` argument — see
    // `window-config.ts`'s comment on why `app.getAppPath()` is unreliable
    // for this (Gwen's Round 1 e2e crash report). It resolves relative to
    // `__dirname`, which collapses to the bundled `.vite/build` directory
    // once Vite bundles `src/main/index.ts`'s module graph into one file —
    // under Vitest (this file, run unbundled), `__dirname` is this test's
    // own directory, so the assertion checks the filename only.
    const resolved = resolvePreloadPath();
    expect(resolved.endsWith('preload.cjs')).toBe(true);
    expect(resolved.endsWith('.js')).toBe(false);
  });
});
