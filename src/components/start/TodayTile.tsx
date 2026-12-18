// Kachel „Kalender“: Ganztägiges als Zeile oben, darunter was jetzt läuft und was heute noch kommt –
// gebündelt nach Uhrzeit, damit gleichzeitige Termine sichtbar zusammenstehen. Der Schultag steht als eigene Zeile dazwischen.
// Vor dem nächsten Termin, der noch nicht läuft, steht „in 40 Min“ als Chip auf der Trennlinie. iPad: darunter Morgen.
import { Fragment } from 'react';
import { addDays, startOfDay } from 'date-fns';
import { ArrowDown } from 'lucide-react';
import type { CalendarEvent } from '../../../shared/types';
import { matches, useApp } from '../../ctx';
import { useEvents, useNow, useTimetables } from '../../hooks';
import { allDayOn } from '../../lib/allday';
import { dayKey, eventColor, eventPeople, fmt, memberOf } from '../../lib/date';
import { schoolRows, startsIn, timeGroups, type SchoolRow } from '../../lib/start';
import { Face, cssVars } from '../ui';
import { CALENDAR_ENTRY } from '../nav';
import { Calm, Tile } from './Tile';
import { TomorrowPart } from './TomorrowPart';

function Row({ e }: { e: CalendarEvent | SchoolRow }) {
  const { members, openEvent, go } = useApp();
  const school = 'school' in e;
  const people = school ? e.memberIds.flatMap((id) => memberOf(members, id) ?? []) : eventPeople(members, e);
  const color = school ? (people[0]?.color ?? 'var(--accent)') : eventColor(members, e);
  const until = `bis ${fmt(new Date(e.end), 'HH:mm')}`;
  return (
    <button type="button" className="st-ev press" style={cssVars({ '--c': color })} onClick={() => (school ? go('school') : openEvent(e))}>
      <b>{school ? 'Schule' : e.title}</b>
      <span className="st-ev-meta">{school ? `${e.count} Std. · ${until}` : until}</span>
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

/** ahead: darunter auch Morgen (bzw. den nächsten Tag mit Terminen) zeigen – am iPad, wo Platz ist */
export function TodayTile({ max = 6, ahead = false }: { max?: number; ahead?: boolean }) {
  const { filter } = useApp();
  const now = useNow(30_000);
  const day = startOfDay(now);
  const q = useEvents(day, addDays(day, ahead ? 9 : 1)); // Morgen und bis zu eine Woche danach
  const tt = useTimetables();
  const plans = tt.data ?? [];
  const school = schoolRows(plans, q.data ?? [], now, dayKey(now));
  const events = [...(q.data ?? []), ...school].filter((e) => matches(filter, e.memberIds));
  const allDay = allDayOn(q.data ?? [], now).filter((e) => matches(filter, e.memberIds));
  const { groups, more } = timeGroups(events, now, max); // nur heute (nowAndNext endet um Mitternacht)
  // der nächste Termin, der noch nicht läuft: davor „in 40 Min“
  const next = groups.findIndex((g) => !g.now);
  return (
    <Tile item={{ ...CALENDAR_ENTRY, v: 'calendar', label: 'Heute' }} q={q}>
      {allDay.length > 0 && <p className="st-allday">{allDay.map((e) => e.title).join(' · ')}</p>}
      {groups.length === 0 && <Calm>Heute steht nichts mehr an</Calm>}
      {groups.map((g, i) => (
        <Fragment key={g.label}>
          {i === next && (
            <p className="st-in">
              <span>
                <ArrowDown size={16} aria-hidden />
                {startsIn(g.events[0]!.start, now)}
              </span>
            </p>
          )}
          <div className="st-group">
            <span className={`st-time${g.now ? ' now' : ''}`}>{g.label}</span>
            <div className="st-evs">
              {g.events.map((e) => (
                <Row key={e.id} e={e} />
              ))}
            </div>
          </div>
        </Fragment>
      ))}
      {more > 0 && <p className="st-more">und {more} weitere heute</p>}
      {tt.isError && !tt.data && <p className="st-more">Stundenplan gerade nicht erreichbar</p>}
      {ahead && q.data && <TomorrowPart events={q.data.filter((e) => matches(filter, e.memberIds))} now={now} />}
    </Tile>
  );
}
