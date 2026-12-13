import { describe, expect, it } from 'vitest';
import { schoolEntry, schoolStep, schoolToday } from './schoolWeek';

const d = (s: string) => new Date(`${s}T19:30:00`);
const ymd = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;

describe('Stundenplan-Woche', () => {
  it('Samstag und Sonntag: kommende Woche', () => {
    expect(ymd(schoolToday(d('2026-12-12')))).toBe('2026-12-14');
    expect(ymd(schoolToday(d('2026-12-13')))).toBe('2026-12-14');
  });
  it('Montag bis Freitag: diese Woche (Gegenprobe)', () => {
    expect(ymd(schoolToday(d('2026-12-11')))).toBe('2026-12-11');
    expect(ymd(schoolToday(d('2026-12-07')))).toBe('2026-12-07');
  });
  it('Öffnen: Kalender in dieser Woche ⇒ Schulwoche; anderswo geblättert ⇒ bleibt dort', () => {
    const sun = d('2026-12-13');
    expect(ymd(schoolEntry(d('2026-12-09'), sun))).toBe('2026-12-14');
    expect(ymd(schoolEntry(d('2027-01-20'), sun))).toBe('2027-01-20');
  });
  it('„Heute“ führt am Wochenende zur kommenden Woche, Zurückblättern in diese Woche bleibt möglich', () => {
    const sun = d('2026-12-13');
    expect(ymd(schoolStep(sun, sun))).toBe('2026-12-14');
    expect(ymd(schoolStep(d('2026-12-07'), sun))).toBe('2026-12-07');
  });
});
