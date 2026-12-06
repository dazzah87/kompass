import { describe, expect, it } from 'vitest';
import { isHorizontal, swipeState, threshold } from './swipeRow';

describe('Wischen zum Löschen', () => {
  it('waagrecht erst ab 10 px und deutlich mehr als senkrecht – sonst scrollt die Liste', () => {
    expect(isHorizontal(-8, 0)).toBe(false);
    expect(isHorizontal(-30, 5)).toBe(true);
    expect(isHorizontal(-30, 28)).toBe(false);
  });
  it('nur nach links; Schwelle ein Drittel (max. 140 px); danach gebremst', () => {
    expect(threshold(300)).toBe(105);
    expect(threshold(600)).toBe(140);
    expect(swipeState(40, 300)).toEqual({ offset: -0, armed: false });
    expect(swipeState(-50, 300)).toEqual({ offset: -50, armed: false });
    expect(swipeState(-105, 300).armed).toBe(true);
    expect(swipeState(-205, 300).offset).toBeCloseTo(-(105 + 35));
  });
});
