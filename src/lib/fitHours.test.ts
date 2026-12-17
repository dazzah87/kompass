import { describe, expect, it } from 'vitest';
import { fillHourPx, fitHours } from './fitHours';

describe('fitHours', () => {
  it('ohne Termine: nur die Kernzeit 8–18', () => expect(fitHours([])).toEqual([8, 18]));
  it('früher und später Termin erweitern auf volle Stunden', () =>
    expect(
      fitHours([
        [6.5, 7.5],
        [19.25, 20.75],
      ]),
    ).toEqual([6, 21]));
  it('Termine innerhalb der Kernzeit ändern nichts', () =>
    expect(
      fitHours([
        [9, 10],
        [14, 16],
      ]),
    ).toEqual([8, 18]));
  it('Jetzt-Linie bleibt sichtbar (21:10 ⇒ bis 22)', () => expect(fitHours([], 21 + 10 / 60)).toEqual([8, 22]));
  it('über Mitternacht reichend: höchstens 0–24', () => expect(fitHours([[0, 24]])).toEqual([0, 24]));
});

describe('fillHourPx', () => {
  it('füllt die Höhe, wenn genug Platz ist', () => expect(fillHourPx(10, 600, 46)).toBe(60));
  it('nie kleiner als die gewählte Dichte', () => expect(fillHourPx(16, 600, 46)).toBe(46));
  it('ohne Maß: Dichte', () => expect(fillHourPx(10, 0, 46)).toBe(46));
});
