// Expeditionskarte: Stationen von links nach rechts auf einem geschwungenen Weg (Welle auf und ab, Periode 8).
// Jede Station ist COL px breit; das Symbol sitzt auf dem Weg, Name und Wert darunter.

export const COL = 150;
/** Höhe der Spur: oberstes Symbol mit Rand, tiefstes Symbol samt zwei Zeilen Text */
export const HEIGHT = 190;
const MID = 72;
const SHIFT = [0, -20, -30, -20, 0, 20, 30, 20];

/** Mitte des Symbols der Station i (x von links, y von oben) */
export const waveAt = (i: number) => ({ x: i * COL + COL / 2, y: MID + SHIFT[i % SHIFT.length]! });

/** SVG-Pfad von Station i zur nächsten (dasselbe Stück wie in wavePath) – für den Fortschritt bis zur nächsten Stufe */
export function segmentPath(i: number): string {
  const p = waveAt(i);
  const q = waveAt(i + 1);
  return `M${p.x} ${p.y} C${p.x + COL / 2} ${p.y} ${q.x - COL / 2} ${q.y} ${q.x} ${q.y}`;
}

/** SVG-Pfad durch die Symbol-Mitten der ersten n Stationen, weich verbunden (kubische Bögen, waagrechte Tangenten) */
export function wavePath(n: number): string {
  if (n < 1) return '';
  const a = waveAt(0);
  let d = `M${a.x} ${a.y}`;
  for (let i = 1; i < n; i++) {
    const p = waveAt(i - 1);
    const q = waveAt(i);
    d += ` C${p.x + COL / 2} ${p.y} ${q.x - COL / 2} ${q.y} ${q.x} ${q.y}`;
  }
  return d;
}
