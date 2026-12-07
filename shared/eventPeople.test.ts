import { describe, expect, it } from 'vitest';
import { MAX_CHOICES, peopleOf, withPeople, withoutAccount, type EventPeople } from './eventPeople.ts';

const now = new Date('2026-12-07T12:00:00Z');
const end = '2026-12-12T20:30:00Z';

describe('Für wen bei Online-Terminen', () => {
  it('ohne Wahl gilt die Person des Kontos, mit Wahl die gewählten', () => {
    const map = withPeople({}, 'acc:1', ['m-1', 'm-3'], end, ['m-1'], now);
    expect(peopleOf(map, 'acc:1', ['m-1'])).toEqual(['m-1', 'm-3']);
    expect(peopleOf(map, 'acc:2', ['m-1'])).toEqual(['m-1']);
  });

  it('„Alle“ (leer) ist eine eigene Wahl, wenn das Konto einer Person gehört', () => {
    expect(withPeople({}, 'acc:1', [], end, ['m-1'], now)['acc:1']).toEqual({ memberIds: [], end });
  });

  it('zurück auf die Person des Kontos ⇒ Eintrag weg (Reihenfolge egal, doppelte zählen einmal)', () => {
    const map = withPeople({}, 'acc:1', ['m-3', 'm-1'], end, ['m-1'], now);
    expect(withPeople(map, 'acc:1', ['m-1', 'm-1'], end, ['m-1'], now)).toEqual({});
    expect(withPeople(map, 'acc:1', ['m-3', 'm-1'], end, ['m-1', 'm-3'], now)).toEqual({});
  });

  it('räumt Einträge lange vergangener Termine auf, behält jüngere', () => {
    const old: EventPeople = { 'acc:alt': { memberIds: ['m-2'], end: '2024-01-01T00:00:00Z' }, 'acc:neu': { memberIds: ['m-2'], end: '2026-11-01T00:00:00Z' } };
    const map = withPeople(old, 'acc:1', ['m-3'], end, ['m-1'], now);
    expect(Object.keys(map).sort()).toEqual(['acc:1', 'acc:neu']);
  });

  it('hält die Obergrenze ein: die frühesten fallen weg', () => {
    const big: EventPeople = {};
    for (let i = 0; i < MAX_CHOICES; i++) big[`acc:${i}`] = { memberIds: ['m-2'], end: new Date(+now + i * 60_000).toISOString() };
    const map = withPeople(big, 'acc:neu', ['m-3'], '2027-06-01T00:00:00Z', ['m-1'], now);
    expect(Object.keys(map)).toHaveLength(MAX_CHOICES);
    expect(map['acc:0']).toBeUndefined();
    expect(map['acc:neu']).toBeDefined();
  });

  it('Konto getrennt ⇒ seine Einträge weg, andere bleiben', () => {
    const map: EventPeople = { 'a:1': { memberIds: [], end }, 'ab:1': { memberIds: [], end }, 'b:1': { memberIds: [], end } };
    expect(Object.keys(withoutAccount(map, 'a'))).toEqual(['ab:1', 'b:1']);
  });
});
