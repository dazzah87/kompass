import { describe, expect, it } from 'vitest';
import type { Timetable } from './types';
import { DEFAULT_PERIODS, canHaveTimetable, parseTimetable, planFor, samePlan, subjectColor, upcomingPlan } from './timetable';

describe('Stundenplan', () => {
  it('übernimmt gültige Stunden und Fächer, entfernt Leeres und Ungültiges', () => {
    const r = parseTimetable({
      periods: DEFAULT_PERIODS.slice(0, 2),
      cells: { '1-0': { subject: ' Mathe ', room: 'R12' }, '1-1': { subject: '' }, '6-0': { subject: 'Sa' }, '2-5': { subject: 'zu spät' }, x: 1 },
    });
    expect(r).toEqual({ ok: true, v: { validFrom: null, periods: DEFAULT_PERIODS.slice(0, 2), cells: { '1-0': { subject: 'Mathe', room: 'R12' } } } });
  });

  it('lehnt falsche Zeiten ab', () => {
    expect(parseTimetable({ periods: [{ start: '8:00', end: '08:45' }] }).ok).toBe(false);
    expect(parseTimetable({ periods: [{ start: '09:00', end: '08:45' }] }).ok).toBe(false);
    expect(parseTimetable({ periods: [{ start: '08:00', end: '08:45' }, { start: '08:30', end: '09:15' }] })).toMatchObject({ ok: false, error: expect.stringContaining('2. Stunde') });
    expect(parseTimetable({ periods: [] }).ok).toBe(false);
    expect(parseTimetable(null).ok).toBe(false);
  });

  it('gleiches Fach bekommt immer dieselbe Farbe', () => {
    expect(subjectColor('Mathe')).toBe(subjectColor('📐 mathe'));
    expect(subjectColor('Mathe')).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe('Stundenplan „gilt ab“', () => {
  const p = (validFrom: string | null, memberId = 'kind'): Timetable => ({ memberId, validFrom, periods: [], cells: {} });
  const plans = [p(null), p('2027-08-09'), p('2028-08-14'), p('2027-01-01', 'anderes')];
  it('wählt den Plan, der am Tag gilt', () => {
    expect(planFor(plans, 'kind', '2027-03-01')?.validFrom).toBeNull();
    expect(planFor(plans, 'kind', '2027-08-08')?.validFrom).toBeNull();
    expect(planFor(plans, 'kind', '2027-08-09')?.validFrom).toBe('2027-08-09');
    expect(planFor(plans, 'kind', '2029-01-01')?.validFrom).toBe('2028-08-14');
  });
  it('Einschulung: vorher kein Plan, aber der künftige ist bekannt', () => {
    const school = [p('2027-08-09')];
    expect(planFor(school, 'kind', '2027-03-01')).toBeUndefined();
    expect(upcomingPlan(school, 'kind', '2027-03-01')?.validFrom).toBe('2027-08-09');
    expect(upcomingPlan(school, 'kind', '2027-08-09')).toBeUndefined();
  });
  it('Gilt-ab wird geprüft; leer = ohne Startdatum', () => {
    const base = { periods: DEFAULT_PERIODS.slice(0, 1), cells: {} };
    expect(parseTimetable({ ...base, validFrom: '2027-08-09' })).toMatchObject({ ok: true, v: { validFrom: '2027-08-09' } });
    expect(parseTimetable({ ...base, validFrom: '' })).toMatchObject({ ok: true, v: { validFrom: null } });
    expect(parseTimetable(base)).toMatchObject({ ok: true, v: { validFrom: null } });
    expect(parseTimetable({ ...base, validFrom: '09.08.2027' }).ok).toBe(false);
    expect(samePlan(p(null), { memberId: 'kind', validFrom: null })).toBe(true);
    expect(samePlan(p(null), p('2027-08-09'))).toBe(false);
  });
});

describe('Stundenplan nur für Kinder', () => {
  const today = '2026-12-04';
  it('nicht für Eltern-Logins und Volljährige; Kinder und Personen ohne Angaben ja', () => {
    expect(canHaveTimetable({ parent: true }, today)).toBe(false);
    expect(canHaveTimetable({ birthday: '1988-05-01' }, today)).toBe(false);
    expect(canHaveTimetable({ birthday: '2008-12-04' }, today)).toBe(false); // heute 18
    expect(canHaveTimetable({ birthday: '2008-12-05' }, today)).toBe(true); // morgen 18
    expect(canHaveTimetable({ birthday: '2021-07-22' }, today)).toBe(true);
    expect(canHaveTimetable({}, today)).toBe(true);
  });
});
