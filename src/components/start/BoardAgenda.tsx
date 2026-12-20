// Mitte: Heute und Morgen untereinander, begrenzt auf das, was ohne Scrollen passt; danach nur „Als Nächstes“ als Text.
// Je Tag die Zahl groß (heute im roten Kreis), darunter Ganztägiges als Zeile und die Termine mit Uhrzeit in der
// Farbe der Person. Antippen öffnet den Termin, die Tageszeile den Kalender.
import type { CalendarEvent } from '../../../shared/types';
import { useApp } from '../../ctx';
import { boardPlan, isPast, type BoardDay } from '../../lib/board';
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

function Day({ d, tag, now }: { d: BoardDay; tag: string; now: Date }) {
  const { go } = useApp();
  return (
    <div className={`bd-day${tag === 'Heute' ? ' today' : ''}`}>
      <button type="button" className="bd-dayhead" onClick={() => go('calendar')}>
        <span className="bd-num">{fmt(d.day, 'd')}</span>
        <span className="bd-caps">
          {fmt(d.day, 'EEEE')} · {fmt(d.day, 'MMMM')}
        </span>
        <span className="bd-tag">{tag}</span>
      </button>
      {d.rows.map((r) => (
        <Row key={r.e.id} r={r} now={now} />
      ))}
      {!d.rows.length && <p className="bd-calm">Nichts geplant</p>}
      {d.more > 0 && <p className="bd-calm">und {d.more} weitere</p>}
    </div>
  );
}

export function BoardAgenda({ events, now, q }: { events: CalendarEvent[]; now: Date; q: TileQuery }) {
  const stale = staleText(q);
  const p = boardPlan(events, now);
  return (
    <section className="bd-card bd-agenda" aria-label="Heute und morgen">
      {stale && <p className="st-stale">{stale}</p>}
      {q.data === undefined && <p className="bd-calm">{q.isError ? 'Gerade nicht erreichbar' : 'Lädt …'}</p>}
      {q.data !== undefined && (
        <>
          <Day d={p.today} tag="Heute" now={now} />
          <Day d={p.tomorrow} tag="Morgen" now={now} />
          {p.later && (
            <p className="st-later bd-later">
              Als Nächstes: {fmt(p.later.day, 'EEE, d. MMM')} · {p.later.first.label} <b>{p.later.first.e.title}</b>
            </p>
          )}
        </>
      )}
    </section>
  );
}
