// Karte „Heute“ neben der Musik: Wetter, Ganztägiges, was läuft und was noch kommt, offene Aufgaben – nur zum Ansehen.
import { useMemo } from 'react';
import { addDays, startOfDay } from 'date-fns';
import { CheckCircle2, ListChecks } from 'lucide-react';
import { useApp } from '../../ctx';
import { useEvents, useNow, useTodos, useWeather } from '../../hooks';
import { eventColor, fmt } from '../../lib/date';
import { daySummary } from '../../lib/daySummary';
import { leftText } from '../../lib/nowNext';
import { describe } from '../../lib/weather';

function WeatherLine() {
  const { settings } = useApp();
  const on = settings.features.weather;
  const w = useWeather(on ? settings.location.lat : undefined, on ? settings.location.lon : undefined, settings.tempUnit);
  if (!on || !w.data) return null;
  const d = w.data;
  const cur = describe(d.current.code, d.current.isDay);
  const day = d.daily[0];
  return (
    <div className="home-day-wx">
      <cur.icon size={28} strokeWidth={1.75} aria-hidden />
      <b>{Math.round(d.current.temp)}°</b>
      <span className="muted">{cur.label}{day && <> · {Math.round(day.max)}° / {Math.round(day.min)}°{day.rain >= 20 && <> · Regen {day.rain} %</>}</>}</span>
    </div>
  );
}

export function DayCard() {
  const { settings, members } = useApp();
  const now = useNow(30_000);
  const today = useMemo(() => startOfDay(now), [now]);
  const events = useEvents(today, addDays(today, 1));
  const todos = useTodos();
  const s = daySummary(events.data ?? [], settings.features.chores ? todos.data ?? null : null, now);
  const dot = (e: (typeof s.next)[number]) => <span className="home-day-dot" style={{ background: eventColor(members, e) }} aria-hidden />;
  return (
    <section className="card home-day" aria-labelledby="home-day">
      <div className="card-head">
        <h2 id="home-day" className="grow">Heute</h2>
      </div>
      <WeatherLine />
      {s.allDay.length > 0 && <p className="home-day-allday">{s.allDay.join(' · ')}</p>}
      <p className="home-day-head">{events.data ? s.headline : 'Lade …'}</p>
      {(s.running.length > 0 || s.next.length > 0) && (
        <ul className="home-day-list">
          {s.running.map((e) => <li key={e.id} className="now">{dot(e)}<span className="t">Jetzt</span><span className="x">{e.title}</span><span className="muted">{leftText(e, now)}</span></li>)}
          {s.next.map((e) => <li key={e.id}>{dot(e)}<span className="t">{fmt(new Date(e.start), 'HH:mm')}</span><span className="x">{e.title}</span></li>)}
          {s.more > 0 && <li className="muted more">+ {s.more} weitere</li>}
        </ul>
      )}
      {s.chores && (
        <p className="home-day-chores">
          {s.chores.open ? <ListChecks size={20} aria-hidden /> : <CheckCircle2 size={20} aria-hidden />}
          {s.chores.open ? `${s.chores.open} von ${s.chores.total} Aufgaben offen` : 'Alle Aufgaben für heute erledigt'}
        </p>
      )}
    </section>
  );
}
