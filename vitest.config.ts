import { defineConfig } from 'vitest/config';

// Eigene Konfiguration ohne PWA-Plugin: Tests bleiben schnell.
export default defineConfig({
  test: {
    environment: 'node',
    // Zwei Teile: reine Logik (shared/, src/) teilt sich die Module – ohne Abschottung je Datei rund 4x schneller.
    // Server und Skripte bleiben je Datei abgeschottet (eigene Datenbank, Umgebung, Zeitgeber).
    projects: [
      { extends: true, test: { name: 'logik', include: ['{shared,src}/**/*.test.{ts,tsx}'], isolate: false } },
      { extends: true, test: { name: 'server', include: ['{server,scripts}/**/*.test.ts'] } },
    ],
    env: { TZ: 'Europe/Berlin' },
    setupFiles: ['server/test-setup.ts'],
    testTimeout: 15_000,
    // Abdeckung: Logik, Server und die Hooks der Oberfläche (Komponenten prüft e2e). Schwellen = Untergrenze, darf nur steigen.
    // Zusätzlich je Datei: scripts/coverage-floor.ts (liest den json-summary-Bericht).
    coverage: {
      provider: 'v8',
      // Zusätze: ihre Logik (lib/, Vorlesen) zählt wie src/lib
      include: [
        'server/**/*.ts',
        'shared/**/*.ts',
        'src/lib/**/*.ts',
        'src/hooks/**/*.ts',
        'src/addons/*/lib/**/*.ts',
        'src/addons/tts/*.ts',
      ],
      exclude: [
        '**/*.test.ts',
        'server/test-utils.ts',
        'server/test-push.ts',
        'server/test-setup.ts',
        'server/index.ts',
        'server/cli.ts',
        'server/restore-cli.ts',
        'src/lib/system.ts',
        'src/lib/photo.ts',
      ],
      reporter: ['text-summary', 'html', 'json-summary'],
      reportsDirectory: 'coverage',
      thresholds: { statements: 95, branches: 90, functions: 95, lines: 97 },
    },
  },
});
