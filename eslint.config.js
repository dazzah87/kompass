import css from '@eslint/css';
import js from '@eslint/js';
import compat from 'eslint-plugin-compat';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const CODE = '**/*.{js,mjs,ts,tsx}';
// Wand-iPad: mindestens iPadOS 16.4 (docs/produkt/wand-ipad.md). Was Safari 16.4 nicht kann, meldet eslint – außer es steht unten mit Begründung.
const SAFARI = ['ios_saf >= 16.4', 'safari >= 16.4'];
/** CSS, das die Browser-Daten als „zu neu“ führen, Safari 16.4 aber kann (Zahl = Safari-Version laut MDN) */
const CSS_OK = {
  allowFunctions: ['color-mix' /* 16.2 */],
  allowSelectors: ['has' /* 15.4 */],
  allowAtRules: ['container' /* 16.0 */],
  allowProperties: [
    'outline' /* 16.4 folgt den runden Ecken */,
    'container-type' /* 16.0 */,
    'mask-image' /* 15.4 */,
    'mask-composite' /* 15.4 */,
    'overscroll-behavior' /* 16.0 */,
    'overscroll-behavior-x' /* 16.0 */,
    'accent-color' /* 15.4 */,
    // nur mit -webkit-Zwilling daneben, das prüft src/styles/safari16.test.ts
    'user-select',
    'hyphens',
    'line-clamp',
    'backdrop-filter',
  ],
  allowPropertyValues: { 'word-break': ['break-word'], 'font-family': ['ui-monospace' /* 13.4 */] },
};
/** CSS, das Safari 16.4 nicht kann und einfach weglässt – erlaubt, weil es ohne nur schlichter aussieht */
const CSS_PLAIN = {
  allowAtRules: ['starting-style' /* 17.5: ohne Einblenden */],
  allowSelectors: ['popover-open' /* 17: Menüs laufen dort ohne natives popover (overlays.tsx) */],
  allowProperties: [
    'transition-behavior' /* 17.4: ohne Ausblenden */,
    'position-area' /* 26: Menü wird per Skript platziert */,
    'position-try-fallbacks' /* 26 */,
    'scrollbar-width' /* 18.2: Rollbalken bleibt sichtbar */,
    'resize' /* iOS nie: Textfeld ohne Ziehgriff */,
    'text-wrap' /* 17.4/17.5: Zeilen brechen um wie bisher */,
  ],
};
const merged = (key) => [...(CSS_OK[key] ?? []), ...(CSS_PLAIN[key] ?? [])];

export default tseslint.config(
  // .claude/ und .github/{skills,agents,hooks}: lokale Werkzeug-Dateien (fremdes JS), nicht Teil der App
  {
    ignores: [
      'dist',
      'node_modules',
      '.update',
      'data',
      'dev-dist',
      'coverage',
      '.piper',
      '.whisper',
      '.whisper.new',
      '.claude',
      '.github/skills',
      '.github/agents',
      '.github/hooks',
    ],
  },
  { files: [CODE], extends: [js.configs.recommended, ...tseslint.configs.recommended] },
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
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', destructuredArrayIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-non-null-assertion': 'off',
      eqeqeq: ['error', 'always'],
      'no-console': ['warn', { allow: ['warn', 'error', 'log'] }],
    },
  },
  {
    // Browser-Tests: Zeit im Testlauf nur aus e2e/clock.ts – die echte Uhr macht Tests abends oder an Feiertagen rot.
    // Innerhalb von page.evaluate & Co. läuft der Code im Browser, dort gilt dessen gestellte Uhr.
    files: ['e2e/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...[
          "NewExpression[callee.name='Date'][arguments.length=0]",
          "CallExpression[callee.object.name='Date'][callee.property.name='now']",
        ].map((what) => ({
          selector: `${what}:not(CallExpression[callee.property.name=/^(evaluate|evaluateAll|evaluateHandle|addInitScript|waitForFunction)$/] *)`,
          message: 'now() aus e2e/clock.ts nehmen (feste Uhr der Tests)',
        })),
      ],
    },
  },
  {
    // Vergessene Fehlerbehandlung: ein Promise ohne await, .catch oder bewusstes „void“ scheitert sonst still (braucht Typen)
    files: ['src/**/*.{ts,tsx}', 'server/**/*.ts', 'shared/**/*.ts'],
    ignores: ['**/*.test.{ts,tsx}'],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': ['error', { checksVoidReturn: false }],
    },
  },
  {
    // Browser-Code: Web-Schnittstellen, die Safari 16.4 fehlen (Daten: MDN über eslint-plugin-compat)
    files: ['src/**/*.{ts,tsx}', 'shared/**/*.ts', 'public/**/*.js'],
    ignores: ['**/*.test.{ts,tsx}'],
    plugins: { compat },
    // navigator.vibrate: fehlt in Safari, Aufruf nur mit „?.“ (useEventDrag.ts)
    settings: { targets: SAFARI, polyfills: ['navigator.vibrate'] },
    rules: { 'compat/compat': 'error' },
  },
  {
    files: ['src/styles/**/*.css'],
    language: 'css/css',
    languageOptions: { tolerant: true },
    plugins: { css },
    rules: {
      'css/use-baseline': [
        'error',
        {
          available: 2022,
          allowFunctions: merged('allowFunctions'),
          allowSelectors: merged('allowSelectors'),
          allowAtRules: merged('allowAtRules'),
          allowProperties: merged('allowProperties'),
          allowPropertyValues: CSS_OK.allowPropertyValues,
        },
      ],
    },
  },
);
