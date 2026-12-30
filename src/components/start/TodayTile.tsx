// Kachel „Kalender“: Ganztägiges als eigene Zeilen oben (antippbar, mit Gesichtern), darunter was jetzt läuft und was heute noch kommt –
// gebündelt nach Uhrzeit, damit gleichzeitige Termine sichtbar zusammenstehen. Der Schultag steht als eigene Zeile dazwischen.
// Vor dem nächsten Termin, der noch nicht läuft, steht „in 40 Min“ als Chip auf der Trennlinie,
// rot nur in der letzten Stunde. Ist heute nichts mehr, steht der Beginn von morgen da. (Am iPad mit Kalender steht stattdessen die Tafel, BoardView.tsx.)
import { Fragment } from 'react';
import { addDays, startOfDay } from 'date-fns';
import { ArrowDown } from 'lucide-react';
import type { CalendarEvent } from '../../../shared/types';
import { matches, useApp } from '../../ctx';
import { useEvents, useNow, useTimetables } from '../../hooks';
import { allDayOn } from '../../lib/allday';
import { asBar, dayKey, eventVars, eventPeople, fmt, memberOf } from '../../lib/date';
import { firstTomorrow, isSoon, moreText, schoolRows, startsIn, timeGroups, type SchoolRow, type TimeGroup } from '../../lib/start';
import { plainTitle } from '../../lib/titles';
import { Face, cssVars } from '../ui';
import { CALENDAR_ENTRY } from '../nav';
import { Calm, Tile } from './Tile';

type Item = CalendarEvent | SchoolRow;

function Row({ e }: { e: Item }) {
  const { members, openEvent, go } = useApp();
  const school = 'school' in e;
  const people = school ? e.memberIds.flatMap((id) => memberOf(members, id) ?? []) : eventPeople(members, e);
  const color = school ? { '--c': people[0]?.color ?? 'var(--accent)' } : eventVars(members, e);
  const until = !school && asBar(e) ? 'ganztägig' : `bis ${fmt(new Date(e.end), 'HH:mm')}`;
  return (
    <button
      type="button"
      className={`st-ev u-stripe-l press${people.length === 1 ? '' : ' fam'}`}
      style={cssVars(color)}
      onClick={() => (school ? go('school') : openEvent(e))}
    >
      <b>{school ? 'Schule' : plainTitle(e.title)}</b>
      <span className="st-ev-meta">{school ? `${e.count} Std. · ${until}` : until}</span>
      <span className="st-faces" aria-label={people.map((m) => m.name).join(', ') || 'Alle'}>
        {people.map((m) => (
          <span key={m.id} className="avatar" style={cssVars({ '--s': '26px', '--c': m.color })}>
            <Face member={m} />
          </span>
        ))}
      </span>
    </button>
  );
}

const Group = ({ g }: { g: TimeGroup<Item> }) => (
  <div className="st-group">
    <span className={`st-time${g.now ? ' now' : ''}`}>{g.label}</span>
    <div className="st-evs">
      {g.events.map((e) => (
        <Row key={e.id} e={e} />
      ))}
    </div>
  </div>
);

export function TodayTile({ max = 6 }: { max?: number }) {
  const { filter } = useApp();
  const now = useNow(30_000);
  const day = startOfDay(now);
  const q = useEvents(day, addDays(day, 2)); // auch morgen: für den Blick auf morgen am Abend
  const tt = useTimetables();
  const mine = <T extends { memberIds: string[] }>(list: T[]) => list.filter((e) => matches(filter, e.memberIds));
  const schoolOn = (d: Date) => mine(schoolRows(tt.data ?? [], q.data ?? [], d, dayKey(d)));
  const own = mine(q.data ?? []);
  const events = [...own, ...schoolOn(now)];
  const allDay = allDayOn(own, now);
  const { groups, more } = timeGroups(events, now, max); // nur heute (nowAndNext endet um Mitternacht)
  const morning = groups.length ? [] : firstTomorrow(own, schoolOn(addDays(now, 1)), now);
  // der nächste Termin, der noch nicht läuft: davor „in 40 Min“
  const next = groups.findIndex((g) => !g.now);
  return (
    <Tile item={{ ...CALENDAR_ENTRY, v: 'calendar', label: 'Heute' }} q={q}>
      {allDay.length > 0 && (
        <div className="st-evs">
          {allDay.map((e) => (
            <Row key={e.id} e={e} />
          ))}
        </div>
      )}
      {groups.length === 0 && <Calm>Heute steht nichts mehr an</Calm>}
      {groups.map((g, i) => (
        <Fragment key={g.label}>
          {i === next && (
            <p className={`st-in${isSoon(g.events[0]!.start, now) ? ' soon' : ''}`}>
              <span>
                <ArrowDown size={16} aria-hidden />
                {startsIn(g.events[0]!.start, now)}
              </span>
            </p>
          )}
          <Group g={g} />
        </Fragment>
      ))}
      {morning.length > 0 && (
        <p className="st-in">
          <span>Morgen</span>
        </p>
      )}
      {morning.map((g) => (
        <Group key={g.label} g={g} />
      ))}
      {more > 0 && <p className="st-more">{moreText(more)} heute</p>}
      {tt.isError && !tt.data && <p className="st-more">Stundenplan gerade nicht erreichbar</p>}
    </Tile>
  );
}
