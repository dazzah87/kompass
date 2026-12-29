// Aufgaben in „Mein Tag“: als große Bildkarten nach Tageszeit (Ansicht „Bilder“) oder als Zeilen (Ansicht „Liste“).
import { Check, Users } from 'lucide-react';
import { choreIcon, inDayOrder, slotOf, SLOTS } from '../../../shared/kidday';
import { cardSay } from '../../../shared/kidSay';
import type { Routine } from '../../../shared/routines';
import { settledRows } from '../../../shared/settled';
import type { Todo } from '../../../shared/types';

interface ItemsProps {
  todos: Todo[];
  routines: Routine[];
  /** eben abgehakt ⇒ Haken wird gezeichnet */
  just: string | null;
  /** zählt erst ab morgen (hier am Wand-iPad heute angelegt) */
  later: (t: Todo) => boolean;
  onTap: (t: Todo, el: Element) => void;
  /** Routine, die schon sitzt: alle ihre Aufgaben auf einmal */
  onTapAll: (id: string, todos: Todo[]) => void;
}

const cls = (base: string, t: Pick<Todo, 'id' | 'done'>, just: string | null) =>
  `${base} press${t.done ? ' done' : ''}${just === t.id ? ' just' : ''}`;

export function KidCards({ todos, routines, just, later, onTap }: ItemsProps) {
  return SLOTS.map((slot) => {
    const list = todos.filter((t) => slotOf(t, routines) === slot);
    if (!list.length) return null;
    return (
      <section key={slot}>
        {slot !== 'Heute' || list.length !== todos.length ? <h3>{slot}</h3> : null}
        <div className="kid-cards">
          {list.map((t) => {
            const { icon, text } = choreIcon(t.title);
            return (
              <button
                key={t.id}
                data-todo={t.id}
                className={cls('kid-card', t, just)}
                aria-pressed={t.done}
                onClick={(e) => onTap(t, e.currentTarget)}
                aria-label={cardSay({ text, time: t.remind?.time, forAll: t.memberId === null, later: later(t) })}
              >
                <span className="pic" aria-hidden>
                  {icon}
                </span>
                <span className="label">{text}</span>
                {t.remind && <span className="when">{t.remind.time}</span>}
                {t.memberId === null && (
                  <span className="for-all" aria-hidden>
                    <Users size={16} /> für alle
                  </span>
                )}
                {t.done && (
                  <span className="kid-tick" aria-hidden>
                    <Check size={24} strokeWidth={4} />
                  </span>
                )}
                {later(t) && <span className="when">⭐ ab morgen</span>}
              </button>
            );
          })}
        </div>
      </section>
    );
  });
}

/** Liste: erst, was zum Wochenziel zählt (Morgens → Abends), darunter leise, was ohne Stern weiterläuft */
export function KidRows({ todos, routines, just, later, onTap, onTapAll }: ItemsProps) {
  const sorted = inDayOrder(todos, routines);
  const settled = settledRows(sorted, routines);
  const row = (t: Todo, calm: boolean) => {
    const { icon, text } = choreIcon(t.title);
    const notes = [t.memberId === null && 'für alle', later(t) && 'zählt ab morgen', t.remind?.time].filter(Boolean);
    return (
      <KidRow
        key={t.id}
        id={t.id}
        className={cls('kid-row', t, just)}
        done={t.done}
        say={cardSay({ text, time: t.remind?.time, forAll: t.memberId === null, later: later(t), goal: true })}
        icon={calm ? undefined : icon}
        text={text}
        note={notes.join(' · ')}
        onClick={(el) => onTap(t, el)}
      />
    );
  };
  const routineRow = (r: Routine, list: Todo[]) => {
    const names = list.map((t) => choreIcon(t.title).text).join(', ');
    const n = list.filter((t) => t.done).length;
    const done = n === list.length;
    return (
      <KidRow
        key={r.id}
        className={cls('kid-row', { id: r.id, done }, just)}
        done={done}
        say={`${r.name}: ${names}`}
        text={r.name}
        note={n > 0 && !done ? `${n} von ${list.length} · ${names}` : names}
        onClick={() => onTapAll(r.id, list)}
      />
    );
  };
  return (
    <>
      <div className="kid-rows">{sorted.filter((t) => !t.noStar).map((t) => row(t, false))}</div>
      {settled.length > 0 && (
        <section>
          <h3>Sitzt schon</h3>
          <div className="kid-rows calm">{settled.map((x) => (x.routine ? routineRow(x.routine, x.todos) : row(x.todos[0]!, true)))}</div>
        </section>
      )}
    </>
  );
}

function KidRow(p: {
  /** Aufgabe (nicht bei ganzen Routinen): von hier fliegt ihr Bild in den Kompass (KidCheer.tsx) */
  id?: string;
  className: string;
  done: boolean;
  say: string;
  icon?: string;
  text: string;
  note: string;
  onClick: (el: Element) => void;
}) {
  return (
    <button data-todo={p.id} className={p.className} aria-pressed={p.done} aria-label={p.say} onClick={(e) => p.onClick(e.currentTarget)}>
      <span className="kid-check" aria-hidden>
        {p.done && <Check size={24} strokeWidth={4} />}
      </span>
      {p.icon && (
        <span className="pic" aria-hidden>
          {p.icon}
        </span>
      )}
      <span className="label">{p.text}</span>
      {p.note && <span className="when">{p.note}</span>}
    </button>
  );
}
