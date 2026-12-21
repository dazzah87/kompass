// Eine Aufgabe von heute in der Karte „Familie“, direkt abhakbar – der Kreis in der Farbe der Person.
import { Check } from 'lucide-react';
import type { Todo } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useTodoMutations } from '../../hooks';
import { colorOf } from '../../lib/date';
import { cssVars } from '../ui';

/** take: Schutz vor Doppel-Tipp – abgehakt verschwindet die Zeile, und die nächste rückt unter den Finger */
export function TaskRow({ t, take }: { t: Todo; take: () => boolean }) {
  const { members } = useApp();
  const { toggle } = useTodoMutations();
  return (
    <li className="bd-task" style={cssVars({ '--c': colorOf(members, t.memberId) })}>
      <button
        type="button"
        className="bd-check press"
        aria-pressed={t.done}
        aria-label={`${t.title}: ${t.done ? 'wieder öffnen' : 'erledigt'}`}
        onClick={() => take() && toggle.mutate({ id: t.id, done: !t.done })}
      >
        <i>{t.done && <Check size={14} strokeWidth={3.5} aria-hidden />}</i>
        <span>{t.title}</span>
      </button>
    </li>
  );
}
