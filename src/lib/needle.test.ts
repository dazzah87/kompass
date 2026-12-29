import { expect, it } from 'vitest';
import { needleTurn } from './needle';

it('Start ist Norden, die Bereiche liegen gleichmäßig im Kreis', () => {
  expect([0, 1, 2, 3].map((i) => needleTurn(0, i, 4))).toEqual([0, 90, 180, -90]);
});
it('nimmt den kürzeren Weg, auch über Norden hinweg und nach vielen Wechseln', () => {
  expect(needleTurn(288, 0, 5)).toBe(360);
  expect(needleTurn(360, 4, 5)).toBe(288);
  expect(needleTurn(-72, 0, 5)).toBe(0);
  expect(needleTurn(720, 1, 5)).toBe(792);
});
it('Einstellungen haben keine Richtung: die Nadel bleibt stehen', () => expect(needleTurn(144, -1, 5)).toBe(144));
