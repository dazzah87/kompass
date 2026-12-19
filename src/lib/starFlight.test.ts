// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { flightPath, flyStar, reducedMotion } from './starFlight';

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

describe('flyStar', () => {
  const box = (left: number, top: number) => ({ left, top, width: 20, height: 20 }) as DOMRect;
  const setup = () => {
    document.body.innerHTML = '<dialog open><div id="card"></div></dialog><b id="count"></b>';
    const card = document.getElementById('card')!;
    const count = document.getElementById('count')!;
    card.getBoundingClientRect = () => box(100, 300);
    count.getBoundingClientRect = () => box(900, 20);
    return { card, count };
  };

  it('legt den Stern in den Dialog der Karte und räumt ihn nach dem Flug weg', () => {
    const { card, count } = setup();
    const anim = { onfinish: null as null | (() => void), oncancel: null as null | (() => void) };
    const animate = vi.fn(() => anim);
    HTMLElement.prototype.animate = animate as never;
    flyStar(card, count);
    const star = document.querySelector('dialog .kid-fly') as HTMLElement;
    expect(star.style.left).toBe('110px');
    expect(star.getAttribute('aria-hidden')).toBe('true');
    expect(animate).toHaveBeenCalledOnce();
    anim.onfinish?.();
    expect(document.querySelector('.kid-fly')).toBeNull();
  });

  it('ohne Ziel oder ohne Animationen bleibt nichts liegen', () => {
    const { card, count } = setup();
    flyStar(card, null);
    expect(document.querySelector('.kid-fly')).toBeNull();
    HTMLElement.prototype.animate = undefined as never;
    flyStar(card, count);
    expect(document.querySelector('.kid-fly')).toBeNull();
  });

  it('bei „Bewegung reduzieren“ fliegt nichts', () => {
    const { card, count } = setup();
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(reducedMotion()).toBe(true);
    const animate = vi.fn();
    HTMLElement.prototype.animate = animate as never;
    flyStar(card, count);
    expect(animate).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
