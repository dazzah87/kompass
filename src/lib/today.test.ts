import { describe, expect, it } from 'vitest';
import { focusDay, laneRows, nextGroup, personDay, phaseOf, whereabouts } from './today';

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

describe('Als Nächstes', () => {
  const day = at(0);
  it('der nächste Termin, dazu alles, was bis 15 Min. danach beginnt', () => {
    const list = [ev('vorbei', 8, 9), ev('a', 15, 16, ['k']), ev('b', 15, 17, ['a']), ev('c', 16, 17)];
    list[2]!.start = at(15, 10).toISOString();
    expect(nextGroup(list, day, at(12)).map((e) => e.id)).toEqual(['a', 'b']);
  });
  it('nichts mehr: leer', () => expect(nextGroup([ev('x', 8, 9)], day, at(12))).toEqual([]));
});

describe('Tag einer Person', () => {
  it('läuft gerade, als Nächstes, danach; Termine anderer zählen nicht', () => {
    const list = [ev('schule', 8, 13, ['k']), ev('arzt', 15, 16, ['k']), ev('essen', 18, 19), ev('büro', 9, 17, ['a'])];
    const d = personDay('k', list, at(0), at(10));
    expect(d.running.map((e) => e.id)).toEqual(['schule']);
    expect(d.next?.id).toBe('arzt');
    expect(d.later.map((e) => e.id)).toEqual(['essen']);
  });
});

describe('Zeilen einer Bahn', () => {
  it('Überlappendes in die nächste Zeile, danach wieder oben', () => {
    const r = laneRows([ev('büro', 8, 16), ev('abend', 15, 17), ev('essen', 18, 19)]);
    expect([r.row.get('büro'), r.row.get('abend'), r.row.get('essen'), r.rows]).toEqual([0, 1, 0, 2]);
  });
  it('ohne Überlappung eine Zeile', () => expect(laneRows([ev('a', 8, 9), ev('b', 9, 10)]).rows).toBe(1));
});
