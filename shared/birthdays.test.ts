import { describe, expect, it } from 'vitest';
import { ageOn, birthdaysBetween, celebration, parseBirthday } from './birthdays';
import type { Member } from './types';

const m = (id: string, birthday?: string): Member => ({ id, name: id, color: '#ffffff', emoji: '🙂', birthday });

describe('Geburtstage', () => {
  it('Alter zählt ab dem Geburtstag hoch', () => {
    expect(ageOn('2021-07-22', '2027-07-21')).toBe(5);
    expect(ageOn('2021-07-22', '2027-07-22')).toBe(6);
    expect(ageOn('2021-07-22', '2027-12-31')).toBe(6);
  });
  it('29. Februar: in normalen Jahren am 28. Februar', () => {
    expect(celebration('2020-02-29', 2027)).toBe('2027-02-28');
    expect(celebration('2020-02-29', 2028)).toBe('2028-02-29');
    expect(ageOn('2020-02-29', '2027-02-28')).toBe(7);
    expect(ageOn('2020-02-29', '2027-02-27')).toBe(6);
  });
  it('Einträge im Zeitraum, auch über den Jahreswechsel; Geburtsjahr selbst zählt nicht', () => {
    const fam = [m('a', '1985-01-02'), m('b', '2021-12-30'), m('c'), m('d', '2027-01-01')];
    expect(birthdaysBetween(fam, '2026-12-28', '2027-01-05').map((x) => `${x.member.id} ${x.date} ${x.age}`)).toEqual([
      'b 2026-12-30 5',
      'a 2027-01-02 42',
    ]);
  });
  it('Eingabe prüfen', () => {
    const today = '2026-12-04';
    expect(parseBirthday('2021-07-22', today)).toEqual({ ok: true, v: '2021-07-22' });
    expect(parseBirthday('', today)).toEqual({ ok: true, v: null });
    expect(parseBirthday(null, today)).toEqual({ ok: true, v: null });
    for (const bad of ['2027-01-01', '1899-12-31', '2021-02-30', '22.07.2021', 42, undefined])
      expect(parseBirthday(bad, today).ok).toBe(false);
  });
});
