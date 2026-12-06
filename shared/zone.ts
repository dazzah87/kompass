// Ortszeit in einer Zeitzone (z. B. Europe/Berlin) ohne Zusatzpaket: Tag, Wochentag, „18:00 am 10.03.“ als Zeitpunkt.
import { dateParts, timeParts } from './dates.ts';

/** Abstand der Zeitzone zu UTC in Minuten zu einem Zeitpunkt (Sommerzeit beachtet) */
export function tzOffsetMinutes(utcMs: number, tz: string): number {
  const part = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' })
    .formatToParts(new Date(utcMs)).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
  const m = /GMT([+-])(\d+)(?::(\d+))?/.exec(part);
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0)) : 0;
}

/** Zeitpunkt (ms) fuer Ortsdatum + Uhrzeit, z. B. ('2026-03-29', '18:00', 'Europe/Berlin') */
export function zonedTime(day: string, hhmm: string, tz: string): number {
  const [y, mo, d] = dateParts(day);
  const [h, mi] = timeParts(hhmm);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const first = guess - tzOffsetMinutes(guess, tz) * 60_000;
  // zweiter Durchgang: am Tag der Zeitumstellung stimmt der erste Abstand evtl. nicht
  return guess - tzOffsetMinutes(first, tz) * 60_000;
}

/** Ortsdatum YYYY-MM-DD eines Zeitpunkts */
export const localDay = (ms: number, tz: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);

/** Wochentag eines Ortsdatums: 1 = Montag … 7 = Sonntag */
export function weekday(day: string): number {
  const [y, m, d] = dateParts(day);
  return ((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7) + 1;
}

/** Montag der Woche eines Ortsdatums (YYYY-MM-DD) */
export const mondayKey = (day: string) => addDay(day, 1 - weekday(day));

/** Ortsdatum + n Tage */
export function addDay(day: string, n: number): string {
  const [y, m, d] = dateParts(day);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
