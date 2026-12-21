// Fenster mit der Vorhersage: jetzt (gefühlt, Regen, Wind, Sonne) und die nächsten Tage. Öffnet am Wetter oben und an der Startkarte.
import { Droplets, Sunrise, Sunset, Wind } from 'lucide-react';
import { useApp } from '../../ctx';
import { fmt } from '../../lib/date';
import { describe, type Weather } from '../../lib/weather';
import { Popover } from '../overlays';

export function WeatherPop({ d, anchor, onClose }: { d: Weather; anchor: HTMLElement; onClose: () => void }) {
  const { settings } = useApp();
  const cur = describe(d.current.code, d.current.isDay);
  return (
    <Popover anchor={anchor} onClose={onClose} className="wx-pop">
      <div className="muted u-fw-bold u-fs-sm">{settings.location.name}</div>
      <div className="wx-now">
        <cur.icon size={56} strokeWidth={1.5} color="var(--brass)" />
        <div className="temp">{Math.round(d.current.temp)}°</div>
        <div>
          <div className="u-fw-bold u-fs-lg">{cur.label}</div>
          <div className="hint">Gefühlt {Math.round(d.current.feels)}°</div>
        </div>
      </div>
      <div className="hint u-flex u-gap-6 u-mt-3">
        <span>
          <Droplets size={14} /> {d.daily[0]?.rain ?? 0}%
        </span>
        <span>
          <Wind size={14} /> {Math.round(d.current.wind)} km/h
        </span>
        <span>
          <Sunrise size={14} /> {d.sunrise.slice(11, 16)}
        </span>
        <span>
          <Sunset size={14} /> {d.sunset.slice(11, 16)}
        </span>
      </div>
      <div className="wx-days">
        {d.daily.slice(1, 6).map((day) => {
          const x = describe(day.code);
          return (
            <div className="wx-day" key={day.date}>
              <b>{fmt(new Date(day.date + 'T12:00'), 'EEE')}</b>
              <x.icon size={24} />
              <span>
                <strong>{Math.round(day.max)}°</strong> <span className="muted">{Math.round(day.min)}°</span>
              </span>
            </div>
          );
        })}
      </div>
    </Popover>
  );
}
