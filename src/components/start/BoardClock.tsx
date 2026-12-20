// Startkarte links oben (Petrol): Datum, Gruß, große Uhr, was heute ansteht in einem Satz, darunter das Wetter mit den nächsten Tagen.
import type { CalendarEvent, Todo } from '../../../shared/types';
import { useApp } from '../../ctx';
import { useNow, useWeather } from '../../hooks';
import { greeting } from '../../lib/board';
import { fmt, parseKey } from '../../lib/date';
import { dayRows } from '../../lib/start';
import { describe } from '../../lib/weather';

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function Time({ secs }: { secs: boolean }) {
  const now = useNow(secs ? 1000 : 60_000);
  return (
    <p className="bd-time">
      {fmt(now, 'HH:mm')}
      {secs && <span>:{fmt(now, 'ss')}</span>}
    </p>
  );
}

export function BoardClock({ events, chores, now }: { events: CalendarEvent[]; chores: Todo[]; now: Date }) {
  const { settings } = useApp();
  const on = settings.features.weather;
  const w = useWeather(on ? settings.location.lat : undefined, on ? settings.location.lon : undefined, settings.tempUnit).data;
  const cur = w && describe(w.current.code, w.current.isDay);
  const open = chores.filter((t) => !t.done).length;
  const planned = dayRows(events, now).length;
  return (
    <section className="bd-card bd-clock" aria-label="Heute im Überblick">
      <p className="bd-caps">{fmt(now, 'EEEE, d. MMMM')}</p>
      <h2 className="bd-greet">{greeting(now.getHours())}</h2>
      <Time secs={settings.display.showSeconds} />
      <p className="bd-sum">
        {planned ? count(planned, 'Termin', 'Termine') : 'Keine Termine'}
        {settings.features.chores && ` · ${open ? count(open, 'Aufgabe', 'Aufgaben') + ' offen' : 'alles erledigt'}`}
      </p>
      {w && cur && (
        <>
          <div className="bd-wx">
            <cur.icon size={40} strokeWidth={1.75} aria-hidden />
            <b>{Math.round(w.current.temp)}°</b>
            <span>
              {cur.label}
              <small>{settings.location.name}</small>
            </span>
          </div>
          <ul className="bd-days">
            {w.daily.slice(1, 4).map((d) => {
              const D = describe(d.code);
              return (
                <li key={d.date}>
                  <span>{fmt(parseKey(d.date), 'EEEEEE')}</span>
                  <D.icon size={22} aria-label={D.label} />
                  <b>{Math.round(d.max)}°</b>
                  <small>{Math.round(d.min)}°</small>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
