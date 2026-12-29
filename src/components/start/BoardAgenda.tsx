// Mitte: Heute und Morgen untereinander, begrenzt auf das, was ohne Scrollen passt; danach nur „Als Nächstes“ als Text.
// Vergangenes steht nicht mehr einzeln da; der laufende oder nächste Termin steht groß da („in 40 Min“ bzw. „läuft“).
// Antippen öffnet den Termin, Überschrift und „und … weitere“ den Kalender.
import { RefreshCw } from 'lucide-react';
import type { CalendarEvent, Member } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useWindowHeight } from '../../hooks';
import { boardBudget, boardPlan, boardRoomy, nextUp, type BoardDay } from '../../lib/board';
import { eventVars, eventPeople, fmt } from '../../lib/date';
import { moreText, staleText, type DayRow, type TileQuery } from '../../lib/start';
import { Face, cssVars } from '../ui';

const Faces = ({ people, size }: { people: Member[]; size: number }) => (
  <span className="st-faces" role="img" aria-label={people.map((m) => m.name).join(', ') || 'Alle'}>
    {people.map((m) => (
      <span key={m.id} className="avatar" style={cssVars({ '--s': `${size}px`, '--c': m.color })}>
        <Face member={m} />
      </span>
    ))}
  </span>
);

function Row({ r, up }: { r: DayRow; up?: string }) {
  const { members, openEvent } = useApp();
  const people = eventPeople(members, r.e);
  const bar = r.label === 'ganztägig';
  return (
    <button
      type="button"
      className={`bd-ev press${bar ? ' bar' : ''}${up ? ' next' : ' u-stripe-l'}${people.length === 1 ? '' : ' fam'}`}
      style={cssVars(eventVars(members, r.e))}
      onClick={() => openEvent(r.e)}
    >
      {!bar && (
        <time>
          {r.label} – {fmt(new Date(r.e.end), 'HH:mm')}
          {up && (
            <>
              {' '}
              <span className="bd-in">{up}</span>
            </>
          )}
        </time>
      )}
      <b>{r.e.title}</b>
      <Faces people={people} size={up ? 44 : 28} />
    </button>
  );
}

/** up: der Termin, auf den es jetzt ankommt (nur heute) */
function Day({ d, name, up }: { d: BoardDay; name: string; up?: { id: string; text: string } | null }) {
  const { go } = useApp();
  const past = d.past > 0 ? `${d.past} ${d.past === 1 ? 'Termin' : 'Termine'} vorbei` : '';
  return (
    <div className="bd-day">
      <button type="button" className="bd-dayhead" onClick={() => go('calendar')}>
        <h2>{name}</h2>
        {/* das Datum von heute steht groß in der Kopfzeile – hier nur beim Morgen */}
        <span>{name === 'Heute' ? past : fmt(d.day, 'EEE, d. MMM')}</span>
      </button>
      {d.rows.map((r) => (
        <Row key={r.e.id} r={r} up={up?.id === r.e.id ? up.text : undefined} />
      ))}
      {!d.rows.length && <p className="bd-calm">{d.past ? 'Heute steht nichts mehr an' : 'Nichts geplant'}</p>}
      {d.more > 0 && (
        <button type="button" className="bd-calm bd-more press" onClick={() => go('calendar')}>
          {moreText(d.more)}
        </button>
      )}
    </div>
  );
}

type AgendaProps = { events: CalendarEvent[]; now: Date; q: TileQuery; onRetry: () => void };
export function BoardAgenda({ events, now, q, onRetry }: AgendaProps) {
  const { go, members } = useApp();
  const stale = staleText(q);
  const height = useWindowHeight();
  const p = boardPlan(events, now, boardBudget(height));
  const roomy = boardRoomy(p, height);
  return (
    <section className={`bd-card bd-agenda${roomy ? ' roomy' : ''}`} aria-label="Heute und morgen">
      {stale && <p className="st-stale">{stale}</p>}
      {q.data === undefined && (
        <div className="bd-wait" role="status">
          <p className="bd-calm">{q.isError ? 'Termine gerade nicht erreichbar. Kompass versucht es weiter.' : 'Lädt …'}</p>
          {q.isError && (
            <button type="button" className="btn ghost sm" onClick={onRetry}>
              <RefreshCw size={16} aria-hidden /> Neu laden
            </button>
          )}
        </div>
      )}
      {q.data !== undefined && (
        <>
          <Day d={p.today} name="Heute" up={nextUp(p.today.rows, now)} />
          <Day d={p.tomorrow} name="Morgen" />
          {p.later && (
            <div className="bd-day">
              <button type="button" className="bd-dayhead small" onClick={() => go('calendar')}>
                <h2>Als Nächstes</h2>
                <span>{fmt(p.later.day, 'EEE, d. MMM')}</span>
              </button>
              <p className="bd-later">
                {p.later.first.label} <b>{p.later.first.e.title}</b> <Faces people={eventPeople(members, p.later.first.e)} size={24} />
              </p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
