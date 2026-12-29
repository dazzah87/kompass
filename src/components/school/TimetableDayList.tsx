import { isSameDay } from 'date-fns';
import { useLayoutEffect, useRef } from 'react';
import { cellKey, lessonRuns } from '../../../shared/timetable';
import type { Timetable } from '../../../shared/types';
import { useNow } from '../../hooks';
import { dayKey, fmt } from '../../lib/date';
import { cssVars } from '../ui';
import { lessonClass, type FreeDay } from './TimetableWeekGrid';

/** iPhone: Stundenplan als Liste pro Tag (das 5-Spalten-Raster waere zu eng). */
export function TimetableDayList({ days, plan, free, color }: { days: Date[]; plan: Timetable; free: FreeDay; color: string }) {
  const now = useNow(60_000);
  const time = fmt(now, 'HH:mm');
  // Heute oben zeigen, einmal je Woche und Tag: im Minutentakt gescrollt, sprang die Liste beim Lesen zurück
  const today = useRef<HTMLElement>(null);
  const firstKey = days[0] ? dayKey(days[0]) : '';
  const todayKey = dayKey(now);
  useLayoutEffect(() => {
    today.current?.scrollIntoView({ block: 'start' });
  }, [firstKey, todayKey]);
  return (
    <div className="agenda scroll" style={cssVars({ '--c': color })}>
      {days.map((d, j) => {
        const off = free(d);
        const lessons = plan.periods.map((p, i) => ({ p, i, c: plan.cells[cellKey(j + 1, i)] })).filter((x) => x.c);
        return (
          <section key={+d} className="ag-day" ref={isSameDay(d, now) ? today : undefined}>
            <div className={`ag-head${isSameDay(d, now) ? ' today' : ''}`}>
              <b>{fmt(d, 'EEEE')}</b> <span>{fmt(d, 'd. MMMM')}</span>
            </div>
            {off ? (
              <div className="tt-free tt-free-row">
                {off.title}
                <small>{off.note}</small>
              </div>
            ) : lessons.length === 0 ? (
              <p className="hint ag-empty">kein Unterricht</p>
            ) : (
              lessons.map(({ p, i, c }) => (
                <div
                  key={i}
                  className={`tt-cell tt-line${lessonClass(isSameDay(d, now), lessonRuns(p, time))}`}
                  aria-current={isSameDay(d, now) && lessonRuns(p, time) ? 'time' : undefined}
                >
                  <span className="tt-n">{i + 1}.</span>
                  <b>{c!.subject}</b>
                  <small>{c!.room}</small>
                  <small className="t">
                    {p.start}–{p.end}
                  </small>
                </div>
              ))
            )}
          </section>
        );
      })}
    </div>
  );
}
