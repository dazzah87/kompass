import { describe, expect, it } from 'vitest';
import { coverClip, sheetCorners, swing, tabAt, tabEdges, tabPath, TAB_R, TRAIL_MS, type Tab } from './navTab';

const at = (mid: number, more: Partial<Tab> = {}): Tab => ({ x: 4, w: 96, lead: mid, trail: mid, h: 76, open: 1, ...more });

describe('Form der Lasche', () => {
  it('nur Kreisbögen mit einem Radius, Kehlen über und unter dem Punkt', () => {
    const d = tabPath(at(200));
    expect([...d.matchAll(/A([\d.]+) ([\d.]+)/g)].map((m) => [+m[1]!, +m[2]!])).toEqual(Array(4).fill([TAB_R, TAB_R]));
    expect(d.startsWith(`M96 ${200 - 38 - TAB_R}`)).toBe(true);
    expect(d.endsWith(`96 ${200 + 38 + TAB_R}Z`)).toBe(true);
  });
  it('ganz oben wird die Kehle kleiner, statt über den Bildschirm zu ragen', () => {
    expect(tabPath(at(54)).startsWith('M96 0A16 16')).toBe(true);
  });
  it('unterwegs reicht sie von der hinteren bis zur vorderen Kante, in beide Richtungen', () => {
    expect(tabEdges(at(0, { lead: 300, trail: 200 }))).toMatchObject({ top: 162, bottom: 338 });
    expect(tabEdges(at(0, { lead: 200, trail: 300 }))).toMatchObject({ top: 162, bottom: 338 });
  });
  it('zu: nichts zu sehen; halb offen bleibt sie rund', () => {
    expect(tabPath(at(200, { open: 0 }))).toBe('');
    expect(tabPath(at(200, { open: 0.25 }))).toContain('A11.5 11.5');
  });
  it('Blattecke oben verschwindet, wenn die Lasche sie erreicht', () => {
    expect(sheetCorners(at(54), 96, 800)).toContain('H96A0 0');
    expect(sheetCorners(at(200), 96, 800)).toContain(`A${TAB_R} ${TAB_R}`);
    expect(sheetCorners(null, 96, 800)).toBe(sheetCorners(at(54, { open: 0 }), 96, 800));
  });
});

describe('Farbe wechselt genau an der Kante', () => {
  const item = { left: 4, top: 162, height: 76 };
  it('ganz bedeckt, halb bedeckt, nicht bedeckt', () => {
    expect(coverClip(at(200), item)).toBe('inset(0px 0px 0px 0px)');
    expect(coverClip(at(238), item)).toBe('inset(38px 0px 0px 0px)');
    expect(coverClip(at(500), item)).toBe('inset(300px 0px 0px 0px)');
    expect(coverClip(at(200, { open: 0 }), item)).toBe('inset(0px 0px 0px 92px)');
  });
});

describe('Weg', () => {
  it('beginnt am Start, die Vorderkante ist zuerst da, am Ende steht alles', () => {
    const [from, to] = [at(54), at(282)];
    expect(tabAt(from, to, 0)).toEqual(from);
    const mid = tabAt(from, to, 300);
    expect(mid.lead).toBe(282);
    expect(mid.trail).toBeLessThan(282);
    expect(tabAt(from, to, TRAIL_MS)).toEqual(to);
  });
  it('Nadel folgt der Fahrt, höchstens 70 Grad, und pendelt aus', () => {
    let a = 0;
    for (let i = 0; i < 30; i++) a = swing(a, 100, 16);
    expect(a).toBeGreaterThan(60);
    expect(a).toBeLessThanOrEqual(70);
    for (let i = 0; i < 60; i++) a = swing(a, 0, 16);
    expect(Math.abs(a)).toBeLessThan(0.5);
    expect(swing(5, 10, 0)).toBe(5);
  });
});
