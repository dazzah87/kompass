// Karte „Heute“ im Bereich HomeKit (rein): was heute ansteht – Ganztägiges, was läuft, was noch kommt, offene Aufgaben.
import { freeByEvents, showsToday } from '../../shared/kidday';
import { isSchoolDay } from '../../shared/todos';
import type { CalendarEvent, Todo } from '../../shared/types';
import { allDayOn } from './allday';
import { dayKey } from './date';
import { nowAndNext } from './nowNext';

export interface DaySummary {
  /** ein Satz oben: „Noch 3 Termine“, „Heute steht nichts mehr an“ … */
  headline: string;
  /** Ganztägiges (Feiertage, Ferien, Geburtstage …) */
  allDay: string[];
  running: CalendarEvent[];
  next: CalendarEvent[];
  /** Termine nach `next`, die nicht mehr in die Karte passen */
  more: number;
  /** offene Aufgaben (Liste „Aufgaben“) für heute; null = Aufgaben ausgeschaltet oder heute keine */
  chores: { open: number; total: number } | null;
}

export function daySummary(events: CalendarEvent[], todos: Todo[] | null, now: Date, max = 4): DaySummary {
  const today = dayKey(now);
  const { running, next: all } = nowAndNext(events, now, 50);
  const next = all.slice(0, Math.max(0, max - running.length));
  const left = running.length + all.length;
  const timedToday = events.some((e) => !e.allDay && dayKey(new Date(e.start)) === today);
  const headline = left === 0 ? (timedToday ? 'Heute steht nichts mehr an' : 'Heute keine Termine')
    : all.length === 0 ? 'Gerade der letzte Termin heute'
    : `Noch ${all.length} ${all.length === 1 ? 'Termin' : 'Termine'} heute`;
  let chores: DaySummary['chores'] = null;
  if (todos) {
    const school = isSchoolDay(today, freeByEvents(events));
    const list = todos.filter((t) => t.list === 'chores' && showsToday(t, today, t.doneAt ? dayKey(new Date(t.doneAt)) : null, school));
    if (list.length) chores = { open: list.filter((t) => !t.done).length, total: list.length };
  }
  return { headline, allDay: allDayOn(events, now).map((e) => e.title), running, next, more: all.length - next.length, chores };
}
