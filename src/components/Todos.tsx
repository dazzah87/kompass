import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Plus, Repeat, Trash2, Users } from 'lucide-react';
import type { Member, Repeat as RepeatT, Todo, TodoList } from '../../shared/types';
import { api } from '../api';
import { matches, useApp } from '../ctx';
import { useTodoMutations, useTodos } from '../hooks';
import { colorOf, memberOf } from '../lib/date';
import { MemberPicker, Modal, RingAvatar, cssVars } from './ui';

export const REPEAT_LABEL: Record<RepeatT, string> = { none: 'einmalig', daily: 'täglich', weekly: 'wöchentlich' };
const nextRepeat = (r: RepeatT): RepeatT => (r === 'none' ? 'daily' : r === 'daily' ? 'weekly' : 'none');

export function TodoRow({ t, members, showMember = true }: { t: Todo; members: Member[]; showMember?: boolean }) {
  const { toggle, remove } = useTodoMutations();
  const m = memberOf(members, t.memberId);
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
      <button className="del press" onClick={() => remove.mutate(t.id)} aria-label="Löschen"><Trash2 size={18} /></button>
    </div>
  );
}

function InlineAdd({ list, memberId, placeholder, withRepeat }: { list: TodoList; memberId: string | null; placeholder: string; withRepeat?: boolean }) {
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

const sortTodos = (a: Todo, b: Todo) => Number(a.done) - Number(b.done) || a.createdAt.localeCompare(b.createdAt);

/** Aufgaben (Haushalt) – eine Spalte pro Person, wie an der Kuehlschranktafel */
export function ChoresView() {
  const { members, filter } = useApp();
  const todos = useTodos();
  const chores = (todos.data ?? []).filter((t) => t.list === 'chores');
  const cols: { id: string | null; name: string; color: string; face: React.ReactNode }[] = [
    ...members.filter((m) => filter.length === 0 || filter.includes(m.id)).map((m) => ({ id: m.id, name: m.name, color: m.color, face: m.emoji })),
    { id: null, name: 'Alle', color: 'var(--muted)', face: <Users size={22} /> },
  ];
  return (
    <div className="board">
      {cols.map((col) => {
        const mine = chores.filter((t) => t.memberId === col.id).sort(sortTodos);
        const done = mine.filter((t) => t.done).length;
        return (
          <section className="card" key={col.id ?? 'family'}>
            <div className="card-head">
              <RingAvatar color={col.color} progress={mine.length ? done / mine.length : 0} label={col.name}>{col.face}</RingAvatar>
              <div><h2>{col.name}</h2><div className="sub">{done} von {mine.length} erledigt</div></div>
            </div>
            <div className="scroll">
              {mine.length === 0 && <div className="empty">{todos.isPending ? 'Lade …' : 'Keine Aufgaben'}</div>}
              {mine.map((t) => <TodoRow key={t.id} t={t} members={members} showMember={false} />)}
            </div>
            <InlineAdd list="chores" memberId={col.id} placeholder="Neu …" withRepeat />
          </section>
        );
      })}
    </div>
  );
}

/** Listen: To-Do und Einkauf */
export function ListsView() {
  const { members, filter } = useApp();
  const todos = useTodos();
  const qc = useQueryClient();
  const clear = useMutation({ mutationFn: api.clearDone, onSettled: () => qc.invalidateQueries({ queryKey: ['todos'] }) });
  const panels: { list: TodoList; title: string; placeholder: string }[] = [
    { list: 'todo', title: 'To-Do', placeholder: 'Neues To-Do …' },
    { list: 'shopping', title: 'Einkauf', placeholder: 'Was fehlt? …' },
  ];
  return (
    <div className="board">
      {panels.map(({ list, title, placeholder }) => {
        const mine = (todos.data ?? []).filter((t) => t.list === list && matches(filter, t.memberId)).sort(sortTodos);
        const done = mine.filter((t) => t.done).length;
        return (
          <section className="card" key={list}>
            <div className="card-head">
              <div className="grow"><h2>{title}</h2><div className="sub">{mine.length - done} offen</div></div>
              {done > 0 && <button className="btn ghost sm" onClick={() => clear.mutate(list)}>Erledigte entfernen</button>}
            </div>
            <div className="scroll">
              {mine.length === 0 && <div className="empty">{todos.isPending ? 'Lade …' : 'Leer'}</div>}
              {mine.map((t) => <TodoRow key={t.id} t={t} members={members} showMember={list === 'todo'} />)}
            </div>
            <InlineAdd list={list} memberId={null} placeholder={placeholder} />
          </section>
        );
      })}
    </div>
  );
}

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
