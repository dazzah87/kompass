import { Users } from 'lucide-react';
import { useApp } from '../../ctx';
import { memberState } from '../../lib/filter';
import { Face } from '../ui';
import { RingAvatar } from '../RingAvatar';

/** Personen in einer Reihe (iPhone: hinter dem Personen-Knopf; iPad: PeopleFold.tsx); Tippen filtert die Anzeige.
 *  „Alle“ hervorgehoben = niemand gefiltert. Sonst: Gewählte mit Haken, Ausgeblendete grau. */
export function FamilyBar() {
  const { members, filter, toggleFilter, clearFilter, settings } = useApp();
  const all = filter.length === 0;
  return (
    <div className={`family-bar${settings.familyColor ? ' fam-color' : ''}`} role="group" aria-label="Wessen Termine anzeigen">
      <RingAvatar
        color={settings.familyColor || 'var(--line-2)'}
        progress={0}
        ring={false}
        onClick={clearFilter}
        active={all}
        pressed={all}
        label="Alle anzeigen"
      >
        <Users size={24} strokeWidth={2} />
      </RingAvatar>
      {members.map((m) => {
        const { shown, picked } = memberState(filter, m.id);
        return (
          <RingAvatar
            key={m.id}
            color={m.color}
            progress={0}
            ring={false}
            onClick={() => toggleFilter(m.id)}
            dim={!shown}
            picked={picked}
            pressed={picked}
            label={m.name}
          >
            <Face member={m} />
          </RingAvatar>
        );
      })}
    </div>
  );
}
