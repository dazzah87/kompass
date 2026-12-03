import type { CalendarEvent, Member } from '../../../shared/types';
import { colorOf, eventInitials } from '../../lib/date';
import { cssVars } from '../ui';

/** Kuerzel aller beteiligten Personen, jeweils in ihrer Farbe */
export function Badges({ e, members }: { e: CalendarEvent; members: Member[] }) {
  const ids = e.memberIds.length ? e.memberIds : [null];
  const initials = eventInitials(members, e);
  return (
    <span className="badges">
      {ids.slice(0, 3).map((id, i) => <span key={id ?? 'f'} className="badge" style={cssVars({ '--c': colorOf(members, id) })}>{initials[i]}</span>)}
    </span>
  );
}
