// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enterRow, foldBox, glideRow, slideMark, startTransform, toMs } from './glide';

const place = (x: number, y: number, w = 100, h = 40) => ({ x, y, w, h });
/** Element mit festem Platz im Layout (happy-dom rechnet kein Layout) */
const at = (x: number, y: number, w = 100, h = 40) => {
  const el = document.createElement('div');
  for (const [k, v] of Object.entries({ offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: h }))
    Object.defineProperty(el, k, { value: v });
  document.body.append(el);
  return el;
};
const animate = vi.fn();

beforeEach(() => {
  HTMLElement.prototype.animate = animate as never;
});
afterEach(() => {
  animate.mockReset();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('startTransform', () => {
  it('beginnt am alten Platz und in der alten Größe', () => {
    expect(startTransform(place(10, 200, 50), place(110, 80))).toBe('translate(-100px, 120px) scale(0.5, 1)');
  });
  it('gleicher Platz ⇒ nichts zu bewegen; ohne Größe kein Teilen durch 0', () => {
    expect(startTransform(place(5, 5), place(5.4, 5))).toBeNull();
    expect(startTransform(place(5, 5), place(5, 5, 0, 0))).toBeNull();
  });
});

it('toMs versteht Sekunden und Millisekunden', () => {
  expect([toMs('0.2s'), toMs(' .15s'), toMs('200ms'), toMs('')]).toEqual([200, 150, 200, 0]);
});

describe('Bewegung', () => {
  it('Zeile gleitet vom alten Platz, die Größe bleibt', () => {
    glideRow(at(0, 60, 100, 40), place(0, 0, 300, 90));
    expect(animate.mock.calls[0]![0][0]).toEqual({ transform: 'translate(0px, -60px) scale(1, 1)' });
  });
  it('unveränderte Zeile bleibt stehen', () => {
    glideRow(at(0, 60), place(0, 60));
    expect(animate).not.toHaveBeenCalled();
  });
  it('Markierung: ::before kommt vom alten Knopf, der neue ist so lange durchsichtig', () => {
    slideMark(at(0, 0, 80), at(80, 0, 160));
    expect(animate).toHaveBeenCalledTimes(2);
    expect(animate.mock.calls[0]![0][0]).toEqual({ transform: 'translate(-80px, 0px) scale(0.5, 1)', opacity: 1 });
    expect(animate.mock.calls[0]![1]).toMatchObject({ pseudoElement: '::before' });
    expect(animate.mock.calls[1]![0][0]).toMatchObject({ backgroundColor: 'transparent' });
  });
  it('„Bewegung reduzieren“ oder kein animate(): alles steht sofort', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const go = () => {
      glideRow(at(0, 60), place(0, 0));
      enterRow(at(0, 0));
      slideMark(at(0, 0), at(80, 0));
    };
    go();
    expect(animate).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
    HTMLElement.prototype.animate = undefined as never;
    expect(go).not.toThrow();
  });
});

describe('foldBox', () => {
  const box = () => {
    const el = at(0, 0, 100, 40);
    Object.defineProperty(el, 'scrollHeight', { value: 90 });
    return el;
  };
  it('klappt von 0 auf die volle Höhe auf; abgeschnitten nur unterwegs', () => {
    const run: { onfinish?: () => void } = {};
    animate.mockReturnValue(run);
    const el = box();
    foldBox(el, true);
    expect(animate.mock.calls[0]![0]).toEqual([
      { height: '0px', opacity: 0 },
      { height: '90px', opacity: 1 },
    ]);
    expect(el.style.overflow).toBe('hidden');
    run.onfinish!();
    expect(el.style.overflow).toBe('');
  });
  it('mitten im Aufklappen geschlossen: weiter ab der jetzigen Höhe, weg erst am Ende', () => {
    const run: { onfinish?: () => void } = {};
    animate.mockReturnValue(run);
    const el = box();
    const cancel = vi.fn();
    el.getAnimations = () => [{ cancel } as unknown as Animation];
    const done = vi.fn();
    foldBox(el, false, done);
    expect(cancel).toHaveBeenCalled();
    expect(animate.mock.calls[0]![0][0]).toEqual({ height: '40px' });
    expect(done).not.toHaveBeenCalled();
    run.onfinish!();
    expect(done).toHaveBeenCalledOnce();
  });
  it('„Bewegung reduzieren“: sofort fertig', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const done = vi.fn();
    foldBox(box(), false, done);
    expect(animate).not.toHaveBeenCalled();
    expect(done).toHaveBeenCalledOnce();
  });
});
