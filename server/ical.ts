// iCal lesen: Feed-Text → Termine im Zeitraum (Serien aufgeloest). Rein, ohne Speicher und Netz –
// genutzt von Kalender-Links (calendar.ts) und CalDAV (sync/caldav.ts).
// Serien, Ganztags-Tage und Geburtstage rechnen mit date-fns in der Ortszeit des Prozesses: diese Zone erst festlegen
// (TZ aus der Umgebung, sonst Europe/Berlin) – auch wenn dieses Modul ohne server/index.ts geladen wird (Skripte, Tests)
import './config.ts';
import ical, { type VEvent } from 'node-ical';
import { calendarMembers } from '../shared/calendarMembers.ts';
import { safeLink } from '../shared/eventLink.ts';
import type { CalendarEvent, CalendarSourcePrivate } from '../shared/types.ts';
import { cleanText } from '../shared/text.ts';

export type ParsedIcs = ReturnType<typeof ical.parseICS>;
export const parseIcs = (text: string): ParsedIcs => ical.parseICS(text);

const pad = (n: number) => String(n).padStart(2, '0');
const localKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const text = (v: unknown): string => (typeof v === 'string' ? v : ((v as { val?: string } | undefined)?.val ?? ''));

export type SrcInfo = Pick<CalendarSourcePrivate, 'id' | 'name' | 'memberIds'> & Partial<Pick<CalendarSourcePrivate, 'memberId'>>;

/** Rein: iCal-Text -> Termine im Zeitraum (Wiederholungen aufgeloest). Gut testbar. */
export function eventsFromIcs(ics: string, src: SrcInfo, from: Date, to: Date): CalendarEvent[] {
  return eventsFromIcsChecked(ics, src, from, to).events;
}
/** Wie eventsFromIcs, mit Hinweis „zu groß“/„fehlerhaft“ (READ_PROBLEMS) – damit nichts still fehlt (iCloud/CalDAV) */
export function eventsFromIcsChecked(ics: string, src: SrcInfo, from: Date, to: Date): { events: CalendarEvent[]; problem: string | null } {
  return feedEventsChecked(src, { data: parseIcs(ics) }, from, to);
}

/** Grenzen je Feed und Abruf: ein fremder Feed darf den Server nicht lahmlegen (Serien, Masse, Rechenzeit). */
// events zählt nur Serien und Termine im Zeitraum (alte Einzeltermine kosten nichts); ms ist nur das letzte Sicherheitsnetz
export const FEED_LIMITS = { events: 5000, instances: 10_000, iterations: 10_000, ms: 3000 };
export const FEED_TRUNCATED = 'Kalender zu groß – nicht alle Termine werden angezeigt';
/** Einzelne Termine ließen sich nicht lesen (z. B. ohne Beginn): fehlen in Kompass samt Erinnerung – nicht mehr still */
export const FEED_UNREADABLE = 'Einzelne Termine in diesem Kalender sind fehlerhaft und fehlen in Kompass';
/** Hinweise, die erst beim Lesen eines Zeitraums entstehen (nicht beim Abruf) – getEvents setzt und löscht sie */
export const READ_PROBLEMS: readonly string[] = [FEED_TRUNCATED, FEED_UNREADABLE];

const validDate = (d: unknown): d is Date => d instanceof Date && !Number.isNaN(d.getTime());

/** Termine eines schon gelesenen Feeds im Zeitraum (Serien aufgeloest). Kaputte Einträge werden übersprungen. */
export function feedEvents(src: SrcInfo, entry: { data: ParsedIcs }, from: Date, to: Date): CalendarEvent[] {
  return feedEventsChecked(src, entry, from, to).events;
}

/** Wie feedEvents, meldet zusätzlich, ob eine Grenze erreicht wurde (`problem`) */
export function feedEventsChecked(
  src: SrcInfo,
  entry: { data: ParsedIcs },
  from: Date,
  to: Date,
  limits = FEED_LIMITS,
): { events: CalendarEvent[]; problem: string | null } {
  const events: CalendarEvent[] = [];
  const until = Date.now() + limits.ms;
  let seen = 0;
  let broken = 0;
  let firstError = '';
  for (const comp of Object.values(entry.data)) {
    if (!comp || comp.type !== 'VEVENT') continue;
    if (outside(comp as VEvent, from, to)) continue;
    if (++seen > limits.events || events.length >= limits.instances || Date.now() > until) return { events, problem: FEED_TRUNCATED };
    // einzelner kaputter Termin: überspringen (reißt den Rest nicht mit), aber als Hinweis am Kalender melden
    try {
      addInstances(events, src, comp as VEvent, from, to, limits);
    } catch (e) {
      if (!broken++) firstError = (e as Error).message;
    }
  }
  if (broken) logBroken(src, entry.data, broken, firstError);
  return { events, problem: broken ? FEED_UNREADABLE : null };
}

/** Stände eines Kalenders, deren kaputte Termine schon im Protokoll stehen (je abgerufenem Stand einmal, nicht bei jedem Lesen) */
const logged = new WeakSet<object>();
function logBroken(src: SrcInfo, data: ParsedIcs, count: number, message: string) {
  if (logged.has(data)) return;
  logged.add(data);
  // Grund ohne Steuerzeichen (fremder Text), ohne Titel oder Inhalt der Termine
  console.warn(
    `[calendar] ${cleanText(src.name, 60)}: ${count} Termin(e) fehlerhaft, übersprungen – z. B. ${cleanText(message, 200) || 'unbekannter Fehler'}`,
  );
}

/** Einzeltermin klar außerhalb des Zeitraums (billig zu prüfen, zählt nicht gegen die Grenze) */
function outside(ev: VEvent, from: Date, to: Date): boolean {
  if (ev.rrule || !validDate(ev.start)) return false;
  const end = validDate(ev.end) ? ev.end : ev.start;
  return end.getTime() + 86400_000 < from.getTime() || ev.start.getTime() > to.getTime();
}

function addInstances(events: CalendarEvent[], src: SrcInfo, ev: VEvent, from: Date, to: Date, limits: typeof FEED_LIMITS) {
  if (ev.status === 'CANCELLED' || !validDate(ev.start)) return;
  const instances = ev.rrule
    ? ical.expandRecurringEvent(ev, { from, to, expandOngoing: true, maxIterations: limits.iterations })
    : [{ start: ev.start, end: ev.end ?? ev.start, summary: ev.summary, event: ev, isFullDay: ev.datetype === 'date' }];
  for (const inst of instances) {
    if (events.length >= limits.instances) return;
    const start = inst.start as Date;
    if (!validDate(start)) continue;
    if ((inst.event as VEvent | undefined)?.status === 'CANCELLED') continue; // einzeln abgesagt (RECURRENCE-ID mit STATUS:CANCELLED)
    const isAllDay = Boolean(inst.isFullDay);
    let end = validDate(inst.end) ? inst.end : start;
    if (isAllDay && end <= start) end = new Date(start.getTime() + 86400_000);
    if (end < from || start > to) continue;
    const src2 = (inst.event ?? ev) as VEvent;
    events.push({
      id: `${src.id}:${ev.uid}:${start.getTime()}`,
      title: text(inst.summary ?? src2.summary) || '(ohne Titel)',
      start: isAllDay ? localKey(start) : start.toISOString(),
      end: isAllDay ? localKey(end) : end.toISOString(),
      allDay: isAllDay,
      location: text(src2.location) || undefined,
      notes: text(src2.description).slice(0, 4000) || undefined, // Anzeige kürzt und entfernt HTML (shared/eventNotes.ts)
      link: safeLink(text((src2 as { url?: unknown }).url)),
      memberIds: calendarMembers(src),
      ...(ev.rrule ? { series: `${src.id}:${ev.uid}` } : {}), // „Für wen?“ für die ganze Serie
      origin: 'feed',
      calendarId: src.id,
      calendarName: src.name,
    });
  }
}
