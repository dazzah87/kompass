import { describe, expect, it } from 'vitest';
import { QUIET, lastModality, returnFocus, trackModality } from './focusReturn';

class FakeEl extends EventTarget {
  attrs = new Set<string>();
  focused = 0;
  focus() {
    this.focused++;
  }
  setAttribute(n: string) {
    this.attrs.add(n);
  }
  removeAttribute(n: string) {
    this.attrs.delete(n);
  }
}

describe('focusReturn', () => {
  it('merkt die letzte Bedienart', () => {
    const win = new EventTarget();
    trackModality(win);
    win.dispatchEvent(new Event('keydown'));
    expect(lastModality()).toBe('key');
    win.dispatchEvent(new Event('pointerdown'));
    expect(lastModality()).toBe('pointer');
  });

  it('schreibt die Bedienart an die Seite (Ring nur mit Tastatur)', () => {
    const win = new EventTarget();
    const root = new FakeEl();
    let input = '';
    root.setAttribute = (n: string, v?: string) => {
      if (n === 'data-input') input = v ?? '';
    };
    trackModality(win, root as unknown as HTMLElement);
    win.dispatchEvent(new Event('pointerdown'));
    expect(input).toBe('pointer');
    win.dispatchEvent(new Event('keydown'));
    expect(input).toBe('key');
  });

  it('per Finger geöffnet: Fokus zurück, aber ohne Ring bis zum Verlassen', () => {
    const el = new FakeEl();
    returnFocus(el, 'pointer');
    expect(el.focused).toBe(1);
    expect(el.attrs.has(QUIET)).toBe(true);
    el.dispatchEvent(new Event('blur'));
    expect(el.attrs.has(QUIET)).toBe(false);
  });

  it('Taste auf dem Eintrag holt den Ring zurück', () => {
    const el = new FakeEl();
    returnFocus(el, 'pointer');
    el.dispatchEvent(new Event('keydown'));
    expect(el.attrs.has(QUIET)).toBe(false);
  });

  it('per Tastatur geöffnet: Ring bleibt', () => {
    const el = new FakeEl();
    returnFocus(el, 'key');
    expect(el.focused).toBe(1);
    expect(el.attrs.has(QUIET)).toBe(false);
  });
});
