// Entwurf A „Tagesbühne“: oben das eine Wichtige (jetzt, als Nächstes, abends: morgen früh), unten der Fahrplan der Familie.
import { MapPin } from 'lucide-react';
import type { CalendarEvent } from '../../../shared/types';
import { useApp } from '../../ctx';
import { allDayOn } from '../../lib/allday';
import { eventColor, eventPeople, fmt } from '../../lib/date';
import { leftText, soonText } from '../../lib/nowNext';
import { GREETING, phaseOf, timedOn } from '../../lib/today';
import { cssVars } from '../ui';
import { Lanes } from './Lanes';
import { Rides, Who } from './bits';
import type { TodayData } from './TodayView';

/** Das eine Wichtige: läuft gerade, kommt als Nächstes, oder (abends) der erste Termin morgen */
function pickHero(events: CalendarEvent[], now: Date, day: Date, evening: boolean) {
  const list = timedOn(events, day);
  if (evening) return { e: list[0], note: list[0] ? 'morgen' : '' };
  // Was als Nächstes beginnt, ist wichtiger als das, was schon läuft (das zeigt der Fahrplan)
  const next = list.find((e) => Date.parse(e.start) > +now);
  if (next) return { e: next, note: soonText(next, now) };
  const run = list.find((e) => Date.parse(e.start) <= +now && Date.parse(e.end) > +now);
  return { e: run, note: run ? leftText(run, now) : '' };
}

function Hero({ e, note, evening, then }: { e?: CalendarEvent; note: string; evening: boolean; then: CalendarEvent[] }) {
  const { members, openEvent } = useApp();
  if (!e) {
    return (
      <div className="hero hero-empty">
        <p className="hero-time">{evening ? 'Morgen' : 'Heute'}</p>
        <h2 className="hero-title">{evening ? 'Nichts mit Uhrzeit geplant.' : 'Nichts mehr mit Uhrzeit.'}</h2>
        <p className="hero-meta">Ein freier {evening ? 'Morgen' : 'Rest vom Tag'}.</p>
      </div>
    );
  }
  return (
    <button className="hero press" style={cssVars({ '--c': eventColor(members, e) })} onClick={() => openEvent(e)}>
      <span className="hero-time">
        {fmt(new Date(e.start), 'HH:mm')}
        <span className="hero-note">{note}</span>
      </span>
      <span className="hero-title">{e.title}</span>
      <span className="hero-meta">
        <Who people={eventPeople(members, e)} />
        {e.location && (
          <span className="hero-place">
            <MapPin size={20} aria-hidden />
            {e.location}
          </span>
        )}
      </span>
      <Rides e={e} />
      {then.length > 0 && (
        <span className="hero-then">
          <span>Danach</span>
          {then.slice(0, 3).map((x) => (
            <span key={x.id}>
              <b>{fmt(new Date(x.start), 'HH:mm')}</b> {x.title}
            </span>
          ))}
        </span>
      )}
    </button>
  );
}

export function Stage({ now, day, events, openTodos }: TodayData) {
  const { go } = useApp();
  const evening = phaseOf(now) === 'evening';
  const hero = pickHero(events, now, day, evening);
  const banners = allDayOn(events, day);
  const rest = timedOn(events, day).filter((e) => e !== hero.e && (evening || Date.parse(e.start) > +now));
  return (
    <div className="tb">
      <Hero e={hero.e} note={hero.note} evening={evening} then={rest} />
      <aside className="tb-side">
        <p className="tb-greet">{GREETING[phaseOf(now)]}</p>
        <p className="tb-date">
          {evening ? 'Morgen ist ' : ''}
          {fmt(day, 'EEEE')}
          <span>{fmt(day, 'd. MMMM')}</span>
        </p>
        {banners.length > 0 && (
          <ul className="tb-banners">
            {banners.map((b) => (
              <li key={b.id}>{b.title}</li>
            ))}
          </ul>
        )}
        {openTodos.length > 0 && (
          <button className="tb-facts press" onClick={() => go('lists')}>
            {openTodos.length === 1 ? 'Ein offenes To-do' : `${openTodos.length} offene To-dos`}
          </button>
        )}
      </aside>
      <Lanes events={events} day={day} now={now} live={!evening} />
    </div>
  );
}
