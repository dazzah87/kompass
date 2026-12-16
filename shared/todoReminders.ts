// Aufgaben-Erinnerungen (rein): pruefen, wann eine offene Aufgabe erinnert, Beschriftung, Nachrichtentext.
import { concerns, MAX_CATCH_UP_MS, type PushMessage, type ReminderUser } from './reminders.ts';
import type { Repeat, Todo, TodoRemind } from './types.ts';
import { isSchoolDay, todoPeople } from './todos.ts';
import { isTime } from './dates.ts';
import { localDay, weekday, zonedTime } from './zone.ts';

export const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v));
const int = (v: unknown, min: number, max: number) =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? (v as number) : undefined;

/** Eingabe pruefen: passt zur Wiederholung, sonst null (= keine Erinnerung) */
export function normalizeRemind(v: unknown, repeat: Repeat): TodoRemind | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (!isTime(o.time)) return null;
  if (repeat === 'none') return isDay(o.date) ? { time: o.time, date: o.date } : null;
  if (repeat === 'weekly') {
    const w = int(o.weekday, 1, 7);
    return w ? { time: o.time, weekday: w } : null;
  }
  if (repeat === 'monthly') {
    const d = int(o.monthDay, 1, 28);
    return d ? { time: o.time, monthDay: d } : null;
  }
  return { time: o.time };
}

/** Erinnert die Aufgabe an diesem Ortstag? free = Feiertag/Schulferien (für „an Schultagen“) */
export function remindsOn(t: Pick<Todo, 'repeat' | 'remind'>, day: string, free?: (day: string) => boolean): boolean {
  const r = t.remind;
  if (!r) return false;
  if (t.repeat === 'school') return isSchoolDay(day, free);
  if (t.repeat === 'none') return r.date === day;
  if (t.repeat === 'weekly') return weekday(day) === r.weekday;
  if (t.repeat === 'monthly') return Number(day.slice(8)) === r.monthDay;
  return true;
}

export interface DueTodo {
  userId: string;
  todo: Todo;
  at: number;
}

/** Offene Aufgaben, deren Erinnerung in (from, to] faellt – je Person nach „Meine/Alle“.
 *  free = Tag frei für die Person der Aufgabe (Feiertag, Ferien, „schulfrei“; null = Aufgabe für alle) */
export function dueTodoReminders(
  todos: Todo[],
  users: ReminderUser[],
  from: number,
  to: number,
  tz: string,
  kids?: ReadonlySet<string>,
  free?: (day: string, memberId: string | null) => boolean,
  catchUp = MAX_CATCH_UP_MS,
): DueTodo[] {
  const start = Math.max(from, to - catchUp);
  const days = [...new Set([localDay(start, tz), localDay(to, tz)])];
  const out: DueTodo[] = [];
  for (const t of todos) {
    if (t.done || !t.remind) continue;
    for (const day of days) {
      if (!remindsOn(t, day, free && ((d) => free(d, t.memberId)))) continue;
      const at = zonedTime(day, t.remind.time, tz);
      if (at <= start || at > to) continue;
      const asEvent = { memberIds: todoPeople(t) };
      for (const u of users) if (concerns(asEvent, u, kids)) out.push({ userId: u.id, todo: t, at });
    }
  }
  return out;
}

/** Kurz fuer die Liste: „⏰ 18:00“, „⏰ Di 18:00“, „⏰ am 5. 18:00“, „⏰ 12.03. 18:00“ */
export function remindLabel(t: Pick<Todo, 'repeat' | 'remind'>): string {
  const r = t.remind;
  if (!r) return '';
  if (t.repeat === 'weekly' && r.weekday) return `${WEEKDAYS[r.weekday - 1]} ${r.time}`;
  if (t.repeat === 'monthly' && r.monthDay) return `am ${r.monthDay}. ${r.time}`;
  if (t.repeat === 'none' && r.date) return `${r.date.slice(8)}.${r.date.slice(5, 7)}. ${r.time}`;
  return r.time;
}

/** who: „für Nutzer 3“ (forKids in shared/reminders.ts) oder nichts */
export const todoMessage = (t: Todo, who?: string): PushMessage => ({
  title: `☑︎ ${t.title}`,
  body: [t.remind ? `Noch offen (seit ${t.remind.time} Uhr)` : 'Noch offen', who].filter(Boolean).join(' · '),
  url: t.list === 'chores' ? '/#/chores' : '/#/lists',
  tag: `todo-${t.id}`,
});

/** Vorschlag beim Einschalten: heute/naechster passender Tag, 18:00 */
export function defaultRemind(repeat: Repeat, today: string): TodoRemind {
  if (repeat === 'none') return { time: '18:00', date: today };
  if (repeat === 'weekly') return { time: '18:00', weekday: weekday(today) };
  if (repeat === 'monthly') return { time: '18:00', monthDay: Math.min(28, Number(today.slice(8))) };
  return { time: '18:00' };
}
