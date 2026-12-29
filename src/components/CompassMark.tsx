/** Kompass-Logo (schlicht, wie im Entwurf): dünner Messingring, Nadel nach Norden (rot) und Süden (hell).
 *  In der Leiste (`nav`) so kräftig und in derselben Farbe wie die anderen Symbole; rot ist die Nadel nur am offenen Punkt.
 *  Dort zeigt sie zum offenen Bereich (src/lib/needle.ts). */
export function CompassMark({ size = 44, nav }: { size?: number; nav?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden className={`compass-mark${nav ? ' in-nav' : ''}`}>
      <circle cx="20" cy="20" r={nav ? 16.6 : 17} fill="none" stroke={nav ? 'currentColor' : 'var(--brass)'} strokeWidth={nav ? 2.6 : 2} />
      <g className="compass-needle">
        <path className="needle-n" d="M20 7 24 20H16z" fill={nav ? 'currentColor' : 'var(--needle)'} />
        <path className="needle-s" d="M20 33 16 20h8z" fill={nav ? 'currentColor' : 'var(--needle-s)'} />
      </g>
    </svg>
  );
}
