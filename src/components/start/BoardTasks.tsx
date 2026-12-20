// Karte links unten: die Aufgaben von heute für alle, direkt abhakbar. Offenes oben, Erledigtes durchgestrichen darunter.
import { Check, Users } from 'lucide-react';
import type { Todo } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useTodoMutations } from '../../hooks';
import { colorOf, memberOf } from '../../lib/date';
import { Face, cssVars } from '../ui';

export function BoardTasks({ chores, loading }: { chores: Todo[]; loading: boolean }) {
  const { members, go } = useApp();
  const { toggle } = useTodoMutations();
  return (
    <section className="bd-card bd-tasks" aria-label="Aufgaben heute">
      <button type="button" className="bd-caps bd-head" onClick={() => go('chores')}>
        Heute zu tun
      </button>
      <ul className="bd-list scroll">
        {chores.map((t) => {
          const m = memberOf(members, t.memberId);
          return (
            <li key={t.id} className={t.done ? 'done' : undefined} style={cssVars({ '--c': colorOf(members, t.memberId) })}>
              <button
                type="button"
                className="bd-check press"
                aria-pressed={t.done}
                aria-label={`${t.title}: ${t.done ? 'wieder öffnen' : 'erledigt'}`}
                onClick={() => toggle.mutate({ id: t.id, done: !t.done })}
              >
                <i>{t.done && <Check size={16} strokeWidth={3.5} aria-hidden />}</i>
                <span>{t.title}</span>
              </button>
              <span className="avatar" style={cssVars({ '--s': '28px' })} title={m?.name ?? 'Alle'}>
                {m ? <Face member={m} /> : <Users size={16} aria-hidden />}
              </span>
            </li>
          );
        })}
      </ul>
      {!chores.length && <p className="bd-calm">{loading ? 'Lädt …' : 'Heute ist nichts zu tun'}</p>}
    </section>
  );
}
