// Startseite: ein Tag der Woche – Kopf (Wochentag, Zahl), Ganztägiges, Termine als weiche Karten, heute mit „Jetzt“-Linie, leer „Freier Tag“.
import { Fragment, useLayoutEffect, useRef } from 'react';
import { isSameDay } from 'date-fns';
import { CalendarCheck } from 'lucide-react';
import type { CalendarEvent } from '../../../shared/types';
import { useApp } from '../../ctx';
import { eventColor, eventPeople, fmt } from '../../lib/date';
import { dayItems, nowIndex } from '../../lib/today';
import { cssVars } from '../ui';

const hm = (d: Date) => fmt(d, 'HH:mm');
/** „07:30–08:30“; über Mitternacht am ersten Tag „ab 22:00“, am Folgetag „bis 08:00“ */
function when(e: CalendarEvent, day: Date): string {
  const s = new Date(e.start);
  const en = new Date(e.end);
  if (isSameDay(s, en)) return `${hm(s)}–${hm(en)}`;
  return isSameDay(s, day) ? `ab ${hm(s)}` : `bis ${hm(en)}`;
}

function Card({ e, day, past }: { e: CalendarEvent; day: Date; past: boolean }) {
  const { members, openEvent } = useApp();
  const people = eventPeople(members, e);
  return (
    <button className={`hb-ev press${past ? ' past' : ''}`} style={cssVars({ '--c': eventColor(members, e) })} onClick={() => openEvent(e)}>
      <span className="hb-ev-time">{when(e, day)}</span>
      <b>{e.title}</b>
      <span className="hb-ev-who">{people.length ? people.map((m) => m.name).join(', ') : 'Familie'}</span>
    </button>
  );
}

export function DayColumn({ day, now, events }: { day: Date; now: Date; events: CalendarEvent[] }) {
  const { members, openEvent } = useApp();
  const { banners, timed } = dayItems(events, day);
  const isToday = isSameDay(day, now);
  const line = nowIndex(timed, day, now);
  // heute: die Jetzt-Linie in den sichtbaren Bereich holen (oben bleibt der vorige Termin angeschnitten sichtbar)
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = body.current;
    const mark = el?.querySelector<HTMLElement>('.hb-now');
    if (el && mark) el.scrollTop = Math.max(0, mark.offsetTop - 72);
  }, [line]);
  return (
    <div className={`hb-day${isToday ? ' today' : ''}`}>
      <div className="hb-day-head">
        <span className="hb-wd">{fmt(day, 'EEE')}</span>
        <span className="hb-num">{fmt(day, 'd')}</span>
      </div>
      <div className="hb-day-body" ref={body}>
        {banners.map((e) => (
          <button key={e.id} className="hb-banner press" style={cssVars({ '--c': eventColor(members, e) })} onClick={() => openEvent(e)}>
            <small>Ganztägig</small>
            <b>{e.title}</b>
          </button>
        ))}
        {timed.map((e, i) => (
          <Fragment key={e.id}>
            {i === line && (
              <div className="hb-now" role="img" aria-label={`Jetzt, ${hm(now)}`}>
                <span>Jetzt</span>
              </div>
            )}
            <Card e={e} day={day} past={isToday && Date.parse(e.end) <= +now} />
          </Fragment>
        ))}
        {line === timed.length && timed.length > 0 && (
          <div className="hb-now" role="img" aria-label={`Jetzt, ${hm(now)}`}>
            <span>Jetzt</span>
          </div>
        )}
        {!banners.length && !timed.length && (
          <div className="hb-free">
            <span>
              <CalendarCheck size={24} aria-hidden />
            </span>
            Freier Tag
          </div>
        )}
      </div>
    </div>
  );
}
