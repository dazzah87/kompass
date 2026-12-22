import { describe, expect, it } from 'vitest';
import { dayCut, hiddenSides, markSpot } from './scrollHint';

const area = (o: Partial<Parameters<typeof hiddenSides>[0]> = {}) => ({
  scrollTop: 0,
  scrollLeft: 0,
  clientHeight: 400,
  clientWidth: 300,
  scrollHeight: 400,
  scrollWidth: 300,
  ...o,
});

describe('hiddenSides', () => {
  it('passt alles hinein: kein Hinweis', () => expect([...hiddenSides(area())]).toEqual([]));
  it('höher als die Fläche, oben: nur unten', () => expect([...hiddenSides(area({ scrollHeight: 520 }))]).toEqual(['down']));
  it('in der Mitte: oben und unten', () => expect([...hiddenSides(area({ scrollHeight: 520, scrollTop: 60 }))]).toEqual(['up', 'down']));
  it('ganz unten (auch mit Safari-Bruchteil): nur oben', () => {
    expect([...hiddenSides(area({ scrollHeight: 520, scrollTop: 120 }))]).toEqual(['up']);
    expect([...hiddenSides(area({ scrollHeight: 520, scrollTop: 119.5 }))]).toEqual(['up']);
  });
  it('waagrecht: rechts, nach dem Wischen links', () => {
    expect([...hiddenSides(area({ scrollWidth: 900 }))]).toEqual(['right']);
    expect([...hiddenSides(area({ scrollWidth: 900, scrollLeft: 600 }))]).toEqual(['left']);
  });
});

describe('dayCut', () => {
  it('Tag steht genau am oberen Rand (auch mit Bruchteil): nicht angeschnitten', () => {
    expect(
      dayCut(100, [
        { top: 20, bottom: 100 },
        { top: 100, bottom: 400 },
      ]),
    ).toBe(false);
    expect(dayCut(100, [{ top: 99.5, bottom: 400 }])).toBe(false);
  });
  it('in einen Tag hineingescrollt: angeschnitten', () => expect(dayCut(100, [{ top: 60, bottom: 400 }])).toBe(true));
});

describe('markSpot', () => {
  const box = { left: 100, top: 50, width: 300, height: 400 };
  it('unten mittig, 22 px über der Kante', () => expect(markSpot(box, new Set(['down']))).toEqual({ x: 250, y: 428, dir: 'down' }));
  it('waagrecht: rechts mittig', () =>
    expect(markSpot({ ...box, height: 44 }, new Set(['right']))).toEqual({ x: 378, y: 72, dir: 'right' }));
  it('unten geht vor rechts', () => expect(markSpot(box, new Set(['down', 'right']))?.dir).toBe('down'));
  it('nur oben/links verborgen: kein Pfeil', () => expect(markSpot(box, new Set(['up', 'left']))).toBeNull());
  it('zu kleine Fläche: kein Pfeil', () => expect(markSpot({ ...box, height: 80 }, new Set(['down']))).toBeNull());
});
