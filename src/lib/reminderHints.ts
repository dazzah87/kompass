// Erinnerungen aus Google (rein): welche gerade fällig sind (Hinweis oben) und wie sie im Termin heißen.
// Eine Erinnerung ist fällig ab ihrem Zeitpunkt (Beginn − Minuten) bis zum Beginn des Termins.
import { differenceInCalendarDays, parseISO } from 'date-fns';
import type { CalendarEvent } from '../../shared/types';
import { fmt } from './fmt';
import { soonText } from './nowNext';

type Ev = Pick<CalendarEvent, 'id' | 'start' | 'end' | 'allDay' | 'reminders' | 'origin'>;

/** Beginn in ms – ganztags: Mitternacht des ersten Tages (Ortszeit) */
const beginOf = (e: Pick<CalendarEvent, 'start'>) => parseISO(e.start).getTime();

/** Ab wann der Hinweis steht: die früheste Erinnerung */
const firstAt = (e: Ev) => beginOf(e) - Math.max(...e.reminders!) * 60_000;

/** Schlüssel zum Wegtippen: derselbe Termin an einem anderen Tag (Serie) ist ein neuer Hinweis */
export const hintKey = (e: Pick<CalendarEvent, 'id' | 'start'>) => `${e.id}|${e.start}`;

/** Fällige Hinweise, nach Beginn sortiert – ohne weggetippte */
export function dueHints<T extends Ev>(events: T[], now: Date, hidden: ReadonlySet<string> = new Set(), max = 3): T[] {
  const t = now.getTime();
  const seen = new Set<string>();
  return (
    events
      .filter(
        (e) =>
          e.reminders?.length &&
          e.origin !== 'holiday' &&
          e.origin !== 'birthday' &&
          firstAt(e) <= t &&
          beginOf(e) > t &&
          !hidden.has(hintKey(e)),
      )
      // derselbe Termin doppelt geliefert ⇒ ein Hinweis
      .filter((e) => !seen.has(hintKey(e)) && Boolean(seen.add(hintKey(e))))
      .sort((a, b) => beginOf(a) - beginOf(b))
      .slice(0, max)
  );
}

const dayWord = (d: Date, now: Date) => {
  const n = differenceInCalendarDays(d, now);
  return n === 0 ? 'heute' : n === 1 ? 'morgen' : n === 2 ? 'übermorgen' : fmt(d, 'EEEE, d.M.');
};

/** „in 30 Min.“ (heute) · „morgen um 09:00“ · „übermorgen“ (ganztags) */
export function whenText(e: Pick<CalendarEvent, 'start' | 'end' | 'allDay'>, now: Date): string {
  const d = parseISO(e.start);
  if (e.allDay) return dayWord(d, now);
  if (differenceInCalendarDays(d, now) === 0) return soonText(e, now);
  return `${dayWord(d, now)} um ${fmt(d, 'HH:mm')}`;
}

const amount = (min: number) => {
  if (min % 1440 === 0) return min === 1440 ? '1 Tag' : `${min / 1440} Tage`;
  if (min % 60 === 0) return `${min / 60} Std.`;
  return min < 60 ? `${min} Min.` : `${Math.floor(min / 60)} Std. ${min % 60} Min.`;
};

/** Eine Erinnerung als Text: „30 Min. vorher“, „1 Tag vorher“; ganztags „am Vortag um 09:00“ */
export function leadText(min: number, allDay: boolean): string {
  if (min === 0) return allDay ? 'am Tag um 00:00' : 'zu Beginn';
  if (!allDay) return `${amount(min)} vorher`;
  const days = Math.ceil(min / 1440);
  const clock = days * 1440 - min; // Minuten nach Mitternacht des Erinnerungstags
  const at = `${String(Math.floor(clock / 60)).padStart(2, '0')}:${String(clock % 60).padStart(2, '0')}`;
  return `${days === 1 ? 'am Vortag' : `${days} Tage vorher`} um ${at}`;
}

/** Alle Erinnerungen eines Termins: „30 Min. vorher · 1 Tag vorher“ (nächste zuerst) */
export const remindersText = (e: Pick<CalendarEvent, 'reminders' | 'allDay'>) =>
  (e.reminders ?? []).map((m) => leadText(m, e.allDay)).join(' · ');

/** Gerätespeicher: weggetippte Hinweise (Schlüssel ⇒ Beginn des Termins; danach wird der Eintrag vergessen) */
export const HIDDEN_KEY = 'pk.reminderHidden';

export function loadHidden(storage: Pick<Storage, 'getItem'> | null, now: number): Set<string> {
  try {
    const all = JSON.parse(storage?.getItem(HIDDEN_KEY) ?? '{}') as Record<string, number>;
    return new Set(Object.keys(all).filter((k) => typeof all[k] === 'number' && all[k] > now));
  } catch {
    return new Set();
  }
}

export function hideHint(storage: Pick<Storage, 'getItem' | 'setItem'> | null, e: Pick<CalendarEvent, 'id' | 'start'>, now: number): void {
  try {
    const all = JSON.parse(storage?.getItem(HIDDEN_KEY) ?? '{}') as Record<string, number>;
    const kept = Object.fromEntries(Object.entries(all).filter(([, until]) => typeof until === 'number' && until > now));
    storage?.setItem(HIDDEN_KEY, JSON.stringify({ ...kept, [hintKey(e)]: beginOf(e) }));
  } catch {
    /* privat/voll: dann nur bis zum Neuladen weg */
  }
}
