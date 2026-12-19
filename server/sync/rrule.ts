// Serien-Regeln fuer Google/CalDAV (RFC 5545 RRULE) – rein und getestet.
import type { EventRepeat } from '../../shared/types.ts';
import { addDay, zonedTime } from '../../shared/zone.ts';
import { TZ } from '../config.ts';

const FREQ: Record<Exclude<EventRepeat, 'none'>, string> = {
  daily: 'FREQ=DAILY',
  weekly: 'FREQ=WEEKLY',
  biweekly: 'FREQ=WEEKLY;INTERVAL=2',
  monthly: 'FREQ=MONTHLY',
  yearly: 'FREQ=YEARLY',
};

/** Ende des Tages `until` in Ortszeit, als UTC-Stempel: Berlin 2027-03-31 ⇒ 20270331T215959Z (Sommerzeit).
 *  Ein fester „T235959Z“ hängte bei Terminen kurz nach Mitternacht ein Vorkommen zu viel an. */
const untilUtc = (until: string, tz: string) =>
  new Date(zonedTime(addDay(until, 1), '00:00', tz) - 1000)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');

/** 'weekly' + '2027-03-31' -> 'FREQ=WEEKLY;UNTIL=20270331T215959Z' (ganztaegig: UNTIL=20270331) */
export function toRRule(repeat: EventRepeat, until: string | null, allDay: boolean, tz = TZ): string | null {
  if (repeat === 'none') return null;
  const u = until ? `;UNTIL=${allDay ? until.replace(/-/g, '') : untilUtc(until, tz)}` : '';
  return FREQ[repeat] + u;
}
