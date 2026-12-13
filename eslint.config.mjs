// @ts-check
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';

export default tseslint.config(
  {
    // `src/main/vendor/genoffice/**` (added Phase 5 restarted) — vendored
    // third-party source (genoffice.git, `.git` stripped per CLAUDE.md's
    // Phase 5 note), not code this project authors or edits; linted the
    // same way `docai/`/`electron/` already are (excluded, not fixed) —
    // its own `npm run build:vendor-genoffice` typecheck is the real gate
    // for it, same as upstream's own `tsc --noEmit` per-package scripts.
    ignores: ['node_modules/**', '.vite/**', 'out/**', 'src/db/migrations/**', 'docai/**', 'electron/**', 'src/main/vendor/genoffice/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/main/**/*.ts', 'src/preload/**/*.ts', 'src/shared/**/*.ts', 'src/db/**/*.ts'],
    languageOptions: {
      globals: globals.node,
    },
    rules: {
      'no-console': 'warn',
    },
  },
  {
    files: ['src/renderer/**/*.{ts,tsx}'],
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': 'warn',
    },
  },
  {
    files: ['tests/**/*.ts', '*.config.ts', '*.config.mjs'],
    languageOptions: {
      globals: { ...globals.node },
    },
  },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
    },
  },
);
