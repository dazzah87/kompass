// Wer ist gleichzeitig dienstlich weg? (rein) – für den Hinweis „… auch weg“ am dienstlichen Termin im Kalender.
import { isBusiness, isTrip } from './business.ts';
import type { CalendarEvent } from './types.ts';
import { daysOf } from './vacation.ts';

type Ev = Pick<CalendarEvent, 'id' | 'title' | 'origin' | 'allDay' | 'start' | 'end' | 'memberIds'>;
const overlap = (a: Ev, b: Ev) => Date.parse(a.start) < Date.parse(b.end) && Date.parse(b.start) < Date.parse(a.end);

/** Andere Eltern (nicht im Termin), die zur selben Zeit dienstlich weg sind: auf Dienstreise an diesem Tag
 *  oder mit eigenem dienstlichen Termin zur selben Uhrzeit. Nur für dienstliche Termine mit Uhrzeit. */
export function alsoAway(e: Ev, events: readonly Ev[], parentIds: readonly string[], tz?: string): string[] {
  if (e.allDay || !isBusiness(e) || !e.memberIds.length) return [];
  const others = parentIds.filter((id) => !e.memberIds.includes(id));
  if (!others.length) return [];
  const days = new Set(daysOf(e, tz));
  const away = new Set<string>();
  for (const x of events) {
    if (x.id === e.id || !isBusiness(x)) continue;
    const hit = isTrip(x) ? daysOf(x, tz).some((d) => days.has(d)) : overlap(e, x);
    if (hit) x.memberIds.filter((id) => others.includes(id)).forEach((id) => away.add(id));
  }
  return others.filter((id) => away.has(id));
}
