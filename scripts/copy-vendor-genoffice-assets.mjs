#!/usr/bin/env node
// Phase 5 (restarted) — `src/main/vendor/genoffice/tsconfig.json`'s own
// `include` is `**/*.ts`/`**/*.json` only (per that file's own comment on
// why it deliberately doesn't compile under this project's extra-strict
// `tsconfig.base.json`), so `tsc`'s own `outDir` emit never copies the one
// pair of non-`.ts` runtime files genoffice's `docx-engine` vendors as
// plain, already-ESM assets (`docx-engine/src/vendor/emf-converter/
// index.mjs` + its hand-written `index.d.mts` companion, for EMF/WMF image
// conversion) — `tsc` only knows to transform `.ts`, it has no reason to
// also pass through an unrelated `.mjs`/`.d.mts` pair. Run **after**
// `tsc -p src/main/vendor/genoffice/tsconfig.json` (both the npm script
// below and `vite.main.config.ts`'s own `buildVendorGenofficePlugin` do
// this in that order) so the real byte-level bundler (Rolldown, via
// `@electron-forge/plugin-vite`) can resolve `metafile.ts`'s own relative
// `./vendor/emf-converter/index.mjs` import against the compiled `dist/`
// tree it actually bundles from.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.join(scriptDir, '..');
const vendorRoot = path.join(projectRoot, 'src', 'main', 'vendor', 'genoffice');

const assetDirs = [path.join('docx-engine', 'src', 'vendor', 'emf-converter')];

for (const rel of assetDirs) {
  const src = path.join(vendorRoot, rel);
  const dest = path.join(vendorRoot, 'dist', rel);
  if (!fs.existsSync(src)) continue;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src)) {
    fs.copyFileSync(path.join(src, entry), path.join(dest, entry));
  }
}
