// Kleines Auto am Termin, wenn eingetragen ist, wer bringt bzw. abholt (Namen zum Vorlesen und beim Drüberfahren)
import { Car } from 'lucide-react';
import { rideText } from '../../../shared/rides';
import type { CalendarEvent, Member } from '../../../shared/types';
import { memberOf } from '../../lib/date';

export function RideMark({ e, members, size = 12 }: { e: CalendarEvent; members: Member[]; size?: number }) {
  const text = e.ride && rideText(e.ride, (id) => memberOf(members, id)?.name);
  if (!text) return null;
  return (
    <span className="rep" role="img" aria-label={text} title={text}>
      <Car size={size} aria-hidden />
    </span>
  );
}
