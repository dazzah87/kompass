import { describe, expect, it } from 'vitest';
import { asEvent } from '../../shared/testEvent';
import type { CalendarEvent } from '../../shared/types';
import { allDayBars, blockMode, fitCount, layoutDay, weekBars } from './layout';

const day = new Date(2026, 11, 3);
const at = (h: number, m = 0) => new Date(2026, 11, 3, h, m).toISOString();
const ev = (id: string, start: string, end: string, allDay = false): CalendarEvent =>
  asEvent({ id, title: id, start, end, allDay, memberIds: [], origin: 'local', calendarId: null });

describe('layoutDay', () => {
  it('legt überlappende Termine nebeneinander', () => {
    const p = layoutDay([ev('a', at(9), at(11)), ev('b', at(9, 30), at(12)), ev('c', at(13), at(14))], day, 60);
    const by = Object.fromEntries(p.map((x) => [x.e.id, x]));
    expect([by.a!.lane, by.a!.lanes, by.b!.lane, by.b!.lanes]).toEqual([0, 2, 1, 2]);
    expect([by.c!.lane, by.c!.lanes]).toEqual([0, 1]);
    expect(by.a!.top).toBe(540);
    expect(by.a!.height).toBe(120);
  });

  it('Tag der Zeitumstellung: 10 Uhr steht an der 10-Uhr-Linie (Uhrzeit, nicht vergangene Stunden)', () => {
    for (const d of [new Date(2027, 2, 28), new Date(2027, 9, 31)]) {
      const s = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 10).toISOString();
      const e = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 11).toISOString();
      const [p] = layoutDay([ev('x', s, e)], d, 60, 7, 20);
      expect([p!.top, p!.height]).toEqual([180, 60]);
    }
  });

  it('später beginnender Termin legt sich in voller Breite darüber statt zu halbieren', () => {
    // langer Termin ab 15:00, Training 16:45 – vorher halbe Breite, Training kaum lesbar
    const p = layoutDay([ev('essen', at(15), at(23)), ev('training', at(16, 45), at(18, 15))], day, 60);
    const by = Object.fromEntries(p.map((x) => [x.e.id, x]));
    expect([by.essen!.left, by.essen!.width, by.essen!.over]).toEqual([0, 1, false]);
    expect(by.training!.over).toBe(true);
    expect([by.training!.left, by.training!.width]).toEqual([0, 1]);
  });

  it('fast gleichzeitig beginnende Termine bleiben nebeneinander, auch darüberliegend', () => {
    const p = layoutDay(
      [ev('a', at(9), at(14)), ev('b', at(9, 15), at(10)), ev('c', at(11), at(12)), ev('d', at(11, 20), at(12))],
      day,
      60,
    );
    const by = Object.fromEntries(p.map((x) => [x.e.id, x]));
    expect([by.a!.left, by.a!.width, by.b!.left, by.b!.width]).toEqual([0, 0.5, 0.5, 0.5]);
    expect([by.c!.over, by.c!.left, by.c!.width, by.d!.left, by.d!.width]).toEqual([true, 0, 0.5, 0.5, 0.5]);
  });

  it('nutzt freie Spuren rechts daneben mit (nicht unnötig schmal)', () => {
    // a, b, x fast gleichzeitig (3 Spuren); c folgt auf b, Spur von x ist dann auch frei ⇒ c doppelt so breit
    const p = layoutDay(
      [ev('a', at(9), at(11)), ev('b', at(9, 10), at(9, 40)), ev('x', at(9, 12), at(9, 42)), ev('c', at(9, 44), at(10, 30))],
      day,
      60,
    );
    const by = Object.fromEntries(p.map((x) => [x.e.id, x]));
    expect(by.a!.lanes).toBe(3);
    expect(by.c!.lane).toBe(1);
    expect(by.c!.width).toBeCloseTo(2 / 3); // Spur 2 (x) ist ab 10:00 frei
    expect(by.a!.width).toBeCloseTo(1 / 3);
  });

  it('auch mehrfach übereinander: jeder in voller Breite, zuletzt beginnender oben', () => {
    const p = layoutDay(
      [0, 1, 2, 3, 4].map((h) => ev(`e${h}`, at(8 + h), at(20))),
      day,
      60,
    );
    expect(p.map((x) => x.width)).toEqual([1, 1, 1, 1, 1]);
    expect(p.map((x) => x.e.id)).toEqual(['e0', 'e1', 'e2', 'e3', 'e4']); // Reihenfolge = Zeichen-Reihenfolge
  });

  it('klemmt Termine an den sichtbaren Bereich (6–22 Uhr)', () => {
    const early = layoutDay([ev('früh', at(5), at(7))], day, 60, 6, 22)[0]!;
    expect(early.top).toBe(0);
    expect(early.height).toBe(60);
    const late = layoutDay([ev('spät', at(23), at(23, 30))], day, 60, 6, 22)[0]!;
    expect(late.top).toBe((22 - 6) * 60 - 30);
  });
});

describe('allDayBars', () => {
  it('spannt mehrtägige Termine über Spalten und schneidet am Rand ab', () => {
    const days = [0, 1, 2, 3, 4].map((i) => new Date(2026, 10, 30 + i));
    const bars = allDayBars([ev('urlaub', '2026-11-28', '2026-12-02', true), ev('fest', '2026-12-03', '2026-12-04', true)], days);
    expect(bars.map((b) => [b.e.id, b.col, b.span])).toEqual([
      ['urlaub', 1, 2],
      ['fest', 4, 1],
    ]);
  });
});

describe('mehrtägige Termine mit Uhrzeit (ab 24 Std.) als Balken', () => {
  const t = (d: number, h: number) => new Date(2026, 9, d, h).toISOString();
  const week = Array.from({ length: 7 }, (_, i) => new Date(2026, 9, 26 + i)); // Mo 26.10. – So 01.11.2026
  const trip = ev('reise', t(28, 8), t(30, 18)); // Mi 8:00 – Fr 18:00

  it('Monat/2 Wochen: durchgehender Balken Mi–Fr statt Eintrag je Tag', () => {
    const { bars } = weekBars([trip], week);
    expect(bars.map((b) => [b.e.id, b.col, b.span, b.cutStart, b.cutEnd])).toEqual([['reise', 3, 3, false, false]]);
  });
  it('Woche: steht oben bei den Ganztags-Terminen, nicht im Zeitraster', () => {
    expect(allDayBars([trip], week).map((b) => [b.col, b.span])).toEqual([[3, 3]]);
    expect(layoutDay([trip], new Date(2026, 9, 29), 60)).toEqual([]);
  });
  it('endet um 0:00 ⇒ der Folgetag gehört nicht mehr dazu', () => {
    expect(allDayBars([ev('wochenende', t(31, 0), t(33, 0))], week).map((b) => [b.col, b.span])).toEqual([[6, 2]]);
  });
  it('kürzer als 24 Std. (z. B. über Nacht) bleibt im Zeitraster', () => {
    const night = ev('nacht', t(28, 20), t(29, 9));
    expect(weekBars([night], week).bars).toEqual([]);
    expect(allDayBars([night], week)).toEqual([]);
    expect(layoutDay([night], new Date(2026, 9, 28), 60)).toHaveLength(1);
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

describe('weekBars (Monat: mehrtägige Termine als Balken)', () => {
  // Woche Mo 26.10. – So 01.11.2026
  const week = Array.from({ length: 7 }, (_, i) => new Date(2026, 9, 26 + i));
  it('mehrtägige Ganztags-Termine werden Balken, eintägige nicht', () => {
    const { bars, lanes } = weekBars(
      [ev('herbst', '2026-10-19', '2026-11-01', true), ev('reform', '2026-10-31', '2026-11-01', true)],
      week,
    );
    expect(bars.map((b) => [b.e.id, b.col, b.span, b.lane, b.cutStart, b.cutEnd])).toEqual([['herbst', 1, 6, 0, true, false]]);
    expect(lanes).toBe(1);
  });
  it('überlappende bekommen eigene Spuren, freie Spuren werden wiederverwendet', () => {
    const { bars, lanes } = weekBars(
      [ev('a', '2026-10-26', '2026-10-29', true), ev('b', '2026-10-27', '2026-10-30', true), ev('c', '2026-10-29', '2026-11-03', true)],
      week,
    );
    expect(bars.map((b) => `${b.e.id}:${b.col}+${b.span}@${b.lane}${b.cutEnd ? '>' : ''}`)).toEqual(['a:1+3@0', 'b:2+3@1', 'c:4+4@0>']);
    expect(lanes).toBe(2);
  });
  it('höchstens maxLanes Spuren – der Rest bleibt in den Kacheln', () => {
    const many = ['x', 'y', 'z', 'w'].map((id) => ev(id, '2026-10-26', '2026-10-28', true));
    const { bars, lanes } = weekBars(many, week, 3);
    expect(bars.map((b) => b.e.id)).toEqual(['x', 'y', 'z']);
    expect(lanes).toBe(3);
  });
});

describe('blockMode (Beschriftung im Zeitraster)', () => {
  it('kurz: einzeilig, sonst einheitlich Zeitspanne über dem Titel', () => {
    expect(blockMode(23)).toBe('short'); // 30 Min. bei „Normal“
    expect(blockMode(34)).toBe('short');
    expect(blockMode(35)).toBe('snug'); // 1 Std. bei „Kompakt“ (36 px): Uhrzeit oben, Titel darunter, enger gesetzt
    expect(blockMode(43)).toBe('snug');
    expect(blockMode(44)).toBe('tall'); // 1 Std. bei „Normal“ (46 px): Uhrzeit oben, eine Titelzeile passt darunter
    expect(blockMode(80)).toBe('tall');
  });
});
