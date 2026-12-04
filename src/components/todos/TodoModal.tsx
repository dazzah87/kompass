// Aufgabe/To-Do/Einkauf anlegen (Plus-Knopf) oder bearbeiten (auf den Text tippen): Titel, Für wen, Wiederholen, Erinnern.
import { useState } from 'react';
import { TODO_REPEATS, TODO_REPEAT_LABEL } from '../../../shared/todos';
import { defaultRemind, normalizeRemind } from '../../../shared/todoReminders';
import type { Repeat, Todo, TodoList, TodoRemind } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useTodoMutations } from '../../hooks';
import { dayKey } from '../../lib/date';
import { MemberPicker, Modal } from '../ui';
import { RemindPicker } from './RemindPicker';

const LIST_TITLE: Record<TodoList, string> = { chores: 'Neue Aufgabe', todo: 'Neues To-Do', shopping: 'Auf die Einkaufsliste' };

export function TodoModal({ list, todo, onClose }: { list: TodoList; todo?: Todo; onClose: () => void }) {
  const { members, me, toast, canManage } = useApp();
  const { add, update } = useTodoMutations();
  const [title, setTitle] = useState(todo?.title ?? '');
  const [memberId, setMemberId] = useState<string | null>(todo ? todo.memberId : list === 'shopping' ? null : me.memberId);
  const [repeat, setRepeatRaw] = useState<Repeat>(todo?.repeat ?? 'none');
  const [remind, setRemind] = useState<TodoRemind | null>(todo?.remind ?? null);
  // Wiederholung gewechselt: Erinnerung anpassen statt still verlieren (z. B. Wochentag statt Datum)
  const setRepeat = (r: Repeat) => {
    setRepeatRaw(r);
    if (remind) setRemind(normalizeRemind(remind, r) ?? { ...defaultRemind(r, dayKey(new Date())), time: remind.time });
  };
  const submit = () => {
    const t = title.trim();
    if (!t) return;
    const p = { title: t, memberId, repeat, ...(canManage ? { remind } : {}) };
    if (todo) update.mutate({ id: todo.id, p });
    else add.mutate({ ...p, list }, { onSuccess: (r) => { if ('duplicate' in r) toast({ text: `„${r.title}“ steht schon auf der Liste` }); } });
    onClose();
  };
  return (
    <Modal title={todo ? 'Bearbeiten' : LIST_TITLE[list]} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <div className="field"><input autoFocus={!todo} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Titel" maxLength={120} aria-label="Titel" /></div>
        {list !== 'shopping' && <div className="field"><label>Für wen?</label><MemberPicker members={members} value={memberId} onChange={setMemberId} /></div>}
        {list === 'chores' && (
          <div className="field"><label>Wiederholen</label>
            <div className="row">{TODO_REPEATS.map((r) => (
              <button type="button" key={r} className={`btn sm ${repeat === r ? '' : 'ghost'}`} aria-pressed={repeat === r} onClick={() => setRepeat(r)}>{TODO_REPEAT_LABEL[r]}</button>
            ))}</div>
          </div>
        )}
        {list !== 'shopping' && canManage && <RemindPicker repeat={repeat} value={remind} onChange={setRemind} />}
        <div className="row sp"><span /><button className="btn" type="submit" disabled={!title.trim()}>{todo ? 'Speichern' : 'Hinzufügen'}</button></div>
      </form>
    </Modal>
  );
}
