import { existsSync, readFileSync } from 'node:fs';
import { serve } from '@hono/node-server';

// .env lesen, bevor andere Module Umgebungsvariablen auswerten (ohne Zusatzpaket)
if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split('\n')) {
    const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
}

const { initStore, flush } = await import('./store.js');
const { setupCode, setupRequired } = await import('./auth.js');
const { createApp } = await import('./app.js');
const { APP_NAME, APP_VERSION } = await import('../shared/app.js');

initStore();
const app = createApp();
const { startPolling } = await import('./sync/service.js');
startPolling();
const port = Number(process.env.PORT ?? 8787);

const server = serve({ fetch: app.fetch, port, hostname: process.env.HOST ?? '0.0.0.0' }, (i) => {
  console.log(`${APP_NAME} ${APP_VERSION} läuft auf http://localhost:${i.port}`);
  if (setupRequired()) console.log(`\n  ► Ersteinrichtung – Einrichtungscode: ${setupCode}\n`);
});

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => { flush(); server.close(); process.exit(0); });
}
