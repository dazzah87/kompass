// „Mein Tag“ von überall öffnen (Aufgaben-Spalte oder Leiste am Wand-iPad): sucht die heutigen Aufgaben des Kindes.
import { kidDayTodos } from '../../../shared/kidday';
import { useApp } from '../../ctx';
import { useTodos } from '../../hooks';
import { dayKey } from '../../lib/date';
import { KidDay } from '../lazy';
import { sortTodos } from './TodoRow';

export function KidDayHost({ memberId, onClose }: { memberId: string; onClose: () => void }) {
  const { members, settings } = useApp();
  const todos = useTodos();
  // Kind inzwischen gelöscht (z. B. auf einem anderen Gerät): einfach nichts zeigen
  const member = members.find((m) => m.id === memberId);
  if (!member) return null;
  const today = dayKey(new Date());
  const list = kidDayTodos(todos.data ?? [], member.id, today, (iso) => dayKey(new Date(iso)), settings.todos.familyColumn).sort(sortTodos);
  return <KidDay member={member} todos={list} onClose={onClose} />;
}
