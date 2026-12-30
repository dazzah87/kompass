// API: eigene Termine und Serien (anlegen, aendern, einzelne Termine auslassen, loeschen).
import { isDeepStrictEqual } from 'node:util';
import { Hono } from 'hono';
import { isDateKey } from '../../shared/dates.ts';
import { MAX_EVENTS, MAX_WALL_EVENTS, type EventInput, type LocalEvent } from '../../shared/types.ts';
import { EVENT_CHANGED, type EventPatch } from '../../shared/api-types.ts';
import { joinVacation, vacationToJoin } from '../../shared/vacationJoin.ts';
import type { Env } from '../auth.ts';
import { getEvents } from '../calendar.ts';
import { parseEvent } from '../events.ts';
import { getDb, nowIso, save } from '../store.ts';
import { idFor } from '../writeId.ts';
import { ridesWithoutEvent } from '../../shared/rides.ts';
import { f, json, query, whole } from '../validate.ts';
import { bad, notFound, ok, wallCreate, wallPin } from './util.ts';
import { lockedWall, parentUse, pinRequired } from '../elevation.ts';
import { today } from '../config.ts';

const find = (id: string) => getDb().events.find((e) => e.id === id);

/** Längster abfragbarer Zeitraum in Tagen */
const MAX_RANGE_DAYS = 400;

/** Termine lesen (alle Quellen) und eigene Termine/Serien bearbeiten. Lesen alle; am Wand-iPad Anlegen nur, wenn Kinder dürfen,
 *  Ändern/Löschen nur im Eltern-Modus. Ausführliche Prüfung eines Termins: parseEvent (server/events.ts) */
export const eventRoutes = new Hono<Env>()
  .get('/events', query({ from: f.string(), to: f.string() }), async (c) => {
    const q = c.req.valid('query');
    const from = new Date(q.from ?? '');
    const to = new Date(q.to ?? '');
    // höchstens gut 13 Monate (Urlaubsansicht zeigt ein Jahr) – schützt vor Riesen-Abfragen
    if (Number.isNaN(+from) || Number.isNaN(+to) || to < from || +to - +from > MAX_RANGE_DAYS * 86400_000)
      return bad(c, 'from/to ungültig');
    return c.json(await getEvents(from, to), 200);
  })

  .post('/events', wallCreate, whole<EventInput & { writeId?: string }>(), (c) => {
    const { writeId, ...input } = c.req.valid('json');
    const id = `ev-${idFor(writeId, c.get('user').id)}`;
    const sent = find(id);
    const r = parseEvent(input, sent);
    if (!r.ok) return bad(c, r.error);
    if (sent) {
      // Schon angekommen, nur die Antwort ging verloren: auf den Stand dieses Formulars bringen (wie bei Google)
      // Feld für Feld: aus db.json gelesen fehlen leere Felder, in r.v stehen sie als undefined
      const same = Object.entries(r.v).every(([k, v]) => isDeepStrictEqual(sent[k as keyof LocalEvent], v));
      if (same) return c.json(sent, 200);
      if (lockedWall(c.get('user'), c.get('session'))) return pinRequired(c); // das wäre ein Ändern
      parentUse(c);
      Object.assign(sent, r.v, { updatedAt: nowIso() });
      save('events');
      return c.json(sent, 200);
    }
    const db = getDb();
    const kidsOnWall = lockedWall(c.get('user'), c.get('session'));
    if (db.events.length >= MAX_EVENTS) return bad(c, `Höchstens ${MAX_EVENTS} eigene Termine`);
    // Nur anstehende zählen: Vergangenes vom Wand-iPad (auch im Eltern-Modus angelegt) sperrt die Kinder nicht dauerhaft
    const day = today();
    const upcoming = (e: LocalEvent) => e.end.slice(0, 10) >= day || (e.repeat !== 'none' && (!e.repeatUntil || e.repeatUntil >= day));
    if (kidsOnWall && db.events.filter((e) => e.createdBy === c.get('user').id && upcoming(e)).length >= MAX_WALL_EVENTS)
      return bad(c, 'Zu viele Termine vom Wand-iPad – bitte Eltern fragen');
    // Urlaub über dieselben Tage wie ein schon eingetragener ⇒ „Urlaub gemeinsam“ statt zwei Einträgen.
    // Nicht ohne Eltern-PIN am Wand-iPad: das wäre ein Ändern des vorhandenen Termins.
    const same = kidsOnWall ? undefined : vacationToJoin(db.events, r.v);
    if (same) {
      Object.assign(same, joinVacation(same, r.v), { updatedAt: nowIso() });
      save('events');
      return c.json({ ...same, joined: true }, 200);
    }
    const ev: LocalEvent = { id, ...r.v, createdBy: c.get('user').id, updatedAt: nowIso() };
    db.events.push(ev);
    save('events');
    return c.json(ev, 201);
  })

  .patch('/events/:id', wallPin, whole<EventPatch>(), (c) => {
    const prev = find(c.req.param('id'));
    if (!prev) return notFound(c);
    const { baseUpdatedAt, ...input } = c.req.valid('json');
    // Zwei Geräte ändern denselben Termin: der zweite bekommt einen Hinweis, statt die erste Änderung still zu überschreiben
    if (typeof baseUpdatedAt === 'string' && baseUpdatedAt !== prev.updatedAt) return c.json({ error: EVENT_CHANGED, current: prev }, 409);
    const r = parseEvent(input, prev);
    if (!r.ok) return bad(c, r.error);
    Object.assign(prev, r.v, { updatedAt: nowIso() });
    save('events');
    return c.json(prev, 200);
  })

  /** Ein Vorkommen einer Serie auslassen, z. B. "Training faellt diese Woche aus". */
  .post('/events/:id/skip', wallPin, json({ date: f.string() }), (c) => {
    const ev = find(c.req.param('id'));
    if (!ev) return notFound(c);
    const { date } = c.req.valid('json');
    if (!isDateKey(date)) return bad(c, 'Datum ungültig');
    if (ev.repeat === 'none') return bad(c, 'Kein Serientermin');
    if (!ev.skip.includes(date)) ev.skip.push(date);
    ev.updatedAt = nowIso();
    save('events');
    return c.json(ev, 200);
  })

  .delete('/events/:id/skip/:date', wallPin, (c) => {
    const ev = find(c.req.param('id'));
    if (!ev) return notFound(c);
    ev.skip = ev.skip.filter((d) => d !== c.req.param('date'));
    ev.updatedAt = nowIso();
    save('events');
    return c.json(ev, 200);
  })

  // Wand-iPad (Kinder): Termine ändern/löschen nur mit Eltern-PIN
  .delete('/events/:id', wallPin, (c) => {
    getDb().events = getDb().events.filter((e) => e.id !== c.req.param('id'));
    getDb().eventRides = ridesWithoutEvent(getDb().eventRides, c.req.param('id'));
    save('events');
    return ok(c);
  });
