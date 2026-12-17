// Kachel „Wetter“ (nur auf der Startseite, dort statt des Wetters in der Kopfzeile): jetzt groß, darunter die nächsten Tage.
import { CloudSun } from 'lucide-react';
import { useApp } from '../../ctx';
import { useWeather } from '../../hooks';
import { fmt } from '../../lib/date';
import { describe } from '../../lib/weather';
import { Calm, Tile } from './Tile';

const ENTRY = { v: 'start', label: 'Wetter', icon: CloudSun } as const;

export function WeatherTile() {
  const { settings, compact } = useApp();
  const w = useWeather(settings.location.lat, settings.location.lon, settings.tempUnit);
  const d = w.data;
  if (!d)
    return (
      <Tile item={ENTRY} plain>
        <Calm>{w.isError ? 'Wetter gerade nicht erreichbar' : 'Lädt …'}</Calm>
      </Tile>
    );
  const cur = describe(d.current.code, d.current.isDay);
  const today = d.daily[0];
  return (
    <Tile
      item={{ ...ENTRY, label: settings.location.name || 'Wetter' }}
      plain
      // am iPhone eine Zeile: sonst schöbe das Wetter Aufgaben und Listen aus dem Bild
      oneLine={compact}
      line={`${Math.round(d.current.temp)}° ${cur.label}${today && compact ? ` · ${Math.round(today.max)}° / ${Math.round(today.min)}°` : ''}`}
    >
      <div className="st-wx-now">
        <cur.icon size={56} strokeWidth={1.5} aria-hidden />
        <b>{Math.round(d.current.temp)}°</b>
        <span>
          {cur.label}
          {today && (
            <small>
              {Math.round(today.max)}° / {Math.round(today.min)}° · Regen {today.rain}%
            </small>
          )}
        </span>
      </div>
      <div className="st-wx-days">
        {d.daily.slice(1, 4).map((day) => {
          const x = describe(day.code);
          return (
            <div key={day.date}>
              <b>{fmt(new Date(day.date + 'T12:00'), 'EEE')}</b>
              <x.icon size={24} aria-hidden />
              <span>
                {Math.round(day.max)}° <small>{Math.round(day.min)}°</small>
              </span>
            </div>
          );
        })}
      </div>
    </Tile>
  );
}
