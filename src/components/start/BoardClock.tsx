// Startkarte links oben (Petrol): Gruß, große Uhr, Sonnenbogen, darunter das Wetter mit den nächsten Tagen.
import { CloudOff } from 'lucide-react';
import { useApp } from '../../ctx';
import { useNow, usePopoverAnchor, useWeather } from '../../hooks';
import { greeting } from '../../lib/board';
import { fmt, parseKey } from '../../lib/date';
import { describe } from '../../lib/weather';
import { SkyArc } from './SkyArc';
import { WeatherPop } from '../header/WeatherPop';

function Time({ secs }: { secs: boolean }) {
  const now = useNow(secs ? 1000 : 60_000);
  return (
    <p className="bd-time">
      {fmt(now, 'HH:mm')}
      {secs && <span>:{fmt(now, 'ss')}</span>}
    </p>
  );
}

export function BoardClock({ now }: { now: Date }) {
  const { settings } = useApp();
  const on = settings.features.weather;
  const wx = useWeather(on ? settings.location.lat : undefined, on ? settings.location.lon : undefined, settings.tempUnit);
  const w = wx.data;
  const pop = usePopoverAnchor();
  const cur = w && describe(w.current.code, w.current.isDay);
  return (
    <section className="bd-card bd-clock" aria-label="Heute im Überblick">
      <div className="bd-top">
        <div>
          <h2 className="bd-greet">{greeting(now.getHours())}</h2>
          <Time secs={settings.display.showSeconds} />
        </div>
        <SkyArc now={now} sunrise={w?.sunrise} sunset={w?.sunset} />
      </div>
      {on && !w && wx.isError && (
        <button type="button" className="bd-wx press" onClick={() => void wx.refetch()}>
          <CloudOff size={24} strokeWidth={1.75} aria-hidden />
          <span>
            Wetter nicht erreichbar
            <small>Antippen versucht es noch einmal</small>
          </span>
        </button>
      )}
      {w && cur && (
        <>
          <button
            type="button"
            className="bd-wx press"
            onPointerDown={pop.onPointerDown}
            onClick={pop.toggle}
            aria-expanded={!!pop.anchor}
            aria-label={`Wetter: ${Math.round(w.current.temp)}°, ${cur.label}, ${settings.location.name}. Vorhersage zeigen`}
          >
            <cur.icon size={24} strokeWidth={1.75} aria-hidden />
            <b>{Math.round(w.current.temp)}°</b>
            <span>
              {cur.label}
              {w.daily[0] && (
                <small>
                  heute bis {Math.round(w.daily[0].max)}° · Regen {w.daily[0].rain} %
                </small>
              )}
            </span>
          </button>
          {pop.anchor && <WeatherPop d={w} anchor={pop.anchor} onClose={pop.close} />}
          <ul className="bd-days">
            {w.daily.slice(1, 4).map((d) => {
              const D = describe(d.code);
              return (
                <li key={d.date}>
                  <span>{fmt(parseKey(d.date), 'EEEEEE')}</span>
                  <D.icon size={20} aria-label={D.label} />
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
