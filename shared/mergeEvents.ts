// Rein: derselbe Termin aus mehreren Kalendern (z. B. Vereinskalender als Link UND im eigenen Google-Kalender
// abonniert) erscheint nur einmal – mit den Personen aller Kalender.
import type { CalendarEvent } from './types.ts';

/** Nur fremde Kalender werden zusammengelegt; eigene Termine, Feiertage, Geburtstage bleiben, wie sie sind. */
const MERGEABLE = new Set<CalendarEvent['origin']>(['feed', 'remote']);

const keyOf = (e: CalendarEvent) => `${e.title.trim().toLowerCase()}|${e.allDay ? 'd' : 't'}|${e.start}|${e.end}`;

/** Gleicher Titel, Beginn und Ende aus verschiedenen Kalendern ⇒ ein Termin. Bearbeitbar (Google/Outlook/iCloud)
 *  schlägt nur lesbar; Personen werden zusammengelegt (ohne Person = Familie zählt nicht); Ort/Link ergänzt. */
export function mergeDuplicates(events: CalendarEvent[]): CalendarEvent[] {
  const out: CalendarEvent[] = [];
  const groups = new Map<string, { at: number; calendars: Set<string | null> }[]>();
  for (const e of events) {
    if (!MERGEABLE.has(e.origin)) { out.push(e); continue; }
    const key = keyOf(e);
    const list = groups.get(key) ?? [];
    const g = list.find((x) => !x.calendars.has(e.calendarId));
    if (!g) {
      list.push({ at: out.length, calendars: new Set([e.calendarId]) });
      groups.set(key, list);
      out.push(e);
      continue;
    }
    g.calendars.add(e.calendarId);
    const prev = out[g.at]!;
    const [keep, other] = e.origin === 'remote' && prev.origin !== 'remote' ? [e, prev] : [prev, e];
    out[g.at] = {
      ...keep,
      memberIds: [...new Set([...prev.memberIds, ...e.memberIds])],
      location: keep.location ?? other.location,
      link: keep.link ?? other.link,
    };
  }
  return out;
}
