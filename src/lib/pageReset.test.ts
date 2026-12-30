import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepPageInPlace } from './pageReset';

const field = { matches: () => true } as unknown as Element;
const nothing = { matches: () => false } as unknown as Element;

function setup(viewport: EventTarget & { scale: number } = Object.assign(new EventTarget(), { scale: 1 })) {
  const doc = Object.assign(new EventTarget(), { activeElement: field });
  const win = { scrollTo: vi.fn(), visualViewport: viewport };
  keepPageInPlace(win as unknown as Window, doc as unknown as Document);
  return { doc, win, viewport };
}

describe('keepPageInPlace', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('rückt die Seite zurück, wenn kein Feld mehr aktiv ist', () => {
    const { doc, win } = setup();
    doc.activeElement = nothing;
    doc.dispatchEvent(new Event('focusout'));
    vi.runAllTimers();
    expect(win.scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('auch, wenn die Tastatur erst nach dem Verlassen des Feldes verschwindet', () => {
    const { doc, win, viewport } = setup();
    doc.activeElement = nothing;
    viewport.dispatchEvent(new Event('resize'));
    vi.runAllTimers();
    expect(win.scrollTo).toHaveBeenCalledTimes(1);
  });

  it('lässt sie beim Tippen und beim Wechsel ins nächste Feld, wo das iPad sie hingeschoben hat', () => {
    const { doc, win, viewport } = setup();
    viewport.dispatchEvent(new Event('resize'));
    doc.dispatchEvent(new Event('focusout'));
    vi.runAllTimers();
    expect(win.scrollTo).not.toHaveBeenCalled();
  });

  it('stört nicht, wenn jemand die Seite vergrößert hat', () => {
    const { doc, win, viewport } = setup();
    doc.activeElement = nothing;
    viewport.scale = 2;
    viewport.dispatchEvent(new Event('resize'));
    vi.runAllTimers();
    expect(win.scrollTo).not.toHaveBeenCalled();
  });
});
