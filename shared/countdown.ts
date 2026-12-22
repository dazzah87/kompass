// Countdown für Vorfreude (rein): „Wie oft noch schlafen?“ bis Urlaub, Geburtstag, Ferienbeginn – für „Mein Tag“.
import { isSchoolHoliday } from './holidays.ts';
import type { CalendarEvent } from './types.ts';
import { firstDay, isVacation } from './vacation.ts';

export interface Countdown {
  title: string;
  icon: string;
  day: string;
  sleeps: number;
}

type Ev = Pick<CalendarEvent, 'title' | 'start' | 'end' | 'allDay' | 'origin' | 'memberIds' | 'local' | 'calendarName'>;
/** Nächte zwischen zwei Tagen (YYYY-MM-DD) */
const nights = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400_000);
/** Ferien-Symbol nach Jahreszeit des Ferienbeginns: Winter-/Weihnachtsferien ❄️, Oster-/Pfingstferien 🌷, Sommer 🌞, Herbst 🍂 */
export const holidayIcon = (day: string) => {
  const m = Number(day.slice(5, 7));
  return m === 12 || m <= 2 ? '❄️' : m <= 5 ? '🌷' : m <= 8 ? '🌞' : '🍂';
};
const strip = (t: string) => t.replace(/^[🎒🎉🎂]\s*/u, '').replace(/\s*\([A-Z, ]+\)$/, '');

/** Worauf sich das Kind freuen kann (ab heute, höchstens `horizon` Tage voraus): eigener oder Familien-Urlaub,
 *  Geburtstage der Familie (eigener zuerst benannt), Beginn der Schulferien, Termine mit „Vorfreude“ (Oma kommt, Weihnachten). Nächstes zuerst, höchstens `max`. */
/** Höchstens drei Wochen voraus: „56-mal schlafen“ ist für Kinder zu weit weg, um sich darauf zu freuen */
export const COUNTDOWN_DAYS = 21;

/** memberId null = Gerät ohne eigene Person (Wand-iPad): was irgendwen in der Familie betrifft */
export function countdowns(events: Ev[], memberId: string | null, today: string, max = 3, horizon = COUNTDOWN_DAYS): Countdown[] {
  const out: Countdown[] = [];
  const mine = (e: Ev) => memberId === null || e.memberIds.length === 0 || e.memberIds.includes(memberId);
  for (const e of events) {
    const day = firstDay(e);
    const sleeps = nights(today, day);
    if (sleeps < 0 || sleeps > horizon) continue;
    if (isVacation(e) && mine(e)) out.push({ title: e.title, icon: '🏖️', day, sleeps });
    else if (e.origin === 'birthday')
      out.push({
        title: memberId !== null && e.memberIds.includes(memberId) ? 'Mein Geburtstag' : strip(e.title),
        icon: '🎂',
        day,
        sleeps,
      });
    else if (isSchoolHoliday(e)) out.push({ title: strip(e.title), icon: holidayIcon(day), day, sleeps });
    else if (e.local?.countdown && mine(e)) out.push({ title: e.title, icon: '🎉', day, sleeps });
  }
  const seen = new Set<string>();
  return out
    .sort((a, b) => a.sleeps - b.sleeps || a.title.localeCompare(b.title))
    .filter((c) => !seen.has(c.title + c.day) && seen.add(c.title + c.day))
    .slice(0, max);
}

/** Kindgerecht: „heute!“, „morgen!“, „übermorgen!“, „noch 3-mal schlafen“ („übermorgen“ verstehen Kinder ab etwa 5) */
export const sleepsLabel = (n: number) => (n === 0 ? 'heute!' : n === 1 ? 'morgen!' : n === 2 ? 'übermorgen!' : `noch ${n}-mal schlafen`);

/** Zum Vorlesen: „Noch 3-mal schlafen bis Urlaub Ostsee.“ */
export const countdownText = (list: Countdown[]) =>
  list
    .map((c) =>
      c.sleeps === 0
        ? `Heute: ${c.title}!`
        : c.sleeps === 1
          ? `Morgen: ${c.title}!`
          : c.sleeps === 2
            ? `Übermorgen: ${c.title}!`
            : `Noch ${c.sleeps}-mal schlafen bis ${c.title}.`,
    )
    .join(' ');
