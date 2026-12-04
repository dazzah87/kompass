// Wischen zum Blaettern (nur Touch): Inhalt folgt dem Finger ein Stueck, danach gleitet der neue Zeitraum herein.
import { useRef, useState } from 'react';
import { swipeDirection } from '../../lib/drag';
import { isDragging } from './useEventDrag';

export function useSwipe(go: (dir: -1 | 1) => void) {
  const start = useRef<{ x: number; y: number; t: number } | null>(null);
  const [offset, setOffset] = useState(0);
  const [anim, setAnim] = useState<'' | 'from-right' | 'from-left'>('');
  return {
    style: offset ? { transform: `translateX(${offset}px)` } : undefined,
    className: anim ? `swipe-${anim}` : '',
    onAnimationEnd: () => setAnim(''),
    onTouchStart: (e: React.TouchEvent) => {
      start.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() } : null;
    },
    onTouchMove: (e: React.TouchEvent) => {
      const s = start.current;
      if (!s || isDragging()) { if (offset) setOffset(0); return; }
      const dx = e.touches[0].clientX - s.x;
      const dy = e.touches[0].clientY - s.y;
      setOffset(Math.abs(dx) > 12 && Math.abs(dx) > 1.5 * Math.abs(dy) ? dx * 0.3 : 0);
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const s = start.current;
      start.current = null;
      setOffset(0);
      if (!s || isDragging()) return;
      const dir = swipeDirection(e.changedTouches[0].clientX - s.x, e.changedTouches[0].clientY - s.y, Date.now() - s.t);
      if (!dir) return;
      go(dir);
      setAnim(dir === 1 ? 'from-right' : 'from-left');
    },
  };
}
