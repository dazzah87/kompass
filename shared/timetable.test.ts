import { describe, expect, it } from 'vitest';
import type { Timetable } from './types';
import { PASTELS } from './palette';
import {
  DEFAULT_PERIODS,
  canHaveTimetable,
  isKidAmong,
  kidsAmong,
  parseTimetable,
  planFor,
  samePlan,
  subjectColor,
  upcomingPlan,
  abStartFor,
  cellsFor,
  weekLetter,
} from './timetable';
import { mondayKey } from './zone';

describe('Stundenplan', () => {
  it('übernimmt gültige Stunden und Fächer, entfernt Leeres und Ungültiges', () => {
    const r = parseTimetable({
      periods: DEFAULT_PERIODS.slice(0, 2),
      cells: {
        '1-0': { subject: ' Mathe ', room: 'R12' },
        '1-1': { subject: '' },
        '6-0': { subject: 'Sa' },
        '2-5': { subject: 'zu spät' },
        x: 1,
      },
    });
    expect(r).toEqual({
      ok: true,
      v: { validFrom: null, periods: DEFAULT_PERIODS.slice(0, 2), cells: { '1-0': { subject: 'Mathe', room: 'R12' } } },
    });
  });

  it('lehnt falsche Zeiten ab', () => {
    expect(parseTimetable({ periods: [{ start: '8:00', end: '08:45' }] }).ok).toBe(false);
    expect(parseTimetable({ periods: [{ start: '09:00', end: '08:45' }] }).ok).toBe(false);
    expect(
      parseTimetable({
        periods: [
          { start: '08:00', end: '08:45' },
          { start: '08:30', end: '09:15' },
        ],
      }),
    ).toMatchObject({ ok: false, error: expect.stringContaining('2. Stunde') });
    expect(parseTimetable({ periods: [] }).ok).toBe(false);
    expect(parseTimetable(null).ok).toBe(false);
  });

  it('gleiches Fach bekommt immer dieselbe Farbe', () => {
    expect(subjectColor('Mathe')).toBe(subjectColor('📐 mathe'));
    expect(subjectColor('Mathe')).toMatch(/^#[0-9a-f]{6}$/);
  });
  it('Fächer nie in Koralle (wirkt rot; Rot nur für Heute/Jetzt)', () => {
    const coral = PASTELS.find((p) => p.name === 'Koralle')!.hex;
    const subjects = [
      'Mathe',
      'Deutsch',
      'Englisch',
      'Sport',
      'Musik',
      'Kunst',
      'Sachkunde',
      'Religion',
      'Ethik',
      'Bio',
      'Physik',
      'Chemie',
      'Erdkunde',
      'Geschichte',
      'Französisch',
      'Latein',
      'Informatik',
      'Werken',
    ];
    expect(subjects.map(subjectColor)).not.toContain(coral);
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
    expect(canHaveTimetable({ relative: true }, today)).toBe(false); // Verwandte ohne Geburtsdatum
    expect(canHaveTimetable({ relative: false, birthday: '2021-07-22' }, today)).toBe(true);
  });
});

describe('A/B-Wochen', () => {
  const cellsA = { '1-0': { subject: 'Mathe' } };
  const cellsB = { '1-0': { subject: 'Kunst' } };
  const plan = { cells: cellsA, cellsB, abStart: '2026-12-07' }; // Montag einer A-Woche
  it('wechselt wöchentlich, auch rückwärts; ohne B-Plan keine Wochen', () => {
    expect(['2026-12-07', '2026-12-11', '2026-12-14', '2026-12-21', '2026-11-30'].map((d) => weekLetter(plan, d))).toEqual([
      'A',
      'A',
      'B',
      'A',
      'B',
    ]);
    expect(weekLetter({ cellsB: undefined, abStart: '2026-12-07' }, '2026-12-14')).toBeNull();
    expect(cellsFor(plan, '2026-12-15')).toBe(cellsB);
    expect(cellsFor({ cells: cellsA }, '2026-12-15')).toBe(cellsA);
  });
  it('„Diese Woche ist …“ ⇒ passende Startwoche; Montag-Rundung', () => {
    expect(mondayKey('2026-12-10')).toBe('2026-12-07');
    expect(weekLetter({ ...plan, abStart: abStartFor('2026-12-10', 'B') }, '2026-12-10')).toBe('B');
    expect(weekLetter({ ...plan, abStart: abStartFor('2026-12-10', 'A') }, '2026-12-10')).toBe('A');
  });
  it('Eingabe: B-Plan wird geprüft wie A, Startwoche Pflicht und auf Montag gerundet; ohne B-Plan wie bisher', () => {
    const periods = [{ start: '08:00', end: '08:45' }];
    const r = parseTimetable({
      periods,
      cells: cellsA,
      cellsB: { '1-0': { subject: ' Kunst ' }, '1-5': { subject: 'zu spät' } },
      abStart: '2026-12-10',
    });
    expect(r).toEqual({ ok: true, v: { validFrom: null, periods, cells: cellsA, cellsB, abStart: '2026-12-07' } });
    expect(parseTimetable({ periods, cells: cellsA, cellsB: {} })).toMatchObject({ ok: false });
    expect(parseTimetable({ periods, cells: cellsA })).toEqual({ ok: true, v: { validFrom: null, periods, cells: cellsA } });
  });
});

describe('Kinder unabhängig von verknüpften Logins', () => {
  const today = '2026-12-09';
  it('kein Login mit eigener Person (Verwalter ohne Person) ⇒ Kinder bleiben Kinder', () => {
    const all = [
      { name: 'a', parent: false },
      { name: 'k', parent: false },
    ];
    expect(kidsAmong(all, today).map((m) => m.name)).toEqual(['a', 'k']);
    expect(isKidAmong(all[1]!, all, today)).toBe(true);
  });
  it('Platzhalter der Ersteinrichtung: erst Kinder, wenn ein Elternteil verknüpft ist', () => {
    const fresh = [{ name: 'n1', placeholder: true }, { name: 'n2', placeholder: true }, { name: 'k' }];
    expect(kidsAmong(fresh, today).map((m) => m.name)).toEqual(['k']);
    const linked = [
      { name: 'n1', placeholder: true, parent: true },
      { name: 'n2', placeholder: true },
    ];
    expect(kidsAmong(linked, today).map((m) => m.name)).toEqual(['n2']);
  });
  it('mit Elternteil: die übrigen (nicht Verwandte, nicht volljährig) sind Kinder', () => {
    const all = [{ name: 'p', parent: true }, { name: 'k' }, { name: 'r', relative: true }];
    expect(kidsAmong(all, today).map((m) => m.name)).toEqual(['k']);
  });
});
