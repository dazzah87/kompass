// Reise am Titel „Name in Ort“ erkennen (rein): „Nutzer 1 in HH“, „Nutzer 1 nach Köln“ – so trägt die Familie Dienstreisen ein,
// ohne „Dienstreise“ dazuzuschreiben. Braucht die Namen der Eltern, deshalb setzt der Server das Kennzeichen `trip`
// (server/calendar.ts); shared/business.ts wertet es aus.
import { isLong } from './business.ts';
import type { CalendarEvent, Member } from './types.ts';
import { isSchoolHoliday } from './holidays.ts';
import { daysOf, isVacation } from './vacation.ts';
import { weekday } from './zone.ts';

/** „in …“, das kein Ort ist, an dem man dienstlich wäre – ganze Wörter, bei Klinik, Therapie, Teilzeit … auch als Wortende (Rehaklinik) */
const NOT_A_PLACE =
  /^(elternzeit|mutterschutz|kurzarbeit|rente|pension|karenz|krankenstand|reha|rehazentrum|kur|quarantäne|kita|schule|hause|homeoffice|home|bereitschaft|ferien|[a-zäöüß-]*(teilzeit|klinik|klinikum|krankenhaus|therapie|behandlung))(?![a-zäöüß])/i;

/** Der Termin ist ganztägig oder ab 24 Std. lang (Mi 8 Uhr bis Fr 18 Uhr), gehört genau einem Elternteil, und der Titel lautet „<sein Name> in|nach <Ort>“ (Ort großgeschrieben) */
export function isNamedTrip(
  e: Pick<CalendarEvent, 'title' | 'start' | 'end' | 'allDay' | 'origin' | 'memberIds' | 'local' | 'calendarName'>,
  parents: readonly Pick<Member, 'id' | 'name'>[],
): boolean {
  if (!isLong(e) || e.memberIds.length !== 1 || e.origin === 'holiday' || e.origin === 'birthday' || isVacation(e)) return false;
  if (/urlaub/i.test(e.title)) return false; // auch mit Uhrzeit (isVacation prüft den Titel nur bei Ganztags-Terminen)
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

/** Kennzeichnet Reisen „Name in Ort“ (`trip`). Hat die Person an allen Arbeitstagen der Reise schon Urlaub (eigenen oder für die
 *  ganze Familie), sagt der Titel nur, wo sie im Urlaub ist: keine Dienstreise. Mit „Dienstreise“ im Titel gilt sie trotzdem.
 *  from/to = geladener Zeitraum (Ortstage); nur dort ist bekannt, wer Urlaub hat. */
export function markNamedTrips(
  events: CalendarEvent[],
  parents: readonly Pick<Member, 'id' | 'name'>[],
  from: string,
  to: string,
  tz: string,
): CalendarEvent[] {
  const named = new Set(events.filter((e) => isNamedTrip(e, parents)));
  if (!named.size) return events;
  const vacations = events.filter(isVacation);
  const holidays = new Set(events.filter((e) => e.origin === 'holiday' && !isSchoolHoliday(e)).flatMap((e) => daysOf(e, tz)));
  const onLeave = (e: CalendarEvent) => {
    const id = e.memberIds[0]!;
    const leave = new Set(vacations.filter((v) => !v.memberIds.length || v.memberIds.includes(id)).flatMap((v) => daysOf(v, tz)));
    const days = daysOf(e, tz).filter((d) => d >= from && d <= to);
    const work = days.filter((d) => weekday(d) < 6 && !holidays.has(d));
    const check = work.length ? work : days;
    return check.length > 0 && check.every((d) => leave.has(d));
  };
  return events.map((e) => (named.has(e) && !onLeave(e) ? { ...e, trip: true as const } : e));
}
