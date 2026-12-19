// API: Kalender-Links (iCal, nur lesen) anlegen, aendern (Name, Link, fuer wen), testen, neu laden – max. 5 pro Person.
import { Hono } from 'hono';
import { providerFromUrl } from '../../shared/providers.ts';
import { MAX_CALENDARS_PER_MEMBER, type CalendarProvider, type CalendarSource, type CalendarSourcePrivate } from '../../shared/types.ts';
import type { Env } from '../auth.ts';
import { invalidate, testFeed } from '../calendar.ts';
import { markStale } from '../sync/service.ts';
import { holidayHealth } from '../holidays.ts';
import { normalizeFeedUrl } from '../net.ts';
import { getDb, save, uid } from '../store.ts';
import { f, json } from '../validate.ts';
import { bad, manage, memberRef, notFound, ok, str } from './util.ts';
import { withoutSource } from '../../shared/eventPeople.ts';
import { ridesWithoutSource } from '../../shared/rides.ts';

// ---------- Kalender-Konten (Feed-URLs verlassen den Server nie) ----------

const PROVIDERS = ['google', 'outlook', 'icloud', 'ics'] as const satisfies readonly CalendarProvider[];
const publicSource = ({ url: _u, ...rest }: CalendarSourcePrivate): CalendarSource => rest;
/** Belegte Plaetze einer Person: Lese-Links + verbundene Konten */
const countFor = (memberId: string | null) =>
  getDb().calendars.filter((k) => k.memberId === memberId && k.provider !== 'demo').length +
  getDb().accounts.filter((a) => a.memberId === memberId).length;

/** Nur existierende Personen, ohne Doppelte, Reihenfolge bleibt (erste = Farbe) */
const knownMembers = (ids: string[]) => {
  const known = new Set(getDb().members.map((m) => m.id));
  return [...new Set(ids.filter((id) => known.has(id)))];
};

/** Eingaben eines Kalender-Links */
const CalendarIn = {
  provider: f.oneOf(PROVIDERS),
  url: f.string(),
  account: f.string(),
  name: f.string(),
  memberId: f.ref(),
  memberIds: f.strings(),
  enabled: f.boolean(),
};

/** Name so lang wie das Konto (z. B. eine lange E-Mail-Adresse) – sonst schnitte „Bearbeiten“ ihn still ab */
const NAME_MAX = 80;

const REFRESH_GAP_MS = 30_000;
let lastRefresh = 0;

export const calendarRoutes = new Hono<Env>()
  .get('/calendars', (c) => c.json(getDb().calendars.map(publicSource)))
  /** Fehlen Schulferien, scheitert der Abruf? (Hinweis am Zahnrad, nur Eltern) */
  .get('/holidays/health', manage, (c) => c.json(holidayHealth()))

  .post('/calendars', manage, json(CalendarIn), (c) => {
    const b = c.req.valid('json');
    if (!b.provider) return bad(c, 'Anbieter ungültig');
    // Bekannter Link (z. B. icloud.com) schlaegt die Auswahl "Anderer"
    const provider: CalendarProvider = b.provider === 'ics' ? (providerFromUrl(str(b.url, 2000)) ?? 'ics') : b.provider;
    const memberId = memberRef(b.memberId);
    if (countFor(memberId) >= MAX_CALENDARS_PER_MEMBER) return bad(c, `Maximal ${MAX_CALENDARS_PER_MEMBER} Kalender pro Person`);
    let url: string;
    try {
      url = normalizeFeedUrl(str(b.url, 2000)).toString();
    } catch (e) {
      return bad(c, (e as Error).message);
    }
    const account = str(b.account, 80);
    const name =
      str(b.name, NAME_MAX) ||
      account ||
      { google: 'Google', outlook: 'Outlook', icloud: 'iCloud', ics: 'Kalender', demo: 'Demo' }[provider];
    const src: CalendarSourcePrivate = {
      id: uid(),
      name,
      account,
      provider,
      memberId,
      memberIds: memberId ? [memberId] : [],
      enabled: true,
      url,
      lastSync: null,
      lastError: null,
      lastErrorKind: null,
    };
    getDb().calendars.push(src);
    save('calendars', 'events');
    return c.json(publicSource(src), 201);
  })

  .patch('/calendars/:id', manage, json(CalendarIn), (c) => {
    const src = getDb().calendars.find((x) => x.id === c.req.param('id'));
    if (!src) return notFound(c);
    const b = c.req.valid('json');
    // Neuer Link (z. B. nach „Link zurücksetzen“ beim Anbieter): leer = alter Link bleibt. Erst prüfen, dann ändern.
    let url: string | null = null;
    if (str(b.url, 2000)) {
      if (src.provider === 'demo') return bad(c, 'Beispieldaten haben keinen Link');
      try {
        url = normalizeFeedUrl(str(b.url, 2000)).toString();
      } catch (e) {
        return bad(c, (e as Error).message);
      }
    }
    if ('memberId' in b && memberRef(b.memberId) !== src.memberId && countFor(memberRef(b.memberId)) >= MAX_CALENDARS_PER_MEMBER) {
      return bad(c, `Maximal ${MAX_CALENDARS_PER_MEMBER} Kalender pro Person`);
    }
    if (url) {
      src.url = url;
      src.provider = providerFromUrl(url) ?? src.provider;
      src.lastSync = null;
      src.lastError = null;
      src.lastErrorKind = null;
      invalidate(src.id);
    }
    if (str(b.name, NAME_MAX)) src.name = str(b.name, NAME_MAX);
    if (b.account !== undefined) src.account = str(b.account, 80);
    if (b.enabled !== undefined) src.enabled = b.enabled;
    if ('memberId' in b) src.memberId = memberRef(b.memberId);
    // Für wen – ändert nicht, wo der Kalender eingeordnet ist (er bleibt in seiner Liste sichtbar)
    if (b.memberIds) src.memberIds = knownMembers(b.memberIds);
    save('calendars', 'events');
    return c.json(publicSource(src), 200);
  })

  .delete('/calendars/:id', manage, (c) => {
    const id = c.req.param('id');
    getDb().calendars = getDb().calendars.filter((k) => k.id !== id);
    getDb().eventPeople = withoutSource(getDb().eventPeople, id);
    getDb().eventRides = ridesWithoutSource(getDb().eventRides, id);
    invalidate(id);
    save('calendars', 'events');
    return ok(c);
  })

  .post('/calendars/test', manage, json({ url: f.string() }), async (c) => c.json(await testFeed(str(c.req.valid('json').url, 2000))))

  /** Alle dürfen (auch das Wand-iPad), aber höchstens alle 30 s – sonst holt jedes Antippen alle Kalender-Links
   *  neu und der Anbieter drosselt sie. Verbundene Konten (Google, Microsoft, iCloud) gleich mit: sonst zeigten sie bis zu
   *  einer Minute den alten Stand, und man musste mehrmals tippen. markStale behält den alten Stand, falls der Anbieter hakt. */
  .post('/calendars/refresh', (c) => {
    if (Date.now() - lastRefresh < REFRESH_GAP_MS) return ok(c);
    lastRefresh = Date.now();
    getDb().calendars.forEach((k) => invalidate(k.id));
    getDb().accounts.forEach((a) => markStale(a.id));
    save('events');
    return ok(c);
  });
