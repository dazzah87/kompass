import { useState } from 'react';
import { Plus, Repeat } from 'lucide-react';
import type { Repeat as RepeatT, TodoList } from '../../../shared/types';
import { TODO_REPEAT_LABEL, TODO_REPEAT_SHORT, nextTodoRepeat } from '../../../shared/todos';
import { useApp } from '../../ctx';
import { useTodoMutations } from '../../hooks';

/** Eingabezeile unter einer Liste; bleibt nach dem Hinzufuegen offen fuer den naechsten Eintrag. */
export function InlineAdd({ list, memberId, placeholder, withRepeat }: { list: TodoList; memberId: string | null; placeholder: string; withRepeat?: boolean }) {
  const { add } = useTodoMutations();
  const { toast } = useApp();
  const [title, setTitle] = useState('');
  const [repeat, setRepeat] = useState<RepeatT>('none');
  return (
    <form className="addbar" onSubmit={(e) => { e.preventDefault(); if (title.trim()) { add.mutate({ title: title.trim(), list, memberId, repeat }, { onSuccess: (r) => { if ('duplicate' in r) toast({ text: `„${r.title}“ steht schon auf der Liste` }); } }); setTitle(''); } }}>
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={placeholder} maxLength={120} enterKeyHint="done" aria-label={placeholder} />
      {withRepeat && (
        <button type="button" className={`btn sm ${repeat === 'none' ? 'ghost' : ''}`} style={{ padding: '0 10px' }} onClick={() => setRepeat(nextTodoRepeat)}
          title={`Wiederholung: ${TODO_REPEAT_LABEL[repeat]}`} aria-label={`Wiederholung: ${TODO_REPEAT_LABEL[repeat]}`}>
          <Repeat size={15} />{TODO_REPEAT_SHORT[repeat]}
        </button>
      )}
      <button className="btn icon" type="submit" disabled={!title.trim()} aria-label="Hinzufügen"><Plus size={22} /></button>
    </form>
  );
}
