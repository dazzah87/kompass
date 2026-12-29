// Wetter in der Startkarte: eine Zeile für den gewählten Tag (Antippen öffnet die Vorhersage), darunter „Heute“ und die nächsten drei Tage.
import { useApp } from '../../ctx';
import { usePopoverAnchor } from '../../hooks';
import { fmt, parseKey } from '../../lib/date';
import { describe, type Weather } from '../../lib/weather';
import { WeatherPop } from '../header/WeatherPop';

export function BoardWeather({ w, picked, onPick }: { w: Weather; picked: number; onPick: (day: number) => void }) {
  const { settings } = useApp();
  const pop = usePopoverAnchor();
  const day = w.daily[picked];
  const now = describe(w.current.code, w.current.isDay);
  const cur = picked && day ? describe(day.code) : now;
  const temp = Math.round(picked && day ? day.max : w.current.temp);
  const name = picked && day ? fmt(parseKey(day.date), 'EEEE') : '';
  return (
    <>
      <button
        type="button"
        className="bd-wx press"
        onPointerDown={pop.onPointerDown}
        onClick={pop.toggle}
        aria-expanded={!!pop.anchor}
        aria-label={`Wetter${name && ` am ${name}`}: ${temp}°, ${cur.label}, ${settings.location.name}. Vorhersage zeigen`}
      >
        <cur.icon size={28} strokeWidth={1.75} aria-hidden />
        <b>{temp}°</b>
        <span>
          {cur.label}
          {day && (
            <small>
              {name ? `${name}, nachts ${Math.round(day.min)}°` : `bis ${Math.round(day.max)}°`} · Regen {day.rain} %
            </small>
          )}
        </span>
      </button>
      {pop.anchor && <WeatherPop d={w} anchor={pop.anchor} onClose={pop.close} />}
      <ul className="bd-days">
        {w.daily.slice(0, 4).map((d, i) => {
          const D = i ? describe(d.code) : now;
          const max = `${Math.round(d.max)}°`;
          return (
            <li key={d.date}>
              <button
                type="button"
                aria-pressed={i === picked}
                aria-label={i ? `${fmt(parseKey(d.date), 'EEEE')}: ${max}, ${D.label}` : 'Heute'}
                onClick={() => onPick(i)}
              >
                <D.icon size={20} aria-hidden />
                {i ? `${fmt(parseKey(d.date), 'EEEEEE')} ${max}` : 'Heute'}
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
