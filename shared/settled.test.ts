import { describe, expect, it } from 'vitest';
import { KEEP_LOG_DAYS } from '../server/todoMaintenance.ts';
import { DEFAULT_ROUTINES } from './routines.ts';
import { SETTLE_DAYS, routineTap, settledRows, settledState, settledText } from './settled.ts';
import type { Todo } from './types.ts';
import { addDay, weekday } from './zone.ts';

const today = '2026-12-09'; // Mittwoch
const back = (n: number) => addDay(today, -n);
const last = (n: number, skip = 0) => Array.from({ length: n }, (_, i) => back(i + 1 + skip));
const t = (o: Partial<Todo> = {}) => ({ id: 't', list: 'chores', memberId: 'k', repeat: 'daily', ...o }) as Todo;
const old = '2026-01-01';
const never = () => false;

describe('settledState', () => {
  it('täglich: fast immer geschafft ⇒ sitzt, knapp darunter nicht', () => {
    expect(settledState(t(), last(56), old, today, never)).toEqual({ todoId: 't', memberId: 'k', done: 56, due: 56 });
    expect(settledState(t(), last(48), old, today, never)).toMatchObject({ done: 48 }); // 47,6 nötig
    expect(settledState(t(), last(47), old, today, never)).toBeNull();
  });
  it('heute zählt noch nicht, Älteres nicht mehr, doppelte Tage nur einmal', () => {
    expect(settledState(t(), [today, ...last(47)], old, today, never)).toBeNull();
    expect(settledState(t(), last(56, 10), old, today, never)).toBeNull();
    expect(settledState(t(), [...last(47), back(1)], old, today, never)).toBeNull();
  });
  it('erst nach acht Wochen Üben (auch nach „Weiter üben“)', () => {
    expect(settledState(t(), last(56), back(55), today, never)).toBeNull();
    expect(settledState(t(), last(56), back(56), today, never)).not.toBeNull();
  });
  it('an Schultagen: Wochenende und Ferien fehlen nicht; fast nur Ferien ⇒ kein Urteil', () => {
    const school = last(56).filter((d) => weekday(d) <= 5);
    expect(settledState(t({ repeat: 'school' }), school, old, today, never)).toMatchObject({ done: 40, due: 40 });
    const holiday = (d: string) => d < back(42);
    expect(
      settledState(
        t({ repeat: 'school' }),
        school.filter((d) => !holiday(d)),
        old,
        today,
        holiday,
      ),
    ).toMatchObject({ done: 30, due: 30 });
    expect(settledState(t({ repeat: 'school' }), [], old, today, () => true)).toBeNull();
  });
  it('wöchentlich: sieben von acht Wochen reichen, sechs nicht', () => {
    const weeks = (n: number) => Array.from({ length: n }, (_, i) => back(7 * i + 3));
    expect(settledState(t({ repeat: 'weekly' }), weeks(7), old, today, never)).toMatchObject({ done: 7, due: 8 });
    expect(settledState(t({ repeat: 'weekly' }), weeks(6), old, today, never)).toBeNull();
  });
  it('nicht für alle, ohne Stern, einmalig, monatlich oder To-Dos', () => {
    for (const o of [{ memberId: null }, { noStar: true }, { repeat: 'none' }, { repeat: 'monthly' }, { list: 'todo' }] as Partial<Todo>[])
      expect(settledState(t(o), last(56), old, today, never)).toBeNull();
  });
  it('das Sterne-Protokoll reicht weit genug zurück', () => expect(KEEP_LOG_DAYS).toBeGreaterThan(SETTLE_DAYS));
  it('Text', () => {
    expect(settledText({ done: 52, due: 56 }, 'daily')).toBe('an 52 von 56 Tagen geschafft');
    expect(settledText({ done: 39, due: 40 }, 'school')).toBe('an 39 von 40 Schultagen geschafft');
    expect(settledText({ done: 7, due: 8 }, 'weekly')).toBe('in 7 von 8 Wochen geschafft');
  });
});

describe('settledRows', () => {
  const m = (id: string, o: Partial<Todo> = {}) => t({ id, routine: 'morning', noStar: true, ...o });
  const ids = (l: Todo[]) => settledRows(l, DEFAULT_ROUTINES).map((r) => [r.routine?.id ?? null, r.todos.map((x) => x.id).join()]);
  it('ganze Routine sitzt ⇒ eine Zeile', () => {
    expect(ids([m('a'), m('x', { routine: null }), m('b')])).toEqual([
      ['morning', 'a,b'],
      [null, 'x'],
    ]);
  });
  it('übt noch eine Aufgabe, ist es nur eine oder ist sie für alle ⇒ einzeln', () => {
    expect(ids([m('a'), m('b'), m('c', { noStar: false })])).toEqual([
      [null, 'a'],
      [null, 'b'],
    ]);
    expect(ids([m('a')])).toEqual([[null, 'a']]);
    expect(ids([m('a'), m('b'), m('f', { memberId: null })])).toEqual([
      ['morning', 'a,b'],
      [null, 'f'],
    ]);
  });
});

describe('routineTap', () => {
  const d = (id: string, doneAt: string | null) => t({ id, done: !!doneAt, doneAt });
  const ids = (l: Todo[]) => routineTap(l, (at) => at === 'heute').map((x) => x.id);
  it('hakt nur Offene ab; öffnet nur, was heute erledigt wurde', () => {
    expect(ids([d('a', 'heute'), d('b', null)])).toEqual(['b']);
    expect(ids([d('a', 'heute'), d('woche', 'montag')])).toEqual(['a']);
    expect(ids([d('a', 'montag'), d('b', 'montag')])).toEqual(['a', 'b']);
  });
});
