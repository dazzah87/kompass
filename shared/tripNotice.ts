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
export interface TripNotice { userId: string; message: PushMessage }

const dm = (d: string) => `${WEEKDAYS[weekday(d) - 1]} ${Number(d.slice(8))}.${Number(d.slice(5, 7))}.`;
const name = (members: Pick<Member, 'id' | 'name'>[], id: string) => members.find((m) => m.id === id)?.name ?? '';

/** Nachrichten für morgen: nur wenn morgen eine Reise eines Elternteils beginnt. parentIds = Eltern (mind. zwei). */
export function tripNotices(events: readonly Ev[], users: readonly ReminderUser[], tomorrow: string, parentIds: readonly string[],
  members: Pick<Member, 'id' | 'name'>[], tz: string): TripNotice[] {
  if (parentIds.length < 2) return [];
  const trips = events.filter(isTrip).map((e) => ({ e, days: daysOf(e, tz) })).filter((t) => t.days.includes(tomorrow));
  const awayIds = (pred: (t: (typeof trips)[number]) => boolean) => new Set(trips.filter(pred).flatMap((t) => t.e.memberIds).filter((id) => parentIds.includes(id)));
  const starting = awayIds((t) => t.days[0] === tomorrow);
  if (!starting.size) return [];
  const away = awayIds(() => true);
  const line = (id: string) => {
    const t = trips.find((x) => x.e.memberIds.includes(id))!;
    const last = t.days[t.days.length - 1]!;
    return `${name(members, id)}: ${t.e.title}${last === tomorrow ? '' : ` bis ${dm(last)}`}`;
  };
  const both = parentIds.every((id) => away.has(id));
  const tag = `reise-${tomorrow}`;
  return users.filter((u) => u.memberId && parentIds.includes(u.memberId)).flatMap((u): TripNotice[] => {
    if (both) return [{ userId: u.id, message: { title: 'Morgen seid ihr beide unterwegs', body: `Wer betreut die Kinder? ${parentIds.map(line).join(' · ')}`, url: '/', tag } }];
    if (away.has(u.memberId!)) return [];
    return [{ userId: u.id, message: { title: 'Morgen bist du allein', body: [...away].map(line).join(' · '), url: '/', tag } }];
  });
}
