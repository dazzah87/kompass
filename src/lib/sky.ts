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
