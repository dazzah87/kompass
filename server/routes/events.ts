// API: eigene Termine und Serien (anlegen, aendern, einzelne Termine auslassen, loeschen).
import { Hono } from 'hono';
import type { LocalEvent } from '../../shared/types.ts';
import type { Env } from '../auth.ts';
import { getEvents } from '../calendar.ts';
import { isDateKey } from '../../shared/dates.ts';
import { parseEvent } from '../events.ts';
import { getDb, nowIso, save, uid } from '../store.ts';
import { bad, body, notFound } from './util.ts';

/** Termine lesen (alle Quellen) und eigene Termine/Serien bearbeiten. Alle Rollen duerfen das. */
export const eventRoutes = new Hono<Env>();

const find = (id: string) => getDb().events.find((e) => e.id === id);

eventRoutes.get('/events', async (c) => {
  const from = new Date(c.req.query('from') ?? '');
  const to = new Date(c.req.query('to') ?? '');
  if (Number.isNaN(+from) || Number.isNaN(+to) || to < from || +to - +from > 100 * 86400_000) return bad(c, 'from/to ungültig');
  return c.json(await getEvents(from, to));
});

eventRoutes.post('/events', async (c) => {
  const r = parseEvent(await body(c));
  if (!r.ok) return bad(c, r.error);
  const ev: LocalEvent = { id: `ev-${uid()}`, ...r.v, createdBy: c.get('user').id, updatedAt: nowIso() };
  getDb().events.push(ev);
  save('events');
  return c.json(ev, 201);
});

eventRoutes.patch('/events/:id', async (c) => {
  const prev = find(c.req.param('id'));
  if (!prev) return notFound(c);
  const r = parseEvent(await body(c), prev);
  if (!r.ok) return bad(c, r.error);
  Object.assign(prev, r.v, { updatedAt: nowIso() });
  save('events');
  return c.json(prev);
});

/** Ein Vorkommen einer Serie auslassen, z. B. "Training faellt diese Woche aus". */
eventRoutes.post('/events/:id/skip', async (c) => {
  const ev = find(c.req.param('id'));
  if (!ev) return notFound(c);
  const date = (await body(c)).date;
  if (!isDateKey(date)) return bad(c, 'Datum ungültig');
  if (ev.repeat === 'none') return bad(c, 'Kein Serientermin');
  if (!ev.skip.includes(date)) ev.skip.push(date);
  ev.updatedAt = nowIso();
  save('events');
  return c.json(ev);
});

eventRoutes.delete('/events/:id/skip/:date', (c) => {
  const ev = find(c.req.param('id'));
  if (!ev) return notFound(c);
  ev.skip = ev.skip.filter((d) => d !== c.req.param('date'));
  ev.updatedAt = nowIso();
  save('events');
  return c.json(ev);
});

eventRoutes.delete('/events/:id', (c) => {
  getDb().events = getDb().events.filter((e) => e.id !== c.req.param('id'));
  save('events');
  return c.json({ ok: true });
});
