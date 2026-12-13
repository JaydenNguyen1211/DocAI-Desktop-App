import { defineConfig } from 'vitest/config';

const genofficeDist = new URL('./src/main/vendor/genoffice/dist/', import.meta.url).pathname;

export default defineConfig({
  resolve: {
    alias: [
      { find: '@shared', replacement: new URL('./src/shared', import.meta.url).pathname },
      // Phase 5 (restarted) — mirrors `vite.main.config.ts`'s own
      // `resolve.alias` entries exactly (same `dist/` target, built by
      // `npm run build:vendor-genoffice`, which `npm run typecheck`/`test`
      // both already run before this file's own aliases are needed) so any
      // unit test importing `FileService`/`FolderService` (which import
      // `@genoffice/*` directly) resolves the same way the real app does,
      // not a second, diverging resolution story just for tests.
      { find: '@genoffice/zip-gate', replacement: `${genofficeDist}zip-gate/src/index.js` },
      { find: /^@genoffice\/docx-engine$/, replacement: `${genofficeDist}docx-engine/src/index.js` },
      { find: /^@genoffice\/docx-engine\/(.*)$/, replacement: `${genofficeDist}docx-engine/src/$1.js` },
      { find: /^@genoffice\/pptx-engine$/, replacement: `${genofficeDist}pptx-engine/src/index.js` },
      { find: /^@genoffice\/pptx-engine\/(.*)$/, replacement: `${genofficeDist}pptx-engine/src/$1.js` },
      { find: /^@genoffice\/xlsx-gateway\/(.*)$/, replacement: `${genofficeDist}xlsx-gateway/src/$1.js` },
      { find: '@genoffice/pdf2docx', replacement: `${genofficeDist}pdf2docx/src/index.js` },
      { find: '@genoffice/font-metrics', replacement: `${genofficeDist}font-metrics/src/index.js` },
    ],
  },
  test: {
    include: ['tests/unit/**/*.spec.ts'],
    environment: 'node',
  },
});
