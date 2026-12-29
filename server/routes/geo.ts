// API: Karte im Termin – Ort nachschlagen und Kartenbilder (über den eigenen Server, siehe server/geo.ts).
import { Hono, type Context } from 'hono';
import { geocodable } from '../../shared/geo.ts';
import type { Env } from '../auth.ts';
import { geocode, tile } from '../geo.ts';
import { getDb } from '../store.ts';
import { f, query } from '../validate.ts';
import { bad } from './util.ts';
import { messageOf } from '../errorKind.ts';

/** Karte nicht erreichbar: Grund ins Protokoll (gesperrt von OpenStreetMap? Platte voll?), aber nur bei neuem Grund */
let lastWhy = '';
function unreachable(c: Context<Env>, what: string, e: unknown) {
  const why = `${what}: ${messageOf(e)}`;
  if (why !== lastWhy) console.warn('[karte]', why);
  lastWhy = why;
  return c.json({ error: 'Karte gerade nicht erreichbar' }, 502);
}

export const geoRoutes = new Hono<Env>()
  /** Ort → {lat, lon}; nicht gefunden oder Karte aus ⇒ {lat: null, lon: null} */
  .get('/geo', query({ q: f.string() }), async (c) => {
    const q = geocodable(c.req.valid('query').q);
    if (!q) return bad(c, 'Kein Ort');
    if (!getDb().settings.calendar.map) return c.json({ lat: null, lon: null });
    try {
      const p = await geocode(q, c.get('user').id);
      return c.json(p ?? { lat: null, lon: null });
    } catch (e) {
      return unreachable(c, 'Ort', e);
    }
  })
  .get('/geo/tile/:z/:x/:y', async (c) => {
    if (!getDb().settings.calendar.map) return c.json({ error: 'Karte ist aus' }, 404);
    const [z, x, y] = [Number(c.req.param('z')), Number(c.req.param('x')), Number(c.req.param('y'))];
    try {
      const t = await tile(z, x, y, c.get('user').id);
      if (!t) return bad(c, 'Ungültige Kachel');
      return c.body(new Uint8Array(t.data), 200, { 'Content-Type': t.type, 'Cache-Control': 'private, max-age=604800' });
    } catch (e) {
      return unreachable(c, 'Kachel', e);
    }
  });
