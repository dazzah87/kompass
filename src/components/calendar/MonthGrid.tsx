import { isSameDay, isSameMonth } from 'date-fns';
import type { CalendarEvent } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useNow } from '../../hooks';
import { dayKey, eventColor, eventsOn, fmt } from '../../lib/date';
import { cssVars } from '../ui';

/** Monat (kompakt) oder 2 Wochen (grosse Kacheln). Tippen auf einen Tag oeffnet dessen Woche. */
export function MonthGrid({ days, events }: { days: Date[]; events: CalendarEvent[] }) {
  const { members, cal, setCal, openEvent } = useApp();
  const now = useNow(60_000);
  const rows = days.length / 7;
  const isMonth = cal.mode === 'month';
  const max = rows <= 2 ? 9 : rows > 5 ? 3 : 4;
  return (
    <div className={`month${isMonth ? '' : ' two-weeks'}`} style={cssVars({ '--rows': rows })}>
      {isMonth && days.slice(0, 7).map((d) => <div className="mhead" key={'h' + dayKey(d)}>{fmt(d, 'EEEE')}</div>)}
      {days.map((day) => {
        const ev = eventsOn(events, day);
        return (
          <div key={dayKey(day)} role="button" tabIndex={0}
            className={`mcell${!isMonth || isSameMonth(day, cal.anchor) ? '' : ' other'}${isSameDay(day, now) ? ' today' : ''}`}
            onClick={() => setCal({ anchor: day, mode: 'week' })}>
            <span className="d">{isMonth ? fmt(day, 'd') : fmt(day, 'EEE d.')}</span>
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
