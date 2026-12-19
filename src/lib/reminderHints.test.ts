import { describe, expect, it } from 'vitest';
import { asEvent, type LooseEvent } from '../../shared/testEvent';
import type { CalendarEvent } from '../../shared/types';
import { HIDDEN_KEY, dueHints, hideHint, hintKey, leadText, loadHidden, remindersText, whenText } from './reminderHints';

const ev = (over: Partial<LooseEvent>): CalendarEvent =>
  asEvent({
    id: 'a',
    title: 'Zahnarzt',
    start: new Date(2026, 11, 8, 14, 30).toISOString(),
    end: new Date(2026, 11, 8, 15, 30).toISOString(),
    allDay: false,
    memberIds: [],
    origin: 'remote',
    calendarId: 'c',
    ...over,
  });
const at = (h: number, m = 0, day = 8) => new Date(2026, 11, day, h, m);

describe('fällige Google-Erinnerungen', () => {
  const zahn = ev({ reminders: [30] });
  it('ab der Erinnerung bis zum Beginn, nicht davor und nicht danach', () => {
    expect(dueHints([zahn], at(13, 59))).toEqual([]);
    expect(dueHints([zahn], at(14, 0))).toEqual([zahn]);
    expect(dueHints([zahn], at(14, 29))).toEqual([zahn]);
    expect(dueHints([zahn], at(14, 30))).toEqual([]);
  });
  it('mehrere Erinnerungen: ab der frühesten', () => {
    expect(dueHints([ev({ reminders: [10, 1440] })], at(14, 40, 7))).toHaveLength(1);
  });
  it('ohne Erinnerung, weggetippt, Feiertag: kein Hinweis', () => {
    expect(dueHints([ev({})], at(14, 10))).toEqual([]);
    expect(dueHints([zahn], at(14, 10), new Set([hintKey(zahn)]))).toEqual([]);
    expect(dueHints([ev({ reminders: [30], origin: 'holiday' })], at(14, 10))).toEqual([]);
  });
  it('ganztags: Vortag 09:00 bis Mitternacht', () => {
    const fest = ev({ allDay: true, start: '2026-12-09', end: '2026-12-10', reminders: [900] });
    expect(dueHints([fest], at(8, 59))).toEqual([]);
    expect(dueHints([fest], at(9, 0))).toEqual([fest]);
    expect(dueHints([fest], at(0, 0, 9))).toEqual([]);
  });
  it('nach Beginn sortiert, doppelte einmal, höchstens drei', () => {
    const late = ev({ id: 'b', start: new Date(2026, 11, 8, 16).toISOString(), reminders: [180] });
    expect(dueHints([late, zahn, zahn], at(14, 10)).map((e) => e.id)).toEqual(['a', 'b']);
    const many = [1, 2, 3, 4].map((i) => ev({ id: `x${i}`, reminders: [60] }));
    expect(dueHints(many, at(14, 0))).toHaveLength(3);
  });
});

describe('Texte', () => {
  it('wann: heute als Abstand, sonst Tag und Uhrzeit', () => {
    expect(whenText(ev({}), at(14, 0))).toBe('in 30 Min.');
    expect(whenText(ev({}), at(20, 0, 7))).toBe('morgen um 14:30');
    expect(whenText(ev({ allDay: true, start: '2026-12-10', end: '2026-12-11' }), at(9))).toBe('übermorgen');
  });
  it('Vorlauf mit und ohne Uhrzeit', () => {
    expect(leadText(0, false)).toBe('zu Beginn');
    expect(leadText(30, false)).toBe('30 Min. vorher');
    expect(leadText(90, false)).toBe('1 Std. 30 Min. vorher');
    expect(leadText(120, false)).toBe('2 Std. vorher');
    expect(leadText(1440, false)).toBe('1 Tag vorher');
    expect(leadText(2880, false)).toBe('2 Tage vorher');
    expect(leadText(900, true)).toBe('am Vortag um 09:00');
    expect(leadText(2160, true)).toBe('2 Tage vorher um 12:00');
    expect(remindersText({ allDay: false, reminders: [10, 60] })).toBe('10 Min. vorher · 1 Std. vorher');
    expect(remindersText({ allDay: false })).toBe('');
  });
});

describe('Wegtippen merken', () => {
  const mem = () => {
    const m = new Map<string, string>();
    return {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => {
        m.set(k, v);
      },
    };
  };
  it('bis zum Beginn, danach vergessen', () => {
    const s = mem();
    const e = ev({ reminders: [30] });
    hideHint(s, e, +at(14, 5));
    expect(loadHidden(s, +at(14, 10)).has(hintKey(e))).toBe(true);
    expect(loadHidden(s, +at(14, 31)).size).toBe(0);
    hideHint(s, ev({ id: 'b', start: at(18).toISOString() }), +at(15));
    expect(Object.keys(JSON.parse(s.getItem(HIDDEN_KEY)!))).toEqual([hintKey(ev({ id: 'b', start: at(18).toISOString() }))]);
  });
  it('kaputter Speicher: nichts versteckt', () => {
    expect(loadHidden({ getItem: () => '{kaputt' }, 0).size).toBe(0);
    expect(loadHidden(null, 0).size).toBe(0);
  });
});
