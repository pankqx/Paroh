import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['out/', 'dist/', 'node_modules/', 'vault/', 'android/', 'ios/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/renderer/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // Native confirm/alert/prompt boxes can crash Electron on Linux (a GTK dialog inside the snap): use askConfirm / showNotice.
      'no-restricted-properties': [
        'error',
        { object: 'window', property: 'confirm', message: 'Use askConfirm from app/confirmQueue: native dialogs can crash the snap.' },
        { object: 'window', property: 'alert', message: 'Use showNotice from app/confirmQueue: native dialogs can crash the snap.' },
        { object: 'window', property: 'prompt', message: 'Use an in-app field: native dialogs can crash the snap.' },
      ],
      'no-restricted-globals': ['error', 'confirm', 'alert', 'prompt'],
      // Layer boundary (docs/coding-standards.md §4): the renderer reaches disk only through the preload bridge.
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['**/main/**', 'fs', 'node:*', 'electron'], message: 'Renderer code must go through window.paroh (src/preload/bridge.ts).' },
          ],
        },
      ],
    },
  },
  {
    files: ['src/renderer/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ group: ['react', 'react-dom', '**/features/**', '**/main/**', 'fs', 'node:*'], message: 'Domain code is pure: shared types only.' }] }],
    },
  },
  {
    files: ['src/main/**/*.ts', 'src/preload/**/*.ts', 'tests/**/*.ts', '*.config.{ts,mjs}', 'mcp/**/*.mjs'],
    languageOptions: { globals: globals.node },
  },
  {
    // The website (site/, published to GitHub Pages): plain scripts that run in the browser.
    files: ['site/**/*.js'],
    languageOptions: { globals: globals.browser, sourceType: 'script' },
  },
);
