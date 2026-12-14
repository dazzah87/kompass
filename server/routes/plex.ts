// API: HomeKit-Karte „Plexamp“ – eigenen Plex-Server verbinden (Eltern) und anzeigen, was dort gerade läuft (alle, nur mit
// eingeschaltetem HomeKit). Der Schlüssel geht nie an die App zurück; Fehler nur als kurzer Text.
import { Hono } from 'hono';
import { normalizePlexUrl, type PlexStatus } from '../../shared/plex.ts';
import type { Env } from '../auth.ts';
import { PlexError, fetchSessions, plexCover, plexHome, resetPlex } from '../plex/api.ts';
import { getDb, nowIso, save } from '../store.ts';
import { f, json } from '../validate.ts';
import { homeOn } from './home.ts';
import { bad, manage, notFound } from './util.ts';

const status = (): PlexStatus => ({ connected: !!getDb().plex, url: getDb().plex?.url ?? null });

export const plexRoutes = new Hono<Env>()
  .get('/plex', manage, (c) => c.json(status()))

  /** Verbinden: Adresse und Schlüssel erst beim Plex-Server prüfen, dann (verschlüsselt) speichern */
  .post('/plex/connect', manage, json({ url: f.string(), token: f.string() }), async (c) => {
    const { url: raw = '', token: rawToken = '' } = c.req.valid('json');
    const url = normalizePlexUrl(raw);
    const token = rawToken.trim();
    if (!url) return bad(c, 'Bitte die Adresse des Plex-Servers angeben, z. B. http://127.0.0.1:32400');
    if (!/^[\w-]{8,100}$/.test(token)) return bad(c, 'Bitte den Plex-Schlüssel (X-Plex-Token) angeben');
    const link = { url, secret: { accessToken: token }, connectedAt: nowIso() };
    try { await fetchSessions(link); } catch (e) {
      return bad(c, e instanceof PlexError ? e.message : 'Plex-Server nicht erreichbar');
    }
    getDb().plex = link;
    resetPlex();
    save('settings');
    return c.json(status());
  })

  .delete('/plex', manage, (c) => {
    getDb().plex = null;
    resetPlex();
    save('settings');
    return c.json(status());
  })

  .get('/home/plex', homeOn, async (c) => {
    c.header('Cache-Control', 'no-store');
    return c.json(await plexHome());
  })
  .get('/home/plex/cover/:key', homeOn, async (c) => {
    const key = c.req.param('key');
    const img = /^[\w-]{1,40}$/.test(key) ? await plexCover(key) : null;
    if (!img) return notFound(c);
    return c.body(new Uint8Array(img.data), 200, { 'Content-Type': img.type, 'Cache-Control': 'private, max-age=600', 'X-Content-Type-Options': 'nosniff' });
  });
