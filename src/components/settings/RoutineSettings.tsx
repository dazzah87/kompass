// Reiter „Aufgaben“ → Routinen: Gruppen wie Morgen-/Abendroutine; mit Uhrzeit erscheinen ihre Aufgaben erst ab dann.
import { Plus, Trash2 } from 'lucide-react';
import { MAX_ROUTINES, newRoutine, type Routine } from '../../../shared/routines';
import { useApp } from '../../ctx';
import { useSaveSettings } from '../../hooks';
import { useUndo } from '../../useUndo';
import { Switch } from '../ui';
import { Card } from './common';

export function RoutineSettings() {
  const { settings: s } = useApp();
  const save = useSaveSettings();
  const undo = useUndo();
  const list = s.todos.routines;
  const put = (routines: Routine[]) => save.mutate({ todos: { routines } });
  const change = (id: string, p: Partial<Routine>) => put(list.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const remove = (r: Routine) => {
    put(list.filter((x) => x.id !== r.id));
    undo.after(`„${r.name}“ gelöscht`, () => put(list));
  };
  return (
    <Card title="Routinen" hint="Aufgaben zu Gruppen zusammenfassen, z. B. morgens und abends. Mit Uhrzeit erscheinen die Aufgaben einer Routine ab dann – bis die nächste Routine beginnt (z. B. Abendroutine 18:00 bis 05:00).">
      {list.map((r) => (
        <div className="set-row routine-row" key={r.id}>
          <div className="field grow">
            <input key={r.name} defaultValue={r.name} maxLength={30} aria-label="Name der Routine"
              onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== r.name) change(r.id, { name: v }); else e.target.value = r.name; }} />
          </div>
          <span className="hour-range">
            <Switch on={!!r.from} onChange={(v) => change(r.id, { from: v ? '06:00' : null })} label={`${r.name}: erst ab Uhrzeit`} />
            {r.from ? <>ab <input className="inline-input" type="time" step={300} value={r.from} onChange={(e) => e.target.value && change(r.id, { from: e.target.value })} aria-label={`${r.name} ab`} /></> : 'immer'}
          </span>
          <button type="button" className="btn ghost icon" onClick={() => remove(r)} aria-label={`${r.name} löschen`}><Trash2 size={20} /></button>
        </div>
      ))}
      {list.length < MAX_ROUTINES && <button type="button" className="btn ghost" onClick={() => put([...list, newRoutine(list)])}><Plus size={18} /> Routine</button>}
    </Card>
  );
}
