import { useEffect, useState } from 'react';
import { ChevronUp } from 'lucide-react';
import { hiddenAbove } from '../../lib/gridScroll';
import { reducedMotion } from '../../lib/starFlight';

/** Oben im Zeitraster: „↑ 2 früher“, wenn Termine über dem sichtbaren Teil beginnen; Antippen scrollt nach oben.
 *  Steht im Scrollbereich (sticky, Höhe 0) – braucht keinen eigenen Platz und deckt angeschnittene Kästen ab. */
export function EarlierHint({
  body,
  spans,
  from,
  hourPx,
  onUse,
}: {
  body: React.RefObject<HTMLDivElement | null>;
  spans: readonly (readonly [number, number])[];
  from: number;
  hourPx: number;
  onUse: () => void;
}) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const el = body.current;
    if (!el) return;
    const update = () => setN(hiddenAbove(spans, from, el.scrollTop, hourPx));
    update();
    el.addEventListener('scroll', update, { passive: true });
    return () => el.removeEventListener('scroll', update);
  }, [body, spans, from, hourPx]);
  if (!n) return null;
  const up = () => {
    onUse();
    body.current?.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
  };
  return (
    <div className="tg-earlier">
      <button
        type="button"
        className="press"
        onClick={up}
        aria-label={`${n} ${n === 1 ? 'früherer Termin' : 'frühere Termine'} – nach oben scrollen`}
      >
        <ChevronUp size={16} aria-hidden /> {n} früher
      </button>
    </div>
  );
}
