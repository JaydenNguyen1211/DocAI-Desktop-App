import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite config for the renderer (`src/renderer`). No Node/Electron externals
// here on purpose — the renderer must not be able to resolve them at all
// (docs/SPEC.md §10: "Renderer không được chạm Node, file hay mạng").
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@shared': new URL('./src/shared', import.meta.url).pathname,
      '@renderer': new URL('./src/renderer', import.meta.url).pathname,
    },
  },
});
