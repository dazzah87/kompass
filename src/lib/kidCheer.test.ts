import { describe, expect, it } from 'vitest';
import { CHEER, CHEER_MAX, cheerPics, needleAt } from './kidCheer';

const todos = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `t${i}`, title: '🦷 Zähne putzen' }));

describe('needleAt', () => {
  it('beginnt nach dem Einfliegen, ist zur Hälfte der Zeit unten und endet im Norden', () => {
    expect(needleAt(0)).toBe(CHEER.sweepAt);
    expect(needleAt(0.5)).toBe(CHEER.sweepAt + CHEER.sweep / 2);
    expect(needleAt(1)).toBe(CHEER.sweepAt + CHEER.sweep);
  });
});

describe('cheerPics', () => {
  it('verteilt die Bilder gleichmäßig und lässt Norden frei', () => {
    expect(cheerPics(todos(3)).map((p) => p.angle)).toEqual([90, 180, 270]);
    expect(cheerPics(todos(1))).toEqual([{ id: 't0', icon: '🦷', angle: 180, at: needleAt(0.5) }]);
  });
  it('die Nadel kommt der Reihe nach vorbei, zuletzt am Nordstern', () => {
    const at = cheerPics(todos(5)).map((p) => p.at);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(at.at(-1)).toBeLessThan(needleAt(1));
  });
  it('höchstens so viele, wie in den Kreis passen', () => {
    expect(cheerPics(todos(30))).toHaveLength(CHEER_MAX);
    expect(cheerPics([])).toEqual([]);
  });
});
