import { describe, expect, it } from 'vitest';
import type { CalendarEvent } from '../../shared/types';
import { boardDays, greeting, isPast, nextFor, progressOf, todayChores } from './board';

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

describe('boardDays', () => {
  it('zeigt Heute und Morgen immer, spätere Tage nur mit Terminen', () => {
    const days = boardDays([ev('Zahnarzt', at(19, 9), at(19, 10))], now);
    expect(days.map((d) => [d.day.getDate(), d.tag, d.rows.length])).toEqual([
      [16, 'Heute', 0],
      [17, 'Morgen', 0],
      [19, '', 1],
    ]);
  });
  it('Ganztägiges steht vor den Uhrzeiten', () => {
    const [today] = boardDays([ev('Schwimmen', at(16, 16), at(16, 17)), ev('Ausflug', '2026-12-16', '2026-12-17', [], true)], now);
    expect(today!.rows.map((r) => r.label)).toEqual(['ganztags', '16:00']);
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
    createdAt: id,
    ...o,
  });
  const dayOf = (iso: string) => iso.slice(0, 10);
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
      () => true,
    );
    expect(list.map((x) => x.id)).toEqual(['b', 'a']);
  });
  it('„an Schultagen“ nur, wenn die Person heute Schule hat', () => {
    const todos = [t('a', { repeat: 'school' }), t('b', { repeat: 'school', memberId: 'm-2' })];
    expect(todayChores(todos, '2026-12-16', dayOf, (id) => id === 'm-2').map((x) => x.id)).toEqual(['b']);
  });
});

describe('progressOf', () => {
  it('zählt nur die eigenen Aufgaben; ohne Aufgaben Anteil 0', () => {
    const list = [
      { memberId: 'm-1', done: true },
      { memberId: 'm-1', done: false },
      { memberId: null, done: true },
    ];
    expect(progressOf(list, 'm-1')).toEqual({ done: 1, total: 2, part: 0.5 });
    expect(progressOf(list, 'm-2')).toEqual({ done: 0, total: 0, part: 0 });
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
