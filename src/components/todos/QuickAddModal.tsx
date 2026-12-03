import { useState } from 'react';
import type { Repeat as RepeatT, TodoList } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useTodoMutations } from '../../hooks';
import { MemberPicker, Modal } from '../ui';
import { REPEAT_LABEL } from './TodoRow';

const LIST_TITLE: Record<TodoList, string> = { chores: 'Neue Aufgabe', todo: 'Neues To-Do', shopping: 'Auf die Einkaufsliste' };

/** Schnell-Erfassen ueber den bunten Plus-Knopf */
export function QuickAddModal({ list, onClose }: { list: TodoList; onClose: () => void }) {
  const { members, me } = useApp();
  const { add } = useTodoMutations();
  const [title, setTitle] = useState('');
  const [memberId, setMemberId] = useState<string | null>(list === 'shopping' ? null : me.memberId);
  const [repeat, setRepeat] = useState<RepeatT>('none');
  return (
    <Modal title={LIST_TITLE[list]} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (title.trim()) { add.mutate({ title: title.trim(), list, memberId, repeat }); onClose(); } }}>
        <div className="field"><input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Titel" maxLength={120} aria-label="Titel" /></div>
        {list !== 'shopping' && <div className="field"><label>Für wen?</label><MemberPicker members={members} value={memberId} onChange={setMemberId} /></div>}
        {list === 'chores' && (
          <div className="field"><label>Wiederholen</label>
            <div className="row">{(['none', 'daily', 'weekly'] as RepeatT[]).map((r) => (
              <button type="button" key={r} className={`btn sm ${repeat === r ? '' : 'ghost'}`} onClick={() => setRepeat(r)}>{REPEAT_LABEL[r]}</button>
            ))}</div>
          </div>
        )}
        <div className="row sp"><span /><button className="btn" type="submit" disabled={!title.trim()}>Hinzufügen</button></div>
      </form>
    </Modal>
  );
}
