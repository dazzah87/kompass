// Ueberschneidungen: dieselbe Person hat zur selben Zeit zwei Termine (rein, ohne Netz).
import type { CalendarEvent } from './types.ts';

type Slot = Pick<CalendarEvent, 'start' | 'end' | 'allDay' | 'memberIds'>;
const timed = (e: Slot & { origin?: CalendarEvent['origin'] }) => !e.allDay && e.origin !== 'holiday' && e.origin !== 'birthday';
const range = (e: Slot) => [Date.parse(e.start), Date.parse(e.end)] as const;

/** Zeitlich ueberlappend (Ende = Beginn zaehlt nicht) und mindestens eine gemeinsame Person */
export function clash(a: Slot, b: Slot): boolean {
  if (!a.memberIds.length || !b.memberIds.length) return false;
  const [as, ae] = range(a);
  const [bs, be] = range(b);
  return as < be && bs < ae && a.memberIds.some((m) => b.memberIds.includes(m));
}

/** Gleicher Termin (auch anderes Vorkommen derselben Serie) zaehlt nicht als Ueberschneidung */
const same = (a: CalendarEvent, ignore: { id?: string; localId?: string }) =>
  a.id === ignore.id || (ignore.localId !== undefined && a.local?.id === ignore.localId);

/** Fuers Formular: welche Termine kollidieren mit dem Entwurf? */
export function conflictsFor(draft: Slot, events: CalendarEvent[], ignore: { id?: string; localId?: string } = {}): CalendarEvent[] {
  if (draft.allDay) return [];
  return events.filter((e) => timed(e) && !same(e, ignore) && clash(draft, e));
}

/** Fuer die Wochenansicht: IDs aller Termine mit Ueberschneidung */
export function conflictIds(events: CalendarEvent[]): Set<string> {
  const list = events.filter(timed).sort((a, b) => a.start.localeCompare(b.start));
  const out = new Set<string>();
  for (let i = 0; i < list.length; i++) {
    const end = Date.parse(list[i].end);
    for (let j = i + 1; j < list.length && Date.parse(list[j].start) < end; j++) {
      if (clash(list[i], list[j]) && list[i].title !== list[j].title) { out.add(list[i].id); out.add(list[j].id); }
    }
  }
  return out;
}
