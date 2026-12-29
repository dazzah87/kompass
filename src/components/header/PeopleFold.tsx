import { useEffect, useRef, useState } from 'react';
import { Users } from 'lucide-react';
import type { Member } from '../../../shared/types';
import { useApp } from '../../ctx';
import { memberState } from '../../lib/filter';
import { FOLD_MS, foldFace, ringArcs } from '../../lib/peopleFold';
import { cssVars, Face } from '../ui';
import { RingAvatar } from '../RingAvatar';

const R = 27;
const ROUND = 2 * Math.PI * R;

/** Ring um „Alle“ aus den Farben der Personen: zugeklappt stehen sie zusammen dort */
function ColorRing({ members }: { members: Member[] }) {
  return (
    <svg className="fold-ring" viewBox="0 0 58 58" aria-hidden>
      {ringArcs(members.length).map((a, i) => (
        <circle
          key={members[i]!.id}
          cx="29"
          cy="29"
          r={R}
          style={cssVars({ '--c': members[i]!.color })}
          strokeDasharray={`${a.len * ROUND} ${ROUND}`}
          strokeDashoffset={-a.from * ROUND}
        />
      ))}
    </svg>
  );
}

/** Personen am iPad: nur „Alle“, Antippen holt die Personen heraus. Nach fünf Sekunden ohne Tippen gleiten sie zurück.
 *  Solange gefiltert ist, bleibt das Gesicht der gewählten Person stehen. Tippen auf „Alle“ (offen) zeigt wieder alles. */
export function PeopleFold() {
  const { members, filter, toggleFilter, clearFilter, settings } = useApp();
  const [open, setOpen] = useState(false);
  /** zählt jedes Tippen: startet die Wartezeit neu */
  const [taps, setTaps] = useState(0);
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const t = setInterval(() => {
      // Tastatur steht gerade auf einer Person: nicht unter ihr wegklappen
      if (!bar.current?.querySelector(':focus-visible')) setOpen(false);
    }, FOLD_MS);
    return () => clearInterval(t);
  }, [open, taps]);

  const all = filter.length === 0;
  const face = foldFace(
    members.map((m) => m.id),
    filter,
  );
  const names = members.filter((m) => filter.includes(m.id)).map((m) => m.name);
  const tapAll = () => {
    if (open) clearFilter();
    setOpen(!open);
  };
  return (
    <div
      ref={bar}
      className={`family-bar fold${open ? '' : ' shut'}${face.id ? ' picked' : ''}${settings.familyColor ? ' fam-color' : ''}`}
      role="group"
      aria-label="Wessen Termine anzeigen"
    >
      {members.map((m, i) => {
        const { shown, picked } = memberState(filter, m.id);
        const stays = !open && m.id === face.id;
        return (
          // --k: so viele Plätze bis „Alle“; --i: Reihenfolge beim Einklappen
          <span key={m.id} className={`fold-item${stays ? ' stays' : ''}`} style={cssVars({ '--k': members.length - i, '--i': i })}>
            <RingAvatar
              color={m.color}
              progress={0}
              ring={false}
              onClick={() => {
                toggleFilter(m.id);
                setTaps(taps + 1);
              }}
              dim={!shown}
              picked={picked && !(stays && face.more > 0)}
              tag={stays && face.more > 0 ? `+${face.more}` : undefined}
              pressed={picked}
              label={m.name}
            >
              <Face member={m} />
            </RingAvatar>
          </span>
        );
      })}
      <RingAvatar
        color={settings.familyColor || 'var(--line-2)'}
        progress={0}
        ring={false}
        onClick={tapAll}
        active={all}
        pressed={open ? all : undefined}
        expanded={open}
        label={open ? 'Alle anzeigen' : names.length ? `Personen – nur ${names.join(', ')}` : 'Personen – alle'}
      >
        <Users size={24} strokeWidth={2} />
      </RingAvatar>
      <ColorRing members={members} />
    </div>
  );
}
