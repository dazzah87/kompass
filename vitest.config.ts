import { defineConfig } from 'vitest/config';

// Eigene Konfiguration ohne PWA-Plugin: Tests bleiben schnell.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['{server,shared,src,scripts}/**/*.test.ts'],
    env: { TZ: 'Europe/Berlin' },
    setupFiles: ['server/test-setup.ts'],
    testTimeout: 15_000,
    // Abdeckung: nur Logik und Server (Oberflaeche prueft e2e). Schwellen = Untergrenze, darf nur steigen.
    coverage: {
      provider: 'v8',
      include: ['server/**/*.ts', 'shared/**/*.ts', 'src/lib/**/*.ts'],
      exclude: ['**/*.test.ts', 'server/test-utils.ts', 'server/test-push.ts', 'server/test-setup.ts', 'server/index.ts', 'server/cli.ts', 'server/restore-cli.ts', 'src/lib/system.ts', 'src/lib/photo.ts'],
      reporter: ['text-summary', 'html'],
      reportsDirectory: 'coverage',
      thresholds: { statements: 93, branches: 88, functions: 93, lines: 95 },
    },
  },
});
