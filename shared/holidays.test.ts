import { describe, expect, it } from 'vitest';
import { easter, isRegion, publicHolidays, segmentSchool, type HolidayItem, type Region } from './holidays';

const days = (y: number, r: Parameters<typeof publicHolidays>[1]) => Object.fromEntries(publicHolidays(y, r).map((h) => [h.name, h.start]));

describe('Feiertage (Rückfall ohne Netz)', () => {
  it('Ostern stimmt für bekannte Jahre', () => {
    expect(['2024', '2025', '2026', '2027'].map((y) => easter(+y).toISOString().slice(0, 10)))
      .toEqual(['2024-03-31', '2025-04-20', '2026-04-05', '2027-03-28']);
  });

  it('Berlin 2026: Frauentag, bewegliche Feiertage', () => {
    const be = days(2026, 'BE');
    expect(be).toMatchObject({
      'Internationaler Frauentag': '2026-03-08', Karfreitag: '2026-04-03', Ostermontag: '2026-04-06',
      'Christi Himmelfahrt': '2026-05-14', Pfingstmontag: '2026-05-25', 'Tag der Deutschen Einheit': '2026-10-03',
    });
    expect(be.Reformationstag).toBeUndefined();
    expect(Object.keys(be)).toHaveLength(10);
  });

  it('Brandenburg: Oster-/Pfingstsonntag und Reformationstag, kein Frauentag', () => {
    const bb = days(2026, 'BB');
    expect(bb).toMatchObject({ Ostersonntag: '2026-04-05', Pfingstsonntag: '2026-05-24', Reformationstag: '2026-10-31' });
    expect(bb['Internationaler Frauentag']).toBeUndefined();
  });

  it('Stichtage: Frauentag MV erst ab 2023, Berlin ab 2019', () => {
    expect(days(2022, 'MV')['Internationaler Frauentag']).toBeUndefined();
    expect(days(2023, 'MV')['Internationaler Frauentag']).toBe('2023-03-08');
    expect(days(2018, 'BE')['Internationaler Frauentag']).toBeUndefined();
  });

  it('Buß- und Bettag (Sachsen) ist ein Mittwoch vor dem 23.11.', () => {
    expect(days(2026, 'SN')['Buß- und Bettag']).toBe('2026-11-18');
    expect(days(2027, 'SN')['Buß- und Bettag']).toBe('2027-11-17');
  });

  it('erkennt gültige Bundesländer', () => {
    expect(isRegion('BE')).toBe(true);
    expect(isRegion('XX')).toBe(false);
  });
});

describe('Schulferien mehrerer Länder zusammenfassen', () => {
  const school = (name: string, start: string, end: string, regions: Region[]): HolidayItem => ({ name, start, end, kind: 'school', regions });
  it('ein Eintrag pro Abschnitt mit gleicher Länder-Menge (Herbstferien BE ≠ BB/HH)', () => {
    const r = segmentSchool([school('Herbstferien', '2026-10-19', '2026-10-31', ['BE']), school('Herbstferien', '2026-10-20', '2026-10-30', ['BB', 'HH'])]);
    expect(r.map((i) => `${i.start}–${i.end} ${i.regions!.join(',')}`)).toEqual([
      '2026-10-19–2026-10-19 BE', '2026-10-20–2026-10-30 BB,BE,HH', '2026-10-31–2026-10-31 BE',
    ]);
  });
  it('verschiedene Namen bleiben getrennt; Feiertage unverändert; Lücken trennen', () => {
    const r = segmentSchool([
      school('Zusätzlicher Ferientag', '2027-05-07', '2027-05-07', ['MV']), school('Zusätzlicher Ferientag', '2027-05-28', '2027-05-28', ['MV']),
      school('Pfingstferien', '2027-05-18', '2027-05-21', ['BE']), { name: 'Pfingstmontag', start: '2027-05-17', end: '2027-05-17', kind: 'public' },
    ]);
    expect(r.map((i) => `${i.name} ${i.start}–${i.end}`)).toEqual([
      'Zusätzlicher Ferientag 2027-05-07–2027-05-07', 'Pfingstmontag 2027-05-17–2027-05-17', 'Pfingstferien 2027-05-18–2027-05-21', 'Zusätzlicher Ferientag 2027-05-28–2027-05-28',
    ]);
  });
  it('über den Monatswechsel durchgehend', () => {
    const r = segmentSchool([school('Weihnachtsferien', '2026-12-21', '2027-01-02', ['BE']), school('Weihnachtsferien', '2026-12-21', '2027-01-02', ['BB'])]);
    expect(r).toEqual([{ name: 'Weihnachtsferien', start: '2026-12-21', end: '2027-01-02', kind: 'school', regions: ['BB', 'BE'] }]);
  });
});
