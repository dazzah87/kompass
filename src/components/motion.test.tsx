// @vitest-environment happy-dom
// Wann sich etwas bewegt: GlideList (Zeilen) und SlideMark (Markierung). Wie, steht in src/lib/glide.test.ts.
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enterRow, glideRow, slideMark } from '../lib/glide';
import { GlideList } from './GlideList';
import { SlideMark } from './SlideMark';

vi.mock('../lib/glide', () => ({
  placeOf: vi.fn(() => ({ x: 0, y: 0, w: 1, h: 1 })),
  glideRow: vi.fn(),
  enterRow: vi.fn(),
  slideMark: vi.fn(),
}));
beforeEach(() => void vi.clearAllMocks());
afterEach(cleanup);
const ids = (f: typeof glideRow | typeof enterRow) => vi.mocked(f).mock.calls.map(([el]) => el.dataset.glide);

describe('GlideList', () => {
  const list = (rows: string[], scope = '') => (
    <GlideList ids={rows} scope={scope}>
      {rows.map((r) => (
        <p key={r} data-glide={r} />
      ))}
      <footer />
    </GlideList>
  );
  it('erstes Laden und unveränderte Liste: nichts bewegt sich', () => {
    const { rerender } = render(list([]));
    rerender(list(['a', 'b']));
    rerender(list(['a', 'b']));
    expect([...ids(glideRow), ...ids(enterRow)]).toEqual([]);
  });
  it('neue Zeile blendet ein, die übrigen gleiten; ohne data-glide bleibt stehen', () => {
    const { rerender } = render(list(['a', 'b']));
    rerender(list(['b', 'neu', 'a']));
    expect(ids(glideRow)).toEqual(['b', 'a']);
    expect(ids(enterRow)).toEqual(['neu']);
  });
  it('anderer Filter ⇒ andere Liste, kein Gleiten', () => {
    const { rerender } = render(list(['a', 'b'], 'm-1'));
    rerender(list(['b', 'c'], 'm-2'));
    expect([...ids(glideRow), ...ids(enterRow)]).toEqual([]);
  });
});

describe('SlideMark', () => {
  const tabs = (on: string) => (
    <SlideMark className="seg" role="tablist">
      <button aria-selected={on === 'a'}>a</button>
      <button className={on === 'b' ? 'on' : ''}>b</button>
    </SlideMark>
  );
  it('wandert nur bei einem Wechsel, nicht beim ersten Zeichnen', () => {
    const { rerender, container } = render(tabs('a'));
    rerender(tabs('a'));
    expect(slideMark).not.toHaveBeenCalled();
    rerender(tabs('b'));
    const [a, b] = container.querySelectorAll('button');
    expect(vi.mocked(slideMark).mock.calls).toEqual([[a, b]]);
    rerender(tabs('keiner')); // z. B. während der Suche in „Musik“
    rerender(tabs('a'));
    expect(slideMark).toHaveBeenCalledOnce();
  });
});
