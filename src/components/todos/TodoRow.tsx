import { useState } from 'react';
import { Bell, Check, Repeat, Trash2 } from 'lucide-react';
import { remindLabel } from '../../../shared/todoReminders';
import { TODO_REPEAT_LABEL } from '../../../shared/todos';
import type { Member, Todo } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useTodoMutations } from '../../hooks';
import { useUndo } from '../../useUndo';
import { colorOf, memberOf } from '../../lib/date';
import { cssVars } from '../ui';
import { TodoModal } from './TodoModal';


export const sortTodos = (a: Todo, b: Todo) => Number(a.done) - Number(b.done) || a.createdAt.localeCompare(b.createdAt);

/** Ein Eintrag: grosser Haken zum Abhaken; Loeschen ist rueckgaengig machbar (wichtig am Wand-Display). */
export function TodoRow({ t, members, showMember = true }: { t: Todo; members: Member[]; showMember?: boolean }) {
  const { toggle, remove, add } = useTodoMutations();
  const { canManage } = useApp();
  const undo = useUndo();
  const [edit, setEdit] = useState(false);
  const m = memberOf(members, t.memberId);
  // erst nach 6 s wirklich loeschen – Rueckgaengig behaelt Erledigt-Status und Reihenfolge
  const del = () => undo.later(`todo:${t.id}`, `„${t.title}“ gelöscht`, () => remove.mutateAsync(t.id),
    // schon endgueltig geloescht (App kurz verlassen): neu anlegen, Erledigt-Status uebernehmen
    () => add.mutateAsync({ title: t.title, list: t.list, memberId: t.memberId, repeat: t.repeat, remind: t.remind })
      .then((n) => { if (t.done) toggle.mutate({ id: n.id, done: true }); }));
  return (
    <div className={`item${t.done ? ' done' : ''}`} style={cssVars({ '--c': colorOf(members, t.memberId) })}>
      <button className="check press" onClick={() => toggle.mutate({ id: t.id, done: !t.done })} aria-label={t.done ? 'Wieder öffnen' : 'Erledigt'} aria-pressed={t.done}>
        {t.done && <Check size={24} strokeWidth={3.5} />}
      </button>
      {/* Eltern: auf den Text tippen = bearbeiten (Titel, Person, Wiederholen, Erinnern) */}
      <div className={`txt${canManage ? ' editable' : ''}`} onClick={canManage ? () => setEdit(true) : undefined}
        role={canManage ? 'button' : undefined} tabIndex={canManage ? 0 : undefined} aria-label={canManage ? `„${t.title}“ bearbeiten` : undefined}
        onKeyDown={canManage ? (e) => { if (e.key === 'Enter') setEdit(true); } : undefined}>
        {t.title}
        {((showMember && m) || t.repeat !== 'none' || t.remind) && (
          <div className="meta">
            {showMember && m && <span>{m.emoji} {m.name}</span>}
            {t.repeat !== 'none' && <span><Repeat size={12} style={{ verticalAlign: -1 }} /> {TODO_REPEAT_LABEL[t.repeat]}</span>}
            {t.remind && <span><Bell size={12} style={{ verticalAlign: -1 }} /> {remindLabel(t)}</span>}
          </div>
        )}
      </div>
      {edit && <TodoModal list={t.list} todo={t} onClose={() => setEdit(false)} />}
      {/* Am Wand-Display (Kinder) nur abhaken, nicht loeschen */}
      {canManage && <button className="del press" onClick={del} aria-label={`„${t.title}“ löschen`}><Trash2 size={18} /></button>}
    </div>
  );
}
