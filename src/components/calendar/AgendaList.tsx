import { addDays, isSameDay, startOfDay } from 'date-fns';
import { MapPin, Plus, Repeat } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef } from 'react';
import type { CalendarEvent } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useNow } from '../../hooks';
import { dayKey, dayTime, eventColor, eventVars, eventsOn, FAMILY_COLOR, fmt, memberOf } from '../../lib/date';
import { isOver, isRunning } from '../../lib/nowNext';
import { Face, cssVars } from '../ui';
import { ClashMark, useClashes } from './ClashMark';
import { BizMark } from './BizMark';
import { RideMark } from './RideMark';

/** Wochen als Tagesliste (Mo–So) – auf dem iPhone. Jeder Tag erscheint, auch ohne Termine. */
export function AgendaList({ days, events }: { days: Date[]; events: CalendarEvent[] }) {
  const { members, openEvent, canCreate, settings } = useApp();
  const dimPast = settings.calendar.dimPast; // wie im Raster (Einstellungen → Kalender)
  const now = useNow(60_000);
  const today = startOfDay(now);
  const clashes = useClashes(events);
  const groups = days.map((d) => ({ d, ev: eventsOn(events, d) }));
  const label = (d: Date) => (isSameDay(d, today) ? 'Heute' : isSameDay(d, addDays(today, 1)) ? 'Morgen' : fmt(d, 'EEEE'));
  // Heutigen Tag oben halten (auch wenn Termine nachladen und die Liste darüber wächst) – aber nur, bis man selbst
  // scrollt; sonst sprang die Liste im Minutentakt zurück zu „Heute“. Blättern oder Tagwechsel fängt neu an.
  const todayRef = useRef<HTMLElement>(null);
  const touched = useRef(false);
  const todayKey = dayKey(today);
  const firstKey = days[0] ? dayKey(days[0]) : '';
  useEffect(() => {
    touched.current = false;
  }, [todayKey, firstKey]);
  useLayoutEffect(() => {
    if (!touched.current) todayRef.current?.scrollIntoView({ block: 'start' });
  });
  const touch = () => {
    touched.current = true;
  };

  return (
    <div className="agenda scroll" onTouchStart={touch} onWheel={touch} onKeyDown={touch}>
      {groups.map(({ d, ev }) => (
        <section
          key={dayKey(d)}
          className={`ag-day${isSameDay(d, today) ? ' today' : ''}`}
          ref={isSameDay(d, today) ? todayRef : undefined}
        >
          <div className={`ag-head${isSameDay(d, today) ? ' today' : ''}`}>
            <b>{label(d)}</b> <span>{fmt(d, 'd. MMMM')}</span>
            {canCreate && (
              <button
                className="add press"
                onClick={() => openEvent({ start: startOfDay(d), allDay: true })}
                aria-label={`Termin am ${fmt(d, 'd. MMMM')}`}
              >
                <Plus size={20} />
              </button>
            )}
          </div>
          {ev.length === 0 && <p className="hint ag-empty">–</p>}
          {ev.map((e) => {
            const [time, sub] = dayTime(e, d);
            const color = eventColor(members, e);
            return (
              <button
                key={e.id}
                className={`ag-item u-stripe-l press${dimPast && isOver(e, now) ? ' past' : ''}${isSameDay(d, today) && isRunning(e, now) ? ' running' : ''}${color === FAMILY_COLOR ? ' fam' : ''}${clashes.has(e.id) ? ' clash' : ''}`}
                aria-current={isSameDay(d, today) && isRunning(e, now) ? 'time' : undefined}
                style={cssVars(eventVars(members, e))}
                onClick={() => openEvent(e)}
              >
                <span className={`ag-time${time ? '' : ' untimed'}`}>
                  {time}
                  <small>{sub}</small>
                </span>
                <span className="ag-body">
                  <b>
                    {clashes.has(e.id) && <ClashMark size={14} />}
                    <BizMark e={e} />
                    {e.title}
                    {e.local && e.local.repeat !== 'none' && <Repeat size={14} className="rep" aria-label="Serie" />}
                    <RideMark e={e} members={members} size={14} />
                  </b>
                  <span className="hint">
                    {e.memberIds.length
                      ? e.memberIds
                          .map((id) => memberOf(members, id))
                          .filter(Boolean)
                          .map((m, i) => (
                            <span key={m!.id} className="ag-who">
                              {i > 0 && ', '}
                              <span className="avatar" style={cssVars({ '--s': '20px', '--c': m!.color })}>
                                <Face member={m!} />
                              </span>
                              {m!.name}
                            </span>
                          ))
                      : 'Alle'}
                    {e.location && (
                      <>
                        {' '}
                        · <MapPin size={12} /> {e.location}
                      </>
                    )}
                  </span>
                </span>
              </button>
            );
          })}
        </section>
      ))}
    </div>
  );
}
