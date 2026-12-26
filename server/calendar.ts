// Kalender: alle Quellen zusammenfuehren (Links mit Cache, Sync, eigene Termine/Serien, Feiertage, Geburtstage).
// Lesen von iCal-Text: server/ical.ts
// Serien, Ganztags-Tage und Geburtstage rechnen mit date-fns in der Ortszeit des Prozesses: diese Zone erst festlegen
// (TZ aus der Umgebung, sonst Europe/Berlin) – auch wenn dieses Modul ohne server/index.ts geladen wird (Skripte, Tests)
import { TZ } from './config.ts';
import { calendarMembers } from '../shared/calendarMembers.ts';
import { parseEventReminders } from '../shared/eventReminders.ts';
import { mergeDuplicates } from '../shared/mergeEvents.ts';
import { chosenPeople } from '../shared/eventPeople.ts';
import { markNamedTrips, tripContext } from '../shared/tripTitle.ts';
import { withRides } from '../shared/rides.ts';
import { addDay, zonedTime } from '../shared/zone.ts';
import { inRangesIn, occurrencesIn } from '../shared/recurrenceZone.ts';
import type { CalendarEvent, CalendarSourcePrivate, ErrorKind, FeedTestResult, LocalEvent } from '../shared/types.ts';
import { errorKind } from './errorKind.ts';
import { birthdayEvents } from './birthdays.ts';
import { demoEvents } from './demo.ts';
import { holidayEvents, holidayItems } from './holidays.ts';
import { remoteEvents } from './sync/service.ts';
import { feedEventsChecked, parseIcs, READ_PROBLEMS, type ParsedIcs } from './ical.ts';
import { cleanText } from '../shared/text.ts';
import { fetchIcs } from './net.ts';
import { getDb } from './store.ts';
import { parentMembers } from './people.ts';
import { lastGood, markLoaded, noteStatus } from './sourceStatus.ts';

const TTL_MS = 5 * 60 * 1000;

// ---------- Cache pro Quelle, "stale-if-error" ----------

interface CacheEntry {
  at: number;
  url: string;
  data: ParsedIcs;
}
const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<CacheEntry | undefined>>();

/** Stände eines Links, an denen ein Lesefehler gefunden wurde */
const flagged = new WeakSet<CacheEntry>();

/** kind: Grund der Störung (server/errorKind.ts); Lesefehler des Inhalts sind 'other' */
const setStatus = (src: CalendarSourcePrivate, error: string | null, kind: ErrorKind = 'other') => void noteStatus(src, error, kind);

async function load(src: CalendarSourcePrivate): Promise<CacheEntry | undefined> {
  const hit = cache.get(src.id);
  if (hit && hit.url === src.url && Date.now() - hit.at < TTL_MS) return hit;
  const running = inflight.get(src.id) ?? refresh(src, hit);
  // Veralteter Stand vorhanden: sofort zeigen, neu laden im Hintergrund (ein langsamer Server hält niemanden auf)
  return hit && hit.url === src.url ? hit : running;
}

function refresh(src: CalendarSourcePrivate, hit: CacheEntry | undefined): Promise<CacheEntry | undefined> {
  const run = { p: undefined as Promise<CacheEntry | undefined> | undefined };
  const p = (async () => {
    try {
      const data = parseIcs(await fetchIcs(src.url));
      const entry: CacheEntry = { at: Date.now(), url: src.url, data };
      if (inflight.get(src.id) !== run.p) return entry; // inzwischen „neu laden“ gedrückt: älteres Ergebnis nicht speichern
      cache.set(src.id, entry);
      setStatus(src, src.lastError && READ_PROBLEMS.includes(src.lastError) ? src.lastError : null); // „zu groß“/„fehlerhaft“ prüft getEvents beim Lesen
      return entry;
    } catch (e) {
      const msg = cleanText((e as Error).message, 300);
      // Fremder Text (Fehlermeldung des Parsers) ohne Steuerzeichen ins Protokoll – kein Terminal-Trick
      console.warn(`[calendar] ${cleanText(src.name, 60)}: ${msg}`);
      if (inflight.get(src.id) !== run.p) return hit;
      setStatus(src, msg, errorKind(e));
      if (hit && hit.url === src.url) {
        hit.at = Date.now() - TTL_MS + 60_000;
        return hit;
      }
      return undefined;
    } finally {
      if (inflight.get(src.id) === run.p) inflight.delete(src.id); // nur den eigenen Abruf austragen
    }
  })();
  run.p = p;
  inflight.set(src.id, p);
  return p;
}

/** „Neu laden“: Zwischenstand und einen evtl. hängenden Abruf vergessen */
export const invalidate = (id: string) => {
  cache.delete(id);
  inflight.delete(id);
};

/** Eigene Erinnerung (geprüft wie beim Versand – passt sie nicht zur Art, kein Hinweis) */
const ownReminders = (e: LocalEvent) => {
  const r = parseEventReminders(e.reminders, e.allDay);
  return r?.length ? { reminders: r } : {};
};

/** Eigene Termine (inkl. Serien) als Vorkommen im Zeitraum */
/** Eigene Termine im Zeitraum; Serien mit „in den Ferien pausieren“ entfallen in `pauses` (Schulferien). */
export function localEvents(events: LocalEvent[], from: Date, to: Date, pauses: { start: string; end: string }[] = []): CalendarEvent[] {
  // in der Zone des Haushalts (TZ), nicht in der des Prozesses – Serien bleiben auch bei abweichender Systemzeit richtig
  return events.flatMap((e) =>
    occurrencesIn(e, from, to, TZ)
      .filter((o) => !(e.pauseInHolidays && e.repeat !== 'none' && inRangesIn(o.start, pauses, TZ)))
      .map((o) => ({
        id: e.repeat === 'none' ? e.id : `${e.id}:${o.start}`,
        title: e.title,
        start: o.start,
        end: o.end,
        allDay: e.allDay,
        location: e.location,
        notes: e.notes,
        memberIds: e.memberIds,
        origin: 'local' as const,
        calendarId: null,
        calendarName: 'Familie',
        local: e,
        // eigene Erinnerung auch im Hinweis oben und in der Termin-Ansicht zeigen (wie bei Google)
        ...ownReminders(e),
      })),
  );
}

/** missing: hier landen die Namen der Kalender, von denen gerade gar kein Stand vorliegt (Abruf scheiterte, nichts
 *  zwischengespeichert – typisch direkt nach einem Neustart). Für die Erinnerungen: deren Termine fehlen still. */
export async function getEvents(from: Date, to: Date, missing?: string[]): Promise<CalendarEvent[]> {
  const all = await collect(from, to, missing);
  // „Name in Ort“ als Reise kennzeichnen. Ragt die Reise aus dem Zeitraum (z. B. nur ein Tag geladen), zählt auch der Urlaub an ihren übrigen Tagen
  const parents = parentMembers();
  const need = tripContext(all, parents, TZ);
  const start = need ? zonedTime(need.first, '00:00', TZ) : +from;
  const end = need ? zonedTime(addDay(need.last, 1), '00:00', TZ) : +to;
  const around = start < +from || end > +to ? await collect(new Date(Math.min(start, +from)), new Date(Math.max(end, +to))) : all;
  // „Wer fährt, wer holt ab?“ – freiwillig, nur wo eingetragen
  return withRides(markNamedTrips(all, parents, TZ, around), getDb().eventRides).sort((a, b) => a.start.localeCompare(b.start));
}

/** Termine aller Quellen im Zeitraum, Doppelte zusammengefasst */
async function collect(from: Date, to: Date, missing?: string[]): Promise<CalendarEvent[]> {
  const db = getDb();
  const feeds = await Promise.all(
    db.calendars
      .filter((c) => c.enabled)
      .map(async (src): Promise<CalendarEvent[]> => {
        if (src.provider === 'demo')
          return demoEvents(from, to).map((e) => (calendarMembers(src).length ? { ...e, memberIds: calendarMembers(src) } : e));
        try {
          const entry = await load(src);
          if (!entry) return lastGood(undefined, from, to, src.account || src.name, missing, src.id);
          markLoaded(src.id);
          const { events, problem } = feedEventsChecked(src, entry, from, to);
          // Lesefehler gelten für diesen Stand des Links: ein anderer Zeitraum ohne die kaputten Einträge löscht den Hinweis
          // nicht (sonst spränge er je nach Abfrage hin und her, und jeder Wechsel lädt alle Geräte neu) – erst ein neuer Abruf
          if (problem) {
            flagged.add(entry);
            if (src.lastError !== problem) setStatus(src, problem);
          } else if (src.lastError && READ_PROBLEMS.includes(src.lastError) && !flagged.has(entry)) setStatus(src, null);
          // „Für wen?“ in Kompass gewählt (shared/eventPeople.ts), sonst die Personen des Links
          return events.map((e) => ({ ...e, ...chosenPeople(db.eventPeople, e.id, e.memberIds, e.series) }));
        } catch (e) {
          // Ein kaputter Feed darf den Rest (eigene Termine, andere Kalender, Erinnerungen) nicht mitreißen
          setStatus(src, cleanText((e as Error).message, 300) || 'Kalender konnte nicht gelesen werden', errorKind(e));
          return lastGood(undefined, from, to, src.account || src.name, missing, src.id);
        }
      }),
  );
  const remote = await remoteEvents(from, to, missing);
  const schoolHolidays = holidayItems(from, to).filter((i) => i.kind === 'school');
  // Derselbe Termin aus mehreren Kalendern nur einmal (z. B. Vereinskalender als Link und im Google-Kalender abonniert)
  return mergeDuplicates([
    ...holidayEvents(from, to),
    ...birthdayEvents(from, to),
    ...remote,
    ...feeds.flat(),
    ...localEvents(db.events, from, to, schoolHolidays),
  ]);
}

export async function testFeed(url: string): Promise<FeedTestResult> {
  try {
    const data = parseIcs(await fetchIcs(url));
    return { ok: true, events: Object.values(data).filter((c) => c?.type === 'VEVENT').length };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
