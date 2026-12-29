import { isSameDay } from 'date-fns';
import { SCHOOL_DAYS, cellKey, lessonRuns } from '../../../shared/timetable';
import type { Timetable } from '../../../shared/types';
import { useNow } from '../../hooks';
import { fmt } from '../../lib/date';
import { cssVars } from '../ui';

/** Warum an einem Tag kein Unterricht ist (Feiertag, Ferien, Plan gilt erst spaeter) – oder undefined */
export type FreeDay = (d: Date) => { title: string; note: string } | undefined;

/** Klassen einer Stunde: heute in der Farbe des Kindes getönt, die laufende voll in Farbe */
export const lessonClass = (today: boolean, runs: boolean) => (today ? ` today u-stripe-l${runs ? ' now' : ''}` : '');

/** iPad: Stundenplan als Raster Mo–Fr. Freie Tage werden als ganze Spalte angezeigt. */
export function TimetableWeekGrid({ days, plan, free, color }: { days: Date[]; plan: Timetable; free: FreeDay; color: string }) {
  const now = useNow(60_000);
  const time = fmt(now, 'HH:mm');
  return (
    <div className="tt-grid scroll" style={cssVars({ '--rows': String(plan.periods.length), '--c': color })}>
      <div />
      {days.map((d, j) => (
        <div key={+d} className={`tt-day${isSameDay(d, now) ? ' today' : ''}`} style={{ gridColumn: j + 2 }}>
          {fmt(d, 'EEEE')}
          <small>{fmt(d, 'd.M.')}</small>
        </div>
      ))}
      {plan.periods.map((p, i) => (
        <div key={i} className="tt-row">
          <div className="tt-time" style={{ gridRow: i + 2 }}>
            <b>{i + 1}.</b>
            <small>
              {p.start}–{p.end}
            </small>
          </div>
          {SCHOOL_DAYS.map((wd, j) => {
            const c = plan.cells[cellKey(wd, i)];
            const day = days[j];
            const off = day ? free(day) : null;
            const at = { gridColumn: j + 2, gridRow: i + 2 };
            if (off && i === 0)
              return (
                <div key={wd} className="tt-free" style={{ gridColumn: j + 2, gridRow: `2 / span ${plan.periods.length}` }}>
                  {off.title}
                  <small>{off.note}</small>
                </div>
              );
            if (off) return null;
            const today = !!day && isSameDay(day, now);
            const runs = today && lessonRuns(p, time);
            return c ? (
              <div key={wd} className={`tt-cell${lessonClass(today, runs)}`} style={at} aria-current={runs ? 'time' : undefined}>
                <b>{c.subject}</b>
                {c.room && <small>{c.room}</small>}
              </div>
            ) : (
              <div key={wd} className="tt-cell empty-cell" style={at} />
            );
          })}
        </div>
      ))}
    </div>
  );
}
