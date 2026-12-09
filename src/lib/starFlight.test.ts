import { describe, expect, it } from 'vitest';
import { flightPath } from './starFlight';

describe('flightPath', () => {
  it('startet in der Mitte der Karte und endet in der Mitte der Sternzahl', () => {
    const card = { left: 100, top: 300, width: 200, height: 140 };
    const star = { left: 900, top: 20, width: 60, height: 40 };
    expect(flightPath(card, star)).toEqual({ x: 200, y: 370, dx: 730, dy: -330 });
  });
  it('gleicher Ort ⇒ kein Weg', () => {
    const box = { left: 10, top: 10, width: 20, height: 20 };
    expect(flightPath(box, box)).toMatchObject({ dx: 0, dy: 0 });
  });
});
