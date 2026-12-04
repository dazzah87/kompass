// App-Fabrik: Sicherheits-Header, Groessenlimits, Anmeldepflicht, alle API-Bereiche und die gebaute Oberflaeche (dist/).
import { existsSync } from 'node:fs';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { APP_VERSION } from '../shared/app.ts';
import { gitInfo } from './git.ts';
import { MAX_PHOTO_BYTES } from '../shared/image.ts';
import { authenticate, isHttps, type Env } from './auth.ts';
import { adminRoutes } from './routes/admin.ts';
import { authRoutes } from './routes/auth.ts';
import { calendarRoutes } from './routes/calendars.ts';
import { eventRoutes } from './routes/events.ts';
import { familyRoutes } from './routes/family.ts';
import { geoRoutes } from './routes/geo.ts';
import { photoRoutes } from './routes/photos.ts';
import { pushRoutes } from './routes/push.ts';
import { searchRoutes } from './routes/search.ts';
import { syncRoutes } from './routes/sync.ts';
import { syncEventRoutes } from './routes/syncEvents.ts';
import { streamRoutes } from './routes/stream.ts';
import { timetableRoutes } from './routes/timetables.ts';
import { testingRoutes } from './routes/testing.ts';
import { todoRoutes } from './routes/todos.ts';

const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data:",
  "connect-src 'self' https://api.open-meteo.com https://geocoding-api.open-meteo.com",
  "worker-src 'self'", "manifest-src 'self'", "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'",
].join('; ');

/** Groesste erlaubte Anfrage: Fotos bis 2 MB, alles andere ist kleines JSON. Schuetzt den Speicher. */
export const MAX_JSON_BYTES = 256 * 1024;
const tooLarge = bodyLimit({ maxSize: MAX_JSON_BYTES, onError: (c) => c.json({ error: 'Anfrage zu groß' }, 413) });
const photoLimit = bodyLimit({ maxSize: MAX_PHOTO_BYTES + 64 * 1024, onError: (c) => c.json({ error: 'Foto ist zu groß (max. 2 MB)' }, 413) });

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
    if (c.req.path.startsWith('/api/')) c.header('Cache-Control', 'no-store');
  });

  app.use('/api/*', (c, next) => (c.req.path.endsWith('/photo') ? photoLimit(c, next) : tooLarge(c, next)));

  // Zustand fuer Docker/Dienst-Pruefung (ohne Anmeldung, ohne Familiendaten)
  app.get('/api/health', (c) => c.json({ ok: true, version: APP_VERSION, ...GIT, startedAt: STARTED_AT }));

  // Alles unter /api ausser /api/auth/* und /api/health verlangt eine Anmeldung
  app.use('/api/*', (c, next) => (c.req.path.startsWith('/api/auth/') || c.req.path === '/api/health' ? next() : authenticate(c, next)));

  for (const r of [authRoutes, adminRoutes, familyRoutes, photoRoutes, pushRoutes, calendarRoutes, eventRoutes, syncRoutes, syncEventRoutes, timetableRoutes, todoRoutes, searchRoutes, geoRoutes, streamRoutes]) app.route('/api', r);
  // Nur Oberflächen-Tests: Datenstand zurücksetzen (gibt es im echten Betrieb nicht)
  if (process.env.KOMPASS_E2E === '1') app.route('/api', testingRoutes);
  app.all('/api/*', (c) => c.json({ error: 'nicht gefunden' }, 404));

  if (serveWeb) {
    app.use('*', serveStatic({ root: './dist' }));
    app.get('*', serveStatic({ path: './dist/index.html' }));
  }
  return app;
}
