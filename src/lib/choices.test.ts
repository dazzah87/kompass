import { expect, it } from 'vitest';
import { idleChoices, keepChoices } from './choices';

it('übliche Werte mit ganzen Wörtern, 0 heißt nie bzw. am nächsten Tag', () => {
  expect(idleChoices(5).slice(0, 3)).toEqual([
    [0, 'nie'],
    [1, 'nach 1 Minute'],
    [2, 'nach 2 Minuten'],
  ]);
  expect(keepChoices(3).slice(0, 2)).toEqual([
    [0, 'am nächsten Tag'],
    [3, 'nach 3 Tagen'],
  ]);
});
it('früher frei eingetippter Wert bleibt wählbar, an seiner Stelle und nur einmal', () => {
  expect(idleChoices(7).map(([n]) => n)).toEqual([0, 1, 2, 5, 7, 10, 15, 30, 60]);
  expect(keepChoices(1)[1]).toEqual([1, 'nach 1 Tag']);
  expect(idleChoices(5)).toHaveLength(8);
});
