// Wischen zum Blaettern (nur Touch). Der Inhalt bleibt dabei stehen – er folgte frueher dem Finger und blieb
// auf dem iPhone manchmal seitlich verschoben stehen. Das Hereingleiten des neuen Zeitraums macht der Kalender
// fuer jedes Blaettern gleich (src/lib/calMotion.ts) – auch mit den Pfeilen oben.
import { useRef } from 'react';
import { swipeDirection } from '../../lib/drag';
import { isDragging } from './useEventDrag';

export function useSwipe(go: (dir: -1 | 1) => void) {
  const ref = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number; t: number } | null>(null);
  return {
    ref,
    onTouchStart: (e: React.TouchEvent) => {
      const t = e.touches.length === 1 ? e.touches[0] : undefined;
      start.current = t ? { x: t.clientX, y: t.clientY, t: Date.now() } : null;
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const s = start.current;
      start.current = null;
      const t = e.changedTouches[0];
      if (!s || !t || isDragging()) return;
      const dir = swipeDirection(t.clientX - s.x, t.clientY - s.y, Date.now() - s.t);
      if (dir) go(dir);
    },
    onTouchCancel: () => {
      start.current = null;
    },
  };
}
