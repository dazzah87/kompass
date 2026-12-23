import { describe, expect, it } from 'vitest';
import { isBusiness, isTrip } from './business.ts';
import { isNamedTrip } from './tripTitle.ts';

const parents = [
  { id: 'm-1', name: 'Nutzer 1' },
  { id: 'm-2', name: 'Nutzer 2' },
];
const ev = (title: string, over: object = {}) => ({
  title,
  start: '2027-01-13',
  end: '2027-01-16',
  allDay: true,
  origin: 'feed' as const,
  memberIds: ['m-1'],
  ...over,
});

describe('isNamedTrip', () => {
  it('„Name in Ort“ und „Name nach Ort“', () => {
    for (const t of ['Nutzer 1 in HH', 'Nutzer 1 in Hamburg', 'nutzer 1 nach Köln', '✈️ Nutzer 1 in Österreich'])
      expect(isNamedTrip(ev(t), parents), t).toBe(true);
  });
  it('nicht bei anderem Sinn, Urlaub oder kleingeschriebenem Wort', () => {
    for (const t of [
      'Nutzer 1 in Elternzeit',
      'Nutzer 1 in Reha',
      'Nutzer 1 nach Hause',
      'Nutzer 1 in der Stadt',
      'Nutzer 1 in Hamburg (Urlaub)',
      'Nutzer 1 Zahnarzt in Hamburg',
      'Nutzer 12 in HH',
      'Oma in Hamburg',
      'HH',
    ])
      expect(isNamedTrip(ev(t), parents), t).toBe(false);
  });
  it('Vorname genügt, wenn die Person mit ganzem Namen angelegt ist', () => {
    const full = [{ id: 'm-1', name: 'Erika Muster' }];
    expect(isNamedTrip(ev('Erika in HH'), full)).toBe(true);
    expect(isNamedTrip(ev('Erikas Eltern in HH'), full)).toBe(false);
  });
  it('„Reha“ und „Kur“ schließen Orte mit gleichem Anfang nicht aus', () => {
    expect(isNamedTrip(ev('Nutzer 1 in Kurhessen'), parents)).toBe(true);
  });
  it('mit Uhrzeit: ab 24 Std. ja (Mi 8 Uhr bis Fr 18 Uhr), kürzer nicht', () => {
    const timed = (start: string, end: string) => ev('Nutzer 1 in HH', { allDay: false, start, end });
    expect(isNamedTrip(timed('2027-01-13T07:00:00.000Z', '2027-01-15T17:00:00.000Z'), parents)).toBe(true);
    expect(isNamedTrip(timed('2027-01-13T07:00:00.000Z', '2027-01-13T17:00:00.000Z'), parents)).toBe(false);
  });
  it('nur für genau diesen Elternteil, nie Feiertag oder Geburtstag', () => {
    const t = 'Nutzer 1 in HH';
    expect(isNamedTrip(ev(t, { memberIds: ['m-2'] }), parents)).toBe(false);
    expect(isNamedTrip(ev(t, { memberIds: ['m-1', 'm-2'] }), parents)).toBe(false);
    expect(isNamedTrip(ev(t, { memberIds: [] }), parents)).toBe(false);
    expect(isNamedTrip(ev(t, { origin: 'birthday' }), parents)).toBe(false);
    expect(isNamedTrip(ev(t), [])).toBe(false); // Kind: steht nicht unter den Eltern
  });
  it('das Kennzeichen macht den Termin zur Dienstreise, ohne bleibt er ein normaler Termin', () => {
    expect(isBusiness(ev('Nutzer 1 in HH', { trip: true }))).toBe(true);
    expect(isTrip(ev('Nutzer 1 in HH', { trip: true }))).toBe(true);
    expect(isTrip(ev('Nutzer 1 in HH'))).toBe(false);
  });
});
