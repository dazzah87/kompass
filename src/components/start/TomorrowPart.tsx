// Unterer Teil von „Heute“ (iPad): Morgen als kurze Liste in den Farben der Personen. Steht morgen nichts an,
// „Nichts geplant“ und darunter schlicht grau der erste Termin der nächsten Tage – Farben nur für heute und morgen.
import { addDays } from 'date-fns';
import type { CalendarEvent } from '../../../shared/types';
import { useApp } from '../../ctx';
import { eventColor, eventPeople, fmt } from '../../lib/date';
import { dayRows, nextBusyDay, type DayRow } from '../../lib/start';
import { Face, cssVars } from '../ui';

function Line({ r }: { r: DayRow }) {
  const { members, openEvent } = useApp();
  const people = eventPeople(members, r.e);
  return (
    <button type="button" className="st-mini press" style={cssVars({ '--c': eventColor(members, r.e) })} onClick={() => openEvent(r.e)}>
      <time>{r.label}</time>
      <b>{r.e.title}</b>
      <span className="st-faces" aria-label={people.map((m) => m.name).join(', ') || 'ganze Familie'}>
        {people.map((m) => (
          <span key={m.id} className="avatar" style={cssVars({ '--s': '26px', '--c': m.color })}>
            <Face member={m} />
          </span>
        ))}
      </span>
    </button>
  );
}

export function TomorrowPart({ events, now }: { events: CalendarEvent[]; now: Date }) {
  const day = addDays(now, 1);
  const rows = dayRows(events, day);
  const later = rows.length ? null : nextBusyDay(events, day);
  return (
    <div className="st-day">
      <h3>Morgen · {fmt(day, 'EEE, d. MMM')}</h3>
      {rows.map((r) => (
        <Line key={r.e.id} r={r} />
      ))}
      {!rows.length && <p className="st-calm">Nichts geplant</p>}
      {later && (
        <p className="st-later">
          Als Nächstes: {fmt(later.day, 'EEE, d. MMM')} · {later.first.label} <b>{later.first.e.title}</b>
        </p>
      )}
    </div>
  );
}
