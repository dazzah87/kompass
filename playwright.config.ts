// Oberflaechen-Tests im echten Browser (iPad- und iPhone-Groesse). Start: npm run e2e
import { defineConfig } from '@playwright/test';

/** Eigener Port je Lauf (E2E_PORT=8791 …): so lassen sich lokal mehrere Teile gleichzeitig prüfen (--shard) */
export const E2E_PORT = Number(process.env.E2E_PORT ?? 8790);
/** Eine Zeitzone für alles: Testlauf (noon(), setHours), Testserver (erbt die Umgebung) und Browser (timezoneId).
 *  Sonst stünde auf einem Rechner in UTC „12:00“ als 13:00 im Browser, und 23:00 wäre dort schon der nächste Tag. */
export const E2E_ZONE = 'Europe/Berlin';
process.env.TZ = E2E_ZONE;
// Feste Uhr einmal bestimmen (nach der Zeitzone): Testlauf und Testserver erben sie über die Umgebung
await import('./scripts/testClock.ts');
/** Referenzbilder je Umgebung: Chromium-Versionen glätten Schrift minimal anders, daher eigene Bilder für
 *  GitHub Actions („ci“) und vorinstalliertes Chromium („lokal“, E2E_CHROMIUM) – so bleibt der Vergleich streng. */
const ENGINE = process.env.E2E_CHROMIUM ? 'lokal' : 'ci';
/** Bildvergleich (e2e/visual.spec.ts) ist ausgelagert: nicht Teil von `npm run e2e` und der Prüfungen,
 *  nur auf Wunsch über `npm run e2e:bildvergleich` bzw. den Ablauf „Bildvergleich (freiwillig)“. */
const BILDVERGLEICH = !!process.env.E2E_BILDVERGLEICH;
/** Safaris Technik (WebKit): nur die mit `@safari` markierten Tests, als eigener Lauf (`npm run e2e:safari`).
 *  Playwrights WebKit ist neuer als Safari 16 – fehlende Funktionen des alten iPads prüft e2e/altes-safari.spec.ts. */
const WEBKIT = !!process.env.E2E_WEBKIT;

export default defineConfig({
  testDir: 'e2e',
  testIgnore: BILDVERGLEICH ? [] : ['**/visual.spec.ts', '**/readme-bilder.spec.ts'],
  grep: WEBKIT ? /@safari/ : undefined,
  globalSetup: './e2e/setup.ts',
  snapshotPathTemplate: `{testDir}/{testFileName}-snapshots/{arg}-${ENGINE}{ext}`,
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  // In GitHub zusätzlich ein Bericht, aus dem scripts/flaky.ts die erst im zweiten Anlauf bestandenen Tests meldet
  reporter: process.env.CI ? [['github'], ['json', { outputFile: 'playwright-ergebnis.json' }]] : 'list',
  use: {
    browserName: WEBKIT ? 'webkit' : 'chromium',
    // WebKit leitet Abrufe, die der Service Worker macht, nicht über page.route um ⇒ dort ohne Service Worker testen
    serviceWorkers: WEBKIT ? 'block' : 'allow',
    baseURL: `http://localhost:${E2E_PORT}`,
    locale: 'de-DE',
    timezoneId: E2E_ZONE,
    screenshot: 'only-on-failure',
    // Nur fuer Umgebungen mit vorinstalliertem Chromium (z. B. ohne Download-Zugang)
    launchOptions: process.env.E2E_CHROMIUM && !WEBKIT ? { executablePath: process.env.E2E_CHROMIUM } : {},
  },
});
