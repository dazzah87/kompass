// API: „Wer fährt, wer holt ab?“ – freiwillig je Termin, gilt nur in Kompass (ändert nichts im Online-Kalender).
import { Hono } from 'hono';
import type { Env } from '../auth.ts';
import { withRide } from '../../shared/rides.ts';
import { isKid } from '../people.ts';
import { getDb, save } from '../store.ts';
import { f, json } from '../validate.ts';
import { bad, ok, str, wallPin } from './util.ts';

// Kennung wie in GET /events: kurz, ohne Steuerzeichen
// eslint-disable-next-line no-control-regex
const SAFE_ID = /^[^\u0000-\u001f\u007f]{1,300}$/;

/** Gehört die Kennung zu einem bekannten Termin? Eigener Termin (ev-…, bei Serien ev-…:Beginn),
 *  verbundenes Konto (Konto:Termin) oder eingeschalteter Kalender-Link (Link:UID:Beginn) */
function known(id: string): boolean {
  const db = getDb();
  const cut = id.indexOf(':');
  const owner = cut < 0 ? id : id.slice(0, cut);
  // Eigener Termin: einzeln genau die Kennung, bei Serien Kennung:Beginn (gültige Zeit)
  const own = db.events.find((e) => e.id === owner);
  if (own) return cut < 0 ? own.repeat === 'none' : own.repeat !== 'none' && !Number.isNaN(Date.parse(id.slice(cut + 1)));
  if (cut <= 0 || cut === id.length - 1) return false;
  return db.accounts.some((a) => a.id === owner) || db.calendars.some((k) => k.id === owner && k.enabled && k.provider !== 'demo');
}

/** Fahrer: bekannte Person, kein Kind; leer = niemand eingetragen */
const driver = (v: string | undefined): string | null | undefined => {
  if (!v) return undefined;
  const m = getDb().members.find((x) => x.id === v);
  return m && !isKid(m) ? v : null;
};

export const rideRoutes = new Hono<Env>()
  // Wie „Für wen?“: Wand-iPad nur mit Eltern-PIN. to = bringt hin, from = holt ab; beide leer ⇒ Eintrag weg
  .put('/events/rides', wallPin, json({ id: f.string(), to: f.string(), from: f.string(), end: f.string() }), (c) => {
    const b = c.req.valid('json');
    if (typeof b.id !== 'string' || !SAFE_ID.test(b.id) || !known(b.id)) return bad(c, 'Termin nicht gefunden');
    const to = driver(b.to);
    const from = driver(b.from);
    if (to === null || from === null) return bad(c, 'Person ungültig');
    const end = str(b.end, 40);
    // Ende nur im Abgleich-Zeitraum: ein Ende weit in der Zukunft würde nie aufgeräumt
    const t = Date.parse(end);
    if (Number.isNaN(t) || Math.abs(t - Date.now()) > 2 * 365 * 86_400_000) return bad(c, 'Ende ungültig');
    const db = getDb();
    db.eventRides = withRide(db.eventRides, b.id, { to, from }, end, new Date());
    save('events');
    return ok(c);
  });
