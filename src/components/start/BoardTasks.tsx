// Karte links unten: die offenen Aufgaben von heute für alle, direkt abhakbar – höchstens vier und nur so viele, wie
// ganz in die Karte passen (gemessen). Darunter eine Zeile mit dem Rest („und 2 weitere · 3 erledigt“); Antippen öffnet die Aufgaben.
import { useLayoutEffect, useRef, useState } from 'react';
import { Check, Users } from 'lucide-react';
import type { Todo } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useTapGuard, useTodoMutations } from '../../hooks';
import { fitRows, taskPlan } from '../../lib/board';
import { colorOf, memberOf } from '../../lib/date';
import { Face, cssVars } from '../ui';

/** höchstens so viele Aufgaben; ROW: Höhe einer Zeile, solange noch keine zum Messen da ist (wie .bd-check) */
const MAX = 4;
const ROW = 44;

export function BoardTasks({ chores, loading }: { chores: Todo[]; loading: boolean }) {
  const { members, go } = useApp();
  const { toggle } = useTodoMutations();
  // abgehakt ⇒ die Zeile verschwindet und die nächste rückt unter den Finger: ein schneller zweiter Tipp darf sie nicht mit abhaken
  const guard = useTapGuard();
  const list = useRef<HTMLUListElement>(null);
  const [fit, setFit] = useState(MAX);
  useLayoutEffect(() => {
    const el = list.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    // eine Zeile bleibt frei für „und 2 weitere“ direkt unter der Liste
    const measure = () => {
      const row = el.firstElementChild?.getBoundingClientRect().height || ROW;
      setFit(fitRows(el.clientHeight - row, row, MAX));
    };
    measure();
    const ro = new ResizeObserver(() => requestAnimationFrame(measure));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const plan = taskPlan(chores, fit);
  const rest = [plan.more > 0 && `und ${plan.more} weitere`, plan.done > 0 && `${plan.done} erledigt`].filter(Boolean).join(' · ');
  return (
    <section className="bd-card bd-tasks" aria-label="Aufgaben heute">
      <button type="button" className="bd-caps bd-head" onClick={() => go('chores')}>
        Heute zu tun
      </button>
      {!plan.rows.length && <p className="bd-calm">{loading ? 'Lädt …' : chores.length ? 'Alles erledigt' : 'Heute ist nichts zu tun'}</p>}
      <ul className="bd-list" ref={list}>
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
                <i>{t.done && <Check size={14} strokeWidth={3.5} aria-hidden />}</i>
                <span>{t.title}</span>
              </button>
              <span className="avatar" style={cssVars({ '--s': '24px' })} title={m?.name ?? 'Alle'}>
                {m ? <Face member={m} /> : <Users size={14} aria-hidden />}
              </span>
            </li>
          );
        })}
        {rest && (
          <li>
            <button type="button" className="bd-rest" onClick={() => go('chores')}>
              {rest}
            </button>
          </li>
        )}
      </ul>
    </section>
  );
}
