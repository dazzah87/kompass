// Startseite: Wetter jetzt (groß) und die nächsten drei Tage als kleine Karten. Wetter aus: nichts.
import { useApp } from '../../ctx';
import { useWeather } from '../../hooks';
import { fmt } from '../../lib/date';
import { describe } from '../../lib/weather';

export function BoardWeather() {
  const { settings } = useApp();
  const on = settings.features.weather;
  const w = useWeather(on ? settings.location.lat : undefined, on ? settings.location.lon : undefined, settings.tempUnit);
  if (!on || !w.data) return null;
  const d = w.data;
  const cur = describe(d.current.code, d.current.isDay);
  const today = d.daily[0];
  return (
    <div className="hb-wx">
      <div className="hb-wx-now">
        <div className="hb-wx-temp">
          <cur.icon size={56} strokeWidth={1.5} aria-hidden />
          <span>{Math.round(d.current.temp)}°</span>
        </div>
        <p className="hb-wx-label">{cur.label}</p>
        {today && (
          <p className="hb-wx-range">
            Max {Math.round(today.max)}° · Min {Math.round(today.min)}°
          </p>
        )}
      </div>
      <ul className="hb-wx-days">
        {d.daily.slice(1, 4).map((day) => {
          const x = describe(day.code);
          return (
            <li key={day.date}>
              <span>{fmt(new Date(`${day.date}T12:00`), 'EEE')}</span>
              <x.icon size={24} strokeWidth={1.75} aria-hidden />
              <span>
                <b>{Math.round(day.max)}°</b> {Math.round(day.min)}°
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
