// API: Kalender-Links (iCal, nur lesen) anlegen, aendern, testen, neu laden – max. 5 pro Person.
import { Hono } from 'hono';
import { providerFromUrl } from '../../shared/providers.ts';
import { MAX_CALENDARS_PER_MEMBER, type CalendarProvider, type CalendarSource, type CalendarSourcePrivate } from '../../shared/types.ts';
import type { Env } from '../auth.ts';
import { invalidate, testFeed } from '../calendar.ts';
import { normalizeFeedUrl } from '../net.ts';
import { getDb, save, uid } from '../store.ts';
import { bad, body, manage, memberRef, notFound, str } from './util.ts';

export const calendarRoutes = new Hono<Env>();

// ---------- Kalender-Konten (Feed-URLs verlassen den Server nie) ----------

const PROVIDERS: CalendarProvider[] = ['google', 'outlook', 'icloud', 'ics'];
const publicSource = ({ url: _u, ...rest }: CalendarSourcePrivate): CalendarSource => rest;
/** Belegte Plaetze einer Person: Lese-Links + verbundene Konten */
const countFor = (memberId: string | null) =>
  getDb().calendars.filter((k) => k.memberId === memberId && k.provider !== 'demo').length + getDb().accounts.filter((a) => a.memberId === memberId).length;

calendarRoutes.get('/calendars', (c) => c.json(getDb().calendars.map(publicSource)));

calendarRoutes.post('/calendars', manage, async (c) => {
  const b = await body(c);
  if (!PROVIDERS.includes(b.provider)) return bad(c, 'Anbieter ungültig');
  // Bekannter Link (z. B. icloud.com) schlaegt die Auswahl "Anderer"
  const provider: CalendarProvider = b.provider === 'ics' ? providerFromUrl(str(b.url, 2000)) ?? 'ics' : b.provider;
  const memberId = memberRef(b.memberId);
  if (countFor(memberId) >= MAX_CALENDARS_PER_MEMBER) return bad(c, `Maximal ${MAX_CALENDARS_PER_MEMBER} Kalender pro Person`);
  let url: string;
  try { url = normalizeFeedUrl(str(b.url, 2000)).toString(); } catch (e) { return bad(c, (e as Error).message); }
  const account = str(b.account, 80);
  const name = str(b.name, 40) || account || { google: 'Google', outlook: 'Outlook', icloud: 'iCloud', ics: 'Kalender', demo: 'Demo' }[provider];
  const src: CalendarSourcePrivate = { id: uid(), name, account, provider, memberId, enabled: true, url, lastSync: null, lastError: null };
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
