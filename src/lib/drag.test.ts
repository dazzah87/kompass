import { describe, expect, it } from 'vitest';
import { canDrag, changed, dayDeltaFor, dragResult, snapMinutes, swipeDirection } from './drag';

const s = new Date(2026, 2, 10, 14, 0);
const e = new Date(2026, 2, 10, 15, 0);
const H = 60; // 60 px je Stunde ⇒ 1 px = 1 Min.

describe('dragResult', () => {
  it('verschiebt gerastert auf 15 Min. und um ganze Tage', () => {
    const r = dragResult(s, e, 'move', 37, 1, H);
    expect([r.start.getDate(), r.start.getHours(), r.start.getMinutes()]).toEqual([11, 14, 30]);
    expect(+r.end - +r.start).toBe(3600_000);
    expect(snapMinutes(-7, H)).toBe(0);
    expect(Object.is(snapMinutes(-7, H), -0)).toBe(false);
  });
  it('Dauer ändern: nur das Ende, nie kürzer als 15 Min.', () => {
    expect(dragResult(s, e, 'resize', 30, 0, H).end.getHours() * 60 + dragResult(s, e, 'resize', 30, 0, H).end.getMinutes()).toBe(15 * 60 + 30);
    expect(dragResult(s, e, 'resize', -300, 0, H).end).toEqual(new Date(2026, 2, 10, 14, 15));
    expect(dragResult(s, e, 'resize', 30, 3, H).start).toBe(s);
  });
  it('erkennt „nichts verändert“', () => {
    expect(changed({ start: s, end: e }, dragResult(s, e, 'move', 5, 0, H))).toBe(false);
    expect(changed({ start: s, end: e }, dragResult(s, e, 'move', 20, 0, H))).toBe(true);
  });
});

describe('dayDeltaFor', () => {
  it('bleibt in den sichtbaren Tagen', () => {
    expect(dayDeltaFor(260, 100, 2, 7)).toBe(3);
    expect(dayDeltaFor(-900, 100, 2, 7)).toBe(-2);
    expect(dayDeltaFor(900, 100, 5, 7)).toBe(1);
    expect(dayDeltaFor(40, 0, 0, 1)).toBe(0);
  });
});

describe('swipeDirection', () => {
  it('waagerecht und zügig ⇒ blättern', () => {
    expect(swipeDirection(-80, 10, 200)).toBe(1);
    expect(swipeDirection(90, -20, 300)).toBe(-1);
    expect(swipeDirection(50, 0, 200)).toBe(0); // zu kurz
    expect(swipeDirection(80, 70, 200)).toBe(0); // eher senkrecht (Scrollen)
    expect(swipeDirection(-120, 0, 1200)).toBe(0); // zu langsam (eher Ziehen)
  });
});

describe('swipeOffset', () => {
  it('folgt waagerecht gedämpft, senkrecht gar nicht', async () => {
    const { swipeOffset } = await import('../components/calendar/useSwipe');
    expect(swipeOffset(100, 10)).toBe(30);
    expect(swipeOffset(-50, 5)).toBe(-15);
    expect(swipeOffset(10, 0)).toBe(0);
    expect(swipeOffset(100, 90)).toBe(0);
  });
});

describe('canDrag', () => {
  const local = { allDay: false, local: { repeat: 'none' }, remote: undefined } as never;
  it('Eltern: eigene Einzeltermine und Online-Termine (nicht aus Serien)', () => {
    expect(canDrag(local, true)).toBe(true);
    expect(canDrag({ allDay: false, local: { repeat: 'weekly' } } as never, true)).toBe(false);
    expect(canDrag({ allDay: false, remote: { recurring: false } } as never, true)).toBe(true);
    expect(canDrag({ allDay: false, remote: { recurring: true } } as never, true)).toBe(false);
    expect(canDrag({ allDay: true, local: { repeat: 'none' } } as never, true)).toBe(false);
  });
  it('Wand-iPad (Kinder): nichts verschieben – kein versehentliches Ziehen', () => {
    expect(canDrag(local, false)).toBe(false);
  });
});
