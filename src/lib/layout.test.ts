import { describe, expect, it } from 'vitest';
import type { CalendarEvent } from '../../shared/types';
import { allDayBars, fitCount, layoutDay } from './layout';

const day = new Date(2026, 11, 3);
const at = (h: number, m = 0) => new Date(2026, 11, 3, h, m).toISOString();
const ev = (id: string, start: string, end: string, allDay = false): CalendarEvent =>
  ({ id, title: id, start, end, allDay, memberIds: [], origin: 'local', calendarId: null });

describe('layoutDay', () => {
  it('legt überlappende Termine nebeneinander', () => {
    const p = layoutDay([ev('a', at(9), at(11)), ev('b', at(10), at(12)), ev('c', at(13), at(14))], day, 60);
    const by = Object.fromEntries(p.map((x) => [x.e.id, x]));
    expect([by.a.lane, by.a.lanes, by.b.lane, by.b.lanes]).toEqual([0, 2, 1, 2]);
    expect([by.c.lane, by.c.lanes]).toEqual([0, 1]);
    expect(by.a.top).toBe(540);
    expect(by.a.height).toBe(120);
  });

  it('klemmt Termine an den sichtbaren Bereich (6–22 Uhr)', () => {
    const [early] = layoutDay([ev('früh', at(5), at(7))], day, 60, 6, 22);
    expect(early.top).toBe(0);
    expect(early.height).toBe(60);
    const [late] = layoutDay([ev('spät', at(23), at(23, 30))], day, 60, 6, 22);
    expect(late.top).toBe((22 - 6) * 60 - 30);
  });
});

describe('allDayBars', () => {
  it('spannt mehrtägige Termine über Spalten und schneidet am Rand ab', () => {
    const days = [0, 1, 2, 3, 4].map((i) => new Date(2026, 10, 30 + i));
    const bars = allDayBars([ev('urlaub', '2026-11-28', '2026-12-02', true), ev('fest', '2026-12-03', '2026-12-04', true)], days);
    expect(bars.map((b) => [b.e.id, b.col, b.span])).toEqual([['urlaub', 1, 2], ['fest', 4, 1]]);
  });
});

describe('fitCount (Monats-Kachel)', () => {
  it('zeigt alle, wenn alles passt', () => {
    expect(fitCount([30, 60, 90], 100, 16)).toBe(3);
    expect(fitCount([], 100, 16)).toBe(0);
  });
  it('lässt Platz für „+N“, sobald etwas abgeschnitten würde', () => {
    // 4. Eintrag ragt heraus -> nur, was mit 16 px Reserve passt
    expect(fitCount([30, 60, 90, 120], 100, 16)).toBe(2);
    expect(fitCount([30, 60, 84, 120], 100, 16)).toBe(3);
    expect(fitCount([30, 60, 85, 120], 100, 16)).toBe(2);
  });
  it('nie negativ, auch bei winzigen Kacheln', () => {
    expect(fitCount([40, 80], 20, 16)).toBe(0);
  });
});
