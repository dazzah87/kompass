// Zeit und Bildschirm: aktuelle Uhrzeit (ausgerichtet tickend), Media-Queries.
import { useEffect, useState } from 'react';

/** Aktuelle Zeit; tickt in `ms`-Schritten (ausgerichtet). */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let id: number;
    const tick = () => { setNow(new Date()); id = window.setTimeout(tick, ms - (Date.now() % ms) + 5); };
    id = window.setTimeout(tick, ms - (Date.now() % ms) + 5);
    const onVis = () => setNow(new Date());
    document.addEventListener('visibilitychange', onVis);
    return () => { clearTimeout(id); document.removeEventListener('visibilitychange', onVis); };
  }, [ms]);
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
