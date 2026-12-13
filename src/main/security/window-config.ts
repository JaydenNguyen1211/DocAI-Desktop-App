import path from 'node:path';
import type { BrowserWindowConstructorOptions } from 'electron';

/**
 * Security-hardened `BrowserWindow` options per docs/SPEC.md §10:
 * `contextIsolation: true, nodeIntegration: false, sandbox: true,
 * webSecurity: true`.
 *
 * Adapted from `electron/main/main.js`'s `webPreferences` +
 * `electron/main/constants.js`'s `WINDOW_WIDTH/HEIGHT/MIN_WIDTH/MIN_HEIGHT`/
 * `WINDOW_BACKGROUND_COLOR` (1360x860, min 1000x640, #EEF0F5) — those four
 * size/background values carry over unchanged (no spec/design conflict); the
 * old `webPreferences` is missing `sandbox: true` and never applied a CSP,
 * both added here. The window is frameless (`titleBarStyle: 'hidden'` +
 * `titleBarOverlay`) because the design's custom tab-strip chrome
 * (`project/DocAI UI v4 - Electron.dc.html`'s `.tb`) is not an OS titlebar —
 * see docs/IMPLEMENTATION_PLAN.md's design-fidelity notes. The tab strip's
 * own content is Phase 3/5 work; Phase 1 only reserves the frameless window.
 */
const WINDOW_WIDTH = 1360;
const WINDOW_HEIGHT = 860;
const WINDOW_MIN_WIDTH = 1000;
const WINDOW_MIN_HEIGHT = 640;
const WINDOW_BACKGROUND_COLOR = '#EEF0F5';

export function createSecureWindowOptions(preloadPath: string): BrowserWindowConstructorOptions {
  return {
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
    minWidth: WINDOW_MIN_WIDTH,
    minHeight: WINDOW_MIN_HEIGHT,
    backgroundColor: WINDOW_BACKGROUND_COLOR,
    show: false,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#ECEEF3',
      symbolColor: '#0F172A',
      height: 40,
    },
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  };
}

export function resolvePreloadPath(): string {
  // Forge's Vite plugin builds the main and preload entries into the same
  // `.vite/build` directory as sibling files (`main.cjs`/`preload.cjs`).
  // Once Vite bundles `src/main/index.ts` (which imports this module) into
  // one file, `__dirname` always resolves to that bundle's own directory —
  // reliably `.vite/build`, in dev and packaged alike — so `preload.cjs` is
  // just a sibling of it. This intentionally does *not* use
  // `app.getAppPath()`: Electron resolves that relative to how the process
  // was launched (e.g. a bare script path, as both Playwright's
  // `_electron.launch()` and a direct `electron .vite/build/main.cjs` repro
  // do), not to a fixed app root, which is what broke this originally — see
  // `src/main/db/client.ts`'s `resolveMigrationsFolder` comment for the full
  // story (Gwen's Round 1 e2e report).
  return path.join(__dirname, 'preload.cjs');
}
