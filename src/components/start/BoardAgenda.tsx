// Mitte: die nächsten Tage untereinander. Je Tag die Zahl groß (heute im roten Kreis), darunter Ganztägiges als
// Zeile und die Termine mit Uhrzeit in der Farbe der Person. Antippen öffnet den Termin, die Tageszeile den Kalender.
import type { CalendarEvent } from '../../../shared/types';
import { useApp } from '../../ctx';
import { boardDays, isPast } from '../../lib/board';
import { eventColor, eventPeople, fmt } from '../../lib/date';
import { staleText, type DayRow, type TileQuery } from '../../lib/start';
import { Face, cssVars } from '../ui';

function Row({ r, now }: { r: DayRow; now: Date }) {
  const { members, openEvent } = useApp();
  const people = eventPeople(members, r.e);
  const bar = r.label === 'ganztags';
  return (
    <button
      type="button"
      className={`bd-ev press${bar ? ' bar' : ''}${isPast(r.e, now) ? ' past' : ''}`}
      style={cssVars({ '--c': eventColor(members, r.e) })}
      onClick={() => openEvent(r.e)}
    >
      {!bar && (
        <time>
          {r.label} – {fmt(new Date(r.e.end), 'HH:mm')}
        </time>
      )}
      <b>{r.e.title}</b>
      <span className="st-faces" aria-label={people.map((m) => m.name).join(', ') || 'ganze Familie'}>
        {people.map((m) => (
          <span key={m.id} className="avatar" style={cssVars({ '--s': '28px', '--c': m.color })}>
            <Face member={m} />
          </span>
        ))}
      </span>
    </button>
  );
}

export function BoardAgenda({ events, now, q }: { events: CalendarEvent[]; now: Date; q: TileQuery }) {
  const { go } = useApp();
  const stale = staleText(q);
  return (
    <section className="bd-card bd-agenda scroll" aria-label="Die nächsten Tage">
      {stale && <p className="st-stale">{stale}</p>}
      {q.data === undefined && <p className="bd-calm">{q.isError ? 'Gerade nicht erreichbar' : 'Lädt …'}</p>}
      {q.data !== undefined &&
        boardDays(events, now).map((d) => (
          <div key={d.day.getTime()} className={`bd-day${d.tag === 'Heute' ? ' today' : ''}`}>
            <button type="button" className="bd-dayhead" onClick={() => go('calendar')}>
              <span className="bd-num">{fmt(d.day, 'd')}</span>
              <span className="bd-caps">
                {fmt(d.day, 'EEEE')} · {fmt(d.day, 'MMMM')}
              </span>
              {d.tag && <span className="bd-tag">{d.tag}</span>}
            </button>
            {d.rows.map((r) => (
              <Row key={r.e.id} r={r} now={now} />
            ))}
            {!d.rows.length && <p className="bd-calm">Nichts geplant</p>}
          </div>
        ))}
    </section>
  );
}
