import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { cssVars } from './ui';

/** Avatar mit Fortschrittsring (z. B. erledigte Aufgaben heute).
 *  Als Filter: `pressed` = an/aus für Vorleser, `active` = hervorgehoben („Alle“), `picked` = Haken-Abzeichen. */
export function RingAvatar({
  color,
  progress,
  children,
  onClick,
  dim,
  label,
  tag,
  pressed,
  active,
  picked,
  expanded,
  ring = true,
}: {
  color: string;
  progress: number;
  /** false = nur das Bild, ohne Fortschrittsring (Kopfzeile) */ ring?: boolean;
  children: ReactNode;
  onClick?: () => void;
  dim?: boolean;
  label: string;
  tag?: string;
  pressed?: boolean;
  active?: boolean;
  picked?: boolean;
  /** Knopf klappt etwas auf (Personen in der Kopfzeile) */ expanded?: boolean;
}) {
  // Ring 5,5 px breit (Ansicht 62 px), liegt bündig am Rand: r = 31 − 5,5/2
  const w = 5.5;
  const r = 31 - w / 2;
  const c = 2 * Math.PI * r;
  return (
    <button
      type="button"
      className={`ring-btn press${ring ? '' : ' plain'}${dim ? ' dim' : ''}${active ? ' active' : ''}`}
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      aria-expanded={expanded}
      style={cssVars({ '--c': color })}
    >
      {ring && (
        <svg className="ring" viewBox="0 0 62 62" width="100%" height="100%">
          <circle cx="31" cy="31" r={r} fill="none" stroke="var(--line-2)" strokeWidth={w} />
          {progress > 0 && (
            <circle
              cx="31"
              cy="31"
              r={r}
              fill="none"
              strokeWidth={w}
              strokeLinecap="round"
              style={{ stroke: 'var(--cr)' }}
              strokeDasharray={`${c * Math.min(1, progress)} ${c}`}
            />
          )}
        </svg>
      )}
      <span className="face" style={cssVars({ '--c': color })}>
        {children}
      </span>
      {tag && <span className="tag">{tag}</span>}
      {picked && (
        <span className="ring-badge" aria-hidden>
          <Check size={12} strokeWidth={3.5} />
        </span>
      )}
    </button>
  );
}
