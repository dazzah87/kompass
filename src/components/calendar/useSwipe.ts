// Wischen zum Blaettern (nur Touch): Inhalt folgt dem Finger ein Stueck, danach gleitet der neue Zeitraum herein.
// Waehrend der Bewegung wird nur die Verschiebung am Element gesetzt – kein Neuzeichnen des Kalenders pro Fingerbewegung.
import { useRef, useState } from 'react';
import { swipeDirection } from '../../lib/drag';
import { isDragging } from './useEventDrag';

/** Gedaempfte Verschiebung waehrend des Wischens (0 = eher senkrecht ⇒ Scrollen) */
export const swipeOffset = (dx: number, dy: number) => (Math.abs(dx) > 12 && Math.abs(dx) > 1.5 * Math.abs(dy) ? Math.round(dx * 0.3) : 0);

export function useSwipe(go: (dir: -1 | 1) => void) {
  const ref = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number; t: number } | null>(null);
  const [anim, setAnim] = useState<'' | 'from-right' | 'from-left'>('');
  const shift = (px: number) => { if (ref.current) ref.current.style.transform = px ? `translateX(${px}px)` : ''; };
  return {
    ref,
    className: anim ? `swipe-${anim}` : '',
    onAnimationEnd: () => setAnim(''),
    onTouchStart: (e: React.TouchEvent) => {
      const t = e.touches.length === 1 ? e.touches[0] : undefined;
      start.current = t ? { x: t.clientX, y: t.clientY, t: Date.now() } : null;
    },
    onTouchMove: (e: React.TouchEvent) => {
      const s = start.current;
      const t = e.touches[0];
      if (!s || !t || isDragging()) return shift(0);
      shift(swipeOffset(t.clientX - s.x, t.clientY - s.y));
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const s = start.current;
      start.current = null;
      shift(0);
      const t = e.changedTouches[0];
      if (!s || !t || isDragging()) return;
      const dir = swipeDirection(t.clientX - s.x, t.clientY - s.y, Date.now() - s.t);
      if (!dir) return;
      go(dir);
      setAnim(dir === 1 ? 'from-right' : 'from-left');
    },
  };
}
