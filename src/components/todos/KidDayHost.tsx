// „Mein Tag“ von überall öffnen (Aufgaben-Spalte oder Leiste am Wand-iPad): sucht die heutigen Aufgaben des Kindes.
import { countdowns } from '../../../shared/countdown';
import { freeByEvents, kidDayTodos } from '../../../shared/kidday';
import { routineDue } from '../../../shared/routines';
import { isSchoolDay } from '../../../shared/todos';
import { useApp } from '../../ctx';
import { useEvents, useRoutineClock, useTodos } from '../../hooks';
import { dayKey } from '../../lib/date';
import { KidDay } from '../lazy';

export function KidDayHost({ memberId, onClose }: { memberId: string; onClose: () => void }) {
  const { members, settings } = useApp();
  const todos = useTodos();
  // Kalender der nächsten 100 Tage: Feiertage/Schulferien (⇒ „an Schultagen“ heute?) und Vorfreude (Urlaub, Geburtstage, Ferien)
  const { now, time } = useRoutineClock(settings.todos.routines); // jede Minute: Routinen in ihrem Zeitfenster
  const events = useEvents(now, new Date(now.getTime() + 100 * 86400_000));
  // Kind inzwischen gelöscht (z. B. auf einem anderen Gerät): einfach nichts zeigen
  const member = members.find((m) => m.id === memberId);
  if (!member) return null;
  const today = dayKey(now);
  const school = isSchoolDay(today, freeByEvents(events.data ?? [], member.id));
  const list = kidDayTodos(todos.data ?? [], member.id, today, (iso) => dayKey(new Date(iso)), settings.todos.familyColumn, school)
    .filter((t) => routineDue(t, settings.todos.routines, time))
    // feste Reihenfolge: ein abgehakter Kärtchen bleibt an seinem Platz (sonst springt die Karte unter dem Finger weg)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const soon = settings.todos.countdown ? countdowns(events.data ?? [], member.id, today) : [];
  return <KidDay member={member} todos={list} soon={soon} onClose={onClose} />;
}
