// Kachel „Kalender“: Ganztägiges als Zeile oben, darunter was jetzt läuft und was heute noch kommt –
// gebündelt nach Uhrzeit, damit gleichzeitige Termine sichtbar zusammenstehen.
import { addDays, startOfDay } from 'date-fns';
import type { CalendarEvent } from '../../../shared/types';
import { matches, useApp } from '../../ctx';
import { useEvents, useNow } from '../../hooks';
import { allDayOn } from '../../lib/allday';
import { eventColor, eventPeople, fmt } from '../../lib/date';
import { timeGroups } from '../../lib/start';
import { Face, cssVars } from '../ui';
import { CALENDAR_ENTRY } from '../nav';
import { Calm, Tile } from './Tile';

function Row({ e }: { e: CalendarEvent }) {
  const { members, openEvent } = useApp();
  const people = eventPeople(members, e);
  return (
    <button type="button" className="st-ev press" style={cssVars({ '--c': eventColor(members, e) })} onClick={() => openEvent(e)}>
      <b>{e.title}</b>
      <span className="st-ev-meta">bis {fmt(new Date(e.end), 'HH:mm')}</span>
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

export function TodayTile({ max = 6 }: { max?: number }) {
  const { filter } = useApp();
  const now = useNow(30_000);
  const day = startOfDay(now);
  const q = useEvents(day, addDays(day, 1));
  const events = (q.data ?? []).filter((e) => matches(filter, e.memberIds));
  const allDay = allDayOn(events, now);
  const { groups, more } = timeGroups(events, now, max);
  return (
    <Tile item={{ ...CALENDAR_ENTRY, v: 'calendar', label: 'Heute' }}>
      {allDay.length > 0 && <p className="st-allday">{allDay.map((e) => e.title).join(' · ')}</p>}
      {groups.length === 0 && <Calm>{q.isLoading ? 'Lädt …' : 'Heute steht nichts mehr an'}</Calm>}
      {groups.map((g) => (
        <div key={g.label} className="st-group">
          <span className={`st-time${g.now ? ' now' : ''}`}>{g.label}</span>
          <div className="st-evs">
            {g.events.map((e) => (
              <Row key={e.id} e={e} />
            ))}
          </div>
        </div>
      ))}
      {more > 0 && <p className="st-more">und {more} weitere heute</p>}
    </Tile>
  );
}
