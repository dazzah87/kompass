// Startseite: Personen als Pillen (Gesicht + Name) – antippen filtert die Woche, wie die Personen in der Kopfzeile.
import { useApp } from '../../ctx';
import { Avatar, cssVars } from '../ui';

export function PersonChips() {
  const { members, filter, toggleFilter } = useApp();
  return (
    <div className="hb-people" role="group" aria-label="Personen">
      {members.map((m) => {
        const on = filter.includes(m.id);
        return (
          <button
            key={m.id}
            className={`hb-person press${on ? ' on' : ''}`}
            style={cssVars({ '--c': m.color })}
            aria-pressed={on}
            onClick={() => toggleFilter(m.id)}
          >
            <Avatar member={m} size={32} />
            {m.name}
          </button>
        );
      })}
    </div>
  );
}
