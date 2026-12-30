// @vitest-environment happy-dom
import { useRef } from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useNavField } from './navField';

let reduced = false;
let height = 70;
/** Versatz des Feldes, während es noch unterwegs ist */
let shift: Record<string, number> = {};
const cancel = vi.fn();
const animate = vi.fn((_frames: unknown, _timing: unknown) => ({ cancel }));

function Rail({ view }: { view: string }) {
  const nav = useRef<HTMLElement>(null);
  useNavField(nav, view);
  return (
    <nav ref={nav}>
      {['a', 'b', 'c'].map((v) => (
        <button key={v} className={`nav-btn${v === view ? ' active' : ''}`}>
          <span className="nav-field" data-v={v} />
        </button>
      ))}
    </nav>
  );
}
const start = () => (animate.mock.lastCall?.[0] as Keyframe[] | undefined)?.[0]!.transform;

beforeEach(() => {
  [reduced, height, shift] = [false, 70, {}];
  animate.mockClear();
  cancel.mockClear();
  vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
  HTMLElement.prototype.animate = animate as unknown as typeof HTMLElement.prototype.animate;
  // happy-dom misst nichts: Punkte je 76 px hoch
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const v = this.dataset.v!;
    return { top: 76 * 'abc'.indexOf(v) + (shift[v] ?? 0), height } as DOMRect;
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('steht beim Laden sofort, gleitet beim Wechsel vom alten Punkt', () => {
  const { rerender } = render(<Rail view="a" />);
  expect(animate).not.toHaveBeenCalled();
  rerender(<Rail view="c" />);
  expect(start()).toBe('translateY(-152px)');
  rerender(<Rail view="c" />);
  expect(animate).toHaveBeenCalledTimes(1);
});

it('mitten in der Fahrt umgelenkt: beginnt, wo das Feld gerade ist', () => {
  const { rerender } = render(<Rail view="a" />);
  rerender(<Rail view="c" />);
  shift = { c: -100 };
  rerender(<Rail view="a" />);
  expect(cancel).toHaveBeenCalledTimes(1);
  expect(start()).toBe('translateY(52px)');
});

it('aus den Einstellungen zurück (kein offener Bereich): erscheint ohne Fahrt', () => {
  const { rerender } = render(<Rail view="a" />);
  rerender(<Rail view="settings" />);
  rerender(<Rail view="b" />);
  expect(animate).not.toHaveBeenCalled();
});

it.each(['„Bewegung reduzieren“', 'iPhone ohne Feld'])('%s: keine Fahrt', (what) => {
  if (what.startsWith('iPhone')) height = 0;
  else reduced = true;
  const { rerender } = render(<Rail view="a" />);
  rerender(<Rail view="b" />);
  expect(animate).not.toHaveBeenCalled();
});
