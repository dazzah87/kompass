import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  // .claude/ und .github/{skills,agents,hooks}: lokale Werkzeug-Dateien (fremdes JS), nicht Teil der App
  { ignores: ['dist', 'node_modules', '.update', 'data', 'dev-dist', 'coverage', '.piper', '.whisper', '.whisper.new', '.claude', '.github/skills', '.github/agents', '.github/hooks'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  // Service-Worker-Zusatz (reines JS, laeuft im Service Worker)
  { files: ['public/**/*.js'], ignores: ['public/theme-boot.js'], languageOptions: { globals: globals.serviceworker } },
  { files: ['public/theme-boot.js'], languageOptions: { globals: globals.browser } },
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', destructuredArrayIgnorePattern: '^_' }],
      '@typescript-eslint/no-non-null-assertion': 'off',
      eqeqeq: ['error', 'always'],
      'no-console': ['warn', { allow: ['warn', 'error', 'log'] }],
    },
  },
);
