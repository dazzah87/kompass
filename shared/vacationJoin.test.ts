import { describe, expect, it } from 'vitest';
import { joinVacation, vacationToJoin } from './vacationJoin.ts';

const vac = (memberIds: string[], start = '2026-12-22', end = '2026-12-23', title = 'Urlaub') => ({
  title,
  start,
  end,
  allDay: true,
  memberIds,
  repeat: 'none' as const,
  vacation: true,
});

describe('Urlaub gemeinsam', () => {
  it('gleiche Tage, andere Person ⇒ wird zusammengelegt', () => {
    const mine = vac(['m-1']);
    expect(vacationToJoin([mine], vac(['m-2']))).toBe(mine);
    expect(joinVacation(mine, vac(['m-2']))).toEqual({ title: 'Urlaub gemeinsam', memberIds: ['m-1', 'm-2'] });
  });
  it('andere Tage, Serien, Termine mit Uhrzeit oder ohne Urlaubs-Häkchen bleiben getrennt', () => {
    const add = vac(['m-2']);
    expect(vacationToJoin([vac(['m-1'], '2026-12-21', '2026-12-23')], add)).toBeUndefined();
    expect(vacationToJoin([vac(['m-1'], '2026-12-22', '2026-12-24')], add)).toBeUndefined();
    expect(vacationToJoin([{ ...vac(['m-1']), repeat: 'yearly' as const }], add)).toBeUndefined();
    expect(vacationToJoin([{ ...vac(['m-1']), allDay: false }], add)).toBeUndefined();
    expect(vacationToJoin([{ ...vac(['m-1']), vacation: false }], add)).toBeUndefined();
    expect(vacationToJoin([vac(['m-1'])], { ...add, vacation: false })).toBeUndefined();
  });
  it('einer für die ganze Familie ⇒ ein Eintrag für alle, kein zweiter', () => {
    const all = vac([]);
    expect(vacationToJoin([all], vac(['m-2']))).toBe(all);
    expect(joinVacation(all, vac(['m-2'])).memberIds).toEqual([]);
    expect(joinVacation(vac(['m-1']), vac([]))).toEqual({ title: 'Urlaub gemeinsam', memberIds: [] });
  });
  it('eigener Name bleibt erhalten; doppelte Personen nur einmal', () => {
    expect(joinVacation(vac(['m-1'], undefined, undefined, 'Ostsee'), vac(['m-2'])).title).toBe('Ostsee');
    expect(joinVacation(vac(['m-1']), vac(['m-2'], undefined, undefined, 'Ostsee')).title).toBe('Ostsee');
    expect(joinVacation(vac(['m-1', 'm-2']), vac(['m-2'])).memberIds).toEqual(['m-1', 'm-2']);
  });

  it('unterschiedliches „Schulfrei“ ⇒ nicht zusammenlegen (Schalter ginge sonst verloren)', () => {
    const free = { ...vac(['m-3']), schoolFree: true };
    expect(vacationToJoin([free], vac(['m-1']))).toBeUndefined();
    expect(vacationToJoin([vac(['m-1'])], free)).toBeUndefined();
    expect(vacationToJoin([free], { ...vac(['m-4']), schoolFree: true })).toBe(free);
  });
});
