import { describe, expect, it } from 'vitest';
import { isBusiness, isTrip } from './business.ts';
import { leaveStates } from './leave.ts';
import { isNamedTrip, markNamedTrips } from './tripTitle.ts';
import type { CalendarEvent } from './types.ts';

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
      'Nutzer 1 in Rehaklinik',
      'Nutzer 1 in Reha-Klinik',
      'Nutzer 1 in Therapie',
      'Nutzer 1 in Altersteilzeit',
      'Nutzer 1 in Rehabilitation',
      'Nutzer 1 in Rehamaßnahme',
      'Nutzer 1 in Mutter-Kind-Kur',
      'Nutzer 1 in Therapiezentrum Nord',
      'Nutzer 1 in Sanatorium',
      'Nutzer 1 in Psychiatrie',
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
    for (const t of ['Nutzer 1 in Kurhessen', 'Nutzer 1 in Rehau']) expect(isNamedTrip(ev(t), parents), t).toBe(true);
  });
  it('mit Uhrzeit: ab 24 Std. ja (Mi 8 Uhr bis Fr 18 Uhr), kürzer nicht', () => {
    const timed = (start: string, end: string) => ev('Nutzer 1 in HH', { allDay: false, start, end });
    expect(isNamedTrip(timed('2027-01-13T07:00:00.000Z', '2027-01-15T17:00:00.000Z'), parents)).toBe(true);
    expect(isNamedTrip(timed('2027-01-13T07:00:00.000Z', '2027-01-13T17:00:00.000Z'), parents)).toBe(false);
  });
  it('„Urlaub“ im Titel ist auch mit Uhrzeit keine Dienstreise', () => {
    for (const t of ['Nutzer 1 in Rom (Urlaub)', 'Nutzer 1 in Urlaub'])
      expect(isNamedTrip(ev(t, { allDay: false, start: '2027-01-13T13:00:00.000Z', end: '2027-01-16T17:00:00.000Z' }), parents), t).toBe(
        false,
      );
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

describe('markNamedTrips', () => {
  // Mo 12.7. – Fr 23.7.2027
  const holiday = (memberIds: string[]) => ev('Urlaub', { start: '2027-07-12', end: '2027-07-24', memberIds });
  const rome = (start: string, end: string, title = 'Nutzer 1 in Rom') => ev(title, { start, end });
  const mark = (list: object[]) => markNamedTrips(list as CalendarEvent[], parents, 'Europe/Berlin');
  const trip = (list: object[]) => mark(list).some((e) => e.trip);

  it('ohne Urlaub oder nur mit dem Urlaub der anderen Person: Dienstreise', () => {
    expect(trip([rome('2027-07-14', '2027-07-17')])).toBe(true);
    expect(trip([rome('2027-07-14', '2027-07-17'), holiday(['m-2'])])).toBe(true);
  });
  it('mitten im eigenen oder Familien-Urlaub: nur der Ort, der Urlaub zählt voll', () => {
    expect(trip([rome('2027-07-14', '2027-07-17'), holiday(['m-1'])])).toBe(false);
    const list = mark([rome('2027-07-14', '2027-07-17'), holiday([])]);
    expect(list.some((e) => e.trip)).toBe(false);
    expect(leaveStates([{ id: 'm-1', leave: { days: 30, carry: {} } }], list, 2027, 'BE').get('m-1')!.planned).toBe(10);
  });
  it('Wochenende und Feiertag am Rand brauchen keinen Urlaub', () => {
    expect(trip([rome('2027-07-10', '2027-07-26'), holiday([])])).toBe(false);
    const free = ev('Feiertag', { start: '2027-07-26', end: '2027-07-27', memberIds: [], origin: 'holiday' });
    expect(trip([rome('2027-07-10', '2027-07-27'), holiday([])])).toBe(true);
    expect(trip([rome('2027-07-10', '2027-07-27'), holiday([]), free])).toBe(false);
  });
  it('reicht die Reise über den Urlaub hinaus, bleibt sie Dienstreise', () => {
    expect(trip([rome('2027-07-22', '2027-07-28'), holiday([])])).toBe(true);
  });
  it('nur am Wochenende: Urlaub am Arbeitstag davor oder danach genügt', () => {
    expect(trip([rome('2027-07-10', '2027-07-12'), holiday([])])).toBe(false); // Sa/So vor dem Urlaub
    expect(trip([rome('2027-07-24', '2027-07-26'), holiday([])])).toBe(false); // … danach
    expect(trip([rome('2027-07-31', '2027-08-02'), holiday([])])).toBe(true);
  });
  it('„Dienstreise“ im Titel gilt auch im Urlaub', () => {
    expect(mark([rome('2027-07-14', '2027-07-17', 'Dienstreise Rom'), holiday([])]).some(isTrip)).toBe(true);
  });
});
