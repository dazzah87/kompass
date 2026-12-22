// Zeit und Bildschirm: aktuelle Uhrzeit (ausgerichtet tickend), Media-Queries, Fensterhöhe.
import { useEffect, useState } from 'react';
import { onTick } from '../lib/clock';

export { hourStep } from '../lib/timeStep';

/** Aktuelle Zeit; tickt in `ms`-Schritten (ausgerichtet, alle an einer gemeinsamen Uhr: `src/lib/clock.ts`). Mit `step` zeichnet die Komponente nur neu, wenn sich
 *  dessen Ergebnis ändert (z. B. `hourStep`: einmal pro Stunde statt jede Minute) – `step` außerhalb anlegen. */
export function useNow(ms = 1000, step?: (d: Date) => string) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    // gleiche Stufe ⇒ alten Stand behalten: React zeichnet dann nicht neu
    return onTick(ms, () => {
      const d = new Date();
      setNow((prev) => (step && step(prev) === step(d) ? prev : d));
    });
  }, [ms, step]);
  return now;
}

export function useMedia(query: string) {
  const [m, setM] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const mq = matchMedia(query);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return m;
}

/** Höhe des Fensters in px, folgt dem Drehen des iPads */
export function useWindowHeight() {
  const [h, setH] = useState(() => innerHeight);
  useEffect(() => {
    const on = () => setH(innerHeight);
    addEventListener('resize', on);
    return () => removeEventListener('resize', on);
  }, []);
  return h;
}
