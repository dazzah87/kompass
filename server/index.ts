// Startpunkt: .env laden, Datenbank oeffnen, Sync starten, HTTP-Server auf PORT. Laeuft direkt mit Node (natives TypeScript).
import { existsSync } from 'node:fs';
import { serve } from '@hono/node-server';

// .env lesen, bevor andere Module Umgebungsvariablen auswerten. Eingebaut in Node:
// versteht Anfuehrungszeichen und Kommentare; bereits gesetzte Variablen haben Vorrang.
if (existsSync('.env')) process.loadEnvFile('.env');

const { initStore, flush } = await import('./store.ts');
const { setupCode, setupRequired } = await import('./auth.ts');
const { createApp } = await import('./app.ts');
const { APP_NAME, APP_VERSION } = await import('../shared/app.ts');

initStore();
const app = createApp();
const { startPolling } = await import('./sync/service.ts');
startPolling();
const { startReminders } = await import('./push/service.ts');
startReminders();
const port = Number(process.env.PORT ?? 8787);

const server = serve({ fetch: app.fetch, port, hostname: process.env.HOST ?? '0.0.0.0' }, (i) => {
  console.log(`${APP_NAME} ${APP_VERSION} läuft auf http://localhost:${i.port}`);
  if (setupRequired()) console.log(`\n  ► Ersteinrichtung – Einrichtungscode: ${setupCode}\n`);
});

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => { flush(); server.close(); process.exit(0); });
}
