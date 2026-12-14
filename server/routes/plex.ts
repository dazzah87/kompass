// API: Plex-Musik im Bereich „Musik“ – eigenen Plex-Server verbinden (Eltern) und Musik auswählen und abspielen (alle, nur mit
// eingeschaltetem Musik). Der Schlüssel geht nie an die App; Fehler nur als kurzer Text.
import { Hono, type Context } from 'hono';
import { isPlexKind, normalizePlexUrl, type PlexStatus } from '../../shared/plex.ts';
import type { Env } from '../auth.ts';
import { PlexError } from '../plex/client.ts';
import { cover, findSection, open, plexLink, resetPlex, search } from '../plex/library.ts';
import { browseCached, forgetLists, warmSoon } from '../plex/warm.ts';
import { isStableKey } from '../plex/coverStore.ts';
import { streamTrack } from '../plex/stream.ts';
import { getDb, nowIso, save } from '../store.ts';
import { f, json, query } from '../validate.ts';
import { homeOn } from './home.ts';
import { bad, manage, notFound } from './util.ts';

/** Enthält der Cover-Schlüssel Plex' Änderungszeit des Bildes, dürfen Geräte es ein Jahr behalten, ohne nachzufragen */
const coverCache = (key: string) => (isStableKey(key) ? 'private, max-age=31536000, immutable' : 'private, max-age=86400');

const status = (): PlexStatus => ({ connected: !!getDb().plex, url: getDb().plex?.url ?? null });
/** Fehler von Plex ⇒ 502 mit Text (nie 401: das hieße für die App „Kompass-Anmeldung abgelaufen“) */
const fail = (c: Context, e: unknown) => {
  if (!(e instanceof PlexError)) console.warn('[plex]', (e as Error).message);
  return c.json({ error: e instanceof PlexError ? e.message : 'Plex-Server nicht erreichbar' }, 502);
};

export const plexRoutes = new Hono<Env>()
  .get('/plex', manage, (c) => c.json(status()))

  /** Verbinden: Adresse und Schlüssel erst beim Plex-Server prüfen (Musikbibliothek da?), dann verschlüsselt speichern */
  .post('/plex/connect', manage, json({ url: f.string(), token: f.string() }), async (c) => {
    const { url: raw = '', token: rawToken = '' } = c.req.valid('json');
    const url = normalizePlexUrl(raw);
    const token = rawToken.trim();
    if (!url) return bad(c, 'Bitte die Adresse des Plex-Servers angeben, z. B. http://127.0.0.1:32400');
    if (!/^[\w-]{8,100}$/.test(token)) return bad(c, 'Bitte den Plex-Schlüssel (X-Plex-Token) angeben');
    const link = { url, secret: { accessToken: token }, connectedAt: nowIso() };
    try {
      await findSection(link);
    } catch (e) {
      return bad(c, e instanceof PlexError ? e.message : 'Plex-Server nicht erreichbar');
    }
    resetPlex(getDb().plex?.url === url);
    forgetLists();
    getDb().plex = link;
    save('settings');
    warmSoon();
    return c.json(status());
  })

  .delete('/plex', manage, (c) => {
    getDb().plex = null;
    resetPlex();
    forgetLists();
    save('settings');
    return c.json(status());
  })

  .get('/home/plex', homeOn, (c) => c.json({ configured: !!getDb().plex }))
  .get('/home/plex/browse/:kind', homeOn, query({ sort: f.oneOf(['new', 'title'] as const) }), async (c) => {
    const kind = c.req.param('kind');
    if (!isPlexKind(kind)) return notFound(c);
    try {
      return c.json({ items: await browseCached(kind, c.req.valid('query').sort ?? 'title') });
    } catch (e) {
      return fail(c, e);
    }
  })
  .get('/home/plex/open/:kind/:id', homeOn, async (c) => {
    const kind = c.req.param('kind');
    if (!isPlexKind(kind)) return notFound(c);
    try {
      return c.json(await open(kind, c.req.param('id')));
    } catch (e) {
      return fail(c, e);
    }
  })
  .get('/home/plex/search', homeOn, query({ q: f.string() }), async (c) => {
    const q = (c.req.valid('query').q ?? '').replace(/\s+/g, ' ').trim().slice(0, 100);
    if (q.length < 2) return c.json({ items: [], tracks: [] });
    try {
      return c.json(await search(q));
    } catch (e) {
      return fail(c, e);
    }
  })
  .get('/home/plex/cover/:key', homeOn, async (c) => {
    const key = c.req.param('key');
    const img = /^[\w-]{1,40}$/.test(key) ? await cover(key) : null;
    if (!img) return notFound(c);
    return c.body(new Uint8Array(img.data), 200, {
      'Content-Type': img.type,
      'Cache-Control': coverCache(key),
      'X-Content-Type-Options': 'nosniff',
    });
  })
  .get('/home/plex/stream/:id', homeOn, async (c) => {
    try {
      const res = await streamTrack(plexLink(), c.req.param('id'), c.req.header('range'), c.req.raw.signal);
      return res ?? notFound(c);
    } catch (e) {
      return fail(c, e);
    }
  });
