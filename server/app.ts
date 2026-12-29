// App-Fabrik: Sicherheits-Header, Groessenlimits, Anmeldepflicht, alle API-Bereiche und die gebaute Oberflaeche (dist/).
import { existsSync } from 'node:fs';
import { compress } from 'hono/compress';
import { serveStatic } from '@hono/node-server/serve-static';
import { staticCacheControl } from './cacheHeaders.ts';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';
import { APP_VERSION } from '../shared/app.ts';
import { gitInfo } from './git.ts';
import { MAX_PHOTO_BYTES } from '../shared/image.ts';
import { authenticate, isHttps, resolve, type Env } from './auth.ts';
import { apiRoutes } from './routes/index.ts';
import { InvalidInput } from './validate.ts';
import { testingRoutes } from './routes/testing.ts';
import { saveStatus } from './store.ts';
import { lastCheckOk } from './push/round.ts';

// img-src blob:: Foto-Vorschau beim Zuschneiden (lokale blob:-Adresse, nur aus eigenem Skript erzeugbar)
// media-src https:: Radio im Browser („Home“) – die Sender-Streams leiten auf wechselnde Server weiter, daher kein fester Host
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' https:",
  "connect-src 'self' https://api.open-meteo.com https://geocoding-api.open-meteo.com",
  "worker-src 'self'",
  "manifest-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

/** Groesste erlaubte Anfrage: Fotos bis 2 MB, alles andere ist kleines JSON. Schuetzt den Speicher. */
export const MAX_JSON_BYTES = 256 * 1024;
const tooLarge = bodyLimit({ maxSize: MAX_JSON_BYTES, onError: (c) => c.json({ error: 'Anfrage zu groß' }, 413) });
/** Einzige Route mit großem Inhalt: PUT /api/members/:id/photo */
/** Rohe Bilddaten (Personenfoto, Familienfoto) dürfen größer sein als JSON – bis 2 MB */
export const isPhotoUpload = (method: string, path: string) =>
  (method === 'PUT' && /^\/api\/members\/[^/]+\/photo$/.test(path)) || (method === 'POST' && path === '/api/album');
const photoLimit = bodyLimit({
  maxSize: MAX_PHOTO_BYTES + 64 * 1024,
  onError: (c) => c.json({ error: 'Foto ist zu groß (max. 2 MB)' }, 413),
});

/** Startzeit des Servers (zeigt nach einem Update, dass wirklich neu gestartet wurde) */
const STARTED_AT = new Date().toISOString();
/** Git-Stand beim Start – zeigt in den Einstellungen, ob nach einem Update wirklich der neue Code laeuft */
const GIT = gitInfo();

/** Baut die komplette App. `initStore()` muss vorher gelaufen sein. Tests nutzen `app.request(...)`. */
export function createApp({ serveWeb = existsSync('dist') } = {}) {
  const app = new Hono<Env>();

  app.use('*', async (c, next) => {
    await next();
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'no-referrer');
    c.header('X-Frame-Options', 'DENY');
    c.header('Cross-Origin-Opener-Policy', 'same-origin');
    c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    c.header('Content-Security-Policy', CSP);
    c.header('Cross-Origin-Resource-Policy', 'same-origin');
    if (isHttps(c)) c.header('Strict-Transport-Security', 'max-age=31536000');
    // API nie zwischenspeichern – außer eine Route erlaubt es ausdrücklich (Bilder mit fester Kennung, Cover, Logos);
    // Oberfläche: siehe cacheHeaders.ts
    if (!c.req.path.startsWith('/api/')) c.header('Cache-Control', staticCacheControl(c.req.path));
    else if (!c.res.headers.has('Cache-Control')) c.header('Cache-Control', 'no-store');
  });

  // Größere Grenze nur für das Foto-Hochladen – und erst NACH der Anmeldung (sonst hielte jeder Fremde 2 MB im Speicher)
  app.use('/api/*', (c, next) => (isPhotoUpload(c.req.method, c.req.path) ? next() : tooLarge(c, next)));

  // Zustand fuer die Dienst-Pruefung (ohne Anmeldung, ohne Familiendaten)
  // Version und Git-Stand nur für Angemeldete (verrät sonst Fremden, welcher Stand läuft)
  // ok = Daten lassen sich speichern; sonst 503, damit die Dienst-Prüfung „krank“ sehen statt still Daten zu verlieren
  app.get('/api/health', (c) => {
    const ok = saveStatus() === null;
    // remindersAt: zuletzt ganz durchgelaufene Erinnerungsprüfung (null = seit dem Start noch keine) – steht sie, fällt das auch von außen auf
    const base = { ok, startedAt: STARTED_AT, remindersAt: lastCheckOk() };
    return c.json(resolve(c) ? { ...base, version: APP_VERSION, ...GIT } : base, ok ? 200 : 503);
  });

  // Alles unter /api ausser /api/auth/* und /api/health verlangt eine Anmeldung
  app.use('/api/*', (c, next) => (c.req.path.startsWith('/api/auth/') || c.req.path === '/api/health' ? next() : authenticate(c, next)));

  app.use('/api/*', (c, next) => (isPhotoUpload(c.req.method, c.req.path) ? photoLimit(c, next) : next()));
  app.route('/api', apiRoutes);
  // Nur Oberflächen-Tests: Datenstand zurücksetzen (gibt es im echten Betrieb nicht)
  if (process.env.KOMPASS_E2E === '1') app.route('/api', testingRoutes);
  app.all('/api/*', (c) => c.json({ error: 'nicht gefunden' }, 404));
  // Fehler immer im gewohnten Format {error} – z. B. kaputtes JSON (400) statt Klartext; Unerwartetes nur ins Protokoll
  app.onError((err, c) => {
    if (err instanceof InvalidInput) {
      console.warn(`[eingabe] ${c.req.method} ${JSON.stringify(c.req.path)}: ${err.message}`); // meist ein Fehler in der App – im Protokoll sichtbar; Pfad in Anführungszeichen (kein Zeilenumbruch aus der Adresse)
      return c.json({ error: err.message }, 400);
    }
    if (err instanceof HTTPException)
      return c.json({ error: err.status === 400 ? 'Ungültige Anfrage (kein gültiges JSON)' : err.message }, err.status);
    console.error(err);
    return c.json({ error: 'Interner Fehler' }, 500);
  });

  if (serveWeb) {
    // gepackt verschicken (rund ein Drittel der Größe) – nur feste Dateien, nie Antworten mit Familiendaten oder die Live-Verbindung
    app.use('/assets/*', compress());
    app.use('*', serveStatic({ root: './dist' }));
    app.get('*', serveStatic({ path: './dist/index.html' }));
  }
  return app;
}
