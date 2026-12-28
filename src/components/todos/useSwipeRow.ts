import { useRef, useState } from 'react';
import { isHorizontal, swipeState } from '../../lib/swipeRow';

/** Zeile nach links wischen ⇒ `onDelete` (mit Rückgängig beim Aufrufer). Senkrecht bleibt Scrollen (touch-action: pan-y). */
export function useSwipeRow(enabled: boolean, onDelete: () => void) {
  const start = useRef<{ x: number; y: number; w: number; id: number; on: boolean } | null>(null);
  const [state, setState] = useState({ offset: 0, armed: false });
  const swiped = useRef(false);
  const reset = () => {
    start.current = null;
    setState({ offset: 0, armed: false });
  };
  if (!enabled) return { handlers: {}, offset: 0, armed: false, swiped };
  return {
    offset: state.offset,
    armed: state.armed,
    swiped,
    handlers: {
      onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
        if (!e.isPrimary) return; // zweiter Finger: die Zeile gehört dem ersten
        swiped.current = false;
        start.current = { x: e.clientX, y: e.clientY, w: e.currentTarget.offsetWidth, id: e.pointerId, on: false };
      },
      onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
        const s = start.current;
        if (!s || e.pointerId !== s.id) return;
        const dx = e.clientX - s.x;
        if (!s.on) {
          if (!isHorizontal(dx, e.clientY - s.y)) return;
          s.on = true;
          e.currentTarget.setPointerCapture(e.pointerId);
        }
        swiped.current = true;
        setState(swipeState(dx, s.w));
      },
      onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
        if (e.pointerId !== start.current?.id) return;
        const armed = state.armed && start.current.on;
        reset();
        if (armed) onDelete();
      },
      onPointerCancel: (e: React.PointerEvent<HTMLElement>) => {
        if (e.pointerId === start.current?.id) reset();
      },
    },
  };
}
