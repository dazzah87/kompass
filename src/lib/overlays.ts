// Fenster über der App (Termin, Schnell-Eintrag, Suche, „Mein Tag“) mit eigenem kleinen Zustand.
// Öffnen/Schließen zeichnet nur src/components/OverlayHost.tsx neu – nicht die ganze App mit Kalender und Leiste.
import type { CalendarEvent, TodoList } from '../../shared/types';
import type { EventDraft } from '../ctx';

export type OverlayState = { event: CalendarEvent | EventDraft | null; quick: TodoList | null; search: boolean; kidDay: string | null };
export const NO_OVERLAY: OverlayState = { event: null, quick: null, search: false, kidDay: null };

export type OverlayStore = ReturnType<typeof createOverlayStore>;

export function createOverlayStore() {
  let state = NO_OVERLAY;
  const subs = new Set<() => void>();
  const set = (p: Partial<OverlayState>) => {
    state = { ...state, ...p };
    for (const f of subs) f();
  };
  return {
    get: () => state,
    subscribe: (f: () => void) => {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
    set,
    openEvent: (event: CalendarEvent | EventDraft) => set({ event }),
    quickAdd: (quick: TodoList) => set({ quick }),
    openSearch: () => set({ search: true }),
    openKidDay: (kidDay: string) => set({ kidDay }),
    closeAll: () => set(NO_OVERLAY),
  };
}
