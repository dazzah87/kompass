// Rechts: eine Karte „Familie“ mit je einer Zeile pro Person – Bild, Name, Balken der heutigen Aufgaben in ihrer Farbe mit „2 von 5 Aufgaben erledigt“, darunter ihr
// nächster Termin heute. Antippen springt zur Spalte der Person bei den Aufgaben.
// Darunter eine zweite Karte mit den übrigen Bereichen als Zeilen.
import type { ReactNode } from 'react';
import { Star } from 'lucide-react';
import type { CalendarEvent, Todo } from '../../../shared/types';
import { useApp } from '../../ctx';
import { nextFor, progressOf } from '../../lib/board';
import { fmt } from '../../lib/date';
import { focusWhenReady } from '../../lib/focus';
import { Face, cssVars } from '../ui';
import { ShortTiles } from './Tile';

export function BoardPeople(props: { events: CalendarEvent[]; chores: Todo[]; now: Date; children: ReactNode }) {
  const { events, chores, now } = props;
  const { members, go, settings } = useApp();
  const tasks = settings.features.chores;
  return (
    <div className="bd-people scroll">
      <section className="bd-card bd-family" aria-label="Familie">
        <h2 className="bd-caps">Familie</h2>
        {members.map((m) => {
          const p = progressOf(chores, m.id);
          const next = nextFor(events, m.id, now);
          const all = p.total > 0 && p.done === p.total;
          const inner = (
            <>
              <span className="avatar" style={cssVars({ '--s': '48px' })}>
                <Face member={m} />
              </span>
              <span className="bd-who">
                <b>
                  {m.name}
                  {all && <Star size={20} className="bd-star" aria-label="alles erledigt" />}
                </b>
                {tasks && p.total > 0 && (
                  <span className="bd-bar" style={cssVars({ '--p': p.part })}>
                    <i />
                  </span>
                )}
                {tasks && p.total > 0 && (
                  <small>
                    {p.done} von {p.total} Aufgaben erledigt
                  </small>
                )}
                <small>{next ? `${fmt(new Date(next.start), 'HH:mm')} ${next.title}` : 'Heute kein Termin mehr'}</small>
              </span>
            </>
          );
          const style = cssVars({ '--c': m.color });
          return tasks ? (
            <button
              key={m.id}
              type="button"
              className="bd-person press"
              style={style}
              aria-label={`${m.name}: ${p.total ? `${p.done} von ${p.total} Aufgaben erledigt` : 'keine Aufgaben heute'}`}
              onClick={() => {
                go('chores');
                focusWhenReady(`who-${m.id}`);
              }}
            >
              {inner}
            </button>
          ) : (
            <div key={m.id} className="bd-person" style={style}>
              {inner}
            </div>
          );
        })}
      </section>
      <section className="bd-card bd-areas" aria-label="Bereiche">
        <ShortTiles.Provider value={true}>{props.children}</ShortTiles.Provider>
      </section>
    </div>
  );
}
