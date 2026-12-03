import { defineConfig } from 'vitest/config';

// Eigene Konfiguration ohne PWA-Plugin: Tests bleiben schnell.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['{server,shared,src}/**/*.test.ts'],
    env: { TZ: 'Europe/Berlin' },
    testTimeout: 15_000,
  },
});
