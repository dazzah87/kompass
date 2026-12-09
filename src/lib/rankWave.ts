// Expeditionskarte: Stationen auf einem geschwungenen Weg statt auf einer geraden Linie.
// Jede Zeile ist ROW px hoch; das Symbol rückt je Station ein Stück ein und wieder zurück (Welle mit Periode 4).

export const ROW = 72;
const SHIFT = [0, 36, 56, 36];
/** Mitte des Symbols vom linken Rand: Einrückung + Innenabstand (10) + halbes Symbol (22) */
const ICON = 32;

/** Einrückung der Station i in px */
export const waveX = (i: number) => SHIFT[i % SHIFT.length]!;

/** SVG-Pfad durch die Symbol-Mitten der ersten n Stationen, weich verbunden (kubische Bögen, senkrechte Tangenten) */
export function wavePath(n: number): string {
  if (n < 1) return '';
  const pt = (i: number) => [waveX(i) + ICON, i * ROW + ROW / 2] as const;
  let d = `M${pt(0)[0]} ${pt(0)[1]}`;
  for (let i = 1; i < n; i++) {
    const [x0, y0] = pt(i - 1);
    const [x1, y1] = pt(i);
    d += ` C${x0} ${y0 + ROW / 2} ${x1} ${y1 - ROW / 2} ${x1} ${y1}`;
  }
  return d;
}
