// Rechts: Heute und Morgen untereinander, begrenzt auf das, was ohne Scrollen passt; darunter „Danach“ als eine Zeile.
// Vergangenes steht nicht mehr einzeln da; der laufende oder nächste Termin steht groß da („in 40 Min“ bzw. „läuft“),
// ist heute nichts mehr, der erste von morgen. Ganztägiges und Reisen: Schilder neben der Überschrift,
// bei genug Platz eigene Zeilen darunter (barRows).
// Antippen öffnet den Termin, Überschrift und „+2 …“ den Kalender.
import { RefreshCw, Users } from 'lucide-react';
import type { CalendarEvent, Member } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useWindowHeight } from '../../hooks';
import { barRows, boardBudget, boardPlan, boardRoomy, nextUp, type BoardDay, type Mark } from '../../lib/board';
import { eventVars, eventPeople, fmt } from '../../lib/date';
import { staleText, type DayRow, type TileQuery } from '../../lib/start';
import { plainTitle } from '../../lib/titles';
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

function Row({ r, mark, big }: { r: DayRow; mark?: Mark; big?: boolean }) {
  const { members, openEvent } = useApp();
  const people = eventPeople(members, r.e);
  const end = fmt(new Date(r.e.end), 'HH:mm');
  const chip = mark && <span className={`bd-in${mark.soon ? ' soon' : ''}`}>{mark.text}</span>;
  return (
    <button
      type="button"
      className={`bd-ev press${big ? ' next' : ' u-stripe-l'}${people.length === 1 ? '' : ' fam'}`}
      style={cssVars(eventVars(members, r.e))}
      onClick={() => openEvent(r.e)}
    >
      <time>
        {r.label}
        {big && ` – ${end}`} {big && chip}
        {!big && <small> bis {end}</small>}
      </time>
      <b>{plainTitle(r.e.title)}</b>
      {!big && chip}
      <Faces people={people} size={big ? 44 : 32} />
    </button>
  );
}

/** Eigene Zeile: vorn immer genau ein Zeichen, damit alle Titel auf einer Linie beginnen – das Gesicht, sonst
 *  die Familie. Mehrere Personen stehen rechts. */
function OwnBar({ e, people }: { e: CalendarEvent; people: Member[] }) {
  const one = people.length === 1;
  return (
    <>
      {one ? (
        <Faces people={people} size={24} />
      ) : (
        <span className="bd-sign" aria-hidden>
          <Users size={20} />
        </span>
      )}
      <span className="bd-title">{plainTitle(e.title)}</span>
      {people.length > 1 && <Faces people={people} size={24} />}
    </>
  );
}

/** Ganztägiges als kleine Schilder neben der Überschrift, own: alle in eigenen Zeilen; öffnet den Termin */
function Bars({ list, own }: { list: CalendarEvent[]; own: boolean }) {
  const { members, openEvent, go } = useApp();
  const max = own ? list.length : 2;
  return (
    <span className={own ? 'bd-bars own' : 'bd-bars'}>
      {list.slice(0, max).map((e) => (
        <button key={e.id} type="button" className="bd-bar press" style={cssVars(eventVars(members, e))} onClick={() => openEvent(e)}>
          {own ? (
            <OwnBar e={e} people={eventPeople(members, e)} />
          ) : (
            <>
              <Faces people={eventPeople(members, e)} size={24} />
              <span className="bd-title">{plainTitle(e.title)}</span>
            </>
          )}
        </button>
      ))}
      {list.length > max && (
        <button type="button" className="bd-plus press" onClick={() => go('calendar')} aria-label={`${list.length - 2} weitere ganztägig`}>
          +{list.length - 2}
        </button>
      )}
    </span>
  );
}

type DayProps = { d: BoardDay; name: 'Heute' | 'Morgen'; up?: Mark | null; then?: Mark | null; own: boolean };
function Day({ d, name, up, then, own }: DayProps) {
  const { go } = useApp();
  const past = d.past > 0 ? `${d.past} vorbei` : '';
  return (
    <div className="bd-day">
      <div className="bd-headrow">
        <button type="button" className="bd-dayhead" onClick={() => go('calendar')}>
          <h2>{name}</h2>
          {/* das Datum von heute steht groß in der Kopfzeile – hier nur beim Morgen */}
          <span>{name === 'Heute' ? past : fmt(d.day, d.bars.length && !own ? 'EEE' : 'EEE, d. MMM')}</span>
        </button>
        {d.bars.length > 0 && !own && <Bars list={d.bars} own={false} />}
      </div>
      {own && <Bars list={d.bars} own />}
      {d.rows.map((r) => (
        <Row key={r.e.id} r={r} big={up?.id === r.e.id} mark={[up, then].find((m) => m?.id === r.e.id) ?? undefined} />
      ))}
      {!d.rows.length && <p className="bd-calm">{name === 'Heute' ? 'Heute steht nichts mehr an' : 'Nichts geplant'}</p>}
      {d.hidden.length > 0 && (
        <button type="button" className="bd-calm bd-more press" onClick={() => go('calendar')}>
          <b>+{d.hidden.length}</b> {d.hidden.map((r) => `${r.label} ${plainTitle(r.e.title)}`).join(' · ')}
        </button>
      )}
    </div>
  );
}

type AgendaProps = { events: CalendarEvent[]; now: Date; q: TileQuery; onRetry: () => void };
export function BoardAgenda({ events, now, q, onRetry }: AgendaProps) {
  const { members, openEvent } = useApp();
  const stale = staleText(q);
  const height = useWindowHeight();
  const budget = boardBudget(height);
  const p = boardPlan(events, now, budget);
  const own = barRows(p, budget);
  const lines = (own.today ? p.today.bars.length : 0) + (own.tomorrow ? p.tomorrow.bars.length : 0);
  const roomy = boardRoomy(p, height, lines);
  const { up, then } = nextUp(p.today.rows, now);
  const first = up ? null : p.tomorrow.rows[0];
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
          <Day d={p.today} name="Heute" up={up} then={then} own={own.today} />
          {/* heute nichts mehr: der erste Termin von morgen steht groß da */}
          <Day d={p.tomorrow} name="Morgen" own={own.tomorrow} up={first && { id: first.e.id, text: 'morgen', soon: false }} />
          {p.later && (
            <div className="bd-day">
              <button type="button" className="bd-later press" onClick={() => openEvent(p.later!.first.e)}>
                <span>Danach</span>
                <b>
                  {fmt(p.later.day, 'EEE')}
                  {p.later.first.label === 'ganztägig' ? '' : ` ${p.later.first.label}`} · {plainTitle(p.later.first.e.title)}
                </b>
                <Faces people={eventPeople(members, p.later.first.e)} size={28} />
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
