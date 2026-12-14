import { describe, expect, it } from 'vitest';
import { jobState, oldest } from './jobs.ts';

const now = Date.parse('2026-12-14T18:00:00.000Z');
const ago = (min: number) => new Date(now - min * 60_000).toISOString();

describe('Hintergrundaufgaben', () => {
  it('ok im Takt, „old“ erst deutlich danach, „unknown“ ohne Zeitpunkt', () => {
    expect(jobState({ key: 'reminders', lastOkAt: ago(1) }, now)).toBe('ok');
    expect(jobState({ key: 'reminders', lastOkAt: ago(6) }, now)).toBe('old');
    expect(jobState({ key: 'calendars', lastOkAt: ago(90) }, now)).toBe('ok');
    expect(jobState({ key: 'calendars', lastOkAt: ago(121) }, now)).toBe('old');
    expect(jobState({ key: 'holidays', lastOkAt: ago(2 * 24 * 60) }, now)).toBe('ok');
    expect(jobState({ key: 'cookidoo', lastOkAt: null }, now)).toBe('unknown');
  });

  it('ältester Stand mehrerer Kalender; ein noch nie geladener zählt als „noch nie“', () => {
    expect(oldest([ago(1), ago(30), ago(5)])).toBe(ago(30));
    expect(oldest([ago(1), null])).toBeNull();
    expect(oldest([])).toBeNull();
  });
});
