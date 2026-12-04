import { useMemo } from 'react';
import { matches, useApp } from '../../ctx';
import { useEvents } from '../../hooks';
import { periodDays, shiftPeriod } from '../../lib/date';
import { AgendaList } from './AgendaList';
import { MonthGrid } from './MonthGrid';
import { TimeGrid } from './TimeGrid';
import { TimetableView } from '../school/TimetableView';
import { useSwipe } from './useSwipe';
import { ends } from '../../../shared/arrays';

/** Waehlt die Ansicht (Tag/Woche/2 Wochen/Monat), laedt Termine, filtert nach Personen; Wischen blaettert (Pfeile oben bleiben). */
export function CalendarView() {
  const { filter, cal, setCal, compact } = useApp();
  const days = useMemo(() => periodDays(cal.mode, cal.anchor), [cal.mode, cal.anchor]);
  const [from, to] = ends(days, cal.anchor);
  const events = useEvents(from, to);
  const list = useMemo(() => (events.data ?? []).filter((e) => matches(filter, e.memberIds)), [events.data, filter]);

  const swipe = useSwipe((dir) => setCal({ anchor: shiftPeriod(cal.mode, cal.anchor, dir) }));
  const wrap = (child: React.ReactNode) => (
    <div ref={swipe.ref} className={`cal-wrap ${swipe.className}`} onTouchStart={swipe.onTouchStart} onTouchMove={swipe.onTouchMove}
      onTouchEnd={swipe.onTouchEnd} onAnimationEnd={swipe.onAnimationEnd}>{child}</div>
  );

  if (cal.school) return wrap(<TimetableView days={days.slice(0, 5)} events={events.data ?? []} />);
  if (events.isError && !events.data) return <div className="empty">Termine konnten nicht geladen werden.</div>;
  // iPad: Tag/Woche = Zeitraster, 2 Wochen = grosse Tageskacheln, Monat = Uebersicht. iPhone: Tag/Wochen als Tagesliste.
  const View = cal.mode === 'month' ? MonthGrid : compact ? AgendaList : cal.mode === 'week' || cal.mode === 'day' ? TimeGrid : MonthGrid;
  return wrap(<View days={days} events={list} />);
}
