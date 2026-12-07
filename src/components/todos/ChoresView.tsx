import { useState } from 'react';
import { ListPlus, Plus, Sparkles, Users } from 'lucide-react';
import { canHaveTimetable } from '../../../shared/timetable';
import { dayKey } from '../../lib/date';
import { useApp } from '../../ctx';
import { routineDue, routinesLater } from '../../../shared/routines';
import { useRoutineClock, useTodos } from '../../hooks';
import { RoutineBar, RoutineLater } from './RoutineBar';
import { cssVars, Face, RingAvatar } from '../ui';
import { TodoModal } from './TodoModal';
import { TodoRow, sortTodos } from './TodoRow';
import { TemplatePicker } from './TemplatePicker';

/** Aufgaben (Haushalt) – eine Spalte pro Person, wie an der Kuehlschranktafel */
export function ChoresView() {
  const { members, filter, settings, openKidDay, canManage, me } = useApp();
  const todos = useTodos();
  // Vorlagen-Fenster: fuer welche Spalte (undefined = zu; null = „Alle“)
  const [tplFor, setTplFor] = useState<string | null | undefined>(undefined);
  // „+ Aufgabe“: Formular für diese Spalte (undefined = zu)
  const [addFor, setAddFor] = useState<string | null | undefined>(undefined);
  // Wand-iPad: Kinder dürfen nur anlegen, wenn eingeschaltet (sonst fragt der Server nach der Eltern-PIN)
  const mayAdd = canManage || me.role === 'display';
  // jede Minute: Routinen erscheinen in ihrem Zeitfenster (Morgenroutine 05:00–18:00, Abendroutine 18:00–05:00)
  const { now, time } = useRoutineClock(settings.todos.routines);
  const today = dayKey(now);
  const chores = (todos.data ?? []).filter((t) => t.list === 'chores');
  // Routine oben gewählt ⇒ nur deren Aufgaben, auch außerhalb ihres Zeitfensters (blass); sonst nur, was gerade dran ist
  const routines = settings.todos.routines;
  const used = routines.filter((r) => chores.some((t) => t.routine === r.id));
  const [pickRaw, setPick] = useState<string | null>(null);
  const pick = used.some((r) => r.id === pickRaw) ? pickRaw : null;
  const due = (t: (typeof chores)[number]) => routineDue(t, routines, time);
  const cols: { id: string | null; name: string; color: string; face: React.ReactNode }[] = [
    ...members.filter((m) => filter.length === 0 || filter.includes(m.id)).map((m) => ({ id: m.id, name: m.name, color: m.color, face: <Face member={m} /> })),
    // Spalte „Alle“ (Aufgaben ohne Person) – abschaltbar unter Einstellungen → Aufgaben
    ...(settings.todos.familyColumn ? [{ id: null, name: 'Alle', color: settings.familyColor || 'var(--muted)', face: <Users size={22} /> }] : []),
  ];
  return (
    <>
    <RoutineBar routines={used} value={pick} onChange={setPick} />
    <div className="board">
      {cols.map((col) => {
        const all = chores.filter((t) => t.memberId === col.id && (!pick || t.routine === pick)).sort(sortTodos);
        const mine = pick ? all : all.filter(due);
        const later = pick ? [] : routinesLater(all, routines, time);
        const member = members.find((m) => m.id === col.id);
        const done = mine.filter((t) => t.done).length;
        const allDone = mine.length > 0 && done === mine.length;
        return (
          <section className={`card${allDone ? ' all-done' : ''}`} key={col.id ?? 'family'} style={cssVars({ '--c': col.color })}>
            <div className="card-head">
              <RingAvatar color={col.color} progress={mine.length ? done / mine.length : 0} label={col.name}>{col.face}</RingAvatar>
              <div className="grow"><h2>{col.name}</h2><div className="sub">{allDone ? 'Alles erledigt – super! ⭐' : `${done} von ${mine.length} erledigt`}</div></div>
            </div>
            <div className="scroll">
              {mine.length === 0 && <div className="empty">{todos.isPending ? 'Lade …' : later.length ? 'Gerade nichts zu tun' : 'Keine Aufgaben'}</div>}
              {mine.map((t) => <TodoRow key={t.id} t={t} members={members} showMember={false} later={!due(t)} />)}
              <RoutineLater items={later} onPick={setPick} />
              {settings.todos.templates && <button className="btn ghost tpl-open" onClick={() => setTplFor(col.id)}><ListPlus size={18} /> Vorlagen</button>}
            </div>
            <div className="col-foot">
              {mayAdd && <button className="btn ghost add-todo press" onClick={() => setAddFor(col.id)}><Plus size={20} /> Aufgabe</button>}
              {/* Kinder: große Bildkarten zum Abhaken – als Symbol, damit der Name oben Platz hat */}
              {settings.todos.kidDay && member && canHaveTimetable(member, today) && (
                <button className="kid-open press" onClick={() => openKidDay(member.id)} aria-label="Mein Tag" title={`Mein Tag – ${member.name}`}><Sparkles size={22} /></button>
              )}
            </div>
          </section>
        );
      })}
      {addFor !== undefined && <TodoModal list="chores" memberId={addFor} routine={pick} onClose={() => setAddFor(undefined)} />}
      {tplFor !== undefined && (() => {
        const m = members.find((x) => x.id === tplFor) ?? null;
        return <TemplatePicker member={m} kid={!!m && canHaveTimetable(m, today)} todos={chores} onClose={() => setTplFor(undefined)} />;
      })()}
    </div>
    </>
  );
}
