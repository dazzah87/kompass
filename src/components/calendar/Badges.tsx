import type { CalendarEvent, Member } from '../../../shared/types';
import { colorOf, eventPeople } from '../../lib/date';
import { Avatar, cssVars } from '../ui';

/**
 * Wer ist dabei? Foto bzw. Emoji jeder beteiligten Person (in ihrer Farbe), hoechstens `max`, sonst „+N“.
 * Ohne Personen: kleines „F“ fuer Familie. `minPeople` blendet aus, wenn weniger beteiligt sind –
 * Kalender nutzt 2: Termine einer Person erkennt man an der Farbe (ruhiger), nur gemeinsame zeigen Gesichter.
 */
export function Badges({ e, members, size = 20, max = 3, minPeople = 0, inline }: {
  e: CalendarEvent; members: Member[]; size?: number; max?: number; minPeople?: number; inline?: boolean;
}) {
  const people = eventPeople(members, e);
  if (people.length < minPeople) return null;
  const cls = `badges${inline ? ' inline' : ''}`;
  if (!people.length) return <span className={cls}><span className="badge" style={cssVars({ '--c': colorOf(members, null) })}>F</span></span>;
  return (
    <span className={cls} role="img" aria-label={people.map((m) => m.name).join(', ')}>
      {people.slice(0, max).map((m) => <Avatar key={m.id} member={m} size={size} />)}
      {people.length > max && <span className="badge more">+{people.length - max}</span>}
    </span>
  );
}
