// API: Bereich „Home“ – Sonos steuern, Hausgeräte (Home Connect), Senderlogos, Verbinden/Trennen.
// Nur, wenn „Home“ eingeschaltet ist (sonst 404). Musik steuern dürfen alle Logins (auch das Wand-iPad), verbinden nur Eltern.
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { isHomeProvider, stationById, type HomeLinkStatus, type HomeProvider, type HomeStatus } from '../../shared/home.ts';
import type { Env } from '../auth.ts';
import { notify } from '../bus.ts';
import { appliances, ensureHomeConnect, forgetHomeConnect, homeConnectError } from '../home/homeConnect.ts';
import { linkOf, setLink } from '../home/links.ts';
import { stationLogo } from '../home/logos.ts';
import { HomeError, finish, isConfigured, startUrl } from '../home/oauth.ts';
import { forgetSonos, isKnownRoom, sonosCommand, sonosError, sonosView, type SonosCommand } from '../home/sonos.ts';
import { getDb, save } from '../store.ts';
import { f, json, query } from '../validate.ts';
import { origin } from './sync.ts';
import { bad, manage, notFound, ok } from './util.ts';

const homeOn: MiddlewareHandler<Env> = async (c, next) => (getDb().settings.features.home ? next() : notFound(c));
const status = (p: HomeProvider, error: string | null): HomeLinkStatus => ({ configured: isConfigured(p), connected: !!linkOf(p), error });
/** Fehler eines Dienstes ⇒ verständliche Antwort (nie Zugangsdaten) */
const fail = (c: Context, e: unknown) => {
  const he = e instanceof HomeError ? e : new HomeError('Dienst gerade nicht erreichbar');
  if (!(e instanceof HomeError)) console.warn('[home]', (e as Error).message);
  return c.json({ error: he.message, reconnect: he.reconnect }, ([400, 401, 404, 409, 429].includes(he.status) ? he.status : 502) as 400);
};
const back = (c: Context, msg: string) => c.redirect(`/#/settings?home=${encodeURIComponent(msg)}`);

export const homeRoutes = new Hono<Env>()
  .get('/home/status', homeOn, (c) => {
    ensureHomeConnect();
    return c.json({ sonos: status('sonos', linkOf('sonos') ? sonosError() : null), homeConnect: status('homeconnect', homeConnectError()) } satisfies HomeStatus);
  })
  .get('/home/oauth/:provider/start', manage, homeOn, (c) => {
    const p = c.req.param('provider');
    if (!isHomeProvider(p) || !isConfigured(p)) return back(c, 'Dienst ist auf dem Server nicht eingerichtet (siehe docs/HOME.md)');
    return c.redirect(startUrl(p, origin(c), c.get('session').id));
  })
  .get('/home/oauth/:provider/callback', manage, homeOn, query({ code: f.string(), state: f.string(), error: f.string() }), async (c) => {
    const q = c.req.valid('query');
    const p = c.req.param('provider');
    if (!isHomeProvider(p)) return back(c, 'Unbekannter Dienst');
    if (q.error) return back(c, 'Verbindung abgebrochen');
    try {
      const secret = await finish(p, q.code ?? '', q.state ?? '', c.get('session').id);
      setLink(p, { secret, connectedAt: new Date().toISOString(), householdId: null });
      save();
      if (p === 'sonos') forgetSonos();
      else { forgetHomeConnect(); ensureHomeConnect(); }
      notify('home');
      return back(c, 'ok');
    } catch (e) {
      return back(c, e instanceof HomeError ? e.message : 'Verbindung fehlgeschlagen');
    }
  })
  .delete('/home/oauth/:provider', manage, (c) => {
    const p = c.req.param('provider');
    if (!isHomeProvider(p)) return notFound(c);
    setLink(p, null);
    if (p === 'sonos') forgetSonos(); else forgetHomeConnect();
    save();
    notify('home');
    return ok(c);
  })
  .get('/home/sonos', homeOn, async (c) => {
    if (!linkOf('sonos')) return c.json({ rooms: [], error: null });
    try { return c.json(await sonosView()); } catch (e) { return fail(c, e); }
  })
  /** Befehl an einen Raum: play, pause (= Stopp), next (nächster Titel), volume (0–100), station (Sender starten) */
  .post('/home/sonos/:roomId', homeOn, json({ action: f.string(), volume: f.number(), station: f.string() }), async (c) => {
    const id = c.req.param('roomId');
    const b = c.req.valid('json');
    if (!isKnownRoom(id)) return notFound(c);
    let cmd: SonosCommand;
    if (b.action === 'play' || b.action === 'pause' || b.action === 'next') cmd = { action: b.action };
    else if (b.action === 'volume' && b.volume !== undefined) cmd = { action: 'volume', volume: b.volume };
    else if (b.action === 'station' && stationById(b.station)) cmd = { action: 'station', station: stationById(b.station)! };
    else return bad(c, 'Unbekannter Befehl');
    try { await sonosCommand(id, cmd); } catch (e) { return fail(c, e); }
    notify('home');
    return ok(c);
  })
  .get('/home/appliances', homeOn, (c) => {
    ensureHomeConnect();
    return c.json({ now: Date.now(), items: appliances() }); // `now`: die App rechnet `at` auf ihre eigene Uhr um
  })
  .get('/home/logo/:id', homeOn, async (c) => {
    const s = stationById(c.req.param('id'));
    const logo = s ? await stationLogo(s) : null;
    if (!logo) return notFound(c);
    return c.body(new Uint8Array(logo.data), 200, { 'Content-Type': logo.type, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' });
  });
