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
  daily: { date: string; code: number; max: number; min: number; rain: number }[];
  sunrise: string;
  sunset: string;
}

export async function fetchWeather(lat: number, lon: number, unit: 'c' | 'f' = 'c'): Promise<Weather> {
  const u = new URL('https://api.open-meteo.com/v1/forecast');
  u.searchParams.set('latitude', String(lat));
  u.searchParams.set('longitude', String(lon));
  u.searchParams.set('current', 'temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m');
  u.searchParams.set('daily', 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset');
  u.searchParams.set('timezone', 'auto');
  u.searchParams.set('forecast_days', '6');
  if (unit === 'f') u.searchParams.set('temperature_unit', 'fahrenheit');
  const res = await fetch(u);
  if (!res.ok) throw new Error('Wetterdienst nicht erreichbar');
  const j = await res.json();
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
      rain: j.daily.precipitation_probability_max[i] ?? 0,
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
