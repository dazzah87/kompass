// Variante 1 „Als Nächstes“: oben nur, was als Nächstes beginnt (gleichzeitige nebeneinander), groß der Abstand statt einer Uhrzeit; darunter der Fahrplan.
import { MapPin } from 'lucide-react';
import type { CalendarEvent } from '../../../shared/types';
import { useApp } from '../../ctx';
import { eventColor, eventPeople, fmt } from '../../lib/date';
import { soonText } from '../../lib/nowNext';
import { nextGroup } from '../../lib/today';
import { cssVars } from '../ui';
import { Lanes } from './Lanes';
import { Rides, Who } from './bits';
import type { TodayData } from './TodayView';

const MAX = 3;
const span = (e: CalendarEvent) => `${fmt(new Date(e.start), 'HH:mm')} – ${fmt(new Date(e.end), 'HH:mm')}`;

function Card({ e }: { e: CalendarEvent }) {
  const { members, openEvent } = useApp();
  return (
    <button className="nx-card press" style={cssVars({ '--c': eventColor(members, e) })} onClick={() => openEvent(e)}>
      <span className="nx-title">{e.title}</span>
      <span className="nx-meta">
        <span className="nx-span">{span(e)}</span>
        <Who people={eventPeople(members, e)} />
        {e.location && (
          <span className="nx-place">
            <MapPin size={20} aria-hidden />
            {e.location}
          </span>
        )}
      </span>
      <Rides e={e} />
    </button>
  );
}

export function NextUp(d: TodayData) {
  const group = nextGroup(d.events, d.day, d.evening ? d.day : d.now);
  const first = group[0];
  // groß steht der Abstand („in 20 Min.“), nie eine zweite Uhrzeit neben der Uhr oben
  const when = !first ? '' : d.evening ? `Morgen, ${fmt(d.day, 'EEEE')}` : soonText(first, d.now).replace(/^in /, 'In ');
  return (
    <div className="nx">
      <section className={`nx-head n${Math.min(group.length, MAX)}`} aria-label="Als Nächstes">
        {first ? (
          <>
            <p className={`nx-when${d.evening ? ' later' : ''}`}>{when}</p>
            <div className="nx-cards">
              {group.slice(0, MAX).map((e) => (
                <Card key={e.id} e={e} />
              ))}
            </div>
            {group.length > MAX && <p className="nx-more">und {group.length - MAX} weitere zur selben Zeit</p>}
          </>
        ) : (
          <p className="nx-when nx-free">{d.evening ? 'Morgen ist nichts mit Uhrzeit geplant' : 'Heute kommt nichts mehr'}</p>
        )}
      </section>
      <Lanes {...d} />
    </div>
  );
}
