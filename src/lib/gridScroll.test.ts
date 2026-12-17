import { describe, expect, it } from 'vitest';
import { gridScrollTop, gridStartHour, hiddenAbove, LABEL_ROOM_PX, timedSpans } from './gridScroll';

describe('gridStartHour', () => {
  it('ohne Termine: 2 Stunden vor jetzt, nie vor Tagesbeginn', () => {
    expect(gridStartHour(13, 7, [])).toBe(11);
    expect(gridStartHour(8, 7, [])).toBe(7);
  });
  it('läuft um diese Zeit ein Termin, beginnt das Raster mit ihm (nicht abgeschnitten)', () => {
    expect(gridStartHour(13, 7, [[9, 15.75]])).toBe(9); // Oma besuchen 9:00–15:45
    expect(gridStartHour(13, 7, [[10.5, 12.25]])).toBe(10); // 10:30 ⇒ ab 10 Uhr
  });
  it('verkettet: ein früherer Termin, der den ersten schneidet, zählt mit', () => {
    expect(
      gridStartHour(13, 7, [
        [10, 11.5],
        [9, 10.5],
      ]),
    ).toBe(9);
  });
  it('Termine ganz davor oder danach verschieben nichts', () => {
    expect(
      gridStartHour(13, 7, [
        [8, 9],
        [14, 15],
      ]),
    ).toBe(11);
  });
  it('nur so weit früher, dass die Jetzt-Linie auf den Bildschirm passt', () => {
    expect(gridStartHour(20, 7, [[6, 22]], 5)).toBe(18);
    expect(
      gridStartHour(
        13,
        0,
        [
          [6.5, 8],
          [7, 12],
        ],
        11,
      ),
    ).toBe(6); // großer Bildschirm: Ballett 6:30 ganz sichtbar
    expect(
      gridStartHour(
        13,
        0,
        [
          [6.5, 8],
          [7, 12],
        ],
        6,
      ),
    ).toBe(11); // kleiner: Jetzt-Linie hat Vorrang
  });
});

describe('timedSpans', () => {
  it('Zeitumstellung: Uhrzeit wie auf der Uhr, nicht vergangene Stunden seit Mitternacht', () => {
    const spring = new Date(2026, 2, 29),
      autumn = new Date(2026, 9, 25); // Sommerzeit an / aus
    expect(
      timedSpans(
        [{ start: new Date(2026, 2, 29, 9).toISOString(), end: new Date(2026, 2, 29, 10, 30).toISOString(), allDay: false }],
        [spring],
      ),
    ).toEqual([[9, 10.5]]);
    expect(
      timedSpans(
        [{ start: new Date(2026, 9, 25, 9).toISOString(), end: new Date(2026, 9, 25, 10, 30).toISOString(), allDay: false }],
        [autumn],
      ),
    ).toEqual([[9, 10.5]]);
  });
  const day = new Date(2026, 11, 7);
  const at = (h: number, m = 0, d = 7) => new Date(2026, 11, d, h, m).toISOString();
  it('Stunden je gezeigtem Tag; über Mitternacht abgeschnitten; Ganztägiges zählt nicht', () => {
    expect(timedSpans([{ start: at(9, 30), end: at(11), allDay: false }], [day])).toEqual([[9.5, 11]]);
    expect(timedSpans([{ start: at(22, 0, 6), end: at(2), allDay: false }], [day])).toEqual([[0, 2]]);
    expect(timedSpans([{ start: at(0), end: at(0, 0, 8), allDay: true }], [day])).toEqual([]);
    expect(timedSpans([{ start: at(9, 0, 9), end: at(10, 0, 9), allDay: false }], [day])).toEqual([]);
  });
});

describe('gridScrollTop', () => {
  it('knapp über der Stunde, damit ihre Zahl nicht halb unter der Ganztags-Zeile steht; nie über den Anfang hinaus', () => {
    expect(gridScrollTop(9, 6, 60)).toBe(3 * 60 - LABEL_ROOM_PX);
    expect(gridScrollTop(6, 6, 60)).toBe(0);
  });
});

describe('hiddenAbove', () => {
  const spans: [number, number][] = [
    [5.75, 6.5],
    [6.5, 8],
    [7, 11],
    [9, 10],
  ];
  it('zählt Termine, die über dem sichtbaren Teil beginnen (auch angeschnittene)', () => {
    // Raster ab 5 Uhr, 50 px je Stunde, um 2,5 Std. gescrollt ⇒ sichtbar ab 7:30
    expect(hiddenAbove(spans, 5, 125, 50)).toBe(3);
  });
  it('ganz oben: nichts verborgen; Beginn genau am oberen Rand zählt nicht', () => {
    expect(hiddenAbove(spans, 5, 0, 50)).toBe(0);
    expect(hiddenAbove([[7, 8]], 5, 100, 50)).toBe(0);
  });
});
