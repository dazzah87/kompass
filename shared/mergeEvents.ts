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
  // Je Schlüssel: Gruppen in Reihenfolge + wie viele davon jeder Kalender schon belegt. Ein Kalender belegt immer die
  // ersten n Gruppen, sein nächster Treffer gehört also in Gruppe n – ohne Suche (sonst quadratisch bei vielen Doppelten).
  const groups = new Map<string, { at: number[]; used: Map<string | null, number> }>();
  for (const e of events) {
    if (!MERGEABLE.has(e.origin)) {
      out.push(e);
      continue;
    }
    const key = keyOf(e);
    let g = groups.get(key);
    if (!g) {
      g = { at: [], used: new Map() };
      groups.set(key, g);
    }
    const n = g.used.get(e.calendarId) ?? 0;
    g.used.set(e.calendarId, n + 1);
    const at = g.at[n];
    if (at === undefined) {
      g.at.push(out.length);
      out.push(e);
      continue;
    }
    const prev = out[at]!;
    const [keep, other] = e.origin === 'remote' && prev.origin !== 'remote' ? [e, prev] : [prev, e];
    out[at] = {
      ...keep,
      memberIds: [...new Set([...prev.memberIds, ...e.memberIds])],
      location: keep.location ?? other.location,
      link: keep.link ?? other.link,
    };
  }
  return out;
}
