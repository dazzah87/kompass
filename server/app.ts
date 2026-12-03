import { existsSync } from 'node:fs';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { authenticate, type Env } from './auth.js';
import { adminRoutes } from './routes/admin.js';
import { authRoutes } from './routes/auth.js';
import { calendarRoutes } from './routes/calendars.js';
import { eventRoutes } from './routes/events.js';
import { familyRoutes } from './routes/family.js';
import { photoRoutes } from './routes/photos.js';
import { searchRoutes } from './routes/search.js';
import { syncRoutes } from './routes/sync.js';
import { syncEventRoutes } from './routes/syncEvents.js';
import { streamRoutes } from './routes/stream.js';
import { timetableRoutes } from './routes/timetables.js';
import { todoRoutes } from './routes/todos.js';

const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data:",
  "connect-src 'self' https://api.open-meteo.com https://geocoding-api.open-meteo.com",
  "worker-src 'self'", "manifest-src 'self'", "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'",
].join('; ');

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
    if (c.req.path.startsWith('/api/')) c.header('Cache-Control', 'no-store');
  });

  // Alles unter /api ausser /api/auth/* verlangt eine Anmeldung
  app.use('/api/*', (c, next) => (c.req.path.startsWith('/api/auth/') ? next() : authenticate(c, next)));

  for (const r of [authRoutes, adminRoutes, familyRoutes, photoRoutes, calendarRoutes, eventRoutes, syncRoutes, syncEventRoutes, timetableRoutes, todoRoutes, searchRoutes, streamRoutes]) app.route('/api', r);
  app.all('/api/*', (c) => c.json({ error: 'not found' }, 404));

  if (serveWeb) {
    app.use('*', serveStatic({ root: './dist' }));
    app.get('*', serveStatic({ path: './dist/index.html' }));
  }
  return app;
}
