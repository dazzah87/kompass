// „Mein Tag“: Die Sternzahl steigt erst, wenn der Stern oben ankommt, und zählt mehrere Sterne nacheinander hoch.
import { useEffect, useRef, useState } from 'react';
import { reducedMotion } from './starFlight';

const STEP_MS = 60;

/** Zwischenstände beim Hochzählen, höchstens `max`, zuletzt immer das Ziel */
export function countSteps(from: number, to: number, max = 8): number[] {
  const n = Math.min(max, to - from);
  return Array.from({ length: Math.max(0, n) }, (_, i) => from + Math.round(((to - from) * (i + 1)) / n));
}

/** `shown` = Zahl für die Anzeige; `bump` steigt, wenn sie nach dem Hochzählen am Ziel ist (dann hüpft sie).
 *  Weniger Sterne (wieder aufgehakt, eingelöst) und das erste Laden gelten sofort. `wait` = Flugzeit des Sterns. */
export function useCountUp(n: number | undefined, wait: number) {
  const at = useRef<number | undefined>(undefined); // zuletzt angezeigt
  const [state, setState] = useState<{ n?: number | undefined; bump: number }>({ bump: 0 });
  useEffect(() => {
    if (n === undefined) return;
    const from = at.current;
    if (from === undefined || n <= from || reducedMotion()) {
      at.current = n;
      const t = window.setTimeout(() => setState((s) => ({ n, bump: s.bump })), 0);
      return () => clearTimeout(t);
    }
    const timers = countSteps(from, n).map((v, i) =>
      window.setTimeout(
        () => {
          at.current = v;
          setState((s) => ({ n: v, bump: s.bump + (v === n ? 1 : 0) }));
        },
        wait + i * STEP_MS,
      ),
    );
    return () => timers.forEach(clearTimeout);
  }, [n, wait]);
  const shown = n === undefined || state.n === undefined ? n : Math.min(state.n, n);
  return { shown, bump: state.bump };
}
