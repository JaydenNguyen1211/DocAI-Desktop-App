import { defineConfig } from 'vite';

/**
 * Vite config for the preload script (`src/preload/index.ts`). Forge's Vite
 * plugin bundles this through Vite, so it can `import` directly from
 * `src/shared/ipc-channels.ts` instead of the hand-duplicated channel list
 * the old `electron/preload/preload.js` needed (that file is loaded raw, not
 * bundled, so it couldn't `require()` project files from a sandboxed preload
 * context). See docs/IMPLEMENTATION_PLAN.md §1b for the full reuse note.
 *
 * `entryFileNames: 'preload.cjs'` is set explicitly (overriding the plugin's
 * default `[name].cjs`, which would otherwise resolve `[name]` to the entry
 * file's own basename, `index`) so the output matches
 * `src/main/security/window-config.ts`'s `resolvePreloadPath` — see
 * `vite.main.config.ts`'s comment on the plugin's `.cjs`-for-main/preload
 * convention.
 */
export default defineConfig({
  build: {
    rollupOptions: {
      external: ['electron'],
      output: {
        entryFileNames: 'preload.cjs',
        chunkFileNames: 'preload.cjs',
      },
    },
  },
  resolve: {
    alias: {
      '@shared': new URL('./src/shared', import.meta.url).pathname,
    },
  },
});
