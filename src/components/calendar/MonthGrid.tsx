import { useMemo } from 'react';
import { isSameDay, isSameMonth } from 'date-fns';
import type { CalendarEvent } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useNow } from '../../hooks';
import { dayKey, eventVars, eventsOn, fmt } from '../../lib/date';
import { weekBars } from '../../lib/layout';
import { cssVars } from '../ui';
import { MonthCell } from './MonthCell';
import { useClashes } from './ClashMark';
import { BizMark } from './BizMark';
import { isTrip } from '../../../shared/business';

/**
 * Monat (kompakt) oder 2 Wochen (grosse Kacheln). Tippen auf einen Tag oeffnet die Tagesansicht.
 * Mehrtaegige Ganztags-Termine (Ferien, Urlaub) liegen als durchgehende Balken ueber den Kacheln einer Woche;
 * dafuer haben alle Kacheln feste Rasterplaetze (sonst wuerden die Balken sie verschieben).
 */
export function MonthGrid({ days, events }: { days: Date[]; events: CalendarEvent[] }) {
  const clashes = useClashes(events);
  const { cal, setCal, compact, members, openEvent, settings } = useApp();
  const now = useNow(60_000);
  const rows = days.length / 7;
  const isMonth = cal.mode === 'month';
  const head = isMonth ? 1 : 0;
  // Pro Woche: Balken berechnen, die restlichen Termine pro Tag (feste Listen -> Kacheln messen nur bei Aenderung neu)
  const weeks = useMemo(
    () =>
      Array.from({ length: rows }, (_, w) => {
        const week = days.slice(w * 7, w * 7 + 7);
        const { bars, lanes } = weekBars(events, week);
        const inBar = new Set(bars.map((b) => b.e.id));
        return { bars, lanes, perDay: week.map((d) => eventsOn(events, d).filter((e) => !inBar.has(e.id))) };
      }),
    [days, events, rows],
  );

  return (
    <div className={`month${isMonth ? '' : ' two-weeks'}`} style={cssVars({ '--rows': rows })}>
      {isMonth &&
        days.slice(0, 7).map((d, c) => (
          <div className="mhead" key={'h' + dayKey(d)} style={{ gridRow: 1, gridColumn: c + 1 }}>
            {fmt(d, compact ? 'EEEEEE' : 'EEEE')}
          </div>
        ))}
      {days.map((day, i) => {
        const w = Math.floor(i / 7);
        return (
          <MonthCell
            key={dayKey(day)}
            label={isMonth ? fmt(day, 'd') : fmt(day, 'EEE d.')}
            dayName={fmt(day, 'EEEE, d. MMMM')}
            events={weeks[w]?.perDay[i % 7] ?? []}
            bars={weeks[w]?.lanes ?? 0}
            lines={compact && isMonth}
            clashes={clashes}
            now={isSameDay(day, now) ? now : undefined}
            style={{ gridRow: w + 1 + head, gridColumn: (i % 7) + 1 }}
            week={settings.calendar.showWeekNumbers && i % 7 === 0 ? fmt(day, 'I') : undefined}
            className={`mcell${!isMonth || isSameMonth(day, cal.anchor) ? '' : ' other'}${isSameDay(day, now) ? ' today' : ''}`}
            onOpenDay={() => setCal({ anchor: day, mode: 'day' })}
          />
        );
      })}
      {weeks.flatMap(({ bars }, w) =>
        bars.map((b) => (
          <button
            key={`${w}-${b.e.id}`}
            className={`mbar press${isTrip(b.e) ? ' trip' : ''}${b.cutStart ? ' cut-start' : ' u-stripe'}${b.cutEnd ? ' cut-end' : ''}`}
            style={{
              gridRow: w + 1 + head,
              gridColumn: `${b.col} / span ${b.span}`,
              ...cssVars({ ...eventVars(members, b.e), '--lane': b.lane }),
            }}
            onClick={() => openEvent(b.e)}
          >
            <BizMark e={b.e} />
            {b.e.title}
          </button>
        )),
      )}
    </div>
  );
}
