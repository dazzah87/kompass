import { Users } from 'lucide-react';
import { useApp } from '../../ctx';
import { useTodos } from '../../hooks';
import { Face, RingAvatar } from '../ui';
import { InlineAdd } from './InlineAdd';
import { TodoRow, sortTodos } from './TodoRow';

/** Aufgaben (Haushalt) – eine Spalte pro Person, wie an der Kuehlschranktafel */
export function ChoresView() {
  const { members, filter } = useApp();
  const todos = useTodos();
  const chores = (todos.data ?? []).filter((t) => t.list === 'chores');
  const cols: { id: string | null; name: string; color: string; face: React.ReactNode }[] = [
    ...members.filter((m) => filter.length === 0 || filter.includes(m.id)).map((m) => ({ id: m.id, name: m.name, color: m.color, face: <Face member={m} /> })),
    { id: null, name: 'Alle', color: 'var(--muted)', face: <Users size={22} /> },
  ];
  return (
    <div className="board">
      {cols.map((col) => {
        const mine = chores.filter((t) => t.memberId === col.id).sort(sortTodos);
        const done = mine.filter((t) => t.done).length;
        const allDone = mine.length > 0 && done === mine.length;
        return (
          <section className={`card${allDone ? ' all-done' : ''}`} key={col.id ?? 'family'}>
            <div className="card-head">
              <RingAvatar color={col.color} progress={mine.length ? done / mine.length : 0} label={col.name}>{col.face}</RingAvatar>
              <div><h2>{col.name}</h2><div className="sub">{allDone ? 'Alles erledigt – super! ⭐' : `${done} von ${mine.length} erledigt`}</div></div>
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
