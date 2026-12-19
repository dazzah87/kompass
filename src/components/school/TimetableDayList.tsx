import { isSameDay } from 'date-fns';
import { cellKey, subjectColor } from '../../../shared/timetable';
import type { Timetable } from '../../../shared/types';
import { useNow } from '../../hooks';
import { fmt } from '../../lib/date';
import { cssVars } from '../ui';
import type { FreeDay } from './TimetableWeekGrid';

/** iPhone: Stundenplan als Liste pro Tag (das 5-Spalten-Raster waere zu eng). */
export function TimetableDayList({ days, plan, free }: { days: Date[]; plan: Timetable; free: FreeDay }) {
  const now = useNow(60_000);
  return (
    <div className="agenda scroll">
      {days.map((d, j) => {
        const off = free(d);
        const lessons = plan.periods.map((p, i) => ({ p, i, c: plan.cells[cellKey(j + 1, i)] })).filter((x) => x.c);
        return (
          <section key={+d} className="ag-day" ref={isSameDay(d, now) ? (el) => el?.scrollIntoView({ block: 'start' }) : undefined}>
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
                <div key={i} className="tt-cell tt-line" style={cssVars({ '--c': subjectColor(c!.subject) })}>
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
