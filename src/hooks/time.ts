// Zeit und Bildschirm: aktuelle Uhrzeit (ausgerichtet tickend), Media-Queries.
import { useEffect, useState } from 'react';

export { hourStep } from '../lib/timeStep';

/** Aktuelle Zeit; tickt in `ms`-Schritten (ausgerichtet). Mit `step` zeichnet die Komponente nur neu, wenn sich
 *  dessen Ergebnis ändert (z. B. `hourStep`: einmal pro Stunde statt jede Minute) – `step` außerhalb anlegen. */
export function useNow(ms = 1000, step?: (d: Date) => string) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let id: number;
    // gleiche Stufe ⇒ alten Stand behalten: React zeichnet dann nicht neu
    const set = () => { const d = new Date(); setNow((prev) => (step && step(prev) === step(d) ? prev : d)); };
    const tick = () => { set(); id = window.setTimeout(tick, ms - (Date.now() % ms) + 5); };
    id = window.setTimeout(tick, ms - (Date.now() % ms) + 5);
    document.addEventListener('visibilitychange', set);
    return () => { clearTimeout(id); document.removeEventListener('visibilitychange', set); };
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
