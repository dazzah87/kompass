import { describe, expect, it } from 'vitest';
import { DEFAULT_PERIODS, parseTimetable, subjectColor } from './timetable';

describe('Stundenplan', () => {
  it('übernimmt gültige Stunden und Fächer, entfernt Leeres und Ungültiges', () => {
    const r = parseTimetable({
      periods: DEFAULT_PERIODS.slice(0, 2),
      cells: { '1-0': { subject: ' Mathe ', room: 'R12' }, '1-1': { subject: '' }, '6-0': { subject: 'Sa' }, '2-5': { subject: 'zu spät' }, x: 1 },
    });
    expect(r).toEqual({ ok: true, v: { periods: DEFAULT_PERIODS.slice(0, 2), cells: { '1-0': { subject: 'Mathe', room: 'R12' } } } });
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
