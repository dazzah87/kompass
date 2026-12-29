import { useState } from 'react';
import { Plus, Repeat } from 'lucide-react';
import type { Repeat as RepeatT, TodoList } from '../../../shared/types';
import { TODO_REPEAT_LABEL, TODO_REPEAT_SHORT, nextTodoRepeat } from '../../../shared/todos';
import { useApp } from '../../ctx';
import { reportAdd, useTodoMutations } from '../../hooks';

/** Eingabezeile unter einer Liste; bleibt nach dem Hinzufuegen offen fuer den naechsten Eintrag. */
export function InlineAdd({
  list,
  memberId,
  placeholder,
  title: listTitle,
  withRepeat,
}: {
  list: TodoList;
  memberId: string | null;
  placeholder: string;
  /** Name der Liste, für den Knopf beim Vorlesen */
  title: string;
  withRepeat?: boolean;
}) {
  const { add } = useTodoMutations();
  const { toast } = useApp();
  const [title, setTitle] = useState('');
  const [repeat, setRepeat] = useState<RepeatT>('none');
  return (
    <form
      className="addbar"
      onSubmit={(e) => {
        e.preventDefault();
        if (title.trim()) {
          reportAdd(add.mutateAsync({ title: title.trim(), list, memberId, repeat }), toast);
          setTitle('');
        }
      }}
    >
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={placeholder}
        maxLength={120}
        enterKeyHint="done"
        aria-label={placeholder}
      />
      {withRepeat && (
        <button
          type="button"
          className={`btn sm repeat-btn${repeat === 'none' ? ' ghost' : ''}`}
          onClick={() => setRepeat(nextTodoRepeat)}
          title={`Wiederholung: ${TODO_REPEAT_LABEL[repeat]}`}
          aria-label={`Wiederholung: ${TODO_REPEAT_LABEL[repeat]}`}
        >
          <Repeat size={16} />
          {TODO_REPEAT_SHORT[repeat]}
        </button>
      )}
      <button className="btn icon" type="submit" disabled={!title.trim()} aria-label={`Hinzufügen zu ${listTitle}`}>
        <Plus size={24} />
      </button>
    </form>
  );
}
