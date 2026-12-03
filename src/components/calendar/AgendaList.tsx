import { addDays, isSameDay, startOfDay } from 'date-fns';
import { MapPin, Plus, Repeat } from 'lucide-react';
import type { CalendarEvent } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useNow } from '../../hooks';
import { dayKey, eventColor, eventsOn, fmt, memberOf } from '../../lib/date';
import { cssVars } from '../ui';

/** Liste der naechsten Tage – schnell lesbar, ideal auf dem iPhone. Tage ohne Termine werden ausgelassen (ausser heute). */
export function AgendaList({ days, events }: { days: Date[]; events: CalendarEvent[] }) {
  const { members, openEvent } = useApp();
  const now = useNow(60_000);
  const today = startOfDay(now);
  const groups = days.map((d) => ({ d, ev: eventsOn(events, d) })).filter(({ d, ev }) => ev.length > 0 || isSameDay(d, today));
  const label = (d: Date) => (isSameDay(d, today) ? 'Heute' : isSameDay(d, addDays(today, 1)) ? 'Morgen' : fmt(d, 'EEEE'));

  return (
    <div className="agenda scroll">
      {groups.map(({ d, ev }) => (
        <section key={dayKey(d)} className="ag-day">
          <div className={`ag-head${isSameDay(d, today) ? ' today' : ''}`}>
            <b>{label(d)}</b> <span>{fmt(d, 'd. MMMM')}</span>
            <button className="add press" onClick={() => openEvent({ start: startOfDay(d), allDay: true })} aria-label={`Termin am ${fmt(d, 'd. MMMM')}`}><Plus size={20} /></button>
          </div>
          {ev.length === 0 && <p className="hint ag-empty">Nichts geplant – tippe auf + für einen Termin.</p>}
          {ev.map((e) => (
            <button key={e.id} className="ag-item press" style={cssVars({ '--c': eventColor(members, e) })} onClick={() => openEvent(e)}>
              <span className="ag-time">{e.allDay ? 'ganztägig' : <>{fmt(new Date(e.start), 'HH:mm')}<small>{fmt(new Date(e.end), 'HH:mm')}</small></>}</span>
              <span className="ag-body">
                <b>{e.title}{e.local && e.local.repeat !== 'none' && <Repeat size={13} className="rep" aria-label="Serie" />}</b>
                <span className="hint">
                  {e.memberIds.length ? e.memberIds.map((id) => memberOf(members, id)).filter(Boolean).map((m) => `${m!.emoji} ${m!.name}`).join(', ') : 'Familie'}
                  {e.location && <> · <MapPin size={12} /> {e.location}</>}
                </span>
              </span>
            </button>
          ))}
        </section>
      ))}
      {groups.length === 1 && groups[0].ev.length === 0 && <p className="empty">In den nächsten {days.length} Tagen ist nichts eingetragen.</p>}
    </div>
  );
}
