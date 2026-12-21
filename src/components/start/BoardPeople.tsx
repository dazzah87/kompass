// Rechts: Karte „Familie“ – je Person eine Kopfzeile (Bild, nächster Termin heute, „2 von 5“ bzw. Stern, wenn alles
// erledigt ist; Antippen springt zu ihrer Spalte bei den Aufgaben), darunter ihre offenen Aufgaben von heute zum Abhaken.
// Nur so viele Aufgaben, wie ganz in die Karte passen (gemessen, reihum verteilt, `familyPlan`); der Rest als Zeile darunter.
import { useLayoutEffect, useRef, useState } from 'react';
import { Star, Users } from 'lucide-react';
import type { CalendarEvent, Member, Todo } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useTapGuard } from '../../hooks';
import { familyPlan, nextFor } from '../../lib/board';
import { fmt } from '../../lib/date';
import { focusWhenReady } from '../../lib/focus';
import { Face, cssVars } from '../ui';
import { TaskRow } from './BoardTasks';

/** Höhe einer Zeile, solange noch keine zum Messen da ist (wie .bd-check) */
const ROW = 44;

/** Wie viele Zeilen ganz in die Liste passen – misst bei jeder Größenänderung neu */
function useSlots() {
  const ref = useRef<HTMLUListElement>(null);
  const [slots, setSlots] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const row = el.querySelector('.bd-task')?.getBoundingClientRect().height || ROW;
      setSlots(Math.floor(el.clientHeight / row));
    };
    measure();
    const ro = new ResizeObserver(() => requestAnimationFrame(measure));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, slots };
}

export function BoardPeople(props: { events: CalendarEvent[]; chores: Todo[]; now: Date; loading: boolean }) {
  const { events, chores, now } = props;
  const { members, go, settings } = useApp();
  const tasks = settings.features.chores;
  const guard = useTapGuard();
  const { ref, slots } = useSlots();
  const ids: (string | null)[] = [...members.map((m) => m.id), ...(chores.some((t) => t.memberId === null) ? [null] : [])];
  // eine Zeile bleibt frei für „und 2 weitere“; jede Person braucht ihre Kopfzeile
  const plan = familyPlan(ids, tasks ? chores : [], slots - 1 - ids.length);
  const rest = [plan.more > 0 && `und ${plan.more} weitere`, plan.done > 0 && `${plan.done} erledigt`].filter(Boolean).join(' · ');
  const take = () => guard.take('list', 600);
  return (
    <section className="bd-card bd-family" aria-label="Familie">
      <button type="button" className="bd-caps bd-head" onClick={() => go(tasks ? 'chores' : 'calendar')}>
        Familie
      </button>
      <ul className="bd-list" ref={ref}>
        {plan.groups.map((g) => {
          const m = members.find((x) => x.id === g.id);
          return [
            <Head key={g.id ?? 'family'} m={m} g={g} next={m ? nextFor(events, m.id, now) : undefined} tasks={tasks} />,
            ...g.rows.map((t) => <TaskRow key={t.id} t={t} take={take} />),
          ];
        })}
        {rest && (
          <li>
            <button type="button" className="bd-rest" onClick={() => go('chores')}>
              {rest}
            </button>
          </li>
        )}
      </ul>
      {tasks && props.loading && <p className="bd-calm">Lädt …</p>}
    </section>
  );
}

/** Kopfzeile einer Person (ohne Namen: das Bild sagt, wer es ist; der Name steht in der Beschriftung) */
function Head(props: { m?: Member; g: { id: string | null; done: number; total: number }; next?: CalendarEvent; tasks: boolean }) {
  const { m, g, next, tasks } = props;
  const { go } = useApp();
  const name = m?.name ?? 'Alle';
  const count = tasks && g.total > 0 ? `${g.done} von ${g.total}` : '';
  const all = g.total > 0 && g.done === g.total;
  const inner = (
    <>
      <span className="avatar" style={cssVars({ '--s': '32px' })} title={name}>
        {m ? <Face member={m} /> : <Users size={16} aria-hidden />}
      </span>
      <small>{m ? (next ? `${fmt(new Date(next.start), 'HH:mm')} ${next.title}` : 'Kein Termin mehr') : 'Für alle'}</small>
      {count && <b>{count}</b>}
      {tasks && all && <Star size={16} className="bd-star" aria-label="alles erledigt" />}
    </>
  );
  const style = cssVars({ '--c': m?.color ?? 'var(--muted)' });
  return (
    <li className="bd-head-row">
      {tasks ? (
        <button
          type="button"
          className="bd-person press"
          style={style}
          aria-label={`${name}: ${g.total ? `${g.done} von ${g.total} Aufgaben erledigt` : 'keine Aufgaben heute'}`}
          onClick={() => {
            go('chores');
            focusWhenReady(`who-${g.id ?? 'family'}`);
          }}
        >
          {inner}
        </button>
      ) : (
        <div className="bd-person" style={style}>
          {inner}
        </div>
      )}
    </li>
  );
}
