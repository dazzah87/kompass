import { describe, expect, it } from 'vitest';
import type { Bridge, Trip } from './vacation.ts';
import type { Care } from './vacationCare.ts';
import { careLabel, careTitle, isoWeek, planFeed, tripColor, tripWho, weekRows } from './vacationFeed.ts';

const care = (from: string, to: string): Care => ({ name: 'Sommerferien', from, to, days: [], open: 0, gaps: [] });
const trip = (from: string, to: string): Trip => ({ title: 'Urlaub', from, to, days: 1, shared: true, memberIds: [], workdays: 1 });
const bridge: Bridge = {
  take: ['2027-05-07'],
  from: '2027-05-06',
  to: '2027-05-09',
  total: 4,
  reason: 'Christi Himmelfahrt',
  inSchoolHolidays: false,
};

describe('planFeed', () => {
  it('sortiert nach Datum; Urlaub in den Ferien steht in der Ferienkarte, sonst einzeln', () => {
    const feed = planFeed(
      [care('2027-07-08', '2027-08-20')],
      [bridge],
      [trip('2027-07-06', '2027-07-17'), trip('2027-03-01', '2027-03-05')],
      [['2027-06-14', ['Kind 1']]],
    );
    expect(feed.map((i) => [i.kind, i.day])).toEqual([
      ['trip', '2027-03-01'],
      ['bridge', '2027-05-07'],
      ['birthday', '2027-06-14'],
      ['care', '2027-07-08'],
    ]);
    expect(feed[3]!.kind === 'care' && feed[3]!.trips.map((t) => t.from)).toEqual(['2027-07-06']);
  });
  it('Urlaub in Schulferien nur zur Übersicht (Kita offen) steht einzeln', () => {
    const feed = planFeed([{ ...care('2027-07-08', '2027-08-20'), info: true }], [], [trip('2027-07-12', '2027-07-17')], []);
    expect(feed.map((i) => [i.kind, i.day])).toEqual([
      ['care', '2027-07-08'],
      ['trip', '2027-07-12'],
    ]);
  });
  it('Dienstreisen: in der Ferienkarte, „Beide unterwegs“ als eigener Eintrag nach Datum', () => {
    const t = (from: string, to: string) => ({ title: 'Tagung', from, to, memberIds: ['m-2'] });
    const both = { from: '2027-03-17', to: '2027-03-18', days: 2, trips: [] };
    const feed = planFeed(
      [care('2027-07-08', '2027-08-20')],
      [],
      [],
      [],
      [t('2027-08-11', '2027-08-13'), t('2027-03-17', '2027-03-18')],
      [both],
    );
    expect(feed.map((i) => [i.kind, i.day])).toEqual([
      ['away', '2027-03-17'],
      ['care', '2027-07-08'],
    ]);
    expect(feed[1]!.kind === 'care' && feed[1]!.business.map((x) => x.from)).toEqual(['2027-08-11']);
  });
});

describe('weekRows / isoWeek', () => {
  it('Wochen ab Montag, die den Zeitraum berühren', () => {
    expect(weekRows('2027-07-08', '2027-07-16', 5)).toEqual([
      ['2027-07-05', '2027-07-06', '2027-07-07', '2027-07-08', '2027-07-09'],
      ['2027-07-12', '2027-07-13', '2027-07-14', '2027-07-15', '2027-07-16'],
    ]);
    expect(weekRows('2027-05-06', '2027-05-09', 7)).toHaveLength(1);
    expect(weekRows('2027-05-06', '2027-05-09', 7)[0]![6]).toBe('2027-05-09');
  });
  it('ISO-Woche, auch am Jahreswechsel', () => {
    expect(isoWeek('2027-07-08')).toBe(27);
    expect(isoWeek('2027-01-01')).toBe(53);
    expect(isoWeek('2026-12-31')).toBe(53);
    expect(isoWeek('2027-01-04')).toBe(1);
  });
});

describe('careLabel', () => {
  const c = (name: string, from = '2027-12-22', to = '2027-12-31') => ({ name, from, to });
  it('Ferien kurz, einzelne schulfreie Tage weg, Kita nach Datum', () => {
    expect(careLabel(c('Weihnachtsferien'), 'school')).toBe('Weihnachten');
    expect(careLabel(c('Osterferien'), 'school')).toBe('Ostern');
    expect(careLabel(c('Sommerferien'), 'school')).toBe('Sommer');
    expect(careLabel(c('Variabler Ferientag'), 'school')).toBeNull();
    expect(careLabel(c('Kita geschlossen', '2027-07-05', '2027-07-25'), 'kita')).toBe('5.7.–25.7.');
    expect(careLabel(c('Kita geschlossen', '2027-05-07', '2027-05-07'), 'kita')).toBe('7.5.');
  });
});

describe('careTitle', () => {
  const c = (name: string, from = '2027-07-26', to = '2027-08-15') => ({ name, from, to });
  it('Kita: nur „Kita-Schließtag“ (ein Tag) oder „Kita-Schließzeit“', () => {
    expect(careTitle(c('Kita geschlossen (Jahreswechsel)'), 'kita')).toBe('Kita-Schließzeit');
    expect(careTitle(c('Kita geschlossen: Teamtag'), 'kita')).toBe('Kita-Schließzeit');
    expect(careTitle(c('Kita geschlossen', '2027-12-23', '2027-12-23'), 'kita')).toBe('Kita-Schließtag');
    expect(careTitle(c('Kita Betriebsferien'), 'kita')).toBe('Kita-Schließzeit');
  });
  it('Schulferien behalten ihren Namen', () => {
    expect(careTitle(c('Sommerferien'), 'school')).toBe('Sommerferien');
  });
});

describe('Reise: wer und welche Farbe', () => {
  const members = [
    { id: 'a', name: 'Nutzer 1', color: '#94cafe' },
    { id: 'b', name: 'Nutzer 2', color: '#a8e6cf' },
  ];
  it('Namen, ohne Personen „Familie“, Unbekanntes fällt weg', () => {
    expect(tripWho(members, ['a', 'b'])).toBe('Nutzer 1, Nutzer 2');
    expect(tripWho(members, [])).toBe('Familie');
    expect(tripWho(members, ['a', 'x'])).toBe('Nutzer 1');
  });
  it('Farbe nur bei genau einer Person', () => {
    expect(tripColor(members, ['b'])).toBe('#a8e6cf');
    expect(tripColor(members, ['a', 'b'])).toBeUndefined();
  });
});
