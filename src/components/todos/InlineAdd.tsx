import { useState } from 'react';
import { Plus, Repeat } from 'lucide-react';
import type { Repeat as RepeatT, TodoList } from '../../../shared/types';
import { useTodoMutations } from '../../hooks';
import { REPEAT_LABEL } from './TodoRow';

const nextRepeat = (r: RepeatT): RepeatT => (r === 'none' ? 'daily' : r === 'daily' ? 'weekly' : 'none');

/** Eingabezeile unter einer Liste; bleibt nach dem Hinzufuegen offen fuer den naechsten Eintrag. */
export function InlineAdd({ list, memberId, placeholder, withRepeat }: { list: TodoList; memberId: string | null; placeholder: string; withRepeat?: boolean }) {
  const { add } = useTodoMutations();
  const [title, setTitle] = useState('');
  const [repeat, setRepeat] = useState<RepeatT>('none');
  return (
    <form className="addbar" onSubmit={(e) => { e.preventDefault(); if (title.trim()) { add.mutate({ title: title.trim(), list, memberId, repeat }); setTitle(''); } }}>
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={placeholder} maxLength={120} enterKeyHint="done" aria-label={placeholder} />
      {withRepeat && (
        <button type="button" className={`btn sm ${repeat === 'none' ? 'ghost' : ''}`} style={{ padding: '0 10px' }} onClick={() => setRepeat(nextRepeat)}
          title={`Wiederholung: ${REPEAT_LABEL[repeat]}`} aria-label={`Wiederholung: ${REPEAT_LABEL[repeat]}`}>
          <Repeat size={15} />{repeat === 'none' ? '' : repeat === 'daily' ? 'T' : 'W'}
        </button>
      )}
      <button className="btn icon" type="submit" disabled={!title.trim()} aria-label="Hinzufügen"><Plus size={22} /></button>
    </form>
  );
}
