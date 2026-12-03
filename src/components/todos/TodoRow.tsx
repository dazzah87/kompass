import { Check, Repeat, Trash2 } from 'lucide-react';
import type { Member, Repeat as RepeatT, Todo } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useTodoMutations } from '../../hooks';
import { colorOf, memberOf } from '../../lib/date';
import { cssVars } from '../ui';

export const REPEAT_LABEL: Record<RepeatT, string> = { none: 'einmalig', daily: 'täglich', weekly: 'wöchentlich' };

export const sortTodos = (a: Todo, b: Todo) => Number(a.done) - Number(b.done) || a.createdAt.localeCompare(b.createdAt);

/** Ein Eintrag: grosser Haken zum Abhaken; Loeschen ist rueckgaengig machbar (wichtig am Wand-Display). */
export function TodoRow({ t, members, showMember = true }: { t: Todo; members: Member[]; showMember?: boolean }) {
  const { toggle, remove, add } = useTodoMutations();
  const { toast, canManage } = useApp();
  const m = memberOf(members, t.memberId);
  const del = () => {
    remove.mutate(t.id);
    toast({ text: `„${t.title}“ gelöscht`, undo: () => add.mutate({ title: t.title, list: t.list, memberId: t.memberId, repeat: t.repeat }) });
  };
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
            {t.repeat !== 'none' && <span><Repeat size={12} style={{ verticalAlign: -1 }} /> {REPEAT_LABEL[t.repeat]}</span>}
          </div>
        )}
      </div>
      {/* Am Wand-Display (Kinder) nur abhaken, nicht loeschen */}
      {canManage && <button className="del press" onClick={del} aria-label={`„${t.title}“ löschen`}><Trash2 size={18} /></button>}
    </div>
  );
}
