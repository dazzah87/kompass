// Viele gleichzeitige Termine (rein): Statt unlesbarer schmaler Streifen („Telef…“) eine Sammelkarte „3 Termine“,
// die sich beim Antippen öffnet. Arbeitet auf dem Ergebnis von layoutDay (src/lib/layout.ts).
import type { Placed } from './layout';

/** Sammelkarte: Lage wie ein Termin (Pixel oben/Höhe, Anteil links/Breite) und die Termine darin, nach Beginn */
export interface Crowd {
  top: number;
  height: number;
  left: number;
  width: number;
  items: Placed[];
}

const bottom = (p: Placed) => p.top + p.height;
const overlaps = (a: Placed, b: Placed) => a.top < bottom(b) && b.top < bottom(a);

/** Termine schmaler als `minWidth` (Anteil der Spalte) samt ihren gleichzeitigen Nachbarn derselben Spurgruppe
 *  werden zu Sammelkarten; der Rest bleibt, wie er ist. Ab 3 Spuren nebeneinander also eine Karte. */
export function crowds(placed: Placed[], minWidth = 0.5): { single: Placed[]; crowds: Crowd[] } {
  const narrow = placed.filter((p) => p.width < minWidth - 1e-9);
  if (!narrow.length) return { single: placed, crowds: [] };
  const groups: Placed[][] = [];
  for (const p of narrow) {
    const hit = groups.filter((g) => g.some((q) => overlaps(p, q)));
    const merged = [p, ...hit.flat()];
    for (const g of hit) groups.splice(groups.indexOf(g), 1);
    groups.push(merged);
  }
  // gleichzeitige Nachbarn derselben Spurgruppe (gleiche Spurenzahl, gleiche Ebene) gehören dazu
  const taken = new Set(narrow);
  for (const g of groups) {
    for (const p of placed) {
      if (taken.has(p)) continue;
      if (g.some((q) => q.lanes === p.lanes && q.over === p.over && overlaps(p, q))) {
        g.push(p);
        taken.add(p);
      }
    }
  }
  const out = groups.map((g): Crowd => {
    const top = Math.min(...g.map((p) => p.top));
    const left = Math.min(...g.map((p) => p.left));
    return {
      top,
      height: Math.max(...g.map(bottom)) - top,
      left,
      width: Math.max(...g.map((p) => p.left + p.width)) - left,
      items: [...g].sort((a, b) => a.startMs - b.startMs || a.e.title.localeCompare(b.e.title)),
    };
  });
  return { single: placed.filter((p) => !taken.has(p)), crowds: out };
}
