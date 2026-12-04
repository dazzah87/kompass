import { useMemo } from 'react';
import { Users } from 'lucide-react';
import { useApp } from '../../ctx';
import { useTodos } from '../../hooks';
import { memberState } from '../../lib/filter';
import { Face, RingAvatar } from '../ui';

/** Personen rechts: Ring = Anteil erledigter Aufgaben; Tippen filtert die Anzeige.
 *  „Alle“ hervorgehoben = niemand gefiltert. Sonst: Gewählte mit Haken, Ausgeblendete grau. */
export function FamilyBar() {
  const { members, filter, toggleFilter, clearFilter } = useApp();
  const todos = useTodos();
  const progress = useMemo(() => {
    const chores = (todos.data ?? []).filter((t) => t.list === 'chores');
    const of = (id: string | null) => {
      const mine = chores.filter((t) => (id === null ? true : t.memberId === id));
      return mine.length ? mine.filter((t) => t.done).length / mine.length : 0;
    };
    return { all: of(null), by: Object.fromEntries(members.map((m) => [m.id, of(m.id)])) as Record<string, number> };
  }, [todos.data, members]);
  const all = filter.length === 0;
  return (
    <div className="family-bar" role="group" aria-label="Wessen Termine anzeigen">
      <RingAvatar color="var(--line-2)" progress={progress.all} onClick={clearFilter} active={all} pressed={all} label="Alle anzeigen">
        <Users size={24} strokeWidth={2} />
      </RingAvatar>
      {members.map((m) => {
        const { shown, picked } = memberState(filter, m.id);
        return (
          <RingAvatar key={m.id} color={m.color} progress={progress.by[m.id] ?? 0} onClick={() => toggleFilter(m.id)}
            dim={!shown} picked={picked} pressed={picked} label={m.name}>
            <Face member={m} />
          </RingAvatar>
        );
      })}
    </div>
  );
}
