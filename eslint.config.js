import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';

export default tseslint.config(
  { ignores: ['dist', '.firebase-hosting', 'node_modules', 'coverage', '.qa', 'android/**/build/**', 'android/.gradle/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['android/tests/**/*.mjs', 'scripts/**/*.{cjs,mjs}'],
    languageOptions: { globals: { ...globals.node, ...globals.es2022 } }
  },
  {
    files: ['scripts/**/*.cjs'],
    languageOptions: { globals: { ...globals.node, ...globals.browser, ...globals.es2022 } },
    rules: { '@typescript-eslint/no-require-imports': 'off' }
  },
  {
    files: ['android/app/src/main/assets/**/*.js'],
    languageOptions: { globals: { ...globals.browser, ...globals.es2022 } }
  },
  {
    // MainActivity replaces this placeholder before evaluating the bundled script.
    files: ['android/app/src/main/assets/hard-reload.js'],
    languageOptions: { globals: { __RELOAD_TOKEN__: 'readonly' } }
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser, ...globals.es2022 } },
    plugins: { 'react-hooks': reactHooks },
    rules: { ...reactHooks.configs.recommended.rules }
  }
);
