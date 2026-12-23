// Reise am Titel „Name in Ort“ erkennen (rein): „Nutzer 1 in HH“, „Nutzer 1 nach Köln“ – so trägt die Familie Dienstreisen ein,
// ohne „Dienstreise“ dazuzuschreiben. Braucht die Namen der Eltern, deshalb setzt der Server das Kennzeichen `trip`
// (server/calendar.ts); shared/business.ts wertet es aus.
import { isLong } from './business.ts';
import type { CalendarEvent, Member } from './types.ts';
import { isVacation } from './vacation.ts';

/** „in …“, das kein Ort ist, an dem man dienstlich wäre */
const NOT_A_PLACE =
  /^(elternzeit|mutterschutz|teilzeit|kurzarbeit|rente|pension|reha|kur|quarantäne|klinik|krankenhaus|kita|schule|hause|homeoffice|home|bereitschaft|ferien)(?![a-zäöüß])/i;

/** Der Termin ist ganztägig oder ab 24 Std. lang (Mi 8 Uhr bis Fr 18 Uhr), gehört genau einem Elternteil, und der Titel lautet „<sein Name> in|nach <Ort>“ (Ort großgeschrieben) */
export function isNamedTrip(
  e: Pick<CalendarEvent, 'title' | 'start' | 'end' | 'allDay' | 'origin' | 'memberIds' | 'local' | 'calendarName'>,
  parents: readonly Pick<Member, 'id' | 'name'>[],
): boolean {
  if (!isLong(e) || e.memberIds.length !== 1 || e.origin === 'holiday' || e.origin === 'birthday' || isVacation(e)) return false;
  const full = parents
    .find((p) => p.id === e.memberIds[0])
    ?.name.trim()
    .toLowerCase();
  if (!full) return false;
  const title = e.title.replace(/^[^\p{L}\p{N}]+/u, '');
  // ganzer Name oder nur der Vorname
  const name = [full, full.split(/\s+/)[0]!].find((n) => title.toLowerCase().startsWith(n));
  if (!name) return false;
  const place = /^\s+(?:in|nach)\s+(\p{Lu}.*)$/u.exec(title.slice(name.length))?.[1];
  return Boolean(place) && !NOT_A_PLACE.test(place!);
}
