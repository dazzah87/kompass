// Oberflaechen-Tests im echten Browser (iPad- und iPhone-Groesse). Start: npm run e2e
import { defineConfig } from '@playwright/test';

export const E2E_PORT = 8790;
/** Referenzbilder je Umgebung: Chromium-Versionen glätten Schrift minimal anders, daher eigene Bilder für
 *  GitHub Actions („ci“) und vorinstalliertes Chromium („lokal“, E2E_CHROMIUM) – so bleibt der Vergleich streng. */
const ENGINE = process.env.E2E_CHROMIUM ? 'lokal' : 'ci';

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/setup.ts',
  snapshotPathTemplate: `{testDir}/{testFileName}-snapshots/{arg}-${ENGINE}{ext}`,
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${E2E_PORT}`,
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    screenshot: 'only-on-failure',
    // Nur fuer Umgebungen mit vorinstalliertem Chromium (z. B. ohne Download-Zugang)
    launchOptions: process.env.E2E_CHROMIUM ? { executablePath: process.env.E2E_CHROMIUM } : {},
  },
});
