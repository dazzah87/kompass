import { describe, expect, it } from 'vitest';
import { MAX_CHOICES, chosenPeople, peopleOf, scopeOf, withPeople, withoutMember, withoutSource, type EventPeople } from './eventPeople.ts';

const now = new Date('2026-12-07T12:00:00Z');
const end = '2026-12-12T20:30:00Z';

describe('Für wen bei Online-Terminen', () => {
  it('ohne Wahl gilt die Person des Kontos, mit Wahl die gewählten', () => {
    const map = withPeople({}, { id: 'acc:1' }, ['m-1', 'm-3'], end, ['m-1'], now);
    expect(peopleOf(map, 'acc:1', ['m-1'])).toEqual(['m-1', 'm-3']);
    expect(peopleOf(map, 'acc:2', ['m-1'])).toEqual(['m-1']);
  });

  it('„Alle“ (leer) ist eine eigene Wahl, wenn das Konto einer Person gehört', () => {
    expect(withPeople({}, { id: 'acc:1' }, [], end, ['m-1'], now)['acc:1']).toEqual({ memberIds: [], end });
  });

  it('zurück auf die Person des Kontos ⇒ Eintrag weg (Reihenfolge egal, doppelte zählen einmal)', () => {
    const map = withPeople({}, { id: 'acc:1' }, ['m-3', 'm-1'], end, ['m-1'], now);
    expect(withPeople(map, { id: 'acc:1' }, ['m-1', 'm-1'], end, ['m-1'], now)).toEqual({});
    expect(withPeople(map, { id: 'acc:1' }, ['m-3', 'm-1'], end, ['m-1', 'm-3'], now)).toEqual({});
  });

  it('räumt Einträge lange vergangener Termine auf, behält jüngere', () => {
    const old: EventPeople = {
      'acc:alt': { memberIds: ['m-2'], end: '2024-01-01T00:00:00Z' },
      'acc:neu': { memberIds: ['m-2'], end: '2026-11-01T00:00:00Z' },
    };
    const map = withPeople(old, { id: 'acc:1' }, ['m-3'], end, ['m-1'], now);
    expect(Object.keys(map).sort()).toEqual(['acc:1', 'acc:neu']);
  });

  it('hält die Obergrenze ein: die frühesten fallen weg', () => {
    const big: EventPeople = {};
    for (let i = 0; i < MAX_CHOICES; i++) big[`acc:${i}`] = { memberIds: ['m-2'], end: new Date(+now + i * 60_000).toISOString() };
    const map = withPeople(big, { id: 'acc:neu' }, ['m-3'], '2027-06-01T00:00:00Z', ['m-1'], now);
    expect(Object.keys(map)).toHaveLength(MAX_CHOICES);
    expect(map['acc:0']).toBeUndefined();
    expect(map['acc:neu']).toBeDefined();
  });

  it('Konto getrennt ⇒ seine Einträge weg, andere bleiben', () => {
    const map: EventPeople = { 'a:1': { memberIds: [], end }, 'ab:1': { memberIds: [], end }, 'b:1': { memberIds: [], end } };
    expect(Object.keys(withoutSource(map, 'a'))).toEqual(['ab:1', 'b:1']);
  });

  describe('Serien', () => {
    const one = (id: string) => ({ id, series: 'acc:~s1' });
    const all = { id: 'acc:i1', series: 'acc:~s1', scope: 'series' as const };

    it('Wahl für die ganze Serie gilt für jeden Termin der Serie, nicht für andere', () => {
      const map = withPeople({}, all, ['m-1', 'm-3'], end, ['m-1'], now);
      expect(map['acc:~s1']).toEqual({ memberIds: ['m-1', 'm-3'], end, series: true });
      expect(peopleOf(map, 'acc:i2', ['m-1'], 'acc:~s1')).toEqual(['m-1', 'm-3']);
      expect(peopleOf(map, 'acc:x', ['m-1'])).toEqual(['m-1']);
    });

    it('einzelner Termin geht der Serie vor; gleich wie die Serie ⇒ Eintrag weg', () => {
      let map = withPeople({}, all, ['m-1', 'm-3'], end, ['m-1'], now);
      map = withPeople(map, one('acc:i2'), ['m-2'], end, ['m-1'], now);
      expect(map['acc:i2']).toEqual({ memberIds: ['m-2'], end, of: 'acc:~s1' });
      expect(peopleOf(map, 'acc:i2', ['m-1'], 'acc:~s1')).toEqual(['m-2']);
      expect(peopleOf(map, 'acc:i3', ['m-1'], 'acc:~s1')).toEqual(['m-1', 'm-3']);
      map = withPeople(map, one('acc:i2'), ['m-3', 'm-1'], end, ['m-1'], now);
      expect(map['acc:i2']).toBeUndefined();
    });

    it('ganze Serie neu gewählt ⇒ Einzelwahlen dieser Serie fallen weg, andere bleiben', () => {
      let map = withPeople({}, one('acc:i2'), ['m-2'], end, ['m-1'], now);
      map = withPeople(map, { id: 'acc:y' }, ['m-2'], end, ['m-1'], now);
      map = withPeople(map, all, ['m-3'], end, ['m-1'], now);
      expect(Object.keys(map).sort()).toEqual(['acc:y', 'acc:~s1']);
      // auch gleich wie das Konto bleibt die Serien-Wahl stehen (öffnet wieder mit „Ganze Serie“)
      expect(withPeople(map, all, ['m-1'], end, ['m-1'], now)['acc:~s1']).toEqual({ memberIds: ['m-1'], end, series: true });
    });

    it('Serien-Wahl bleibt, auch wenn der gewählte Termin lange vorbei ist', () => {
      const map = withPeople({}, { ...all }, ['m-3'], '2024-01-01T00:00:00Z', ['m-1'], new Date('2024-01-02T00:00:00Z'));
      expect(withPeople(map, { id: 'acc:z' }, ['m-3'], end, ['m-1'], now)['acc:~s1']).toBeDefined();
    });

    it('scope „series“ ohne Serie ⇒ nur dieser Termin', () => {
      expect(Object.keys(withPeople({}, { id: 'acc:1', scope: 'series' }, ['m-3'], end, ['m-1'], now))).toEqual(['acc:1']);
    });

    it('öffnet wieder mit der zuletzt gewählten Reichweite', () => {
      let map = withPeople({}, all, ['m-1'], end, ['m-1'], now); // „Ganze Serie“ ohne andere Personen
      expect(scopeOf(map, 'acc:i2', 'acc:~s1')).toBe('series');
      map = withPeople(map, one('acc:i2'), ['m-3'], end, ['m-1'], now);
      expect(scopeOf(map, 'acc:i2', 'acc:~s1')).toBe('one'); // eigener Eintrag
      expect(scopeOf(map, 'acc:i3', 'acc:~s1')).toBe('series');
      expect(scopeOf(map, 'acc:x', undefined)).toBe('one');
      expect(scopeOf({}, 'acc:i2', 'acc:~s1')).toBe('one');
    });
  });

  describe('withoutMember', () => {
    it('streicht die gelöschte Person überall, Rest bleibt; nur sie gewählt ⇒ ganze Familie', () => {
      const map: EventPeople = {
        'acc:1': { memberIds: ['m-2', 'm-3'], end: '2026-12-01T00:00:00Z' },
        'acc:2': { memberIds: ['m-2'], end: '2026-12-01T00:00:00Z', series: true },
        'acc:3': { memberIds: ['m-1'], end: '2026-12-01T00:00:00Z' },
      };
      const out = withoutMember(map, 'm-2');
      expect(out['acc:1']!.memberIds).toEqual(['m-3']);
      expect(out['acc:2']).toEqual({ memberIds: [], end: '2026-12-01T00:00:00Z', series: true });
      expect(out['acc:3']).toBe(map['acc:3']);
    });
  });

  it('chosenPeople: Wahl der Serie ⇒ peopleScope „series“, eigene Wahl oder keine ⇒ ohne', () => {
    const series = withPeople({}, { id: 'acc:i1', series: 'acc:~s1', scope: 'series' }, ['m-3'], end, ['m-1'], now);
    expect(chosenPeople(series, 'acc:i2', ['m-1'], 'acc:~s1')).toEqual({ memberIds: ['m-3'], peopleScope: 'series' });
    const own = withPeople(series, { id: 'acc:i2', series: 'acc:~s1' }, ['m-1', 'm-3'], end, ['m-1'], now);
    expect(chosenPeople(own, 'acc:i2', ['m-1'], 'acc:~s1')).toEqual({ memberIds: ['m-1', 'm-3'] });
    expect(chosenPeople({}, 'link:1', ['m-2'])).toEqual({ memberIds: ['m-2'] });
  });
});
