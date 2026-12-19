import type { CalendarEvent, Member } from '../../../shared/types';
import { eventPeople } from '../../lib/date';
import { Avatar } from '../ui';

/**
 * Wer ist dabei? Nur bei gemeinsamen Terminen (ab zwei Personen): Foto bzw. Emoji jeder Person,
 * hoechstens `max`, sonst „+N“. Termine einer Person erkennt man an ihrer Farbe (ruhiger).
 */
export function Badges({
  e,
  members,
  size = 20,
  max = 3,
  inline,
}: {
  e: CalendarEvent;
  members: Member[];
  size?: number;
  max?: number;
  inline?: boolean;
}) {
  const people = eventPeople(members, e);
  if (people.length < 2) return null;
  return (
    <span className={`badges${inline ? ' inline' : ''}`} role="img" aria-label={people.map((m) => m.name).join(', ')}>
      {people.slice(0, max).map((m) => (
        <Avatar key={m.id} member={m} size={size} />
      ))}
      {people.length > max && <span className="badge more">+{people.length - max}</span>}
    </span>
  );
}
