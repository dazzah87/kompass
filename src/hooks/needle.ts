import { useLayoutEffect, useRef, type RefObject } from 'react';
import { needleTurn } from '../lib/needle';

/** Dreht die Nadel im Start-Symbol zum offenen Bereich (Bewegung: .in-nav .compass-needle). Beim Laden steht sie sofort richtig. */
export function useNeedle(nav: RefObject<HTMLElement | null>, index: number, count: number) {
  const angle = useRef(0);
  useLayoutEffect(() => {
    angle.current = needleTurn(angle.current, index, count);
    nav.current?.style.setProperty('--needle-turn', `${angle.current}deg`);
  }, [nav, index, count]);
}
