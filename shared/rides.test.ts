import { describe, expect, it } from 'vitest';
import {
  MAX_RIDES,
  rideText,
  ridesWithoutEvent,
  ridesWithoutMember,
  ridesWithoutSource,
  withRide,
  withRides,
  type EventRides,
} from './rides.ts';

const now = new Date('2026-12-15T12:00:00Z');
const end = '2026-12-16T16:00:00Z';

describe('Wer fährt, wer holt ab?', () => {
  it('speichert Bringen und Abholen getrennt, leer ⇒ Eintrag weg', () => {
    let map = withRide({}, 'e1', { to: 'm-1' }, end, now);
    expect(map.e1).toEqual({ to: 'm-1', end });
    map = withRide(map, 'e1', { to: 'm-1', from: 'm-2' }, end, now);
    expect(map.e1).toEqual({ to: 'm-1', from: 'm-2', end });
    expect(withRide(map, 'e1', { to: '', from: undefined }, end, now)).toEqual({});
  });

  it('räumt vergangene Termine auf, behält jüngere', () => {
    const old: EventRides = { alt: { to: 'm-1', end: '2026-09-01T00:00:00Z' }, neu: { to: 'm-1', end: '2026-12-01T00:00:00Z' } };
    expect(Object.keys(withRide(old, 'e1', { from: 'm-2' }, end, now)).sort()).toEqual(['e1', 'neu']);
  });

  it('hält die Obergrenze ein: die frühesten fallen weg', () => {
    const big: EventRides = {};
    for (let i = 0; i < MAX_RIDES; i++) big[`e${i}`] = { to: 'm-1', end: new Date(+now + i * 60_000).toISOString() };
    const map = withRide(big, 'neu', { to: 'm-2' }, '2027-06-01T00:00:00Z', now);
    expect(Object.keys(map)).toHaveLength(MAX_RIDES);
    expect(map.e0).toBeUndefined();
    expect(map.neu).toBeDefined();
  });

  it('hängt den Fahrdienst nur an Termine mit Eintrag', () => {
    const out = withRides([{ id: 'a' }, { id: 'b' }], { a: { from: 'm-2', end } });
    expect(out[0]).toEqual({ id: 'a', ride: { from: 'm-2' } });
    expect(out[1]).toEqual({ id: 'b' });
  });

  it('Person gelöscht ⇒ als Fahrer gestrichen, Eintrag ohne Fahrer weg', () => {
    const map: EventRides = { a: { to: 'm-1', from: 'm-2', end }, b: { to: 'm-1', end } };
    expect(ridesWithoutMember(map, 'm-1')).toEqual({ a: { from: 'm-2', end } });
  });

  it('Quelle bzw. eigener Termin gelöscht ⇒ zugehörige Einträge weg', () => {
    const map: EventRides = {
      'acc:1': { to: 'm-1', end },
      'acc2:1': { to: 'm-1', end },
      ev: { to: 'm-1', end },
      'ev:2026-12-16': { to: 'm-1', end },
      eva: { to: 'm-1', end },
    };
    expect(Object.keys(ridesWithoutSource(map, 'acc'))).toEqual(['acc2:1', 'ev', 'ev:2026-12-16', 'eva']);
    expect(Object.keys(ridesWithoutEvent(map, 'ev'))).toEqual(['acc:1', 'acc2:1', 'eva']);
  });

  it('Kurztext für Kalender und Vorlesen', () => {
    const name = (id: string) => ({ 'm-1': 'Nutzer 1', 'm-2': 'Nutzer 2' })[id];
    expect(rideText({ to: 'm-2', from: 'm-1' }, name)).toBe('Bringt Nutzer 2 · holt ab Nutzer 1');
    expect(rideText({ from: 'm-1' }, name)).toBe('Holt ab Nutzer 1');
    expect(rideText({ to: 'm-2', from: 'm-2' }, name)).toBe('Nutzer 2 bringt und holt ab');
    expect(rideText({ to: 'weg' }, name)).toBe('');
    expect(rideText(undefined, name)).toBe('');
  });
});
