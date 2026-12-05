// Countdown für Vorfreude (rein): „Wie oft noch schlafen?“ bis Urlaub, Geburtstag, Ferienbeginn – für „Mein Tag“.
import type { CalendarEvent } from './types.ts';
import { firstDay, isVacation } from './vacation.ts';

export interface Countdown { title: string; icon: string; day: string; sleeps: number }

type Ev = Pick<CalendarEvent, 'title' | 'start' | 'end' | 'allDay' | 'origin' | 'memberIds' | 'local' | 'calendarName'>;
/** Nächte zwischen zwei Tagen (YYYY-MM-DD) */
const nights = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400_000);
const strip = (t: string) => t.replace(/^[🎒🎉🎂]\s*/u, '').replace(/\s*\([A-Z, ]+\)$/, '');

/** Worauf sich das Kind freuen kann (ab heute, höchstens `horizon` Tage voraus): eigener oder Familien-Urlaub,
 *  Geburtstage der Familie (eigener zuerst benannt), Beginn der Schulferien. Nächstes zuerst, höchstens `max`. */
export function countdowns(events: Ev[], memberId: string, today: string, max = 3, horizon = 100): Countdown[] {
  const out: Countdown[] = [];
  for (const e of events) {
    const day = firstDay(e);
    const sleeps = nights(today, day);
    if (sleeps < 0 || sleeps > horizon) continue;
    if (isVacation(e) && (e.memberIds.length === 0 || e.memberIds.includes(memberId))) out.push({ title: e.title, icon: '🏖️', day, sleeps });
    else if (e.origin === 'birthday') out.push({ title: e.memberIds.includes(memberId) ? 'Mein Geburtstag' : strip(e.title), icon: '🎂', day, sleeps });
    else if (e.origin === 'holiday' && e.calendarName === 'Schulferien') out.push({ title: strip(e.title), icon: '🌞', day, sleeps });
  }
  const seen = new Set<string>();
  return out.sort((a, b) => a.sleeps - b.sleeps || a.title.localeCompare(b.title))
    .filter((c) => !seen.has(c.title + c.day) && seen.add(c.title + c.day)).slice(0, max);
}

/** Kindgerecht: „heute!“, „morgen!“, „noch 3-mal schlafen“ */
export const sleepsLabel = (n: number) => (n === 0 ? 'heute!' : n === 1 ? 'morgen!' : `noch ${n}-mal schlafen`);

/** Zum Vorlesen: „Noch 3-mal schlafen bis Urlaub Ostsee.“ */
export const countdownText = (list: Countdown[]) =>
  list.map((c) => (c.sleeps === 0 ? `Heute: ${c.title}!` : c.sleeps === 1 ? `Morgen: ${c.title}!` : `Noch ${c.sleeps}-mal schlafen bis ${c.title}.`)).join(' ');
