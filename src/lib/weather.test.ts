import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchWeather, isWet, restRain, searchPlaces, describe as wx } from './weather';

describe('Wettercodes (WMO)', () => {
  it.each([
    [0, 'Klar'],
    [2, 'Teils bewölkt'],
    [3, 'Bedeckt'],
    [45, 'Nebel'],
    [53, 'Nieselregen'],
    [63, 'Regen'],
    [81, 'Schauer'],
    [73, 'Schnee'],
    [95, 'Gewitter'],
    [999, 'Wechselhaft'],
  ])('%i -> %s', (code, label) => expect(wx(code).label).toBe(label));
  it('Nacht-Symbol bei klarem Himmel', () => expect(wx(0, false).icon).not.toBe(wx(0, true).icon));
});

// Abrufe mit nachgestellten Antworten (kein Netz): Zuordnung der Felder, Einheit, Fehler

describe('Wetter abrufen (simuliert)', () => {
  afterEach(() => vi.unstubAllGlobals());
  const reply = (body: unknown, ok = true) => vi.fn(async (_u: URL) => ({ ok, json: async () => body }));
  const API = {
    current: { temperature_2m: 3.4, apparent_temperature: -1.2, weather_code: 61, is_day: 0, wind_speed_10m: 18 },
    daily: {
      time: ['2026-12-04', '2026-12-05'],
      weather_code: [61, 3],
      temperature_2m_max: [5, 6],
      temperature_2m_min: [-1, 0],
      precipitation_probability_max: [80, null],
      sunrise: ['2026-12-04T08:04'],
      sunset: ['2026-12-04T15:53'],
    },
  };

  it('ordnet die Felder richtig zu (fehlende Regenwahrscheinlichkeit = 0)', async () => {
    const f = reply(API);
    vi.stubGlobal('fetch', f);
    const w = await fetchWeather(52.52, 13.405);
    expect(w.current).toEqual({ temp: 3.4, feels: -1.2, code: 61, isDay: false, wind: 18 });
    expect(w.daily).toEqual([
      { date: '2026-12-04', code: 61, max: 5, min: -1, rain: 80 },
      { date: '2026-12-05', code: 3, max: 6, min: 0, rain: 0 },
    ]);
    expect(w.sunrise).toBe('2026-12-04T08:04');
    const u = f.mock.calls[0]![0];
    expect(u.host).toBe('api.open-meteo.com');
    expect(u.searchParams.get('temperature_unit')).toBeNull();
  });

  it('Regen heute: nur die Stunden, die noch kommen; ohne Stundenwerte der ganze Tag', async () => {
    // Jeder Wert gilt für die Stunde davor: „14:00“ ist um 14:45 vorbei, „00:00“ morgen ist die letzte Stunde von heute
    const time = ['2026-12-04T06:00', '2026-12-04T14:00', '2026-12-04T15:00', '2026-12-04T23:00', '2026-12-05T00:00', '2026-12-05T01:00'];
    const hourly = { time, precipitation_probability: [98, 80, 35, null, 20, 90] };
    expect(restRain(hourly, '2026-12-04T14:45')).toBe(35);
    expect(restRain(hourly, '2026-12-04T23:15')).toBe(20);
    expect(restRain({ time: time.slice(0, 4), precipitation_probability: [98, 80, 35, null] }, '2026-12-04T23:15')).toBeNull();
    expect(restRain(undefined, '2026-12-04T14:45')).toBeNull();
    const f = reply({ ...API, current: { ...API.current, time: '2026-12-04T14:45' }, hourly });
    vi.stubGlobal('fetch', f);
    expect((await fetchWeather(1, 2)).daily.map((d) => d.rain)).toEqual([35, 0]);
    expect(f.mock.calls[0]![0].searchParams.get('hourly')).toBe('precipitation_probability');
    expect([isWet(3), isWet(45), isWet(61), isWet(95)]).toEqual([false, false, true, true]);
  });

  it('Fahrenheit wird angefragt; Dienst nicht erreichbar ⇒ verständlicher Fehler', async () => {
    const f = reply(API);
    vi.stubGlobal('fetch', f);
    await fetchWeather(1, 2, 'f');
    expect(f.mock.calls[0]![0].searchParams.get('temperature_unit')).toBe('fahrenheit');
    vi.stubGlobal('fetch', reply({}, false));
    await expect(fetchWeather(1, 2)).rejects.toThrow(/nicht erreichbar/);
  });

  it('Ortssuche: Treffer mit Bundesland/Land, keine Treffer ⇒ leere Liste', async () => {
    vi.stubGlobal(
      'fetch',
      reply({
        results: [
          { name: 'Potsdam', latitude: 52.4, longitude: 13.06, admin1: 'Brandenburg', country: 'Deutschland' },
          { name: 'X', latitude: 1, longitude: 2 },
        ],
      }),
    );
    expect(await searchPlaces('Potsdam')).toEqual([
      { name: 'Potsdam', lat: 52.4, lon: 13.06, detail: 'Brandenburg, Deutschland' },
      { name: 'X', lat: 1, lon: 2, detail: '' },
    ]);
    vi.stubGlobal('fetch', reply({}));
    expect(await searchPlaces('xyz')).toEqual([]);
  });
});
