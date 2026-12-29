// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useNavTab } from './navTab';

let frames: FrameRequestCallback[] = [];
let reduced = false;
let watched: Element[] = [];
let resized: () => void = () => {};
/** ein Bild weiter; liefert, ob danach noch eines aussteht */
const tick = (t: number) => {
  const run = frames;
  frames = [];
  act(() => run.forEach((f) => f(t)));
  return frames.length > 0;
};

function Rail({ view, layout = 'normal', on = true }: { view: string; layout?: string; on?: boolean }) {
  const nav = useNavTab(view, layout, on);
  return (
    <nav ref={nav}>
      <svg>
        <path className="nav-tab-corners" />
        <path className="nav-tab-shape" />
      </svg>
      {['a', 'b', 'c'].map((v) => (
        <button key={v} className={`nav-btn${v === view ? ' active' : ''}`}>
          <span className="nav-on">
            <i className="compass-needle" />
          </span>
        </button>
      ))}
      {/* „Mehr“ (nur iPhone): in den Einstellungen aktiv, am iPad versteckt */}
      <button className={`nav-btn only-compact${view === 'settings' ? ' active' : ''}`} />
    </nav>
  );
}
const nav = () => document.querySelector('nav')!;
const shape = () => document.querySelector('.nav-tab-shape')!.getAttribute('d');
const clips = () => [...document.querySelectorAll<HTMLElement>('.nav-on')].map((e) => e.style.clipPath);

beforeEach(() => {
  [frames, reduced, watched] = [[], false, []];
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => frames.push(f));
  vi.stubGlobal('cancelAnimationFrame', () => (frames = []));
  vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(f: () => void) {
        resized = f;
      }
      observe(e: Element) {
        watched.push(e);
      }
      disconnect() {}
    },
  );
  // happy-dom misst nichts: Leiste 96 px breit, Punkte je 76 px hoch
  const index = (e: HTMLElement) => [...nav().querySelectorAll('.nav-btn')].indexOf(e.closest('.nav-btn')!);
  const size = (name: 'offsetTop' | 'offsetLeft' | 'offsetHeight' | 'offsetWidth', of: (e: HTMLElement) => number) =>
    vi.spyOn(HTMLElement.prototype, name, 'get').mockImplementation(function (this: HTMLElement) {
      return of(this);
    });
  size('offsetTop', (e) => 16 + 76 * index(e));
  size('offsetLeft', () => 4);
  size('offsetHeight', () => 76);
  size('offsetWidth', () => 96);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('steht beim Laden sofort richtig, fährt beim Wechsel und kommt an derselben Stelle an', () => {
  const { rerender } = render(<Rail view="a" />);
  const a = shape();
  expect(a).toMatch(/^M96 0/);
  expect(frames).toHaveLength(0);

  rerender(<Rail view="c" />);
  expect(nav().hasAttribute('data-moving')).toBe(true);
  expect(shape()).toBe(a); // das erste Bild ist noch der alte Platz
  tick(1000);
  tick(1100);
  expect(clips().every((c) => c.startsWith('inset('))).toBe(true);
  expect(document.querySelector<HTMLElement>('.compass-needle')!.style.transform).toMatch(/^rotate\(/);
  let t = 1100;
  while (tick((t += 16)) && t < 4000);
  expect(t).toBeLessThan(2500);
  expect(nav().hasAttribute('data-moving')).toBe(false);
  expect(clips()).toEqual(['', '', '']);
  const c = shape();
  cleanup();
  render(<Rail view="c" />);
  expect(shape()).toBe(c);
});

it('beobachtet auch die Punkte: rücken sie bei gleicher Leistenhöhe, zieht die Lasche mit', () => {
  render(<Rail view="a" />);
  expect(watched.filter((e) => e.classList.contains('nav-btn'))).toHaveLength(4);
});

it('unterwegs umgelenkt: setzt am sichtbaren Stand an', () => {
  const { rerender } = render(<Rail view="a" />);
  rerender(<Rail view="c" />);
  tick(1000);
  tick(1100);
  const seen = shape();
  rerender(<Rail view="b" />);
  expect(shape()).toBe(seen);
  expect(frames).toHaveLength(1);
});

it('Einstellungen: Lasche schließt sich und geht am neuen Platz wieder auf', () => {
  const { rerender } = render(<Rail view="a" />);
  rerender(<Rail view="settings" />);
  let t = 1000;
  while (tick((t += 16)) && t < 4000);
  expect(shape()).toBe('');
  expect(document.querySelector('.nav-tab-corners')!.getAttribute('d')).toContain('A22 22 0 0 0 96 22'); // Blattecke wieder rund
  rerender(<Rail view="b" />);
  tick(5000);
  tick(5100);
  expect(shape()).toContain('V'); // offen, aber schmaler als am Ende
  expect(clips()[0]).toMatch(/^inset\(76px/); // Punkt a bleibt unberührt
});

it('springt bei „Bewegung reduzieren“, neuer Anordnung und Fenstergröße; am iPhone aus', () => {
  const { rerender } = render(<Rail view="a" />);
  rerender(<Rail view="b" layout="compact" />);
  expect(frames).toHaveLength(0);
  reduced = true;
  rerender(<Rail view="c" layout="compact" />);
  expect(frames).toHaveLength(0);
  const c = shape();
  reduced = false;
  rerender(<Rail view="a" layout="compact" />);
  expect(frames).toHaveLength(1);
  act(() => resized());
  expect(nav().hasAttribute('data-moving')).toBe(false);
  expect(shape()).not.toBe(c);
  rerender(<Rail view="b" layout="compact" />);
  rerender(<Rail view="b" layout="compact" on={false} />);
  expect(nav().hasAttribute('data-moving')).toBe(false);
  expect(frames).toHaveLength(0);
});
