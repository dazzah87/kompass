// Fenster über der App; eigener Zustand (src/lib/overlays.ts), damit Öffnen/Schließen nicht die ganze App neu zeichnet.
import { useSyncExternalStore } from 'react';
import type { OverlayStore } from '../lib/overlays';
import { EventModal, SearchOverlay } from './lazy';
import { TodoModal } from './todos/TodoModal';
import { KidDayHost } from './todos/KidDayHost';

export function OverlayHost({ store }: { store: OverlayStore }) {
  const o = useSyncExternalStore(store.subscribe, store.get);
  return (
    <>
      {o.event && <EventModal src={o.event} onClose={() => store.set({ event: null })} />}
      {o.quick && <TodoModal list={o.quick} onClose={() => store.set({ quick: null })} />}
      {o.search && <SearchOverlay onClose={() => store.set({ search: false })} />}
      {o.kidDay && <KidDayHost memberId={o.kidDay} onClose={() => store.set({ kidDay: null })} />}
    </>
  );
}
