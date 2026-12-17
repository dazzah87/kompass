// Entwurf B „Familienzeitung“: der Tag als Titelseite – Schlagzeile, Vorspann, drei Spalten.
import { getISOWeek } from 'date-fns';
import { useApp } from '../../ctx';
import { useWeather } from '../../hooks';
import { allDayOn } from '../../lib/allday';
import { eventPeople, fmt, memberOf } from '../../lib/date';
import { headline, lead, phaseOf, timedOn, whereabouts } from '../../lib/today';
import { Avatar, cssVars } from '../ui';
import { rideText } from './bits';
import type { TodayData } from './TodayView';

const hm = (iso: string) => fmt(new Date(iso), 'HH:mm');

function Weather() {
  const { settings } = useApp();
  const on = settings.features.weather;
  const w = useWeather(on ? settings.location.lat : undefined, on ? settings.location.lon : undefined, settings.tempUnit);
  return w.data ? (
    <span>
      {Math.round(w.data.daily[0]?.max ?? w.data.current.temp)}° in {settings.location.name}
    </span>
  ) : null;
}

export function Paper({ now, day, events, openTodos }: TodayData) {
  const { settings, members, openEvent } = useApp();
  const evening = phaseOf(now) === 'evening';
  const list = timedOn(events, day);
  const banners = allDayOn(events, day);
  return (
    <article className="paper">
      <header className="paper-mast">
        <h1>{settings.familyName}</h1>
        <p className="paper-dateline">
          <span>
            {evening ? 'Ausgabe für morgen, ' : ''}
            {fmt(day, 'EEEE, d. MMMM yyyy')}
          </span>
          <span>KW {getISOWeek(day)}</span>
          <Weather />
        </p>
      </header>
      <h2 className="paper-head">{headline(events, day)}</h2>
      <p className="paper-lead">{lead(list)}</p>
      <div className="paper-cols">
        <section>
          <h3>Der Tag</h3>
          {banners.map((b) => (
            <p key={b.id} className="paper-banner">
              {b.title}
            </p>
          ))}
          <ol className="paper-plan">
            {list.map((e) => {
              const past = !evening && Date.parse(e.end) <= +now;
              const ride = rideText(e, members);
              return (
                <li key={e.id} className={past ? 'past' : ''}>
                  <button className="press" onClick={() => openEvent(e)}>
                    <time>{hm(e.start)}</time>
                    <span>
                      <b>{e.title}</b>
                      <small>
                        {eventPeople(members, e)
                          .map((m) => m.name)
                          .join(', ') || 'Ganze Familie'}
                        {ride && ` · ${ride}`}
                      </small>
                    </span>
                  </button>
                </li>
              );
            })}
            {list.length === 0 && <li className="paper-none">Keine Termine mit Uhrzeit.</li>}
          </ol>
        </section>
        <section>
          <h3>{evening ? 'Wer startet wann' : 'Wer ist wo'}</h3>
          <ul className="paper-people">
            {members.map((m) => {
              const w = whereabouts(m.id, events, evening ? day : now);
              const text =
                w.kind === 'busy'
                  ? `bis ${hm(w.e.end)}: ${w.e.title}`
                  : w.kind === 'next'
                    ? `ab ${hm(w.e.start)}: ${w.e.title}`
                    : 'hat frei';
              return (
                <li key={m.id} style={cssVars({ '--c': m.color })}>
                  <Avatar member={m} size={40} />
                  <span>
                    <b>{m.name}</b> {text}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
        <section>
          <h3>Zu erledigen</h3>
          <ul className="paper-todos">
            {openTodos.slice(0, 6).map((t) => (
              <li key={t.id}>
                {t.title}
                {t.memberId && <small> · {memberOf(members, t.memberId)?.name}</small>}
              </li>
            ))}
            {openTodos.length === 0 && <li className="paper-none">Alles erledigt.</li>}
            {openTodos.length > 6 && <li className="paper-none">und {openTodos.length - 6} weitere</li>}
          </ul>
        </section>
      </div>
    </article>
  );
}
