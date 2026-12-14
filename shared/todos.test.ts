import { describe, expect, it } from 'vitest';
import { TODO_REPEATS, isSchoolDay, nextTodoRepeat, peopleFields, reopens, todoPeople, withoutPerson } from './todos';

describe('wiederkehrende Aufgaben', () => {
  it('Knopf läuft alle Rhythmen durch und beginnt wieder vorn', () => {
    let r = TODO_REPEATS[0];
    const seen = [r];
    for (let i = 0; i < TODO_REPEATS.length; i++) seen.push((r = nextTodoRepeat(r)));
    expect(seen).toEqual(['none', 'daily', 'school', 'weekly', 'monthly', 'none']);
  });
  it('wird zum richtigen Zeitpunkt wieder offen', () => {
    // heute: Mi 2027-03-24, Woche ab Mo 2027-03-22
    const at = (repeat: Parameters<typeof reopens>[0], done: string) => reopens(repeat, done, '2027-03-24', '2027-03-22');
    expect(at('daily', '2027-03-24')).toBe(false);
    expect(at('daily', '2027-03-23')).toBe(true);
    expect(at('weekly', '2027-03-22')).toBe(false);
    expect(at('weekly', '2027-03-21')).toBe(true);
    expect(at('monthly', '2027-03-01')).toBe(false);
    expect(at('monthly', '2027-02-28')).toBe(true);
    expect(at('none', '2020-01-01')).toBe(false);
  });
});

describe('an Schultagen', () => {
  it('Mo–Fr ist Schule, Wochenende nicht; Feiertage/Ferien (free) auch nicht', () => {
    expect(isSchoolDay('2026-12-07')).toBe(true); // Montag
    expect(isSchoolDay('2026-12-11')).toBe(true); // Freitag
    expect(isSchoolDay('2026-12-12')).toBe(false); // Samstag
    expect(isSchoolDay('2026-12-13')).toBe(false); // Sonntag
    const ferien = (d: string) => d >= '2026-12-21' && d <= '2027-01-02';
    expect(isSchoolDay('2026-12-22', ferien)).toBe(false);
    expect(isSchoolDay('2027-01-04', ferien)).toBe(true);
  });
  it('wird wie täglich am nächsten Tag wieder offen', () => {
    expect(reopens('school', '2026-12-07', '2026-12-08', '2026-12-07')).toBe(true);
    expect(reopens('school', '2026-12-08', '2026-12-08', '2026-12-07')).toBe(false);
  });
});

describe('mehrere Personen je Eintrag', () => {
  const known = (id: string) => ['m-1', 'm-2', 'm-3'].includes(id);
  it('todoPeople: memberId zuerst, dann die weiteren; ohne Person = alle (leer)', () => {
    expect(todoPeople({ memberId: 'm-1', alsoIds: ['m-2'] })).toEqual(['m-1', 'm-2']);
    expect(todoPeople({ memberId: 'm-1' })).toEqual(['m-1']);
    expect(todoPeople({ memberId: null })).toEqual([]);
  });
  it('peopleFields: unbekannte und doppelte fallen weg, eine Person ohne alsoIds', () => {
    expect(peopleFields(['m-2', 'x', 'm-1', 'm-2'], known)).toEqual({ memberId: 'm-2', alsoIds: ['m-1'] });
    expect(peopleFields(['m-3'], known)).toEqual({ memberId: 'm-3' });
    expect(peopleFields(['x'], known)).toEqual({ memberId: null });
    expect(peopleFields([], known)).toEqual({ memberId: null });
  });
  it('withoutPerson: erste Person gelöscht ⇒ nächste rückt nach; letzte gelöscht ⇒ alle', () => {
    const t: { memberId: string | null; alsoIds?: string[] } = { memberId: 'm-1', alsoIds: ['m-2', 'm-3'] };
    withoutPerson(t, 'm-1');
    expect(t).toEqual({ memberId: 'm-2', alsoIds: ['m-3'] });
    withoutPerson(t, 'm-3');
    expect(t).toStrictEqual({ memberId: 'm-2' }); // Feld weg, nicht nur leer
    withoutPerson(t, 'm-2');
    expect(t).toEqual({ memberId: null });
  });
});
