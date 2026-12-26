// Reise am Titel „Name in Ort“ erkennen (rein): „Nutzer 1 in HH“, „Nutzer 1 nach Köln“ – so trägt die Familie Dienstreisen ein,
// ohne „Dienstreise“ dazuzuschreiben. Braucht die Namen der Eltern, deshalb setzt der Server das Kennzeichen `trip`
// (server/calendar.ts); shared/business.ts wertet es aus.
import { isLong } from './business.ts';
import type { CalendarEvent, Member } from './types.ts';
import { isSchoolHoliday } from './holidays.ts';
import { daysOf, isVacation } from './vacation.ts';
import { addDay, weekday } from './zone.ts';

/** „in …“, das kein Ort ist, an dem man dienstlich wäre – ganze Wörter, bei Klinik, Therapie, Teilzeit … auch als Wortende (Rehaklinik) */
const NOT_A_PLACE =
  /^(elternzeit|mutterschutz|kurzarbeit|rente|pension|karenz|krankenstand|reha|rehazentrum|rehabilitation|kur|quarantäne|kita|schule|hause|homeoffice|home|bereitschaft|ferien|[a-zäöüß-]*(teilzeit|klinik|klinikum|krankenhaus|therapie|therapiezentrum|behandlung|maßnahme|sanatorium|psychiatrie|-kur))(?![a-zäöüß])/i;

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

/** So viele Tage vor und nach der Reise zählen mit: genug bis zum nächsten Arbeitstag, auch über Ostern und Weihnachten */
const AROUND = 4;

/** Tage, die `markNamedTrips` für die Reisen in `events` kennen muss (jeweils inklusive); ohne solche Reisen null */
export function tripContext(
  events: readonly CalendarEvent[],
  parents: readonly Pick<Member, 'id' | 'name'>[],
  tz: string,
): { first: string; last: string } | null {
  const days = events
    .filter((e) => isNamedTrip(e, parents))
    .flatMap((e) => daysOf(e, tz))
    .sort();
  return days.length ? { first: addDay(days[0]!, -AROUND), last: addDay(days.at(-1)!, AROUND) } : null;
}

/** Kennzeichnet Reisen „Name in Ort“ (`trip`). Hat die Person an allen Arbeitstagen der Reise schon Urlaub (eigenen oder für die
 *  ganze Familie), sagt der Titel nur, wo sie im Urlaub ist: keine Dienstreise. Liegt die Reise nur auf freien Tagen, genügt Urlaub
 *  am Arbeitstag davor oder danach. Mit „Dienstreise“ im Titel gilt sie trotzdem.
 *  around = alle Termine im Zeitraum von `tripContext`: Zeigt `events` nur einen Teil der Reise (Tagesansicht, Hinweis am Vorabend),
 *  fiele die Entscheidung sonst je nach Ausschnitt anders aus. */
export function markNamedTrips(
  events: CalendarEvent[],
  parents: readonly Pick<Member, 'id' | 'name'>[],
  tz: string,
  around: readonly CalendarEvent[] = events,
): CalendarEvent[] {
  const named = new Set(events.filter((e) => isNamedTrip(e, parents)));
  if (!named.size) return events;
  const vacations = around.filter(isVacation);
  const holidays = new Set(around.filter((e) => e.origin === 'holiday' && !isSchoolHoliday(e)).flatMap((e) => daysOf(e, tz)));
  const works = (d: string) => weekday(d) < 6 && !holidays.has(d);
  /** Nächster Arbeitstag vor (step -1) bzw. nach (1) dem Tag */
  const nextWork = (day: string, step: 1 | -1) =>
    Array.from({ length: AROUND }, (_, i) => addDay(day, step * (i + 1)))
      .filter(works)
      .slice(0, 1);
  const onLeave = (e: CalendarEvent) => {
    const id = e.memberIds[0]!;
    const leave = new Set(vacations.filter((v) => !v.memberIds.length || v.memberIds.includes(id)).flatMap((v) => daysOf(v, tz)));
    const days = daysOf(e, tz);
    const work = days.filter(works);
    if (work.length) return work.every((d) => leave.has(d));
    return days.every((d) => leave.has(d)) || [...nextWork(days[0]!, -1), ...nextWork(days.at(-1)!, 1)].some((d) => leave.has(d));
  };
  return events.map((e) => (named.has(e) && !onLeave(e) ? { ...e, trip: true as const } : e));
}
