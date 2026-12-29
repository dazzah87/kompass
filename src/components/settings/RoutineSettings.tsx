// Reiter „Aufgaben“ → Routinen: Gruppen wie Morgen-/Abendroutine; mit Uhrzeit erscheinen ihre Aufgaben erst ab dann.
import { Plus, Trash2 } from 'lucide-react';
import { MAX_ROUTINES, newRoutine, untilChoices, type Routine } from '../../../shared/routines';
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
  // Immer vom zuletzt gespeicherten Stand aus: Name ändern und gleich einen Schalter antippen darf nichts verlieren
  const put = (next: (now: Routine[]) => Routine[]) => save.mutate((now) => ({ todos: { routines: next(now.todos.routines) } }));
  const change = (id: string, p: Partial<Routine>) => put((now) => now.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const remove = (r: Routine) => {
    const at = list.indexOf(r);
    put((now) => now.filter((x) => x.id !== r.id));
    undo.after(`„${r.name}“ gelöscht`, () => put((now) => [...now.slice(0, at), r, ...now.slice(at)]));
  };
  return (
    <Card
      title="Routinen"
      hint="Fasst Aufgaben zu Gruppen zusammen, z. B. für morgens und abends."
      info="Mit Uhrzeit erscheinen die Aufgaben erst ab dann, bis zum Ende der Routine oder bis die nächste beginnt. Was nicht geschafft ist, verschwindet still und kommt am nächsten Tag wieder."
    >
      {list.map((r) => (
        <div className="set-row routine-row" key={r.id}>
          <div className="field grow">
            <input
              key={r.name}
              defaultValue={r.name}
              maxLength={30}
              aria-label={`Name der Routine „${r.name}“`}
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v && v !== r.name) change(r.id, { name: v });
                else e.target.value = r.name;
              }}
            />
          </div>
          <span className="hour-range">
            <Switch on={!!r.from} onChange={(v) => change(r.id, { from: v ? '06:00' : null })} label={`${r.name}: erst ab Uhrzeit`} />
            {r.from ? (
              <>
                ab{' '}
                <input
                  className="inline-input"
                  type="time"
                  step={300}
                  value={r.from}
                  onChange={(e) => e.target.value && change(r.id, { from: e.target.value })}
                  aria-label={`${r.name} ab`}
                />
              </>
            ) : (
              'immer'
            )}
          </span>
          {r.from && (
            <span className="hour-range">
              bis
              <select
                className="inline-input"
                value={r.until ?? ''}
                aria-label={`${r.name} bis`}
                onChange={(e) => change(r.id, { until: e.target.value || null })}
              >
                {untilChoices(r, list).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </span>
          )}
          <button type="button" className="btn ghost icon" onClick={() => remove(r)} aria-label={`${r.name} löschen`}>
            <Trash2 size={20} />
          </button>
        </div>
      ))}
      {list.length < MAX_ROUTINES && (
        <button type="button" className="btn ghost set-add" onClick={() => put((now) => [...now, newRoutine(now)])}>
          <Plus size={20} /> Routine hinzufügen
        </button>
      )}
    </Card>
  );
}
