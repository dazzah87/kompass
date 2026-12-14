import { describe, expect, it, vi } from 'vitest';
import { createOverlayStore, NO_OVERLAY } from './overlays';

describe('Fenster-Zustand', () => {
  it('öffnet je Fenster für sich und meldet jede Änderung', () => {
    const s = createOverlayStore();
    const seen = vi.fn();
    s.subscribe(seen);
    s.openSearch();
    s.openKidDay('m-1');
    expect(s.get()).toEqual({ ...NO_OVERLAY, search: true, kidDay: 'm-1' });
    expect(seen).toHaveBeenCalledTimes(2);
  });

  it('closeAll schließt alles (Logo, Leerlauf am Wand-iPad)', () => {
    const s = createOverlayStore();
    s.quickAdd('todo');
    s.openEvent({ start: new Date(2026, 11, 14) });
    s.closeAll();
    expect(s.get()).toEqual(NO_OVERLAY);
  });

  it('abgemeldete Beobachter bekommen nichts mehr', () => {
    const s = createOverlayStore();
    const seen = vi.fn();
    s.subscribe(seen)();
    s.openSearch();
    expect(seen).not.toHaveBeenCalled();
  });
});
