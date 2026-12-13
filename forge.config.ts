import type { ForgeConfig } from '@electron-forge/shared-types';
import { MakerSquirrel } from '@electron-forge/maker-squirrel';
import { VitePlugin } from '@electron-forge/plugin-vite';
import { FusesPlugin } from '@electron-forge/plugin-fuses';
import { FuseV1Options, FuseVersion } from '@electron/fuses';

// Mazentas AI Workspace — Electron Forge config.
//
// Phase 1 (docs/SPEC.md §12 row 1) only needs an unsigned Windows installer
// (`npm run make`) and the four security fuses from §10. Code signing and
// auto-update wiring are Phase 8's job (see docs/IMPLEMENTATION_PLAN.md).
const config: ForgeConfig = {
  packagerConfig: {
    // Phase 5 (restarted) Round 3 — **critical runtime fix, found by the
    // user running the actually-installed packaged app, not by any round's
    // own e2e suite.** `@electron-forge/plugin-vite`'s own `resolveForgeConfig`
    // hook (`VitePlugin.js`) auto-sets `packagerConfig.ignore` to exclude
    // everything except `.vite/**` — correct for a pure-Vite-bundle app, but
    // `better-sqlite3` is deliberately `external` in `vite.main.config.ts`
    // (a native addon Rollup can't bundle), so it was never copied into the
    // packaged app at all: confirmed by listing the real
    // `out/.../resources/app.asar` (`@electron/asar list`) — exactly 114
    // entries, all under `.vite/**`, zero `node_modules`. `require('better-
    // sqlite3')` in `src/main/db/client.ts`'s `openDatabase()` therefore threw
    // `MODULE_NOT_FOUND` on first launch of the packaged exe, as an unhandled
    // rejection inside `app.whenReady().then(async () => {...})` in
    // `src/main/index.ts` — the main process never crashed outright (no exit
    // code), it just never reached `createWindow()`, which is exactly "opens
    // then shows nothing" from the user's point of view. Every prior round's
    // e2e suite missed this because Playwright's `_electron.launch()` runs
    // `.vite/build/main.cjs` through Node's own module resolution against the
    // *dev checkout's* real `node_modules` — never the actual packaged
    // `out/**` tree — so a packaging-only gap like this was structurally
    // invisible to it (disclosed, never-closed gap across many rounds' own
    // notes; this is what it was hiding).
    //
    // Providing our own `ignore` function here (rather than letting
    // `resolveForgeConfig` auto-set one) replicates its exact "exclude
    // everything outside `.vite/**`" behavior, plus two narrow carve-outs:
    // `node_modules/better-sqlite3/**` (the one native runtime dependency
    // Vite can't bundle — verified by reading `better-sqlite3/lib/index.js`/
    // `lib/binding.js` directly: it needs only its own `lib/**`+`prebuilds/**`
    // +`package.json` at runtime, no build step, no `node-addon-api` at
    // runtime despite that being a declared `dependencies` entry — that
    // package is a C++-header-only devtime dependency for compiling from
    // source, never `require()`d by `better-sqlite3`'s own JS) and `/out`
    // (the default `@electron/packager` ignores once no custom `ignore` is
    // set at all, per its own `packageOpts` default — lost the moment any
    // custom `ignore` fully replaces it, same as `resolveForgeConfig`'s own
    // function already did; re-added explicitly here so a previous build's
    // own `out/` directory is never swept into the next one).
    //
    // **First attempt at this (a plain `file.startsWith('/node_modules/
    // better-sqlite3')` check) did not work, verified by re-listing the
    // packaged asar after rebuilding — `node_modules/better-sqlite3` was
    // still entirely absent.** Root cause: `@electron/packager`'s copy
    // walker calls this filter per path component as it descends, and a
    // plain `startsWith` check returns `true` (ignore/exclude) for the
    // `/node_modules` directory *itself* (it doesn't start with
    // `/node_modules/better-sqlite3`) — so the walker never even recurses
    // into `node_modules` to find `better-sqlite3` beneath it. Fixed by
    // checking both directions (`file` is an ancestor of the kept path, or
    // `file` is the kept path or a descendant of it) via real path-segment
    // boundaries (`+ '/'`, not a raw substring check, so a hypothetical
    // sibling package like `better-sqlite3-foo` is never mistaken for an
    // ancestor/descendant of `better-sqlite3` itself).
    ignore: ((): ((file: string) => boolean) => {
      // Phase 5 (restarted) Round 6 — `@embedpdf/pdfium` is the second
      // entry here, for the exact same reason `better-sqlite3` already
      // is: `vite.main.config.ts` keeps it `external` (see
      // `src/main/services/pdf-engine.ts`'s own doc comment), so the
      // packaged app's `main.cjs` still does a real `require('@embedpdf/
      // pdfium')` at runtime and needs the real package (including its
      // `dist/pdfium.wasm` data file, read via `require.resolve()`) to
      // physically exist in `node_modules` inside the packaged app.
      const KEEP = ['/.vite', '/node_modules/better-sqlite3', '/node_modules/@embedpdf/pdfium'];
      const isAncestorOrSelf = (dir: string, target: string): boolean => target === dir || target.startsWith(`${dir}/`);
      return (file: string): boolean => {
        if (!file) return false;
        if (file.startsWith('/out')) return true;
        for (const keep of KEEP) {
          if (isAncestorOrSelf(file, keep) || isAncestorOrSelf(keep, file)) return false;
        }
        return true;
      };
    })(),
    // A sealed `.asar` archive cannot `dlopen` a native `.node` addon
    // directly (Electron/Node requires a real file on disk for that) — the
    // documented fix is `asar.unpack`, an `@electron/packager`/`@electron/asar`
    // option (confirmed via `node_modules/@electron/packager/dist/types.d.ts`'s
    // own doc comment, which names this exact option, not guessed at), which
    // mirrors matching files out to a sibling `app.asar.unpacked/` directory
    // instead of sealing them into `app.asar`. `better-sqlite3`'s prebuilt
    // binary is the only `.node` file either this app's own code or every
    // vendored genoffice engine (`docx-engine`/`pptx-engine`/`xlsx-gateway`/
    // `pdf2docx`/`font-metrics`/`zip-gate` — confirmed by reading their own
    // `package.json`s: all pure TS/JS, no native deps of their own) pulls in,
    // but the glob is kept general (not hardcoded to this one package) so any
    // future native dependency is covered automatically.
    asar: { unpack: '**/*.node' },
    // `@electron/packager` defaults `prune` to `true` when unset (confirmed
    // by reading `node_modules/@electron/packager/dist/platform.js`:
    // `if (this.opts.prune === undefined) { this.opts.prune = true; }`) —
    // with it on, `copy-filter.js`'s own `userPathFilter` routes every
    // `node_modules/<pkg>` **directory root** through its own `Pruner`
    // class instead of our `ignore` function above (only files *within* an
    // already-admitted package root still reach `ignore`) — `Pruner` keeps
    // any directory matching a real `package.json` "dependencies" entry
    // regardless of what our own `ignore` says. Caught this empirically: an
    // early version of this fix, with `prune` left at its default, produced
    // a packaged asar with an **empty** `node_modules/<pkg>` directory stub
    // for every one of this project's ~20 production `dependencies` (react,
    // zod, jszip, drizzle-orm, etc.) — harmless (zero-byte, no files inside,
    // since every file *within* each stub was still correctly dropped by
    // `ignore`) but needless clutter our own `ignore` function was supposed
    // to fully own. Since that function already encodes the *exact* files
    // this app needs (`.vite/**` + `better-sqlite3/**`) more precisely than
    // the generic prod/dev heuristic `Pruner` applies, disabling pruning
    // outright is correct here, not a workaround — confirmed by rebuilding
    // with it off and re-listing the asar: exactly the two intended paths,
    // no stub directories.
    prune: false,
    name: 'Mazentas AI Workspace',
    executableName: 'mazentas-ai-workspace',
  },
  // `better-sqlite3` ships its own prebuilt, N-API (ABI-stable) binary per
  // platform/arch (`node_modules/better-sqlite3/prebuilds/*.node`, loaded
  // directly by `lib/binding.js` — confirmed by reading it, not assumed) —
  // N-API's whole purpose is that one binary runs unchanged on any runtime
  // (Node or Electron) implementing the same N-API version, no separate
  // Electron-targeted rebuild needed. Forge's own automatic native-module
  // rebuild step (triggered now that `packagerConfig.ignore` above lets
  // `node_modules/better-sqlite3` into the packaged copy) doesn't recognize
  // that local prebuild — its own naming convention predates this package's
  // `prebuildify`-style layout — so it falls through to a `node-gyp`
  // from-source rebuild, which fails outright on any machine without Visual
  // Studio Build Tools installed (confirmed by reproducing the failure here).
  // Skipping it for this one, already-ABI-stable module is correct, not a
  // shortcut: nothing about it needs recompiling.
  rebuildConfig: { ignoreModules: ['better-sqlite3'] },
  makers: [
    new MakerSquirrel({
      name: 'mazentas_ai_workspace',
    }),
  ],
  plugins: [
    new VitePlugin({
      build: [
        {
          entry: 'src/main/index.ts',
          config: 'vite.main.config.ts',
          target: 'main',
        },
        {
          entry: 'src/preload/index.ts',
          config: 'vite.preload.config.ts',
          target: 'preload',
        },
      ],
      renderer: [
        {
          name: 'main_window',
          config: 'vite.renderer.config.ts',
        },
      ],
    }),
    // Electron security fuses — docs/SPEC.md §10: "Bật các fuse của Electron:
    // tắt RunAsNode, bật EnableCookieEncryption, bật kiểm tra ASAR."
    new FusesPlugin({
      version: FuseVersion.V1,
      [FuseV1Options.RunAsNode]: false,
      [FuseV1Options.EnableCookieEncryption]: true,
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
      [FuseV1Options.EnableNodeCliInspectArguments]: false,
      [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
      [FuseV1Options.OnlyLoadAppFromAsar]: true,
    }),
  ],
};

export default config;
