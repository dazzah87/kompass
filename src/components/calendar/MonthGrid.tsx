import { isSameDay, isSameMonth } from 'date-fns';
import type { CalendarEvent } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useNow } from '../../hooks';
import { dayKey, eventColor, eventsOn, fmt } from '../../lib/date';
import { cssVars } from '../ui';

/** Monatsuebersicht; Tippen auf einen Tag oeffnet die Tagesansicht. */
export function MonthGrid({ days, events }: { days: Date[]; events: CalendarEvent[] }) {
  const { members, cal, setCal, openEvent } = useApp();
  const now = useNow(60_000);
  const rows = days.length / 7;
  const max = rows > 5 ? 3 : 4;
  return (
    <div className="month" style={cssVars({ '--rows': rows })}>
      {days.slice(0, 7).map((d) => <div className="mhead" key={'h' + dayKey(d)}>{fmt(d, 'EEEE')}</div>)}
      {days.map((day) => {
        const ev = eventsOn(events, day);
        return (
          <div key={dayKey(day)} role="button" tabIndex={0}
            className={`mcell${isSameMonth(day, cal.anchor) ? '' : ' other'}${isSameDay(day, now) ? ' today' : ''}`}
            onClick={() => setCal({ anchor: day, mode: 'day' })}>
            <span className="d">{fmt(day, 'd')}</span>
            {ev.slice(0, max).map((e) => (
              <button key={e.id} className="mchip" style={cssVars({ '--c': eventColor(members, e) })} onClick={(x) => { x.stopPropagation(); openEvent(e); }}>
                {!e.allDay && <b>{fmt(new Date(e.start), 'HH:mm')} </b>}{e.title}
              </button>
            ))}
            {ev.length > max && <span className="mmore">+{ev.length - max} weitere</span>}
          </div>
        );
      })}
    </div>
  );
}
