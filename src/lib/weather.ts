import type { LucideIcon } from 'lucide-react';
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  Moon,
  Snowflake,
  Sun,
} from 'lucide-react';

export interface Weather {
  current: { temp: number; feels: number; code: number; isDay: boolean; wind: number };
  /** rain: Regenwahrscheinlichkeit in %, heute nur für die Stunden, die noch kommen */
  daily: { date: string; code: number; max: number; min: number; rain: number }[];
  sunrise: string;
  sunset: string;
}

/** Höchste Regenwahrscheinlichkeit von jetzt bis Mitternacht; null: keine Stundenwerte. Zeiten sind Ortszeit („2026-12-29T14:15“).
 *  Open-Meteo gibt je Wert die Stunde davor an („Preceding hour“, https://open-meteo.com/en/docs): „00:00“ morgen gehört noch zu heute */
export function restRain(hourly?: { time: string[]; precipitation_probability: (number | null)[] }, now?: string): number | null {
  if (!hourly || !now) return null;
  const today = now.slice(0, 10);
  const midnight = hourly.time.find((t) => t.slice(0, 10) > today && t.endsWith('T00:00'));
  const left = hourly.precipitation_probability.filter((p, i): p is number => {
    const t = hourly.time[i] ?? '';
    return p !== null && t > now && (t.slice(0, 10) === today || t === midnight);
  });
  return left.length ? Math.max(...left) : null;
}

/** Fällt bei diesem Wetter gerade etwas vom Himmel? Dann ist „später Regen“ falsch */
export const isWet = (code: number) => code >= 51;

export async function fetchWeather(lat: number, lon: number, unit: 'c' | 'f' = 'c'): Promise<Weather> {
  const u = new URL('https://api.open-meteo.com/v1/forecast');
  u.searchParams.set('latitude', String(lat));
  u.searchParams.set('longitude', String(lon));
  u.searchParams.set('current', 'temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m');
  u.searchParams.set('daily', 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset');
  u.searchParams.set('hourly', 'precipitation_probability');
  u.searchParams.set('timezone', 'auto');
  u.searchParams.set('forecast_days', '6');
  if (unit === 'f') u.searchParams.set('temperature_unit', 'fahrenheit');
  const res = await fetch(u);
  if (!res.ok) throw new Error('Wetterdienst nicht erreichbar');
  const j = await res.json();
  const rest = restRain(j.hourly, j.current.time);
  return {
    current: {
      temp: j.current.temperature_2m,
      feels: j.current.apparent_temperature,
      code: j.current.weather_code,
      isDay: j.current.is_day === 1,
      wind: j.current.wind_speed_10m,
    },
    daily: j.daily.time.map((date: string, i: number) => ({
      date,
      code: j.daily.weather_code[i],
      max: j.daily.temperature_2m_max[i],
      min: j.daily.temperature_2m_min[i],
      rain: (i === 0 ? rest : null) ?? j.daily.precipitation_probability_max[i] ?? 0,
    })),
    sunrise: j.daily.sunrise[0],
    sunset: j.daily.sunset[0],
  };
}

export interface Geo {
  name: string;
  lat: number;
  lon: number;
  detail: string;
}

export async function searchPlaces(q: string): Promise<Geo[]> {
  const u = new URL('https://geocoding-api.open-meteo.com/v1/search');
  u.searchParams.set('name', q);
  u.searchParams.set('count', '5');
  u.searchParams.set('language', 'de');
  const res = await fetch(u);
  if (!res.ok) throw new Error('Ortssuche fehlgeschlagen');
  const j = await res.json();
  return (j.results ?? []).map((r: { name: string; latitude: number; longitude: number; admin1?: string; country?: string }) => ({
    name: r.name,
    lat: r.latitude,
    lon: r.longitude,
    detail: [r.admin1, r.country].filter(Boolean).join(', '),
  }));
}

/** WMO-Wettercodes -> Icon + deutsche Beschreibung */
export function describe(code: number, isDay = true): { icon: LucideIcon; label: string } {
  if (code === 0) return { icon: isDay ? Sun : Moon, label: 'Klar' };
  if (code === 1 || code === 2) return { icon: isDay ? CloudSun : CloudMoon, label: code === 1 ? 'Überwiegend klar' : 'Teils bewölkt' };
  if (code === 3) return { icon: Cloud, label: 'Bedeckt' };
  if (code === 45 || code === 48) return { icon: CloudFog, label: 'Nebel' };
  if (code >= 51 && code <= 57) return { icon: CloudDrizzle, label: 'Nieselregen' };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { icon: CloudRain, label: code >= 80 ? 'Schauer' : 'Regen' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { icon: code === 77 ? Snowflake : CloudSnow, label: 'Schnee' };
  if (code >= 95 && code <= 99) return { icon: CloudLightning, label: 'Gewitter' };
  return { icon: Cloud, label: 'Wechselhaft' };
}
