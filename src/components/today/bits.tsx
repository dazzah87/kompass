// Kleine gemeinsame Teile der Varianten: Personen eines Termins, Fahrdienst.
import { Car } from 'lucide-react';
import type { CalendarEvent, Member } from '../../../shared/types';
import { useApp } from '../../ctx';
import { memberOf } from '../../lib/date';
import { Avatar } from '../ui';

export function Who({ people }: { people: Member[] }) {
  if (!people.length) return <span className="who">Ganze Familie</span>;
  return (
    <span className="who">
      {people.map((m) => (
        <span key={m.id} className="who-one">
          <Avatar member={m} size={28} />
          {m.name}
        </span>
      ))}
    </span>
  );
}

/** „Nutzer 1 bringt hin · Nutzer 2 holt ab“ – nur, wenn eingetragen */
export function rideText(e: Pick<CalendarEvent, 'ride'>, members: Member[]): string {
  const to = memberOf(members, e.ride?.to)?.name;
  const from = memberOf(members, e.ride?.from)?.name;
  if (to && to === from) return `${to} bringt hin und holt ab`;
  return [to && `${to} bringt hin`, from && `${from} holt ab`].filter(Boolean).join(' · ');
}

export function Rides({ e }: { e: CalendarEvent }) {
  const { members } = useApp();
  const text = rideText(e, members);
  return text ? (
    <span className="rides">
      <Car size={20} aria-hidden />
      {text}
    </span>
  ) : null;
}
