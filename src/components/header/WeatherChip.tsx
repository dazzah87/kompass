import { CloudOff } from 'lucide-react';
import { useApp } from '../../ctx';
import { usePopoverAnchor, useWeather } from '../../hooks';
import { describe } from '../../lib/weather';
import { WeatherPop } from './WeatherPop';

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
        aria-label={`Wetter: ${Math.round(d.current.temp)}°, ${cur.label}. Vorhersage zeigen`}
        aria-expanded={!!pop.anchor}
      >
        <cur.icon size={24} strokeWidth={2} /> {Math.round(d.current.temp)}°
      </button>
      {pop.anchor && <WeatherPop d={d} anchor={pop.anchor} onClose={pop.close} />}
    </>
  );
}
