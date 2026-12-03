import { Hono } from 'hono';
import { MAX_CALENDARS_PER_MEMBER, type CalendarProvider, type CalendarSource, type CalendarSourcePrivate, type LocalEvent } from '../../shared/types.js';
import type { Env } from '../auth.js';
import { getEvents, invalidate, normalizeFeedUrl, testFeed } from '../calendar.js';
import { getDb, nowIso, save, uid } from '../store.js';
import { bad, body, isDateKey, manage, memberRef, notFound, str } from './util.js';

export const calendarRoutes = new Hono<Env>();

// ---------- Kalender-Konten (Feed-URLs verlassen den Server nie) ----------

const PROVIDERS: CalendarProvider[] = ['google', 'outlook', 'ics'];
const publicSource = ({ url: _u, ...rest }: CalendarSourcePrivate): CalendarSource => rest;
const countFor = (memberId: string | null) => getDb().calendars.filter((k) => k.memberId === memberId && k.provider !== 'demo').length;

calendarRoutes.get('/calendars', (c) => c.json(getDb().calendars.map(publicSource)));

calendarRoutes.post('/calendars', manage, async (c) => {
  const b = await body(c);
  if (!PROVIDERS.includes(b.provider)) return bad(c, 'Anbieter ungueltig');
  const memberId = memberRef(b.memberId);
  if (countFor(memberId) >= MAX_CALENDARS_PER_MEMBER) return bad(c, `Maximal ${MAX_CALENDARS_PER_MEMBER} Kalender pro Person`);
  let url: string;
  try { url = normalizeFeedUrl(str(b.url, 2000)).toString(); } catch (e) { return bad(c, (e as Error).message); }
  const account = str(b.account, 80);
  const name = str(b.name, 40) || account || ({ google: 'Google', outlook: 'Outlook', ics: 'Kalender' } as const)[b.provider as 'google'];
  const src: CalendarSourcePrivate = { id: uid(), name, account, provider: b.provider, memberId, enabled: true, url, lastSync: null, lastError: null };
  getDb().calendars.push(src);
  save('calendars', 'events');
  return c.json(publicSource(src), 201);
});

calendarRoutes.patch('/calendars/:id', manage, async (c) => {
  const src = getDb().calendars.find((x) => x.id === c.req.param('id'));
  if (!src) return notFound(c);
  const b = await body(c);
  if (str(b.name, 40)) src.name = str(b.name, 40);
  if (b.account !== undefined) src.account = str(b.account, 80);
  if (typeof b.enabled === 'boolean') src.enabled = b.enabled;
  if (b.memberId !== undefined) {
    const target = memberRef(b.memberId);
    if (target !== src.memberId && countFor(target) >= MAX_CALENDARS_PER_MEMBER) return bad(c, `Maximal ${MAX_CALENDARS_PER_MEMBER} Kalender pro Person`);
    src.memberId = target;
  }
  save('calendars', 'events');
  return c.json(publicSource(src));
});

calendarRoutes.delete('/calendars/:id', manage, (c) => {
  const id = c.req.param('id');
  getDb().calendars = getDb().calendars.filter((k) => k.id !== id);
  invalidate(id);
  save('calendars', 'events');
  return c.json({ ok: true });
});

calendarRoutes.post('/calendars/test', manage, async (c) => c.json(await testFeed(str((await body(c)).url, 2000))));

calendarRoutes.post('/calendars/refresh', (c) => {
  getDb().calendars.forEach((k) => invalidate(k.id));
  save('events');
  return c.json({ ok: true });
});

// ---------- Termine ----------

calendarRoutes.get('/events', async (c) => {
  const from = new Date(c.req.query('from') ?? '');
  const to = new Date(c.req.query('to') ?? '');
  if (Number.isNaN(+from) || Number.isNaN(+to) || to < from || +to - +from > 100 * 86400_000) return bad(c, 'from/to ungueltig');
  return c.json(await getEvents(from, to));
});

type EventFields = Omit<LocalEvent, 'id' | 'createdBy' | 'updatedAt'>;

/** Prueft einen (Teil-)Termin. Ganztaegig: Datumsschluessel, Ende exklusiv. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseEvent(b: Record<string, any>, prev?: LocalEvent): { ok: true; v: EventFields } | { ok: false; error: string } {
  const title = b.title !== undefined ? str(b.title, 120) : prev?.title ?? '';
  if (!title) return { ok: false, error: 'Titel erforderlich' };
  const allDay = typeof b.allDay === 'boolean' ? b.allDay : prev?.allDay ?? false;
  const start = b.start ?? prev?.start;
  const end = b.end ?? prev?.end;
  if (allDay) {
    if (!isDateKey(start) || !isDateKey(end) || end <= start) return { ok: false, error: 'Datum ungueltig (Ende exklusiv, nach Start)' };
    if (Date.parse(end) - Date.parse(start) > 62 * 86400_000) return { ok: false, error: 'Maximal 2 Monate' };
  } else {
    const s = Date.parse(start);
    const e = Date.parse(end);
    if (Number.isNaN(s) || Number.isNaN(e) || e <= s) return { ok: false, error: 'Zeit ungueltig (Ende nach Start)' };
    if (e - s > 14 * 86400_000) return { ok: false, error: 'Maximal 14 Tage, sonst ganztägig' };
  }
  return {
    ok: true,
    v: {
      title, allDay,
      start: allDay ? start : new Date(start).toISOString(),
      end: allDay ? end : new Date(end).toISOString(),
      location: (b.location !== undefined ? str(b.location, 120) : prev?.location) || undefined,
      notes: (b.notes !== undefined ? str(b.notes, 1000) : prev?.notes) || undefined,
      memberId: b.memberId !== undefined ? memberRef(b.memberId) : prev?.memberId ?? null,
    },
  };
}

calendarRoutes.post('/events', async (c) => {
  const r = parseEvent(await body(c));
  if (!r.ok) return bad(c, r.error);
  const ev: LocalEvent = { id: `ev-${uid()}`, ...r.v, createdBy: c.get('user').id, updatedAt: nowIso() };
  getDb().events.push(ev);
  save('events');
  return c.json(ev, 201);
});

calendarRoutes.patch('/events/:id', async (c) => {
  const db = getDb();
  const i = db.events.findIndex((e) => e.id === c.req.param('id'));
  if (i < 0) return notFound(c);
  const r = parseEvent(await body(c), db.events[i]);
  if (!r.ok) return bad(c, r.error);
  db.events[i] = { ...db.events[i], ...r.v, updatedAt: nowIso() };
  save('events');
  return c.json(db.events[i]);
});

calendarRoutes.delete('/events/:id', (c) => {
  getDb().events = getDb().events.filter((e) => e.id !== c.req.param('id'));
  save('events');
  return c.json({ ok: true });
});
