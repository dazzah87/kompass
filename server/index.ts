// Startpunkt: .env laden, Datenbank oeffnen, Sync starten, HTTP-Server auf PORT. Laeuft direkt mit Node (natives TypeScript).
import { existsSync } from 'node:fs';
import { serve } from '@hono/node-server';

// .env lesen, bevor andere Module Umgebungsvariablen auswerten. Eingebaut in Node:
// versteht Anfuehrungszeichen und Kommentare; bereits gesetzte Variablen haben Vorrang.
if (existsSync('.env')) process.loadEnvFile('.env');

// Zeitzone zuerst festlegen (TZ aus .env, sonst Europe/Berlin): alles danach rechnet in derselben Ortszeit
await import('./config.ts');

const { stampConsole } = await import('./logTime.ts');
stampConsole(console);

// Ab hier landet jeder Absturz mit Uhrzeit im Protokoll – auch beim Start (z. B. defekte db.json),
// den Node sonst ohne Zeit direkt ausgibt. Vorher speichern, dann mit Fehlercode enden (launchd startet neu).
let closeServer = () => {};
let stop: (code: number) => void = (code) => process.exit(code);
process.on('uncaughtException', (e) => {
  console.error('Unerwarteter Fehler:', e);
  stop(1);
});

const { initStore, flush } = await import('./store.ts');
const { stopListening } = await import('./addons/news/listen.ts');
const { stopSense } = await import('./addons/news/sense.ts');
// Beim Beenden speichern; klappt das nicht (z. B. Platte voll), laut melden statt still mit „ok“ zu enden
stop = (code) => {
  const saved = flush();
  if (!saved) console.error('Beim Beenden konnte db.json nicht gespeichert werden – Änderungen seit dem letzten Speichern fehlen.');
  closeServer();
  stopListening();
  stopSense();
  process.exit(saved ? code : 1);
};
const { setupCode, setupRequired } = await import('./auth.ts');
const { createApp } = await import('./app.ts');
const { APP_NAME, APP_VERSION } = await import('../shared/app.ts');

// Nur ein Kompass je Datenordner (server/dataLock.ts) – vor dem Öffnen, denn schon initStore speichert
const { lockDataDir } = await import('./dataLock.ts');
const unlock = lockDataDir(process.env.DATA_DIR ?? './data');
process.on('exit', unlock);
initStore();
// Vergleichs-Hash für unbekannte Benutzer gleich vorrechnen (sonst dauert der erste Fehlversuch doppelt so lange)
void (await import('./passwords.ts')).dummyHash();
const app = createApp();
const { startPolling } = await import('./sync/service.ts');
startPolling();
const { startReminders } = await import('./push/service.ts');
startReminders();
const { startCookidoo } = await import('./addons/cookidoo/service.ts');
startCookidoo(); // Einkaufsliste ⇄ Cookidoo, wenn verbunden
const { startPlexWarm } = await import('./addons/music/plex/warm.ts');
startPlexWarm(); // Plex-Listen und erste Cover bereithalten, damit „Musik“ schnell öffnet
const port = Number(process.env.PORT ?? 8787);

const server = serve({ fetch: app.fetch, port, hostname: process.env.HOST || '127.0.0.1' }, (i) => {
  console.log(`${APP_NAME} ${APP_VERSION} läuft auf http://localhost:${i.port}`);
  if (setupRequired()) console.log(`\n  ► Ersteinrichtung – Einrichtungscode: ${setupCode}\n`);
});
// Eine Anfrage darf höchstens 2 Min. dauern (Standard 5 Min.): halb gesendete Anfragen belegen sonst lange Speicher
(server as { requestTimeout?: number }).requestTimeout = 120_000;
closeServer = () => {
  server.close();
};

for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => stop(0));
