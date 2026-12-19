import type { CalendarEvent } from '../../../shared/types';
import { useApp } from '../../ctx';
import { eventColor, eventPeople } from '../../lib/date';
import { Face, cssVars } from '../ui';
import { BizMark } from './BizMark';

/** Tagesansicht: Ganztägiges als Leiste mit farbigen Chips über beiden Spalten (Gesichter + Titel). Antippen öffnet den Termin. */
export function AllDayStrip({ list }: { list: CalendarEvent[] }) {
  const { members, openEvent } = useApp();
  if (!list.length) return null;
  return (
    <section className="ad-strip" aria-label="Ganztägig">
      <h3 className="dn-label">Ganztägig</h3>
      {list.map((e) => (
        <button key={e.id} className="ad-chip press" style={cssVars({ '--c': eventColor(members, e) })} onClick={() => openEvent(e)}>
          {eventPeople(members, e).map((m) => (
            <span key={m.id} className="avatar" style={cssVars({ '--s': '26px', '--c': m.color })}>
              <Face member={m} />
            </span>
          ))}
          <b>
            <BizMark e={e} size={16} />
            {e.title}
          </b>
        </button>
      ))}
    </section>
  );
}
