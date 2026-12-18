import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, mergeSettings } from '../../shared/settings';
import { plusItems } from './plusMenu';

const s = (p: object) => mergeSettings(DEFAULT_SETTINGS, p);

describe('Plus-Menü in der Reihenfolge der Leiste', () => {
  it('Standard: Termin, Aufgabe, To-Do', () => {
    expect(plusItems(DEFAULT_SETTINGS, { contacts: false })).toEqual(['event', 'chores', 'todo']);
  });
  it('Listen vor Aufgaben sortiert: To-Do und Einkauf vor der Aufgabe', () => {
    const o = s({ features: { shopping: true }, navOrder: ['lists', 'school', 'chores'] });
    expect(plusItems(o, { contacts: false })).toEqual(['event', 'todo', 'shopping', 'chores']);
  });
  it('Nummer an der Stelle von „Nummern“ – nur für Eltern', () => {
    const o = s({ features: { contacts: true }, navOrder: ['contacts', 'chores', 'lists'] });
    expect(plusItems(o, { contacts: true })).toEqual(['event', 'contact', 'chores', 'todo']);
    expect(plusItems(o, { contacts: false })).toEqual(['event', 'chores', 'todo']);
  });
  it('Abgeschaltetes fehlt', () => {
    expect(plusItems(s({ features: { chores: false, lists: false } }), { contacts: false })).toEqual(['event']);
  });
});

it('Kalender aus: kein „Termin“ im Plus-Menü', () =>
  expect(plusItems(s({ features: { calendar: false } }), { contacts: false })).toEqual(['chores', 'todo']));
