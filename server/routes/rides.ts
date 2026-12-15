// API: „Wer fährt, wer holt ab?“ – freiwillig je Termin, gilt nur in Kompass (ändert nichts im Online-Kalender).
import { Hono } from 'hono';
import type { Env } from '../auth.ts';
import { RIDE_KEEP_DAYS, withRide } from '../../shared/rides.ts';
import { isKid } from '../people.ts';
import { getDb, save } from '../store.ts';
import { f, json } from '../validate.ts';
import { bad, ok, str, wallPin } from './util.ts';

// Kennung wie in GET /events: kurz, ohne Steuerzeichen
// eslint-disable-next-line no-control-regex
const SAFE_ID = /^[^\u0000-\u001f\u007f]{1,300}$/;

const DAY = 86_400_000;
/** So weit im Voraus lässt sich eintragen (wie der längste Kalender-Zeitraum) */
const MAX_AHEAD_DAYS = 400;

/** Gehört die Kennung zu einem bekannten Termin? Eigener Termin (ev-…, bei Serien ev-…:Beginn),
 *  verbundenes Konto (Konto:Termin) oder eingeschalteter Kalender-Link (Link:UID:Beginn).
 *  Ergebnis: Ende des Termins – bei eigenen Terminen vom Server berechnet (nicht aus der Anfrage), sonst `sent`; null = unbekannt */
function known(id: string, sent: string): string | null {
  const db = getDb();
  const cut = id.indexOf(':');
  const owner = cut < 0 ? id : id.slice(0, cut);
  // Eigener Termin: einzeln genau die Kennung, bei Serien Kennung:Beginn (gültige Zeit)
  const own = db.events.find((e) => e.id === owner);
  if (own) {
    if (cut < 0) return own.repeat === 'none' ? own.end : null;
    const start = Date.parse(id.slice(cut + 1));
    if (own.repeat === 'none' || Number.isNaN(start)) return null;
    return new Date(start + Math.max(0, Date.parse(own.end) - Date.parse(own.start) || 0)).toISOString();
  }
  if (cut <= 0 || cut === id.length - 1) return null;
  const source = db.accounts.some((a) => a.id === owner) || db.calendars.some((k) => k.id === owner && k.enabled && k.provider !== 'demo');
  return source ? sent : null;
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
    const id = b.id;
    const end = typeof id === 'string' && SAFE_ID.test(id) ? known(id, str(b.end, 40)) : null;
    if (id === undefined || end === null) return bad(c, 'Termin nicht gefunden');
    const to = driver(b.to);
    const from = driver(b.from);
    if (to === null || from === null) return bad(c, 'Person ungültig');
    // Ende nur in der Nähe von heute: ein Ende weit in der Zukunft würde nie aufgeräumt und verdrängte echte Einträge
    const t = Date.parse(end);
    if (Number.isNaN(t) || t < Date.now() - RIDE_KEEP_DAYS * DAY || t > Date.now() + MAX_AHEAD_DAYS * DAY) return bad(c, 'Ende ungültig');
    const db = getDb();
    db.eventRides = withRide(db.eventRides, id, { to, from }, end, new Date());
    save('events');
    return ok(c);
  });
