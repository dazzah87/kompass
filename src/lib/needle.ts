// Nadel im Start-Symbol der Leiste: Jeder Bereich hat seine Himmelsrichtung, in der Reihenfolge der Leiste, Start ist Norden.

/** Neuer Winkel (Grad) für den Bereich an Stelle `index` von `count`: vom alten aus auf dem kürzeren Weg, deshalb auch über 360 oder
 *  unter 0. Kein Bereich der Leiste (Einstellungen, index -1): die Nadel bleibt stehen. */
export function needleTurn(from: number, index: number, count: number): number {
  if (index < 0 || !count) return from;
  const to = (360 * index) / count;
  const way = (((to - from) % 360) + 360) % 360;
  return from + (way > 180 ? way - 360 : way);
}
