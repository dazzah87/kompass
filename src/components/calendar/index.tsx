import { useLayoutEffect, useMemo, useRef } from 'react';
import { calMotion } from '../../lib/calMotion';
import { matches, useApp } from '../../ctx';
import { useEvents } from '../../hooks';
import { dayKey, periodDays, shiftPeriod } from '../../lib/date';
import { AgendaList } from './AgendaList';
import { MonthGrid } from './MonthGrid';
import { TimeGrid } from './TimeGrid';
import { DayNow } from './DayNow';
import { TimetableView } from '../lazy';
import { useSwipe } from './useSwipe';
import { ends } from '../../../shared/arrays';

const MOTIONS = ['cal-from-right', 'cal-from-left', 'cal-zoom-in', 'cal-zoom-out'];

/** Waehlt die Ansicht (Tag/Woche/2 Wochen/Monat), laedt Termine, filtert nach Personen; Wischen blaettert (Pfeile oben bleiben). */
export function CalendarView() {
  const { filter, cal, setCal, compact } = useApp();
  const days = useMemo(() => periodDays(cal.mode, cal.anchor, cal.from), [cal.mode, cal.anchor, cal.from]);
  const [from, to] = ends(days, cal.anchor);
  const events = useEvents(from, to);
  const list = useMemo(() => (events.data ?? []).filter((e) => matches(filter, e.memberIds)), [events.data, filter]);

  const swipe = useSwipe((dir) => setCal({ anchor: shiftPeriod(cal.mode, cal.anchor, dir, cal.from) }));
  // Sanfter Übergang bei jedem Wechsel (Pfeile, Wischen, „Heute“, Tag/Woche/Monat) – vor dem Zeichnen gesetzt,
  // direkt am Element (kein Neuaufbau des Kalenders, Scroll-Position bleibt). „Bewegung reduzieren“: CSS schaltet ab.
  const shown = { mode: cal.mode, start: dayKey(days[0] ?? cal.anchor) };
  const prev = useRef(shown);
  useLayoutEffect(() => {
    const motion = calMotion(prev.current, shown);
    prev.current = shown;
    const el = swipe.ref.current;
    if (!motion || !el) return;
    el.classList.remove(...MOTIONS);
    void el.offsetWidth; // gleiche Bewegung zweimal hintereinander (zweimal „Weiter“) neu starten
    el.classList.add(`cal-${motion}`);
  }, [shown.mode, shown.start]); // eslint-disable-line react-hooks/exhaustive-deps -- nur bei Wechsel des Zeitraums
  const wrap = (child: React.ReactNode) => (
    <div
      ref={swipe.ref}
      className="cal-wrap"
      onTouchStart={swipe.onTouchStart}
      onTouchEnd={swipe.onTouchEnd}
      onTouchCancel={swipe.onTouchCancel}
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.classList.remove(...MOTIONS);
      }}
    >
      {child}
    </div>
  );

  if (cal.school) return wrap(<TimetableView days={days.slice(0, 5)} events={events.data ?? []} />);
  if (events.isError && !events.data) return <div className="empty">Termine konnten nicht geladen werden.</div>;
  // iPad: Tag = „Jetzt & gleich“, Woche = Zeitraster, 2 Wochen = grosse Tageskacheln, Monat = Uebersicht. iPhone: Tag/Wochen als Tagesliste.
  const View =
    cal.mode === 'month' ? MonthGrid : compact ? AgendaList : cal.mode === 'day' ? DayNow : cal.mode === 'week' ? TimeGrid : MonthGrid;
  return wrap(<View days={days} events={list} />);
}
