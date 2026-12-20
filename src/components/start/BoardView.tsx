// Startseite als „Tafel“ (iPad mit Kalender): links Uhr mit Wetter und die Aufgaben von heute, in der Mitte die
// nächsten Tage, rechts je Person eine Karte mit ihrem Stand,
// darunter die übrigen Bereiche als je eine Zeile. Die Daten werden hier einmal geholt und verteilt.
import type { ReactNode } from 'react';
import { addDays, startOfDay } from 'date-fns';
import { freeByEvents } from '../../../shared/kidday';
import { routineDue } from '../../../shared/routines';
import { isSchoolDay } from '../../../shared/todos';
import { matches, useApp } from '../../ctx';
import { useEvents, useRoutineClock, useTodos } from '../../hooks';
import { todayChores } from '../../lib/board';
import { dayKey } from '../../lib/date';
import { BoardAgenda } from './BoardAgenda';
import { BoardClock } from './BoardClock';
import { BoardPeople } from './BoardPeople';
import { BoardTasks } from './BoardTasks';
import '../../styles/start-board.css';
import '../../styles/start-board-days.css';

/** children: die übrigen Bereiche (Kacheln der Startseite) – stehen als Zeilen unter den Personen */
export function BoardView({ children }: { children: ReactNode }) {
  const { filter, settings } = useApp();
  // jede Minute: Routinen erscheinen in ihrem Zeitfenster (wie in den Aufgaben-Spalten und „Mein Tag“)
  const { now, time } = useRoutineClock(settings.todos.routines);
  const day = startOfDay(now);
  const q = useEvents(day, addDays(day, 9));
  const todos = useTodos();
  const all = q.data ?? [];
  const events = all.filter((e) => matches(filter, e.memberIds));
  const today = dayKey(now);
  const chores = settings.features.chores
    ? todayChores(todos.data ?? [], today, (iso) => dayKey(new Date(iso)), {
        schoolDay: (id) => isSchoolDay(today, freeByEvents(all, id)),
        due: (t) => routineDue(t, settings.todos.routines, time),
        family: settings.todos.familyColumn,
      })
    : [];
  return (
    <div className="bd">
      <div className="bd-side">
        <BoardClock events={events} chores={chores} now={now} />
        {settings.features.chores && <BoardTasks chores={chores} loading={todos.data === undefined} />}
      </div>
      <BoardAgenda events={events} now={now} q={q} />
      <BoardPeople events={all} chores={chores} now={now}>
        {children}
      </BoardPeople>
    </div>
  );
}
