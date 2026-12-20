// Karte links unten: die offenen Aufgaben von heute für alle, direkt abhakbar – so viele, wie ohne Scrollen passen.
// Darunter eine Zeile mit dem Rest („und 2 weitere · 3 erledigt“); Antippen öffnet die Aufgaben.
import { Check, Users } from 'lucide-react';
import type { Todo } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useTapGuard, useTodoMutations } from '../../hooks';
import { taskPlan } from '../../lib/board';
import { colorOf, memberOf } from '../../lib/date';
import { Face, cssVars } from '../ui';

export function BoardTasks({ chores, loading }: { chores: Todo[]; loading: boolean }) {
  const { members, go } = useApp();
  const { toggle } = useTodoMutations();
  // abgehakt ⇒ die Zeile verschwindet und die nächste rückt unter den Finger: ein schneller zweiter Tipp darf sie nicht mit abhaken
  const guard = useTapGuard();
  const plan = taskPlan(chores);
  const rest = [plan.more > 0 && `und ${plan.more} weitere`, plan.done > 0 && `${plan.done} erledigt`].filter(Boolean).join(' · ');
  return (
    <section className="bd-card bd-tasks" aria-label="Aufgaben heute">
      <button type="button" className="bd-caps bd-head" onClick={() => go('chores')}>
        Heute zu tun
      </button>
      <ul className="bd-list">
        {plan.rows.map((t) => {
          const m = memberOf(members, t.memberId);
          return (
            <li key={t.id} className={t.done ? 'done' : undefined} style={cssVars({ '--c': colorOf(members, t.memberId) })}>
              <button
                type="button"
                className="bd-check press"
                aria-pressed={t.done}
                aria-label={`${t.title}: ${t.done ? 'wieder öffnen' : 'erledigt'}`}
                onClick={() => guard.take('list', 600) && toggle.mutate({ id: t.id, done: !t.done })}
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
      {!plan.rows.length && <p className="bd-calm">{loading ? 'Lädt …' : chores.length ? 'Alles erledigt' : 'Heute ist nichts zu tun'}</p>}
      {rest && (
        <button type="button" className="bd-rest" onClick={() => go('chores')}>
          {rest}
        </button>
      )}
    </section>
  );
}
