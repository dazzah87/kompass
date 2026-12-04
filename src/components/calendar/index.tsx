import { useMemo, useRef } from 'react';
import { matches, useApp } from '../../ctx';
import { useEvents } from '../../hooks';
import { periodDays, shiftPeriod } from '../../lib/date';
import { AgendaList } from './AgendaList';
import { MonthGrid } from './MonthGrid';
import { TimeGrid } from './TimeGrid';
import { TimetableView } from '../school/TimetableView';

/** Waehlt die Ansicht (Tag/Woche/2 Wochen/Monat), laedt Termine, filtert nach Personen; Wischen blaettert. */
export function CalendarView() {
  const { filter, cal, setCal, compact } = useApp();
  const days = useMemo(() => periodDays(cal.mode, cal.anchor), [cal.mode, cal.anchor]);
  const events = useEvents(days[0], days[days.length - 1]);
  const list = useMemo(() => (events.data ?? []).filter((e) => matches(filter, e.memberIds)), [events.data, filter]);

  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; };
  const onTouchEnd = (e: React.TouchEvent) => {
    const t = touch.current;
    touch.current = null;
    if (!t) return;
    const dx = e.changedTouches[0].clientX - t.x;
    if (Math.abs(dx) > 90 && Math.abs(e.changedTouches[0].clientY - t.y) < 50) {
      setCal({ anchor: shiftPeriod(cal.mode, cal.anchor, dx < 0 ? 1 : -1) });
    }
  };

  if (cal.school) return <div className="cal-wrap" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}><TimetableView days={days.slice(0, 5)} events={events.data ?? []} /></div>;
  if (events.isError && !events.data) return <div className="empty">Termine konnten nicht geladen werden.</div>;
  // iPad: Tag/Woche = Zeitraster, 2 Wochen = grosse Tageskacheln, Monat = Uebersicht. iPhone: Tag/Wochen als Tagesliste.
  const View = cal.mode === 'month' ? MonthGrid : compact ? AgendaList : cal.mode === 'week' || cal.mode === 'day' ? TimeGrid : MonthGrid;
  return <div className="cal-wrap" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}><View days={days} events={list} /></div>;
}
