import { describe, expect, it } from 'vitest';
import { NAV_FEATURES, cleanNavOrder, moveNav } from './navOrder.ts';

describe('cleanNavOrder', () => {
  it('übernimmt eine gültige Reihenfolge', () => {
    const o = ['home', 'chores', 'school', 'lists', 'vacation', 'contacts'];
    expect(cleanNavOrder(o)).toEqual(o);
  });
  it('Unbekanntes (auch „calendar“) und Doppeltes fällt weg, Fehlendes kommt hinten dran', () => {
    expect(cleanNavOrder(['calendar', 'home', 'home', 7, 'lists'])).toEqual(['home', 'lists', 'school', 'chores', 'vacation', 'contacts']);
  });
  it('keine Liste ⇒ undefined (bleibt beim Bisherigen)', () => {
    expect(cleanNavOrder(undefined)).toBeUndefined();
    expect(cleanNavOrder('home')).toBeUndefined();
    expect(cleanNavOrder([])).toEqual([...NAV_FEATURES]);
  });
});

describe('moveNav', () => {
  it('schiebt um einen Platz', () => {
    expect(moveNav(NAV_FEATURES, 'chores', -1).slice(0, 2)).toEqual(['chores', 'school']);
    expect(moveNav(NAV_FEATURES, 'chores', 1).slice(1, 3)).toEqual(['lists', 'chores']);
  });
  it('am Rand bleibt alles gleich', () => {
    expect(moveNav(NAV_FEATURES, 'school', -1)).toEqual([...NAV_FEATURES]);
    expect(moveNav(NAV_FEATURES, 'home', 1)).toEqual([...NAV_FEATURES]);
  });
});
