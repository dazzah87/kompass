import { Check, Repeat, Trash2 } from 'lucide-react';
import { TODO_REPEAT_LABEL } from '../../../shared/todos';
import type { Member, Todo } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useTodoMutations } from '../../hooks';
import { useUndo } from '../../useUndo';
import { colorOf, memberOf } from '../../lib/date';
import { cssVars } from '../ui';


export const sortTodos = (a: Todo, b: Todo) => Number(a.done) - Number(b.done) || a.createdAt.localeCompare(b.createdAt);

/** Ein Eintrag: grosser Haken zum Abhaken; Loeschen ist rueckgaengig machbar (wichtig am Wand-Display). */
export function TodoRow({ t, members, showMember = true }: { t: Todo; members: Member[]; showMember?: boolean }) {
  const { toggle, remove } = useTodoMutations();
  const { canManage } = useApp();
  const undo = useUndo();
  const m = memberOf(members, t.memberId);
  // erst nach 6 s wirklich loeschen – Rueckgaengig behaelt Erledigt-Status und Reihenfolge
  const del = () => undo.later(`todo:${t.id}`, `„${t.title}“ gelöscht`, () => remove.mutateAsync(t.id));
  return (
    <div className={`item${t.done ? ' done' : ''}`} style={cssVars({ '--c': colorOf(members, t.memberId) })}>
      <button className="check press" onClick={() => toggle.mutate({ id: t.id, done: !t.done })} aria-label={t.done ? 'Wieder öffnen' : 'Erledigt'} aria-pressed={t.done}>
        {t.done && <Check size={24} strokeWidth={3.5} />}
      </button>
      <div className="txt">
        {t.title}
        {((showMember && m) || t.repeat !== 'none') && (
          <div className="meta">
            {showMember && m && <span>{m.emoji} {m.name}</span>}
            {t.repeat !== 'none' && <span><Repeat size={12} style={{ verticalAlign: -1 }} /> {TODO_REPEAT_LABEL[t.repeat]}</span>}
          </div>
        )}
      </div>
      {/* Am Wand-Display (Kinder) nur abhaken, nicht loeschen */}
      {canManage && <button className="del press" onClick={del} aria-label={`„${t.title}“ löschen`}><Trash2 size={18} /></button>}
    </div>
  );
}
