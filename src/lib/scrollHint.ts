// Hinweis aufs Weiterscrollen (Regel: docs/PRODUKT.md „Gilt überall“): reine Rechnung, DOM in scrollHintWatch.ts.
export const SIDES = ['up', 'down', 'left', 'right'] as const;
export type Side = (typeof SIDES)[number];
type Box = { left: number; top: number; width: number; height: number };
type Scroll = {
  scrollTop: number;
  scrollLeft: number;
  clientHeight: number;
  clientWidth: number;
  scrollHeight: number;
  scrollWidth: number;
};

/** Abstand der Pfeil-Mitte von der Kante (halbe Tippfläche: der Knopf bleibt ganz in der Fläche) und Mindestgröße einer Fläche für einen Pfeil */
const INSET = 22;
const MIN = 120;

/** Hinter welchen Seiten liegt noch Inhalt? (1 px Spielraum: Safari rundet Bruchteile) */
export function hiddenSides(el: Scroll): Set<Side> {
  const s = new Set<Side>();
  if (el.scrollTop > 1) s.add('up');
  if (el.scrollHeight - el.clientHeight - el.scrollTop > 1) s.add('down');
  if (el.scrollLeft > 1) s.add('left');
  if (el.scrollWidth - el.clientWidth - el.scrollLeft > 1) s.add('right');
  return s;
}

/** Tagesliste mit klebenden Überschriften: Ist oben gerade ein Tag angeschnitten? Steht ein Tag genau am oberen Rand
 *  (so öffnet die Liste mit „Heute“), ist er ganz zu sehen – dann keine weiche Kante, sie verblasste den ersten Termin. */
export const dayCut = (areaTop: number, days: readonly { top: number; bottom: number }[]) =>
  days.some((d) => d.top < areaTop - 1 && d.bottom > areaTop + 1);

/** Wo der kleine Pfeil steht: unten mittig, sonst rechts mittig; nichts bei kleinen Flächen oder ohne verborgenen Inhalt.
 *  Nach oben/links kein Pfeil – dort war man schon, die weiche Kante reicht. */
export function markSpot(r: Box, hidden: Set<Side>): { x: number; y: number; dir: 'down' | 'right' } | null {
  if (hidden.has('down') && r.height >= MIN) return { x: r.left + r.width / 2, y: r.top + r.height - INSET, dir: 'down' };
  if (hidden.has('right') && r.width >= MIN) return { x: r.left + r.width - INSET, y: r.top + r.height / 2, dir: 'right' };
  return null;
}
