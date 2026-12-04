import { useState } from 'react';
import { ListPlus, Sparkles, Users } from 'lucide-react';
import { showsToday } from '../../../shared/kidday';
import { canHaveTimetable } from '../../../shared/timetable';
import { dayKey } from '../../lib/date';
import { KidDay } from './KidDay';
import { useApp } from '../../ctx';
import { useTodos } from '../../hooks';
import { Face, RingAvatar } from '../ui';
import { InlineAdd } from './InlineAdd';
import { TodoRow, sortTodos } from './TodoRow';
import { TemplatePicker } from './TemplatePicker';

/** Aufgaben (Haushalt) – eine Spalte pro Person, wie an der Kuehlschranktafel */
export function ChoresView() {
  const { members, filter, settings } = useApp();
  const todos = useTodos();
  const [kid, setKid] = useState<string | null>(null);
  // Vorlagen-Fenster: fuer welche Spalte (undefined = zu; null = „Alle“)
  const [tplFor, setTplFor] = useState<string | null | undefined>(undefined);
  // Kind inzwischen geloescht (z. B. auf einem anderen Geraet): „Mein Tag“ einfach nicht mehr zeigen
  const kidMember = members.find((m) => m.id === kid);
  const today = dayKey(new Date());
  const chores = (todos.data ?? []).filter((t) => t.list === 'chores');
  const cols: { id: string | null; name: string; color: string; face: React.ReactNode }[] = [
    ...members.filter((m) => filter.length === 0 || filter.includes(m.id)).map((m) => ({ id: m.id, name: m.name, color: m.color, face: <Face member={m} /> })),
    // Spalte „Alle“ (Aufgaben ohne Person) – abschaltbar unter Einstellungen → Aufgaben
    ...(settings.todos.familyColumn ? [{ id: null, name: 'Alle', color: 'var(--muted)', face: <Users size={22} /> }] : []),
  ];
  return (
    <div className="board">
      {cols.map((col) => {
        const mine = chores.filter((t) => t.memberId === col.id).sort(sortTodos);
        const member = members.find((m) => m.id === col.id);
        const done = mine.filter((t) => t.done).length;
        const allDone = mine.length > 0 && done === mine.length;
        return (
          <section className={`card${allDone ? ' all-done' : ''}`} key={col.id ?? 'family'}>
            <div className="card-head">
              <RingAvatar color={col.color} progress={mine.length ? done / mine.length : 0} label={col.name}>{col.face}</RingAvatar>
              <div className="grow"><h2>{col.name}</h2><div className="sub">{allDone ? 'Alles erledigt – super! ⭐' : `${done} von ${mine.length} erledigt`}</div></div>
              {/* Kinder: grosse Bildkarten zum Abhaken */}
              {settings.todos.kidDay && member && canHaveTimetable(member, today) && <button className="btn sm kid-open" onClick={() => setKid(member.id)}><Sparkles size={16} /> Mein Tag</button>}
            </div>
            <div className="scroll">
              {mine.length === 0 && <div className="empty">{todos.isPending ? 'Lade …' : 'Keine Aufgaben'}</div>}
              {mine.map((t) => <TodoRow key={t.id} t={t} members={members} showMember={false} />)}
              {settings.todos.templates && <button className="btn ghost tpl-open" onClick={() => setTplFor(col.id)}><ListPlus size={18} /> Vorlagen</button>}
            </div>
            <InlineAdd list="chores" memberId={col.id} placeholder="Neu …" withRepeat />
          </section>
        );
      })}
      {tplFor !== undefined && (() => {
        const m = members.find((x) => x.id === tplFor) ?? null;
        return <TemplatePicker member={m} kid={!!m && canHaveTimetable(m, today)} todos={chores} onClose={() => setTplFor(undefined)} />;
      })()}
      {kidMember && (
        <KidDay member={kidMember} onClose={() => setKid(null)}
          todos={chores.filter((t) => t.memberId === kid && showsToday(t, today, t.doneAt && dayKey(new Date(t.doneAt)))).sort(sortTodos)} />
      )}
    </div>
  );
}
