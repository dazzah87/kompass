// Aufgabe/To-Do/Einkauf anlegen (Plus-Knopf) oder bearbeiten (auf den Text tippen): Titel, Für wen, Wiederholen, Erinnern.
import { useState } from 'react';
import { routineOf } from '../../../shared/routines';
import { isKidAmong } from '../../../shared/timetable';
import { TODO_REPEATS, TODO_REPEAT_LABEL, todoPeople } from '../../../shared/todos';
import { defaultRemind, normalizeRemind } from '../../../shared/todoReminders';
import type { Repeat, Todo, TodoList, TodoRemind } from '../../../shared/types';
import { useApp } from '../../ctx';
import { reportAdd, useTodoMutations } from '../../hooks';
import { dayKey } from '../../lib/date';
import { TitleField } from '../TitleField';
import { MemberPicker, Modal, FieldGroup, MultiMemberPicker, Switch } from '../ui';
import { RemindPicker } from './RemindPicker';

const LIST_TITLE: Record<TodoList, string> = { chores: 'Neue Aufgabe', todo: 'Neues To-Do', shopping: 'Auf die Einkaufsliste' };
const EDIT_TITLE: Record<TodoList, string> = { chores: 'Aufgabe bearbeiten', todo: 'To-Do bearbeiten', shopping: 'Einkauf bearbeiten' };
const TITLE_HINT: Record<TodoList, string> = {
  chores: 'Was? z. B. Müll rausbringen',
  todo: 'Was? z. B. Pass verlängern',
  shopping: 'Was fehlt? z. B. Milch',
};

/** Anlegen/Bearbeiten; `memberId` = vorgewählte Person (z. B. „+ Aufgabe“ in ihrer Spalte), `routine` = oben gewählte Routine, `onDelete` = Löschen (mit Rückgängig) */
export function TodoModal({
  list,
  todo,
  onClose,
  memberId: preset,
  routine: presetRoutine = null,
  onDelete,
}: {
  list: TodoList;
  todo?: Todo;
  onClose: () => void;
  memberId?: string | null;
  routine?: string | null;
  onDelete?: () => void;
}) {
  const { members, me, toast, canManage, settings } = useApp();
  const { add, update } = useTodoMutations();
  const [title, setTitle] = useState(todo?.title ?? '');
  const [noTitle, setNoTitle] = useState(0);
  const [memberId, setMemberId] = useState<string | null>(
    todo ? todo.memberId : preset !== undefined ? preset : list === 'shopping' ? null : me.memberId,
  );
  // To-Do-Liste: auch mehrere Personen (leer = alle)
  const multi = list === 'todo';
  const [people, setPeople] = useState<string[]>(todo ? todoPeople(todo) : memberId ? [memberId] : []);
  const [repeat, setRepeatRaw] = useState<Repeat>(todo?.repeat ?? 'none');
  const [remind, setRemind] = useState<TodoRemind | null>(todo?.remind ?? null);
  const routines = settings.todos.routines;
  const [noStar, setNoStar] = useState(!!todo?.noStar);
  const [routine, setRoutine] = useState<string | null>(routineOf({ routine: todo ? todo.routine : presetRoutine }, routines)?.id ?? null);
  // Wiederholung gewechselt: Erinnerung anpassen statt still verlieren (z. B. Wochentag statt Datum)
  const setRepeat = (r: Repeat) => {
    setRepeatRaw(r);
    if (remind) setRemind(normalizeRemind(remind, r) ?? { ...defaultRemind(r, dayKey(new Date())), time: remind.time });
  };
  // „Ohne Stern weiterführen“: freiwillig, nur Eltern, nur bei Aufgaben mit „Mein Tag“ – und nur, wo es Sterne gibt:
  // für ein Kind oder „Alle“ (gibt dem Kind in „Mein Tag“ den Stern); schon gesetzt bleibt er sichtbar zum Zurücknehmen
  const person = memberId ? members.find((m) => m.id === memberId) : undefined;
  const earnsStars = !person || isKidAmong(person, members, dayKey(new Date())) || noStar;
  const starSwitch = list === 'chores' && canManage && settings.todos.kidDay && earnsStars;
  const submit = () => {
    const t = title.trim();
    if (!t) return setNoTitle((n) => n + 1);
    const who = multi ? { memberIds: people } : { memberId };
    const p = {
      title: t,
      ...who,
      repeat,
      ...(list === 'chores' ? { routine } : {}),
      ...(canManage ? { remind } : {}),
      ...(starSwitch ? { noStar } : {}),
    };
    if (todo) update.mutate({ id: todo.id, p });
    else reportAdd(add.mutateAsync({ ...p, list }), toast); // Fenster schließt gleich – Hinweis trotzdem zeigen
    onClose();
  };
  return (
    <Modal title={todo ? EDIT_TITLE[list] : LIST_TITLE[list]} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <TitleField autoFocus={!todo} value={title} onChange={setTitle} placeholder={TITLE_HINT[list]} tries={noTitle} />
        {multi && (
          <FieldGroup label="Für wen? (auch mehrere)">
            <MultiMemberPicker members={members} value={people} onChange={setPeople} />
          </FieldGroup>
        )}
        {list === 'chores' && (
          <FieldGroup label="Für wen?">
            <MemberPicker members={members} value={memberId} onChange={setMemberId} />
          </FieldGroup>
        )}
        {list === 'chores' && (
          <FieldGroup label="Wiederholen">
            <div className="row">
              {TODO_REPEATS.map((r) => (
                <button
                  type="button"
                  key={r}
                  className={`btn sm ${repeat === r ? '' : 'ghost'}`}
                  aria-pressed={repeat === r}
                  onClick={() => setRepeat(r)}
                >
                  {TODO_REPEAT_LABEL[r]}
                </button>
              ))}
            </div>
          </FieldGroup>
        )}
        {list === 'chores' && routines.length > 0 && (
          <FieldGroup label="Routine">
            <div className="row">
              {[null, ...routines].map((r) => (
                <button
                  type="button"
                  key={r?.id ?? 'none'}
                  className={`btn sm ${routine === (r?.id ?? null) ? '' : 'ghost'}`}
                  aria-pressed={routine === (r?.id ?? null)}
                  onClick={() => setRoutine(r?.id ?? null)}
                >
                  {r ? `${r.name}${r.from ? ` · ab ${r.from}` : ''}` : 'keine'}
                </button>
              ))}
            </div>
          </FieldGroup>
        )}
        {starSwitch && (
          <div className="set-row">
            <div className="grow">
              <b>Ohne Stern weiterführen</b>
              <span className="hint">Schon Gewohnheit? Bleibt in „Mein Tag“, gibt aber keinen Stern mehr</span>
            </div>
            <Switch on={noStar} onChange={setNoStar} label="Ohne Stern weiterführen" />
          </div>
        )}
        {list !== 'shopping' && canManage && <RemindPicker repeat={repeat} value={remind} onChange={setRemind} />}
        <div className="row sp form-acts">
          {todo && onDelete && canManage ? (
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                onClose();
                onDelete();
              }}
            >
              Löschen
            </button>
          ) : (
            <span />
          )}
          <div className="row">
            <button type="button" className="btn ghost" onClick={onClose}>
              Abbrechen
            </button>
            <button className="btn" type="submit">
              Speichern
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
