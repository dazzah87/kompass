// Sonnenbogen in der Startkarte: wo Sonne oder Mond gerade stehen. Tags von Aufgang bis Untergang, nachts umgekehrt.

export interface Sky {
  day: boolean;
  /** Weg auf dem Bogen: 0 = links (Beginn), 1 = rechts (Ende) */
  t: number;
  /** Uhrzeit links und rechts unter dem Bogen */
  from: string;
  to: string;
}

const DAY = 24 * 60;
/** „2026-12-29T08:16“ (Ortszeit des Wetterorts) ⇒ Minuten seit Mitternacht */
const minutes = (iso: string | undefined) => {
  const m = /T(\d\d):(\d\d)/.exec(iso ?? '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
};
const label = (iso: string) => iso.slice(11, 16);

/** null, wenn es keinen Auf- und Untergang gibt (Wetterdienst liefert nichts, Polartag) */
export function skyAt(now: Date, sunrise: string | undefined, sunset: string | undefined): Sky | null {
  const [up, down] = [minutes(sunrise), minutes(sunset)];
  if (!sunrise || !sunset || !(up < down)) return null;
  const at = now.getHours() * 60 + now.getMinutes();
  if (at >= up && at < down) return { day: true, t: (at - up) / (down - up), from: label(sunrise), to: label(sunset) };
  return { day: false, t: ((at - down + DAY) % DAY) / (DAY - (down - up)), from: label(sunset), to: label(sunrise) };
}

/** Punkt auf dem Bogen (Halbellipse um 100/82, 82 breit und 68 hoch) */
export function arcPoint(t: number): { x: number; y: number } {
  const a = Math.PI * (1 - t);
  return { x: 100 + 82 * Math.cos(a), y: 82 - 68 * Math.sin(a) };
}

/** Himmel als Hintergrund der Startkarte: klar, bedeckt (auch Regen, Schnee), Dämmerung, Nacht */
export type SkyTone = 'clear' | 'grey' | 'dusk' | 'night';

/** `sky` = Stand jetzt; null für einen anderen Tag (dann zählt nur das Wetter) oder ohne Auf- und Untergang */
export function skyTone(code: number, sky: Sky | null): SkyTone {
  if (sky && !sky.day) return 'night';
  if (code >= 3) return 'grey';
  return sky && (sky.t < DUSK || sky.t > 1 - DUSK) ? 'dusk' : 'clear';
}
/** Anteil des Tages am Anfang und Ende, der als Dämmerung gilt (bei 12 Stunden Tag gut 40 Minuten) */
const DUSK = 0.06;

/** Fällt Regen (Niesel, Regen, Schauer, Gewitter – kein Schnee)? WMO-Wettercodes wie in src/lib/weather.ts */
export const isWet = (code: number) => (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95;
