import { useMemo } from 'react';
import { isSameDay, isSameMonth } from 'date-fns';
import type { CalendarEvent } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useNow } from '../../hooks';
import { dayKey, eventsOn, fmt } from '../../lib/date';
import { cssVars } from '../ui';
import { MonthCell } from './MonthCell';

/** Monat (kompakt) oder 2 Wochen (grosse Kacheln). Tippen auf einen Tag oeffnet dessen Woche. */
export function MonthGrid({ days, events }: { days: Date[]; events: CalendarEvent[] }) {
  const { cal, setCal, compact } = useApp();
  const now = useNow(60_000);
  const rows = days.length / 7;
  const isMonth = cal.mode === 'month';
  // Feste Listen pro Tag: Kacheln messen nur neu, wenn sich ihre Termine wirklich aendern
  const perDay = useMemo(() => days.map((d) => eventsOn(events, d)), [days, events]);
  return (
    <div className={`month${isMonth ? '' : ' two-weeks'}`} style={cssVars({ '--rows': rows })}>
      {isMonth && days.slice(0, 7).map((d) => <div className="mhead" key={'h' + dayKey(d)}>{fmt(d, compact ? 'EEEEEE' : 'EEEE')}</div>)}
      {days.map((day, i) => (
        <MonthCell key={dayKey(day)} label={isMonth ? fmt(day, 'd') : fmt(day, 'EEE d.')} events={perDay[i]}
          className={`mcell${!isMonth || isSameMonth(day, cal.anchor) ? '' : ' other'}${isSameDay(day, now) ? ' today' : ''}`}
          onOpenDay={() => setCal({ anchor: day, mode: 'week' })} />
      ))}
    </div>
  );
}
