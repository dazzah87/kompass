// Rein: Was beim Speichern eines Termins aus einem Online-Kalender (Google, Outlook, iCloud) zu tun ist.
// „Für wen?“ bleibt in Kompass; nur geänderte Felder des Termins gehen an den Anbieter.
import type { CalendarEvent, EventInput } from '../../shared/types';

const time = (allDay: boolean, v: string) => (allDay ? v : String(Date.parse(v)));
const text = (v: string | undefined) => (v ?? '').trim();
const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/** google: Termin im Online-Kalender ändern · people: „Für wen?“ in Kompass speichern */
export function remoteChanges(e: CalendarEvent, v: EventInput): { google: boolean; people: boolean } {
  const google =
    e.title !== v.title ||
    e.allDay !== v.allDay ||
    time(e.allDay, e.start) !== time(v.allDay, v.start) ||
    time(e.allDay, e.end) !== time(v.allDay, v.end) ||
    text(e.location) !== text(v.location) ||
    text(e.notes) !== text(v.notes);
  return { google, people: !sameSet(e.memberIds, v.memberIds ?? []) };
}
