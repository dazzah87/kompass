import { describe, expect, it } from 'vitest';
import type { ReminderUser } from './reminders.ts';
import { defaultRemind, dueTodoReminders, normalizeRemind, remindLabel, remindsOn, todoMessage } from './todoReminders.ts';
import type { Todo } from './types.ts';
import { zonedTime } from './zone.ts';

const TZ = 'Europe/Berlin';
const todo = (p: Partial<Todo>): Todo => ({
  id: 't1',
  title: 'Müll rausbringen',
  list: 'chores',
  memberId: 'm-1',
  done: false,
  doneAt: null,
  repeat: 'weekly',
  remind: { time: '18:00', weekday: 2 },
  createdAt: '',
  createdBy: null,
  ...p,
});
const user = (p: Partial<ReminderUser> = {}): ReminderUser => ({
  id: 'u1',
  memberId: 'm-1',
  reminders: { lead: 15, scope: 'mine', weekly: true, weeklyAt: '18:00', trips: true },
  ...p,
});
const at = zonedTime('2026-03-10', '18:00', TZ); // Dienstag

describe('normalizeRemind', () => {
  it('passt zur Wiederholung, sonst keine Erinnerung', () => {
    expect(normalizeRemind({ time: '18:00', date: '2026-03-10' }, 'none')).toEqual({ time: '18:00', date: '2026-03-10' });
    expect(normalizeRemind({ time: '18:00' }, 'none')).toBeNull();
    expect(normalizeRemind({ time: '7:00' }, 'daily')).toBeNull();
    expect(normalizeRemind({ time: '07:00', weekday: 9 }, 'daily')).toEqual({ time: '07:00' });
    expect(normalizeRemind({ time: '07:00', weekday: 8 }, 'weekly')).toBeNull();
    expect(normalizeRemind({ time: '07:00', weekday: 7 }, 'weekly')).toEqual({ time: '07:00', weekday: 7 });
    expect(normalizeRemind({ time: '07:00', monthDay: 31 }, 'monthly')).toBeNull();
    expect(normalizeRemind({ time: '24:00' }, 'daily')).toBeNull();
    expect(normalizeRemind(null, 'daily')).toBeNull();
  });
});

describe('remindsOn', () => {
  it('nach Rhythmus', () => {
    expect(remindsOn(todo({}), '2026-03-10')).toBe(true);
    expect(remindsOn(todo({}), '2026-03-11')).toBe(false);
    expect(remindsOn(todo({ repeat: 'daily', remind: { time: '18:00' } }), '2026-03-11')).toBe(true);
    expect(remindsOn(todo({ repeat: 'monthly', remind: { time: '18:00', monthDay: 10 } }), '2026-04-10')).toBe(true);
    expect(remindsOn(todo({ repeat: 'none', remind: { time: '18:00', date: '2026-03-10' } }), '2026-03-10')).toBe(true);
    expect(remindsOn(todo({ remind: null }), '2026-03-10')).toBe(false);
  });
  it('an Schultagen: Mo–Fr, nicht am Wochenende, nicht an Feiertagen/in den Ferien', () => {
    const t = todo({ repeat: 'school', remind: { time: '19:00' } });
    expect(remindsOn(t, '2026-03-10')).toBe(true); // Dienstag
    expect(remindsOn(t, '2026-03-14')).toBe(false); // Samstag
    expect(remindsOn(t, '2026-03-10', (d) => d === '2026-03-10')).toBe(false); // frei
    expect(normalizeRemind({ time: '19:00' }, 'school')).toEqual({ time: '19:00' });
  });
});

describe('dueTodoReminders', () => {
  it('nur offene, zur Ortszeit, für die richtige Person', () => {
    expect(dueTodoReminders([todo({})], [user()], at - 60_000, at, TZ)).toHaveLength(1);
    expect(dueTodoReminders([todo({ done: true })], [user()], at - 60_000, at, TZ)).toHaveLength(0);
    expect(dueTodoReminders([todo({})], [user()], at, at + 60_000, TZ)).toHaveLength(0);
    expect(dueTodoReminders([todo({ memberId: 'm-2' })], [user()], at - 60_000, at, TZ)).toHaveLength(0);
    expect(dueTodoReminders([todo({ memberId: null })], [user()], at - 60_000, at, TZ)).toHaveLength(1);
  });
  it('To-Do für mehrere: auch die weiteren Personen werden erinnert', () => {
    const t = todo({ list: 'todo', memberId: 'm-2', alsoIds: ['m-1'] });
    expect(dueTodoReminders([t], [user()], at - 60_000, at, TZ)).toHaveLength(1);
    expect(dueTodoReminders([t], [user({ memberId: 'm-3' })], at - 60_000, at, TZ)).toHaveLength(0);
  });
  it('an Schultagen: in den Ferien keine Erinnerung', () => {
    const t = todo({ repeat: 'school', remind: { time: '18:00' } }); // `at` = Di 10.3.2026 18:00
    expect(dueTodoReminders([t], [user()], at - 60_000, at, TZ)).toHaveLength(1);
    expect(dueTodoReminders([t], [user()], at - 60_000, at, TZ, undefined, () => true)).toHaveLength(0);
  });
  it('kurz nach Mitternacht: Erinnerung von 23:55 wird noch nachgeholt', () => {
    const late = zonedTime('2026-03-10', '23:55', TZ);
    const t = todo({ repeat: 'daily', remind: { time: '23:55' } });
    expect(dueTodoReminders([t], [user()], late - 60_000, late + 6 * 60_000, TZ)).toHaveLength(1);
  });
});

describe('Beschriftung und Nachricht', () => {
  it('kurz und eindeutig', () => {
    expect(remindLabel(todo({}))).toBe('Di 18:00');
    expect(remindLabel(todo({ repeat: 'monthly', remind: { time: '08:00', monthDay: 5 } }))).toBe('am 5. 08:00');
    expect(remindLabel(todo({ repeat: 'none', remind: { time: '08:00', date: '2026-03-12' } }))).toBe('12.03. 08:00');
    expect(remindLabel(todo({ repeat: 'daily', remind: { time: '08:00' } }))).toBe('08:00');
    expect(remindLabel(todo({ remind: null }))).toBe('');
    expect(todoMessage(todo({}))).toEqual({
      title: '☑︎ Müll rausbringen',
      body: 'Noch offen (seit 18:00 Uhr)',
      url: '/#/chores',
      tag: 'todo-t1',
    });
    expect(todoMessage(todo({ list: 'todo', remind: null })).url).toBe('/#/lists');
    expect(todoMessage(todo({}), 'für Nutzer 3').body).toBe('Noch offen (seit 18:00 Uhr) · für Nutzer 3');
    expect(todoMessage(todo({ remind: null })).body).toBe('Noch offen');
  });
  it('Vorschlag beim Einschalten', () => {
    expect(defaultRemind('weekly', '2026-03-10')).toEqual({ time: '18:00', weekday: 2 });
    expect(defaultRemind('monthly', '2026-03-31')).toEqual({ time: '18:00', monthDay: 28 });
    expect(defaultRemind('none', '2026-03-10')).toEqual({ time: '18:00', date: '2026-03-10' });
    expect(defaultRemind('daily', '2026-03-10')).toEqual({ time: '18:00' });
  });

  it('„an Schultagen“: frei für die Person der Aufgabe (z. B. krank) ⇒ keine Erinnerung; Aufgabe für alle fragt mit null', () => {
    const school = todo({ repeat: 'school', remind: { time: '18:00' } });
    const asked: (string | null)[] = [];
    const freeFor = (_day: string, m: string | null) => {
      asked.push(m);
      return m === 'm-1';
    };
    expect(dueTodoReminders([school], [user()], at - 60_000, at, TZ, undefined, freeFor)).toHaveLength(0);
    expect(
      dueTodoReminders(
        [{ ...school, memberId: 'm-2' }],
        [user({ reminders: { lead: 15, scope: 'all', weekly: true, weeklyAt: '18:00', trips: true } })],
        at - 60_000,
        at,
        TZ,
        undefined,
        freeFor,
      ),
    ).toHaveLength(1);
    dueTodoReminders([{ ...school, memberId: null }], [user()], at - 60_000, at, TZ, undefined, freeFor);
    expect(asked.at(-1)).toBeNull();
  });
});
