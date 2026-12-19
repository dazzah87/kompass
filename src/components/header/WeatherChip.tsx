import { CloudOff, Droplets, Sunrise, Sunset, Wind } from 'lucide-react';
import { useApp } from '../../ctx';
import { usePopoverAnchor, useWeather } from '../../hooks';
import { fmt } from '../../lib/date';
import { describe } from '../../lib/weather';
import { Popover } from '../overlays';

/** Aktuelles Wetter; Tippen zeigt die Vorhersage. */
export function WeatherChip() {
  const { settings } = useApp();
  // Wetter aus (Einstellungen → Funktionen): kein Abruf bei Open-Meteo
  const on = settings.features.weather;
  const w = useWeather(on ? settings.location.lat : undefined, on ? settings.location.lon : undefined, settings.tempUnit);
  const pop = usePopoverAnchor();
  if (!on) return null;
  // Kein Netz zum Wetterdienst: sichtbar machen statt still verschwinden
  if (!w.data && w.isError) {
    return (
      <button
        className="wx-chip press dim"
        onClick={() => void w.refetch()}
        aria-label="Wetter nicht erreichbar – erneut versuchen"
        title="Wetter nicht erreichbar"
      >
        <CloudOff size={24} />
      </button>
    );
  }
  if (!w.data) return null;
  const d = w.data;
  const cur = describe(d.current.code, d.current.isDay);
  return (
    <>
      <button
        className="wx-chip press"
        onPointerDown={pop.onPointerDown}
        onClick={pop.toggle}
        aria-label="Wetter"
        aria-expanded={!!pop.anchor}
      >
        <cur.icon size={24} strokeWidth={2} /> {Math.round(d.current.temp)}°
      </button>
      {pop.anchor && (
        <Popover anchor={pop.anchor} onClose={pop.close} className="wx-pop">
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
      )}
    </>
  );
}
