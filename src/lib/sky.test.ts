import { describe, expect, it } from 'vitest';
import { arcPoint, isWet, skyAt, skyTone } from './sky';

const at = (h: number, m = 0) => new Date(2026, 11, 29, h, m);
const [UP, DOWN] = ['2026-12-29T08:00', '2026-12-29T16:00'];

describe('Sonnenbogen', () => {
  it('mittags steht die Sonne in der Mitte', () =>
    expect(skyAt(at(12), UP, DOWN)).toEqual({ day: true, t: 0.5, from: '08:00', to: '16:00' }));
  it('beim Aufgang links, beim Untergang beginnt die Nacht', () => {
    expect(skyAt(at(8), UP, DOWN)).toMatchObject({ day: true, t: 0 });
    expect(skyAt(at(16), UP, DOWN)).toMatchObject({ day: false, t: 0 });
  });
  it('Mitternacht: der Mond in der Mitte, Uhrzeiten getauscht', () =>
    expect(skyAt(at(0), UP, DOWN)).toEqual({ day: false, t: 0.5, from: '16:00', to: '08:00' }));
  it('kurz vor Aufgang: Mond fast rechts', () => expect(skyAt(at(7, 59), UP, DOWN)!.t).toBeGreaterThan(0.99));
  it('ohne Zeiten kein Bogen', () => {
    expect(skyAt(at(12), undefined, undefined)).toBeNull();
    expect(skyAt(at(12), DOWN, DOWN)).toBeNull();
  });
  it('Punkt: Enden auf dem Horizont, Mitte oben', () => {
    expect(arcPoint(0).x).toBeCloseTo(18);
    expect(arcPoint(0).y).toBeCloseTo(82);
    expect(arcPoint(0.5).y).toBeCloseTo(14);
    expect(arcPoint(1).x).toBeCloseTo(182);
  });
});

describe('Himmel der Startkarte', () => {
  const day = (t: number) => ({ day: true, t, from: '08:00', to: '16:00' });
  it('tags nach dem Wetter, morgens und abends Dämmerung, nachts immer Nacht', () => {
    expect(skyTone(1, day(0.5))).toBe('clear');
    expect(skyTone(3, day(0.5))).toBe('grey');
    expect(skyTone(0, day(0.02))).toBe('dusk');
    expect(skyTone(0, day(0.97))).toBe('dusk');
    expect(skyTone(61, day(0.97))).toBe('grey');
    expect(skyTone(61, { ...day(0.5), day: false })).toBe('night');
  });
  it('anderer Tag: nur das Wetter zählt, auch wenn es gerade Nacht ist', () => {
    expect(skyTone(0, null)).toBe('clear');
    expect(skyTone(80, null)).toBe('grey');
  });
  it('Regenstriche bei Regen und Gewitter, nicht bei Schnee oder Nebel', () => {
    expect([51, 65, 81, 95].map(isWet)).toEqual([true, true, true, true]);
    expect([0, 3, 45, 73, 86].map(isWet)).toEqual([false, false, false, false, false]);
  });
});
