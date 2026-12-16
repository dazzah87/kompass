// Ortszeit in einer Zeitzone (z. B. Europe/Berlin) ohne Zusatzpaket: Tag, Wochentag, „18:00 am 10.03.“ als Zeitpunkt.
import { dateParts, timeParts } from './dates.ts';

/** Intl.DateTimeFormat je Zeitzone nur einmal bauen: das Anlegen ist teuer (gemessen ~60-mal langsamer als
 *  Wiederverwenden) – die Urlaubsansicht rechnet hunderte Tage */
const formats = new Map<string, Intl.DateTimeFormat>();
function format(kind: 'offset' | 'day', tz: string): Intl.DateTimeFormat {
  const key = `${kind}|${tz}`;
  let f = formats.get(key);
  if (!f) {
    f =
      kind === 'offset'
        ? new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' })
        : new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
    formats.set(key, f);
  }
  return f;
}

/** Abstand der Zeitzone zu UTC in Minuten zu einem Zeitpunkt (Sommerzeit beachtet) */
export function tzOffsetMinutes(utcMs: number, tz: string): number {
  const part =
    format('offset', tz)
      .formatToParts(new Date(utcMs))
      .find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
  const m = /GMT([+-])(\d+)(?::(\d+))?/.exec(part);
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0)) : 0;
}

/** Zeitpunkt (ms) fuer Ortsdatum + Uhrzeit, z. B. ('2026-03-29', '18:00', 'Europe/Berlin') */
export function zonedTime(day: string, hhmm: string, tz: string): number {
  const [h, mi] = timeParts(hhmm);
  return zonedMs(day, (h * 60 + mi) * 60_000, tz);
}

/** Zeitpunkt (ms) fuer Ortsdatum + Millisekunden seit Mitternacht (Ortszeit) */
export function zonedMs(day: string, msOfDay: number, tz: string): number {
  const [y, mo, d] = dateParts(day);
  const guess = Date.UTC(y, mo - 1, d) + msOfDay;
  const first = guess - tzOffsetMinutes(guess, tz) * 60_000;
  // zweiter Durchgang: am Tag der Zeitumstellung stimmt der erste Abstand evtl. nicht
  return guess - tzOffsetMinutes(first, tz) * 60_000;
}

/** Millisekunden seit Mitternacht (Ortszeit) eines Zeitpunkts */
export const msOfLocalDay = (ms: number, tz: string) => {
  const local = ms + tzOffsetMinutes(ms, tz) * 60_000;
  return ((local % 86_400_000) + 86_400_000) % 86_400_000;
};

/** Ortsdatum + n Monate; der 31. wird im kürzeren Monat zum Monatsletzten (wie date-fns addMonths) */
export function addMonth(day: string, n: number): string {
  const [y, m, d] = dateParts(day);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}

/** Ortsdatum YYYY-MM-DD eines Zeitpunkts */
export const localDay = (ms: number, tz: string) => format('day', tz).format(ms);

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
