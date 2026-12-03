// Serien-Regeln fuer Google/CalDAV (RFC 5545 RRULE) – rein und getestet.
import type { EventRepeat } from '../../shared/types.js';

const FREQ: Record<Exclude<EventRepeat, 'none'>, string> = {
  daily: 'FREQ=DAILY', weekly: 'FREQ=WEEKLY', biweekly: 'FREQ=WEEKLY;INTERVAL=2', monthly: 'FREQ=MONTHLY', yearly: 'FREQ=YEARLY',
};

/** 'weekly' + '2027-03-31' -> 'FREQ=WEEKLY;UNTIL=20270331T235959Z' (ganztaegig: UNTIL=20270331) */
export function toRRule(repeat: EventRepeat, until: string | null, allDay: boolean): string | null {
  if (repeat === 'none') return null;
  const u = until ? `;UNTIL=${until.replace(/-/g, '')}${allDay ? '' : 'T235959Z'}` : '';
  return FREQ[repeat] + u;
}
