import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { defineConfig, type Plugin } from 'vite';

/**
 * Vite config for the main process entry (`src/main/index.ts`).
 *
 * `@electron-forge/plugin-vite@8.0.1`'s own `forge-vite-env.d.ts` declares
 * `ConfigEnv<K>` as generic so config files can read `env.forgeConfigSelf`
 * with a type-safe cast — but that ambient declaration conflicts with
 * `vite@8.4.1`'s own (non-generic) `ConfigEnv` interface: TypeScript refuses
 * to merge two declarations of the same interface with different type
 * parameter lists ("All declarations of 'ConfigEnv' must have identical
 * type parameters"). Pinning both packages to their current latest patch
 * (per docs/SPEC.md §2) means that ambient type isn't usable here yet, so
 * `forgeConfigSelf` is read via a local untyped cast instead of the
 * officially-documented `ConfigEnv<'build'>` cast.
 *
 * Without an explicit `build.lib` here, the plugin's own default produces
 * `[entry-basename].cjs` (e.g. `index.cjs`) rather than a name tied to the
 * target — hence the explicit `fileName`/`formats` below, naming it
 * `main.cjs` to match `package.json`'s `"main"` field and the plugin's own
 * `.cjs`-for-main/preload convention (`VitePlugin.js`'s `assertMainEntryExists`
 * — main/preload bundles are always emitted as `.cjs` so Electron loads them
 * as CommonJS even if a project's `package.json` ever sets `"type": "module"`).
 */
interface ForgeBuildEnv {
  forgeConfigSelf: { entry: string };
}

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

/**
 * Vite only bundles `src/main/index.ts`'s own import graph — it never
 * copies plain data files like `src/db/migrations/*.sql` (or the
 * drizzle-kit `meta/` journal next to them). Without this, `__dirname`- or
 * `app.getAppPath()`-relative lookups for the migrations folder find
 * nothing under `.vite/build`, which is exactly the bug Gwen's Round 1 e2e
 * run hit (`openDatabase().migrate()` throwing before any window opened —
 * see `src/main/db/client.ts`'s comment on `resolveMigrationsFolder`).
 *
 * Copying them into `.vite/build/db/migrations` on every build (dev watch
 * rebuilds included, via `closeBundle`) keeps this in sync with
 * `resolveMigrationsFolder()`, and — since Forge's packager only ever
 * copies `.vite/**` into the packaged app (`VitePlugin.js`'s
 * `resolveForgeConfig` sets `packagerConfig.ignore` to exactly that) — the
 * same copy makes it into `npm run make`'s output too, with no separate
 * `extraResource` entry needed in `forge.config.ts`.
 */
function copyMigrationsPlugin(): Plugin {
  return {
    name: 'mazentas:copy-migrations',
    closeBundle() {
      const src = path.join(projectRoot, 'src', 'db', 'migrations');
      const dest = path.join(projectRoot, '.vite', 'build', 'db', 'migrations');
      fs.rmSync(dest, { recursive: true, force: true });
      fs.mkdirSync(dest, { recursive: true });
      fs.cpSync(src, dest, { recursive: true });
    },
  };
}

/**
 * Phase 5 (restarted) — `src/main/vendor/genoffice/` vendors genoffice's
 * real document engines (`docx-engine`/`pptx-engine`/`xlsx-gateway`/
 * `pdf2docx`/`zip-gate`/`font-metrics`) as raw, unmodified-except-one-import
 * TypeScript source (see that folder's own doc comments). Their upstream
 * `tsconfig.base.json` is `strict: true` but does **not** set
 * `noUncheckedIndexedAccess` the way this project's own `tsconfig.base.json`
 * does (docs/SPEC.md §2) — compiling that source directly under our extra
 * flag surfaces hundreds of "possibly undefined" errors that are not real
 * bugs, just a strictness-setting mismatch against code we didn't author
 * and are not line-editing. `src/main/vendor/genoffice/tsconfig.json` is a
 * **separate** TS project matching genoffice's own (still strict) settings,
 * built here (and by `npm run build:vendor-genoffice`, composed into
 * `npm run typecheck`) into `dist/` (`declaration: true`, gitignored,
 * regenerated from the committed `.ts` source). Both `tsconfig.main.json`'s
 * `paths` and this file's own `resolve.alias` below point at that compiled
 * `dist/` output, never the raw `src/` — this is what "firewalls" our own
 * strict `tsc -p tsconfig.main.json` from re-checking vendored code under a
 * flag its authors never targeted, while still giving our own `FileService`
 * real, accurate `.d.ts` types for every exported function it calls.
 */
function buildVendorGenofficePlugin(): Plugin {
  return {
    name: 'mazentas:build-vendor-genoffice',
    buildStart() {
      // Invoking `tsc`'s own bin script directly via `process.execPath`
      // (not `npx`/`npx.cmd`) — `spawnSync('npx.cmd', [...])` reproducibly
      // throws `EINVAL` on this Node version on Windows (confirmed by
      // reproducing it standalone, outside Forge/Vite entirely; a Node/
      // Windows `.cmd`-spawning quirk, not an Electron Forge bug). Running
      // the local `typescript` package's bin file through `node` directly
      // is portable across platforms and sidesteps the shell/`.cmd`
      // wrapper layer altogether.
      const tscBin = path.join(projectRoot, 'node_modules', 'typescript', 'bin', 'tsc');
      const result = spawnSync(
        process.execPath,
        [tscBin, '-p', path.join('src', 'main', 'vendor', 'genoffice', 'tsconfig.json')],
        { cwd: projectRoot, stdio: 'inherit' },
      );
      if (result.status !== 0) {
        throw new Error('vendored genoffice engines failed to build (see tsc output above)');
      }
      // `tsc`'s own `include` is `.ts`/`.json` only — see
      // `scripts/copy-vendor-genoffice-assets.mjs`'s own doc comment for why
      // the one non-`.ts` runtime asset pair genoffice vendors needs a
      // separate copy pass into the same `dist/` tree before Rolldown
      // bundles `src/main/index.ts`'s import graph.
      const copyResult = spawnSync(process.execPath, [path.join(projectRoot, 'scripts', 'copy-vendor-genoffice-assets.mjs')], {
        cwd: projectRoot,
        stdio: 'inherit',
      });
      if (copyResult.status !== 0) {
        throw new Error('copying vendored genoffice runtime assets failed (see output above)');
      }
    },
  };
}

export default defineConfig((env) => {
  const { forgeConfigSelf } = env as unknown as ForgeBuildEnv;

  return {
    plugins: [buildVendorGenofficePlugin(), copyMigrationsPlugin()],
    build: {
      lib: {
        entry: forgeConfigSelf.entry,
        fileName: () => 'main.cjs',
        formats: ['cjs'],
      },
      rollupOptions: {
        // Phase 5 (restarted) Round 6 — `@embedpdf/pdfium` joins
        // `better-sqlite3` here for the same reason: its real ESM build
        // evaluates a top-level `import.meta.url` this app never needs
        // (see `src/main/services/pdf-engine.ts`'s own doc comment), so
        // it's safer left as a literal `require('@embedpdf/pdfium')` in
        // the output, resolved by Node itself via the package's own
        // `"require"` export condition (a genuine CJS build), than bundled
        // through Rolldown's ESM→CJS conversion.
        external: ['electron', 'better-sqlite3', '@embedpdf/pdfium', 'node:path', 'node:fs', 'node:os', 'node:crypto', 'node:http'],
      },
    },
    resolve: {
      // So `src/main/**` and `src/preload/**` can both `import` from
      // `src/shared/**` without a relative-path maze.
      alias: [
        { find: '@shared', replacement: path.join(projectRoot, 'src', 'shared') },
        // Phase 5 (restarted) — vendored genoffice document engines (see
        // `src/main/vendor/genoffice/`'s own doc comments and
        // `docs/IMPLEMENTATION_PLAN.md`'s Phase 5 section). Mirrors
        // `tsconfig.main.json`'s `paths` entries exactly so the bundler and
        // the type-checker agree on the same resolution.
        { find: '@genoffice/zip-gate', replacement: path.join(projectRoot, 'src', 'main', 'vendor', 'genoffice', 'dist', 'zip-gate', 'src', 'index.js') },
        { find: /^@genoffice\/docx-engine$/, replacement: path.join(projectRoot, 'src', 'main', 'vendor', 'genoffice', 'dist', 'docx-engine', 'src', 'index.js') },
        { find: /^@genoffice\/docx-engine\/(.*)$/, replacement: path.join(projectRoot, 'src', 'main', 'vendor', 'genoffice', 'dist', 'docx-engine', 'src') + '/$1.js' },
        { find: /^@genoffice\/pptx-engine$/, replacement: path.join(projectRoot, 'src', 'main', 'vendor', 'genoffice', 'dist', 'pptx-engine', 'src', 'index.js') },
        { find: /^@genoffice\/pptx-engine\/(.*)$/, replacement: path.join(projectRoot, 'src', 'main', 'vendor', 'genoffice', 'dist', 'pptx-engine', 'src') + '/$1.js' },
        { find: /^@genoffice\/xlsx-gateway\/(.*)$/, replacement: path.join(projectRoot, 'src', 'main', 'vendor', 'genoffice', 'dist', 'xlsx-gateway', 'src') + '/$1.js' },
        { find: '@genoffice/pdf2docx', replacement: path.join(projectRoot, 'src', 'main', 'vendor', 'genoffice', 'dist', 'pdf2docx', 'src', 'index.js') },
        { find: '@genoffice/font-metrics', replacement: path.join(projectRoot, 'src', 'main', 'vendor', 'genoffice', 'dist', 'font-metrics', 'src', 'index.js') },
      ],
    },
  };
});
