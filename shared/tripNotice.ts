// Erinnerung am Vorabend einer Dienstreise (rein): um 18 Uhr an den Elternteil, der da bleibt („Morgen bist du allein“),
// bzw. an beide, wenn beide unterwegs sind („Wer betreut die Kinder?“). Nur in Familien mit Kindern.
import { isTrip } from './business.ts';
import { MAX_CATCH_UP_MS, type PushMessage, type ReminderUser } from './reminders.ts';
import { WEEKDAYS } from './todoReminders.ts';
import type { CalendarEvent, Member } from './types.ts';
import { daysOf } from './vacation.ts';
import { addDay, localDay, weekday, zonedTime } from './zone.ts';

export const TRIP_NOTICE_AT = '18:00';

/** Liegt heute `time` in (from, to]? Dann der morgige Tag, sonst null (wie die Wochenvorschau, nur jeden Tag) */
export function tripNoticeDue(from: number, to: number, tz: string, time = TRIP_NOTICE_AT): string | null {
  const start = Math.max(from, to - MAX_CATCH_UP_MS);
  for (const day of new Set([localDay(start, tz), localDay(to, tz)])) {
    const at = zonedTime(day, time, tz);
    if (at > start && at <= to) return addDay(day, 1);
  }
  return null;
}

type Ev = Pick<CalendarEvent, 'title' | 'start' | 'end' | 'allDay' | 'origin' | 'memberIds'>;
export interface TripNotice {
  userId: string;
  message: PushMessage;
}

const dm = (d: string) => `${WEEKDAYS[weekday(d) - 1]} ${Number(d.slice(8))}.${Number(d.slice(5, 7))}.`;
const name = (members: Pick<Member, 'id' | 'name'>[], id: string) => members.find((m) => m.id === id)?.name ?? '';

/** Nachrichten für morgen: nur wenn ein Elternteil morgen wegfährt, der heute noch da ist (läuft schon eine Reise,
 *  kam die Nachricht schon). parentIds = Eltern (mind. zwei). Wer „Dienstreisen“ abgeschaltet hat, bekommt nichts. */
export function tripNotices(
  events: readonly Ev[],
  users: readonly ReminderUser[],
  tomorrow: string,
  parentIds: readonly string[],
  members: Pick<Member, 'id' | 'name'>[],
  tz: string,
): TripNotice[] {
  if (parentIds.length < 2) return [];
  const today = addDay(tomorrow, -1);
  const trips = events
    .filter(isTrip)
    .map((e) => ({ e, days: daysOf(e, tz) }))
    .filter((t) => t.days.includes(tomorrow));
  const of = (id: string) => trips.filter((t) => t.e.memberIds.includes(id));
  const away = new Set(parentIds.filter((id) => of(id).length > 0));
  const starting = [...away].filter((id) => !of(id).some((t) => t.days.includes(today)));
  if (!starting.length) return [];
  const line = (id: string) => {
    // die Reise, die morgen beginnt, sonst die am längsten laufende
    const t = of(id).find((x) => x.days[0] === tomorrow) ?? of(id).sort((a, b) => b.days.length - a.days.length)[0]!;
    const last = t.days[t.days.length - 1]!;
    return `${name(members, id)}: ${t.e.title}${last === tomorrow ? '' : ` bis ${dm(last)}`}`;
  };
  const both = parentIds.every((id) => away.has(id));
  const tag = `reise-${tomorrow}`;
  return users
    .filter((u) => u.memberId && parentIds.includes(u.memberId) && u.reminders.trips !== false)
    .flatMap((u): TripNotice[] => {
      if (both)
        return [
          {
            userId: u.id,
            message: {
              title: 'Morgen seid ihr beide unterwegs',
              body: `Wer betreut die Kinder? ${parentIds.map(line).join(' · ')}`,
              url: '/',
              tag,
            },
          },
        ];
      if (away.has(u.memberId!)) return [];
      return [{ userId: u.id, message: { title: 'Morgen bist du allein', body: [...away].map(line).join(' · '), url: '/', tag } }];
    });
}
