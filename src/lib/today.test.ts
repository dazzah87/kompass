import { describe, expect, it } from 'vitest';
import { focusDay, headline, lead, phaseOf, ridesIn, whereabouts } from './today';

const at = (h: number, m = 0) => new Date(2026, 11, 17, h, m);
const ev = (id: string, h1: number, h2: number, memberIds: string[] = [], ride?: { to?: string; from?: string }) => ({
  id,
  start: at(h1).toISOString(),
  end: at(h2).toISOString(),
  allDay: false,
  memberIds,
  ...(ride ? { ride } : {}),
});

describe('Tageszeit', () => {
  it('morgens bis 10, tagsüber bis 17, dann abends', () => {
    expect([phaseOf(at(9, 59)), phaseOf(at(10)), phaseOf(at(16, 59)), phaseOf(at(17))]).toEqual(['morning', 'day', 'day', 'evening']);
  });
  it('abends geht es um morgen, sonst um heute', () => {
    expect(focusDay(at(12)).getDate()).toBe(17);
    expect(focusDay(at(18)).getDate()).toBe(18);
    expect(focusDay(at(18)).getHours()).toBe(0);
  });
});

describe('Wo ist wer', () => {
  const list = [ev('schule', 8, 13, ['k']), ev('arzt', 15, 16, ['a']), ev('essen', 18, 19)];
  it('im laufenden Termin', () => {
    expect(whereabouts('k', list, at(9))).toMatchObject({ kind: 'busy', e: { id: 'schule' } });
  });
  it('sonst der nächste heute – Familientermine zählen für alle', () => {
    expect(whereabouts('a', list, at(9))).toMatchObject({ kind: 'next', e: { id: 'arzt' } });
    expect(whereabouts('k', list, at(14))).toMatchObject({ kind: 'next', e: { id: 'essen' } });
  });
  it('nichts mehr heute: frei; Fremdes zählt nicht', () => {
    expect(whereabouts('a', [ev('x', 8, 9, ['k'])], at(10))).toEqual({ kind: 'free' });
  });
  it('ganztägige Einträge sind kein Aufenthaltsort', () => {
    const urlaub = { id: 'u', start: '2026-12-17', end: '2026-12-18', allDay: true, memberIds: ['a'] };
    expect(whereabouts('a', [urlaub], at(10))).toEqual({ kind: 'free' });
  });
});

describe('Schlagzeile', () => {
  const day = at(0);
  it('leer: freier Tag', () => expect(headline([], day)).toBe('Ein freier Tag'));
  it('ein Termin', () => expect(headline([ev('a', 9, 10)], day)).toBe('Ein Termin'));
  it('Termine und Fahrten in Worten', () => {
    const list = [ev('a', 9, 10, [], { to: 'p' }), ev('b', 11, 12, [], { from: 'p' }), ev('c', 14, 15)];
    expect(headline(list, day)).toBe('Drei Termine, zwei Fahrten');
    expect(ridesIn(list)).toBe(2);
  });
  it('eine Fahrt', () => expect(headline([ev('a', 9, 10, [], { to: 'p' })], day)).toBe('Ein Termin, eine Fahrt'));
  it('nur Termine dieses Tages', () => {
    const tomorrow = { ...ev('x', 9, 10), start: new Date(2026, 11, 18, 9).toISOString(), end: new Date(2026, 11, 18, 10).toISOString() };
    expect(headline([tomorrow], day)).toBe('Ein freier Tag');
  });
});

describe('Vorspann', () => {
  it('kein, ein, mehrere Termine', () => {
    expect(lead([])).toMatch(/nichts mit Uhrzeit/);
    expect(lead([{ start: at(9, 5).toISOString(), title: 'Arzt' }])).toBe('Um 9:05 Uhr: Arzt. Sonst ist der Tag frei.');
    expect(
      lead([
        { start: at(8).toISOString(), title: 'Fußball' },
        { start: at(18).toISOString(), title: 'Essen' },
      ]),
    ).toBe('Los geht es um 8:00 Uhr mit Fußball, zuletzt steht um 18:00 Uhr Essen an.');
  });
});
