// Aufgaben in „Mein Tag“: als große Bildkarten nach Tageszeit (Ansicht „Bilder“) oder als Zeilen (Ansicht „Liste“).
import { Check, Users } from 'lucide-react';
import { choreIcon, inDayOrder, slotOf, SLOTS } from '../../../shared/kidday';
import { cardSay } from '../../../shared/kidSay';
import type { Routine } from '../../../shared/routines';
import type { Todo } from '../../../shared/types';

interface ItemsProps {
  todos: Todo[];
  routines: Routine[];
  /** eben abgehakt ⇒ Haken wird gezeichnet */
  just: string | null;
  /** zählt erst ab morgen (hier am Wand-iPad heute angelegt) */
  later: (t: Todo) => boolean;
  onTap: (t: Todo, el: Element) => void;
}

const cls = (base: string, t: Todo, just: string | null) => `${base} press${t.done ? ' done' : ''}${just === t.id ? ' just' : ''}`;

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
export function KidRows({ todos, routines, just, later, onTap }: ItemsProps) {
  const sorted = inDayOrder(todos, routines);
  const settled = sorted.filter((t) => t.noStar);
  const rows = (list: Todo[], calm: boolean) => (
    <div className={calm ? 'kid-rows calm' : 'kid-rows'}>
      {list.map((t) => {
        const { icon, text } = choreIcon(t.title);
        const notes = [t.memberId === null && 'für alle', later(t) && 'zählt ab morgen', t.remind?.time].filter(Boolean);
        return (
          <button
            key={t.id}
            className={cls('kid-row', t, just)}
            aria-pressed={t.done}
            onClick={(e) => onTap(t, e.currentTarget)}
            aria-label={cardSay({ text, time: t.remind?.time, forAll: t.memberId === null, later: later(t), goal: true })}
          >
            <span className="kid-check" aria-hidden>
              {t.done && <Check size={24} strokeWidth={4} />}
            </span>
            {!calm && (
              <span className="pic" aria-hidden>
                {icon}
              </span>
            )}
            <span className="label">{text}</span>
            {notes.length > 0 && <span className="when">{notes.join(' · ')}</span>}
          </button>
        );
      })}
    </div>
  );
  return (
    <>
      {rows(
        sorted.filter((t) => !t.noStar),
        false,
      )}
      {settled.length > 0 && (
        <section>
          <h3>Sitzt schon</h3>
          {rows(settled, true)}
        </section>
      )}
    </>
  );
}
