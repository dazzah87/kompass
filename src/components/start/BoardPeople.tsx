// Rechts: je Person eine Karte – Bild, Name, „2 / 5“ der heutigen Aufgaben mit Balken in ihrer Farbe, darunter ihr
// nächster Termin heute. Antippen springt zur Spalte der Person bei den Aufgaben.
import { Star } from 'lucide-react';
import type { CalendarEvent, Todo } from '../../../shared/types';
import { useApp } from '../../ctx';
import { nextFor, progressOf } from '../../lib/board';
import { fmt } from '../../lib/date';
import { focusWhenReady } from '../../lib/focus';
import { Face, cssVars } from '../ui';

export function BoardPeople({ events, chores, now }: { events: CalendarEvent[]; chores: Todo[]; now: Date }) {
  const { members, go, settings } = useApp();
  const tasks = settings.features.chores;
  return (
    <div className="bd-people scroll">
      {members.map((m) => {
        const p = progressOf(chores, m.id);
        const next = nextFor(events, m.id, now);
        const all = p.total > 0 && p.done === p.total;
        const inner = (
          <>
            <span className="avatar" style={cssVars({ '--s': '56px' })}>
              <Face member={m} />
            </span>
            <span className="bd-who">
              <b>
                {m.name}
                {all && <Star size={18} className="bd-star" aria-label="alles erledigt" />}
              </b>
              {tasks && p.total > 0 && (
                <span className="bd-count">
                  {p.done} / {p.total}
                </span>
              )}
              {tasks && p.total > 0 && (
                <span className="bd-bar" style={cssVars({ '--p': p.part })}>
                  <i />
                </span>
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
            className="bd-card bd-person press"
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
          <div key={m.id} className="bd-card bd-person" style={style}>
            {inner}
          </div>
        );
      })}
    </div>
  );
}
