import { describe, expect, it } from 'vitest';
import type { CalendarEvent } from '../../shared/types';
import { boardPlan, familyPlan, greeting, isPast, nextFor, nextUp, todayChores } from './board';

const ev = (title: string, start: string, end: string, memberIds: string[] = [], allDay = false) =>
  ({ id: title, title, start, end, allDay, memberIds }) as CalendarEvent;
const now = new Date(2026, 11, 16, 9, 30);
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).toISOString();

describe('greeting', () => {
  it('richtet sich nach der Tageszeit', () => {
    expect([3, 5, 10, 11, 17, 18, 23].map(greeting)).toEqual([
      'Gute Nacht',
      'Guten Morgen',
      'Guten Morgen',
      'Guten Tag',
      'Guten Tag',
      'Guten Abend',
      'Guten Abend',
    ]);
  });
});

describe('boardPlan', () => {
  it('Heute und Morgen, Späteres nur als „Als Nächstes“', () => {
    const p = boardPlan(
      [ev('Schwimmen', at(16, 16), at(16, 17)), ev('Ausflug', '2026-12-16', '2026-12-17', [], true), ev('Zahnarzt', at(19, 9), at(19, 10))],
      now,
    );
    expect(p.today.rows.map((r) => r.label)).toEqual(['ganztags', '16:00']); // Ganztägiges vor den Uhrzeiten
    expect([p.tomorrow.day.getDate(), p.tomorrow.rows.length]).toEqual([17, 0]);
    expect([p.later?.day.getDate(), p.later?.first.e.title]).toEqual([19, 'Zahnarzt']);
  });
  it('Vergangenes steht nicht mehr da (nur als Zahl); zu voll ⇒ „weitere“, Morgen behält zwei Zeilen', () => {
    const today = [7, 8, 10, 11, 12, 13, 14, 15, 16].map((h) => ev(`h${h}`, at(16, h), at(16, h, 30)));
    const tomorrow = [9, 10, 11].map((h) => ev(`m${h}`, at(17, h), at(17, h, 30)));
    const p = boardPlan([...today, ...tomorrow], now, 7);
    // h7 und h8 sind vorbei; von den übrigen 7 passen 5
    expect(p.today.rows.map((r) => r.e.title)).toEqual(['h10', 'h11', 'h12', 'h13', 'h14']);
    expect([p.today.past, p.today.more]).toEqual([2, 2]);
    expect([p.tomorrow.rows.length, p.tomorrow.more]).toEqual([1, 2]); // zwei „weitere“-Zeilen: Morgen gibt eine Zeile ab
    expect(p.later).toBeNull();
  });
});

describe('nextUp', () => {
  const rows = (...e: CalendarEvent[]) => e.map((x) => ({ label: x.allDay ? 'ganztags' : 'x', e: x }));
  it('der erste Termin mit Uhrzeit: „läuft“ oder wie lange noch', () => {
    const allDay = ev('Ausflug', '2026-12-16', '2026-12-17', [], true);
    expect(nextUp(rows(allDay, ev('Büro', at(16, 9), at(16, 10)), ev('Sport', at(16, 12), at(16, 13))), now)).toEqual({
      id: 'Büro',
      text: 'läuft',
    });
    expect(nextUp(rows(allDay, ev('Sport', at(16, 10), at(16, 11))), now)).toEqual({ id: 'Sport', text: 'in 30 Min' });
    expect(nextUp(rows(allDay), now)).toBeNull();
  });
});

describe('isPast', () => {
  it('nur beendete Termine mit Uhrzeit', () => {
    expect(isPast(ev('a', at(16, 8), at(16, 9)), now)).toBe(true);
    expect(isPast(ev('b', at(16, 9), at(16, 10)), now)).toBe(false);
    expect(isPast(ev('c', '2026-12-15', '2026-12-16', [], true), now)).toBe(false);
  });
});

describe('todayChores', () => {
  const t = (id: string, o: object = {}) => ({
    id,
    list: 'chores' as const,
    memberId: 'm-1' as string | null,
    repeat: 'none' as const,
    remind: null,
    done: false,
    doneAt: null as string | null,
    routine: null as string | null,
    createdAt: id,
    ...o,
  });
  const dayOf = (iso: string) => iso.slice(0, 10);
  const every = { schoolDay: () => true, due: () => true, family: true };
  it('Offenes zuerst, heute Erledigtes darunter, älter Erledigtes und andere Listen nicht', () => {
    const list = todayChores(
      [
        t('a', { done: true, doneAt: '2026-12-16T07:00' }),
        t('b'),
        t('c', { done: true, doneAt: '2026-12-14T07:00' }),
        t('d', { list: 'todo' }),
      ],
      '2026-12-16',
      dayOf,
      every,
    );
    expect(list.map((x) => x.id)).toEqual(['b', 'a']);
  });
  it('„an Schultagen“ nur, wenn die Person heute Schule hat', () => {
    const todos = [t('a', { repeat: 'school' }), t('b', { repeat: 'school', memberId: 'm-2' })];
    expect(todayChores(todos, '2026-12-16', dayOf, { ...every, schoolDay: (id) => id === 'm-2' }).map((x) => x.id)).toEqual(['b']);
  });
  it('Routine außerhalb ihres Zeitfensters nicht (sonst morgens die Abendroutine abhakbar)', () => {
    const todos = [t('a', { routine: 'abend' }), t('b')];
    expect(todayChores(todos, '2026-12-16', dayOf, { ...every, due: (x) => x.routine !== 'abend' }).map((x) => x.id)).toEqual(['b']);
  });
  it('Aufgaben für alle nur, wenn die Spalte „Alle“ an ist', () => {
    const todos = [t('a', { memberId: null }), t('b')];
    expect(todayChores(todos, '2026-12-16', dayOf, { ...every, family: false }).map((x) => x.id)).toEqual(['b']);
    expect(todayChores(todos, '2026-12-16', dayOf, every).map((x) => x.id)).toEqual(['a', 'b']);
  });
});

describe('nextFor', () => {
  it('der früheste eigene Termin heute, der noch nicht vorbei ist', () => {
    const events = [
      ev('vorbei', at(16, 8), at(16, 9), ['m-1']),
      ev('spät', at(16, 18), at(16, 19), ['m-1']),
      ev('früh', at(16, 12), at(16, 13), ['m-1']),
      ev('fremd', at(16, 10), at(16, 11), ['m-2']),
      ev('morgen', at(17, 8), at(17, 9), ['m-1']),
    ];
    expect(nextFor(events, 'm-1', now)?.title).toBe('früh');
    expect(nextFor(events, 'm-3', now)).toBeUndefined();
  });
});

describe('familyPlan', () => {
  const t = (memberId: string | null, done = false) => ({ memberId, done });
  const list = [t('a'), t('a'), t('a'), t('b'), t('b', true), t(null), t('c', true)];
  it('verteilt die Zeilen reihum: erst jede Person eine, dann die zweite', () => {
    const p = familyPlan(['a', 'b', 'c', null], list, 4);
    expect(p.groups.map((g) => g.rows.length)).toEqual([2, 1, 0, 1]);
    expect(p).toMatchObject({ more: 1, done: 2 });
    expect(p.groups[1]).toMatchObject({ done: 1, total: 2 });
  });
  it('wenig Platz: die ersten Personen zuerst; nie mehr als max', () => {
    expect(familyPlan(['a', 'b', null], list, 2).groups.map((g) => g.rows.length)).toEqual([1, 1, 0]);
    expect(familyPlan(['a', 'b', null], list, 0).more).toBe(5);
    expect(familyPlan(['a', 'b', null], list, 99, 3).groups.map((g) => g.rows.length)).toEqual([1, 1, 1]);
  });
  it('alles passt: kein Rest', () => {
    expect(familyPlan(['a', 'b', null], list, 10)).toMatchObject({ more: 0 });
  });
});
